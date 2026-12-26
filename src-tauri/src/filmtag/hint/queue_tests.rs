use std::sync::atomic::AtomicUsize;

use super::*;
use crate::app::testkit::TempDir;
use crate::filmtag::hint::kinds::HintStep;

/// ของปลอม แต่ละเรื่องมีสิบชิ้น จำชิ้นที่ทำแล้วข้ามการหยุด
#[derive(Default)]
struct Fake {
    busy: AtomicBool,
    closing: AtomicBool,
    slow: AtomicBool,
    pieces: Mutex<std::collections::HashMap<String, usize>>,
    order: Mutex<Vec<String>>,
    dropped: Mutex<Vec<String>>,
    held: Arc<AtomicUsize>,
    told: AtomicUsize,
}

struct Held(Arc<AtomicUsize>);

impl Drop for Held {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}

struct Shared(Arc<Fake>);

impl Host for Shared {
    fn busy(&self) -> Option<String> {
        self.0
            .busy
            .load(Ordering::SeqCst)
            .then(|| "รอแปลงวิดีโอ".into())
    }
    fn closing(&self) -> bool {
        self.0.closing.load(Ordering::SeqCst)
    }
    fn hold(&self) -> Box<dyn Any> {
        self.0.held.fetch_add(1, Ordering::SeqCst);
        Box::new(Held(self.0.held.clone()))
    }
    fn changed(&self, _: &HintQueue) {
        self.0.told.fetch_add(1, Ordering::SeqCst);
    }
    fn work(
        &self,
        job: &HintJob,
        over: &dyn Fn() -> bool,
        tell: &dyn Fn(Progress),
    ) -> Result<(), Miss> {
        self.0.order.lock().unwrap().push(job.title.clone());
        assert!(job.title != "ล้ม", "ล้มกลางทาง");
        if job.title == "เสีย" {
            return Err(Miss::Broken("ไฟล์เสีย".into()));
        }
        loop {
            let done = {
                let mut pieces = self.0.pieces.lock().unwrap();
                let done = pieces.entry(job.path.clone()).or_default();
                if *done == 10 {
                    return Ok(());
                }
                *done += 1;
                *done
            };
            tell(Progress {
                step: HintStep::Look,
                share: done as f64 / 10.0,
                left: 1.0,
            });
            let wait = if self.0.slow.load(Ordering::SeqCst) {
                30
            } else {
                1
            };
            std::thread::sleep(Duration::from_millis(wait));
            if over() {
                return Err(Miss::Stopped);
            }
        }
    }
    fn dropped(&self, job: &HintJob) {
        self.0.dropped.lock().unwrap().push(job.title.clone());
    }
}

const LOOK: HintSet = HintSet {
    look: Some(10),
    hear: None,
    sounds: false,
};

fn wanted(title: &str) -> Wanted {
    Wanted {
        path: format!("D:\\{title}.mkv"),
        movie: None,
        title: Ok(title.into()),
    }
}

fn wait(queue: &Queue, what: &str, ready: impl Fn(&HintQueue) -> bool) -> HintQueue {
    let since = Instant::now();
    loop {
        let view = queue.view();
        if ready(&view) {
            return view;
        }
        assert!(since.elapsed() < Duration::from_secs(10), "{what} {view:?}");
        std::thread::sleep(Duration::from_millis(5));
    }
}

fn states(view: &HintQueue) -> Vec<(&str, HintState)> {
    view.jobs
        .iter()
        .map(|job| (job.title.as_str(), job.state))
        .collect()
}

fn start(dir: &TempDir) -> (Arc<Queue>, Arc<Fake>) {
    let fake = Arc::new(Fake::default());
    let file = dir.path().join("queue.json");
    (Queue::open(&file, Box::new(Shared(fake.clone()))), fake)
}

#[test]
fn does_every_film_in_order_and_survives_a_bad_one() {
    let dir = TempDir::new("hint-queue");
    let (queue, fake) = start(&dir);
    let films = ["หนึ่ง", "เสีย", "ล้ม", "สอง"].map(wanted);
    queue.add(films.into(), LOOK).unwrap();
    // ใส่ซ้ำไม่เพิ่ม ไม่ว่าเขียนที่อยู่แบบไหน
    let twice = Wanted {
        path: "d:/หนึ่ง.MKV".into(),
        ..wanted("หนึ่ง")
    };
    assert_eq!(queue.add(vec![twice], LOOK).unwrap().jobs.len(), 4);
    assert!(!queue.view().running, "ยังไม่กดเริ่มไม่เดิน");
    queue.run(true).unwrap();
    let end = wait(&queue, "จบคิว", |view| !view.running);
    use HintState::{Done, Failed};
    assert_eq!(
        states(&end),
        [
            ("หนึ่ง", Done),
            ("เสีย", Failed),
            ("ล้ม", Failed),
            ("สอง", Done)
        ]
    );
    assert_eq!(end.jobs[1].why.as_deref(), Some("ไฟล์เสีย"));
    assert_eq!((end.jobs[0].share, end.jobs[0].left), (1.0, None));
    assert_eq!(*fake.order.lock().unwrap(), ["หนึ่ง", "เสีย", "ล้ม", "สอง"]);
    assert!(!queue.holding());
    let since = Instant::now();
    while fake.held.load(Ordering::SeqCst) > 0 {
        assert!(
            since.elapsed() < Duration::from_secs(5),
            "คิวจบแล้วยังกันเครื่องหลับอยู่"
        );
        std::thread::sleep(Duration::from_millis(5));
    }
    // เรื่องที่จบแล้วใส่ใหม่ได้
    let again = queue.add(vec![wanted("หนึ่ง")], LOOK).unwrap();
    assert_eq!(
        again.jobs.last().map(|job| job.state),
        Some(HintState::Wait)
    );
    assert_eq!(again.jobs.len(), 4);
}

#[test]
fn pausing_and_restarting_the_program_goes_on_from_the_same_piece() {
    let dir = TempDir::new("hint-queue");
    let (queue, fake) = start(&dir);
    fake.slow.store(true, Ordering::SeqCst);
    queue.add(vec![wanted("หนึ่ง"), wanted("สอง")], LOOK).unwrap();
    queue.run(true).unwrap();
    wait(&queue, "ทำไปบ้างแล้ว", |view| {
        view.jobs[0].share >= 0.3
    });
    queue.run(false).unwrap();
    let paused = wait(&queue, "หยุดจริง", |view| {
        view.jobs[0].state == HintState::Wait
    });
    assert!(paused.jobs[0].share >= 0.3 && !paused.running);
    let done = fake.pieces.lock().unwrap()["D:\\หนึ่ง.mkv"];
    assert!((3..10).contains(&done), "{done}");
    // เปิดโปรแกรมใหม่ คิวยังอยู่ ไม่เดินเอง
    drop(queue);
    let queue = Queue::open(
        &dir.path().join("queue.json"),
        Box::new(Shared(fake.clone())),
    );
    let view = queue.view();
    assert_eq!(
        states(&view),
        [("หนึ่ง", HintState::Wait), ("สอง", HintState::Wait)]
    );
    assert!(!view.running && view.jobs[0].share >= 0.3);
    queue.run(true).unwrap();
    wait(&queue, "จบคิว", |view| {
        view.jobs.iter().all(|job| job.state == HintState::Done)
    });
    assert_eq!(fake.pieces.lock().unwrap()["D:\\หนึ่ง.mkv"], 10);
}

#[test]
fn killed_while_working_comes_back_as_waiting() {
    let dir = TempDir::new("hint-queue");
    let (queue, _) = start(&dir);
    queue.add(vec![wanted("หนึ่ง")], LOOK).unwrap();
    let file = dir.path().join("queue.json");
    let text = std::fs::read_to_string(&file).unwrap();
    std::fs::write(&file, text.replace("\"wait\"", "\"work\"")).unwrap();
    let (queue, _) = start(&dir);
    assert_eq!(states(&queue.view()), [("หนึ่ง", HintState::Wait)]);
}

#[test]
fn waits_for_the_video_queue_then_holds_it_back() {
    let dir = TempDir::new("hint-queue");
    let (queue, fake) = start(&dir);
    fake.busy.store(true, Ordering::SeqCst);
    fake.slow.store(true, Ordering::SeqCst);
    queue.add(vec![wanted("หนึ่ง"), wanted("สอง")], LOOK).unwrap();
    queue.run(true).unwrap();
    let view = wait(&queue, "บอกว่ารอ", |view| {
        view.waits.is_some()
    });
    assert!(view.running && !queue.holding());
    assert!(fake.order.lock().unwrap().is_empty());
    fake.busy.store(false, Ordering::SeqCst);
    wait(&queue, "เริ่มแล้ว", |view| {
        view.jobs[0].state == HintState::Work
    });
    assert!(queue.holding() && queue.view().waits.is_none());
    // เริ่มก่อนแล้วทำจนหมดคิว อีกฝั่งมาทีหลังไม่แซง
    fake.busy.store(true, Ordering::SeqCst);
    wait(&queue, "จบทั้งคิว", |view| {
        view.jobs.iter().all(|job| job.state == HintState::Done)
    });
}

#[test]
fn removing_the_film_in_work_stops_it_and_clears_its_pieces() {
    let dir = TempDir::new("hint-queue");
    let (queue, fake) = start(&dir);
    fake.slow.store(true, Ordering::SeqCst);
    let view = queue
        .add(["หนึ่ง", "สอง", "สาม"].map(wanted).into(), LOOK)
        .unwrap();
    queue.run(true).unwrap();
    wait(&queue, "ทำอยู่", |view| {
        view.jobs[0].state == HintState::Work
    });
    queue
        .remove(&[view.jobs[0].id.clone(), view.jobs[2].id.clone()])
        .unwrap();
    let end = wait(&queue, "จบเรื่องที่เหลือ", |view| !view.running);
    assert_eq!(states(&end), [("สอง", HintState::Done)]);
    let mut dropped = fake.dropped.lock().unwrap().clone();
    dropped.sort();
    assert_eq!(dropped, ["สาม", "หนึ่ง"]);
}

#[test]
fn closing_the_program_stops_quickly() {
    let dir = TempDir::new("hint-queue");
    let (queue, fake) = start(&dir);
    fake.slow.store(true, Ordering::SeqCst);
    queue.add(vec![wanted("หนึ่ง")], LOOK).unwrap();
    queue.run(true).unwrap();
    wait(&queue, "ทำอยู่", |view| {
        view.jobs[0].state == HintState::Work
    });
    fake.closing.store(true, Ordering::SeqCst);
    let end = wait(&queue, "หยุด", |view| !view.running);
    assert_eq!(states(&end), [("หนึ่ง", HintState::Wait)]);
}

#[test]
fn an_unreadable_queue_is_told_and_kept() {
    let dir = TempDir::new("hint-queue");
    let file = dir.path().join("queue.json");
    std::fs::write(&file, "เสีย").unwrap();
    let (queue, _) = start(&dir);
    assert!(
        queue
            .view()
            .waits
            .is_some_and(|why| why.contains("queue.json"))
    );
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "เสีย");
    let view = queue.add(vec![wanted("หนึ่ง")], LOOK).unwrap();
    assert_eq!((view.jobs.len(), view.waits), (1, None));
    let kept = std::fs::read_dir(dir.path()).unwrap().flatten();
    let kept = kept.filter(|e| std::fs::read_to_string(e.path()).unwrap() == "เสีย");
    assert_eq!(kept.count(), 1);
}

#[test]
fn a_missing_film_and_an_empty_order_are_refused() {
    let dir = TempDir::new("hint-queue");
    let (queue, _) = start(&dir);
    assert!(queue.add(vec![wanted("หนึ่ง")], HintSet::default()).is_err());
    let odd = HintSet {
        look: Some(7),
        ..LOOK
    };
    assert!(queue.add(vec![wanted("หนึ่ง")], odd).is_err());
    let lost = Wanted {
        title: Err("หาไม่เจอ".into()),
        ..wanted("หาย")
    };
    let view = queue.add(vec![lost], LOOK).unwrap();
    assert_eq!(states(&view), [("หาย", HintState::Failed)]);
    assert_eq!(view.jobs[0].why.as_deref(), Some("หาไม่เจอ"));
}

#[test]
fn films_in_the_queue_follow_a_move() {
    let dir = TempDir::new("hint-queue");
    let (queue, _) = start(&dir);
    let shelf = Wanted {
        movie: Some("เดิม".into()),
        ..wanted("หนึ่ง")
    };
    queue.add(vec![shelf, wanted("สอง")], LOOK).unwrap();
    let pairs = [("d:\\หนึ่ง.MKV".to_string(), "E:\\ใหม่.mkv".to_string())];
    let moved = queue.follow(&pairs, &|path| format!("id {path}")).unwrap();
    assert_eq!(moved.len(), 1);
    assert_eq!(moved[0].0.path, "D:\\หนึ่ง.mkv");
    let (again, _) = start(&dir);
    let jobs = again.view().jobs;
    assert_eq!(jobs[0].path, "E:\\ใหม่.mkv");
    assert_eq!(jobs[0].movie.as_deref(), Some("id E:\\ใหม่.mkv"));
    assert_eq!(jobs[1].path, "D:\\สอง.mkv");
}
