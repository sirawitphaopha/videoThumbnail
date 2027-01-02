use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};

use super::*;
use crate::app::testkit::TempDir;
use crate::scene::edit::{Change, remove};
use crate::scene::testkit::{cover, scene};

/// ผลของการถ่ายหนึ่งครั้ง
enum Take {
    At(f64),
    Miss(Miss),
    /// ไฟล์หนังหายไประหว่างอ่าน
    Vanish,
    /// บอกว่าเริ่มแล้ว รอจนเทสเปิดประตู แล้วถามว่ายังต้องทำต่อไหม
    Gate(Sender<()>, Receiver<()>),
}

#[derive(Default)]
struct Fake {
    takes: Mutex<VecDeque<Take>>,
    /// ฉากที่ถ่ายตามลำดับ
    shot: Mutex<Vec<String>>,
    paused: AtomicBool,
    closing: AtomicBool,
    changed: AtomicUsize,
    /// ถามคลังว่าหนังอยู่ไหนกี่ครั้ง
    asked: AtomicUsize,
}

impl Fake {
    fn will(takes: Vec<Take>) -> Self {
        Self {
            takes: Mutex::new(takes.into()),
            ..Self::default()
        }
    }
    fn shot(&self) -> Vec<String> {
        std::mem::take(&mut *self.shot.lock().unwrap())
    }
}

impl World for Fake {
    fn films(&self, scenes: &[Scene]) -> Vec<PathBuf> {
        self.asked.fetch_add(1, Ordering::SeqCst);
        let paths = scenes.iter().map(|s| PathBuf::from(&s.file.path));
        paths.collect()
    }
    fn shoot(&self, job: &Job, stop: &dyn Fn() -> bool) -> Result<Taken, Miss> {
        self.shot.lock().unwrap().push(job.scene.clone());
        let next = self.takes.lock().unwrap().pop_front();
        let at = match next {
            Some(Take::At(at)) => at,
            Some(Take::Miss(miss)) => return Err(miss),
            Some(Take::Vanish) => {
                std::fs::remove_file(&job.film).unwrap();
                return Err(Miss::Broken("เปิดไฟล์ไม่ได้".into()));
            }
            Some(Take::Gate(started, open)) => {
                started.send(()).unwrap();
                open.recv().unwrap();
                if stop() {
                    return Err(Miss::Stopped);
                }
                job.span.from
            }
            None => job.span.from,
        };
        Ok(Taken {
            shot: Shot {
                at,
                jpg: b"jpg".to_vec(),
            },
            duration: job.measure.then_some(77.0),
        })
    }
    fn paused(&self) -> bool {
        self.paused.load(Ordering::SeqCst)
    }
    fn closing(&self) -> bool {
        self.closing.load(Ordering::SeqCst)
    }
    fn before_round(&self) {}
    fn changed(&self) {
        self.changed.fetch_add(1, Ordering::SeqCst);
    }
}

struct Bench {
    dir: TempDir,
    scenes: Scenes,
    covers: Covers,
}

/// ฉากของไฟล์ที่มีอยู่จริง ลำดับที่จำตามลำดับในรายการ
fn bench(ids: &[&str], pause: Duration) -> Bench {
    let dir = TempDir::new("scene-covers");
    let film = dir.path().join("a.mkv");
    std::fs::write(&film, "หนัง").unwrap();
    let scenes = Scenes::new(dir.path().join("scenes.json"));
    let list = ids.iter().enumerate().map(|(n, id)| Scene {
        made: n as i64,
        ..scene(id, &film.to_string_lossy(), 10.0, 12.0)
    });
    scenes
        .edit(|all| {
            all.extend(list);
            Ok(())
        })
        .unwrap();
    let covers = Covers::new(dir.path().join("scene-covers"), pause);
    Bench {
        dir,
        scenes,
        covers,
    }
}

const LONG: Duration = Duration::from_secs(3600);

impl Bench {
    fn round(&self, world: &Fake) {
        self.covers.round(&self.scenes, world);
    }
    /// ปิดแล้วเปิดโปรแกรมใหม่
    fn reopen(&mut self) {
        self.scenes = Scenes::new(self.dir.path().join("scenes.json"));
        self.covers = Covers::new(self.covers.dir().to_path_buf(), LONG);
        self.covers.tidy(&self.scenes);
    }
    fn cover(&self, id: &str) -> Option<Cover> {
        let find = |all: &[Scene]| all.iter().find(|s| s.id == id).unwrap().cover.clone();
        self.scenes.read(find).unwrap()
    }
    fn change(&self, id: &str, sent: serde_json::Value) {
        let change: Change = serde_json::from_value(sent).unwrap();
        self.scenes
            .edit(|all| change.apply(edit_find(all, id), None))
            .unwrap();
    }
    fn pictures(&self) -> Vec<String> {
        let entries = std::fs::read_dir(self.covers.dir()).unwrap().flatten();
        let mut names: Vec<_> = entries
            .map(|e| e.file_name().to_string_lossy().to_string())
            .collect();
        names.sort();
        names
    }
}

fn edit_find<'a>(all: &'a mut [Scene], id: &str) -> &'a mut Scene {
    crate::scene::edit::find(all, id).unwrap()
}

#[test]
fn every_scene_gets_its_cover_newest_first() {
    let b = bench(&["เก่า-1", "b-2", "c-3"], LONG);
    let world = Fake::will(vec![Take::At(10.5), Take::At(11.041)]);
    b.round(&world);
    assert_eq!(world.shot(), ["c-3", "b-2", "เก่า-1"]);
    let made = b.cover("b-2").unwrap();
    assert_eq!(
        (made.at, made.path.as_str(), made.auto),
        (11.041, "b-2-11041.jpg", true)
    );
    assert!(b.covers.has(&made));
    // เลขฉากแปลก ๆ ไม่หลุดออกนอกโฟลเดอร์
    assert_eq!(
        b.pictures(),
        ["-1-10000.jpg", "b-2-11041.jpg", "c-3-10500.jpg"]
    );
    assert_eq!(world.changed.load(Ordering::SeqCst), 3);
    // ครบแล้วไม่ทำซ้ำ
    b.round(&world);
    assert!(world.shot().is_empty());
}

#[test]
fn a_slow_machine_is_tried_again_and_a_broken_range_is_not() {
    let b = bench(&["slow", "bad"], Duration::ZERO);
    let world = Fake::will(vec![
        Take::Miss(Miss::Broken("เสีย".into())),
        Take::Miss(Miss::Slow),
        Take::Miss(Miss::Slow),
        Take::At(11.0),
    ]);
    b.round(&world);
    assert_eq!(world.shot(), ["bad", "slow", "slow", "slow"]);
    assert!(b.cover("slow").is_some());
    assert!(b.cover("bad").is_none());
    b.round(&world);
    assert!(world.shot().is_empty());
    // ช่วงใหม่อาจไม่เสีย และผู้ใช้สั่งเองต้องลอง
    b.change(
        "bad",
        serde_json::json!({ "to": 11.0, "frames": [240, 263] }),
    );
    world
        .takes
        .lock()
        .unwrap()
        .push_back(Take::Miss(Miss::Broken("เสีย".into())));
    b.round(&world);
    assert_eq!(world.shot(), ["bad"]);
    b.covers.forgive("bad");
    b.round(&world);
    assert_eq!(world.shot(), ["bad"]);
    assert!(b.cover("bad").is_some());
}

#[test]
fn a_slow_scene_does_not_block_the_others() {
    let b = bench(&["a", "slow"], LONG);
    let world = Fake::will(vec![Take::Miss(Miss::Slow)]);
    b.round(&world);
    assert_eq!(world.shot(), ["slow", "a"]);
    assert!(b.cover("a").is_some());
    assert!(b.cover("slow").is_none());
}

#[test]
fn a_film_that_is_away_waits_for_its_drive() {
    let b = bench(&["a"], LONG);
    let (film, away) = (b.dir.path().join("a.mkv"), b.dir.path().join("ถอดอยู่"));
    std::fs::rename(&film, &away).unwrap();
    let world = Fake::default();
    b.round(&world);
    assert!(world.shot().is_empty());
    // ถามครั้งเดียว ไม่ปลุกไดรฟ์ทุกรอบ · คลังเปลี่ยนแล้วค่อยถามใหม่ (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 87)
    b.round(&world);
    assert_eq!(world.asked.load(Ordering::SeqCst), 1);
    std::fs::rename(&away, &film).unwrap();
    b.covers.ring();
    b.round(&world);
    assert!(b.cover("a").is_some());
    let asked = world.asked.load(Ordering::SeqCst);
    b.round(&world);
    assert_eq!(world.asked.load(Ordering::SeqCst), asked, "ครบแล้วไม่ไล่คลัง");
}

/// ทำไม่ได้ต้องบอกหน้าจอว่าเพราะอะไร สั่งใหม่แล้วเลิกบอก (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 81)
#[test]
fn a_cover_that_cannot_be_made_says_why() {
    let b = bench(&["bad"], LONG);
    let world = Fake::will(vec![Take::Miss(Miss::Broken("ภาพเสีย".into()))]);
    b.round(&world);
    let scene = || b.scenes.read(|all| all[0].clone()).unwrap();
    assert_eq!(b.covers.flaw(&scene()).as_deref(), Some("ภาพเสีย"));
    assert_eq!(world.changed.load(Ordering::SeqCst), 1);
    let again: Change = serde_json::from_value(serde_json::json!({ "coverAt": null })).unwrap();
    assert!(again.new_cover());
    b.covers.forgive("bad");
    assert_eq!(b.covers.flaw(&scene()), None);
    b.round(&world);
    assert!(b.cover("bad").is_some());
}

#[test]
fn a_file_that_vanished_while_reading_is_not_called_broken() {
    let b = bench(&["a"], Duration::ZERO);
    let world = Fake::will(vec![Take::Vanish]);
    b.round(&world);
    assert_eq!(world.shot(), ["a"]);
    std::fs::write(b.dir.path().join("a.mkv"), "กลับมาแล้ว").unwrap();
    // ไดรฟ์กลับมาแล้วอ่านโฟลเดอร์จบ คลังบอก ไม่รอจนหมดเวลาพัก
    b.covers.ring();
    b.round(&world);
    assert!(b.cover("a").is_some());
}

/// เปลี่ยนรายการระหว่างที่กำลังถ่ายอยู่ แล้วคืนรายการฉากที่ถ่าย
fn while_shooting(b: &Bench, act: impl FnOnce(&Bench)) -> Vec<String> {
    let (started, wait) = channel();
    let (open, gate) = channel();
    let world = Fake::will(vec![Take::Gate(started, gate)]);
    std::thread::scope(|s| {
        s.spawn(|| b.round(&world));
        wait.recv().unwrap();
        act(b);
        open.send(()).unwrap();
    });
    world.shot()
}

#[test]
fn a_scene_removed_while_shooting_gets_nothing() {
    let b = bench(&["a"], LONG);
    let shot = while_shooting(&b, |b| {
        b.scenes.edit(|all| Ok(remove(all, &["a".into()]))).unwrap();
    });
    assert_eq!(shot, ["a"]);
    assert_eq!(b.scenes.read(<[Scene]>::len).unwrap(), 0);
}

#[test]
fn a_range_changed_while_shooting_is_shot_again() {
    let b = bench(&["a"], LONG);
    let shot = while_shooting(&b, |b| {
        b.change(
            "a",
            serde_json::json!({ "from": 11.0, "frames": [264, 287] }),
        );
    });
    assert_eq!(shot, ["a", "a"]);
    assert_eq!(b.cover("a").unwrap().at, 11.0);
}

#[test]
fn the_picture_the_user_picked_while_shooting_wins() {
    let b = bench(&["a"], LONG);
    while_shooting(&b, |b| {
        let picked = Some(cover(10.2, false));
        b.scenes
            .edit(|all| {
                edit_find(all, "a").cover = picked;
                Ok(())
            })
            .unwrap();
    });
    assert_eq!(b.cover("a"), Some(cover(10.2, false)));
}

#[test]
fn the_old_picture_stays_until_the_new_one_is_ready() {
    let b = bench(&["a"], LONG);
    b.round(&Fake::default());
    let first = b.cover("a").unwrap();
    b.change(
        "a",
        serde_json::json!({ "from": 11.0, "frames": [264, 287] }),
    );
    let waiting = b.cover("a").unwrap();
    assert_eq!(
        (waiting.path.as_str(), waiting.stale),
        (first.path.as_str(), true)
    );
    assert!(b.covers.has(&waiting));
    b.round(&Fake::default());
    let second = b.cover("a").unwrap();
    assert_eq!((second.at, second.stale), (11.0, false));
}

#[test]
fn nothing_is_written_while_the_folder_is_being_moved() {
    let b = bench(&["a"], LONG);
    let world = Fake::default();
    world.paused.store(true, Ordering::SeqCst);
    b.round(&world);
    assert!(world.shot().is_empty());
    assert!(!b.covers.dir().exists());
}

#[test]
fn the_length_of_a_file_outside_the_shelf_comes_with_the_cover() {
    let b = bench(&["a", "b"], LONG);
    b.scenes
        .edit(|all| {
            edit_find(all, "a").file.duration = 0.0;
            Ok(())
        })
        .unwrap();
    b.round(&Fake::default());
    let lengths = |all: &[Scene]| all.iter().map(|s| s.file.duration).collect::<Vec<_>>();
    assert_eq!(b.scenes.read(lengths).unwrap(), [77.0, 100.0]);
}

#[test]
fn pictures_nobody_uses_go_at_the_next_start_and_not_before() {
    let mut b = bench(&["a", "b"], LONG);
    b.round(&Fake::default());
    std::fs::write(b.covers.dir().join("z-1.part"), "ครึ่งรูป").unwrap();
    std::fs::write(b.covers.dir().join("ของผู้ใช้.txt"), "อย่าลบ").unwrap();
    let gone = b
        .scenes
        .edit(|all| Ok(remove(all, &["a".into()])))
        .unwrap()
        .made;
    // เลิกทำได้จนกว่าจะปิดโปรแกรม
    b.covers.tidy(&b.scenes);
    assert!(b.covers.has(gone[0].cover.as_ref().unwrap()));
    b.reopen();
    assert_eq!(b.pictures(), ["b-10000.jpg", "ของผู้ใช้.txt"]);
}

#[test]
fn a_list_from_the_backup_deletes_no_pictures() {
    let mut b = bench(&["a"], LONG);
    b.round(&Fake::default());
    std::fs::write(b.dir.path().join("scenes.json"), "เสีย").unwrap();
    // ไฟล์สำรองเก่ากว่าหนึ่งรุ่น ยังไม่รู้จักรูปนี้
    b.reopen();
    assert!(b.cover("a").is_none());
    assert_eq!(b.pictures(), ["a-10000.jpg"]);
}

#[test]
fn a_picture_that_disappeared_is_made_again() {
    let mut b = bench(&["a"], LONG);
    b.round(&Fake::default());
    std::fs::remove_file(b.covers.dir().join("a-10000.jpg")).unwrap();
    b.reopen();
    assert!(b.cover("a").is_none());
    b.round(&Fake::default());
    assert!(b.covers.has(&b.cover("a").unwrap()));
}

#[test]
fn the_worker_wakes_when_a_scene_is_kept_and_ends_with_the_program() {
    let b = bench(&[], LONG);
    let (started, wait) = channel();
    let (open, gate) = channel();
    let world = Fake::will(vec![Take::Gate(started, gate)]);
    let film = b.dir.path().join("a.mkv").to_string_lossy().to_string();
    std::thread::scope(|s| {
        s.spawn(|| b.covers.run(&b.scenes, &world));
        let kept = b.scenes.edit(|all| {
            all.push(scene("a", &film, 1.0, 2.0));
            Ok(())
        });
        kept.unwrap();
        b.covers.ring();
        wait.recv_timeout(Duration::from_secs(60)).unwrap();
        world.closing.store(true, Ordering::SeqCst);
        open.send(()).unwrap();
        // พักอยู่ก็ตื่นมาเห็นว่าปิดแล้ว
        b.covers.ring();
    });
}

/// รูปหน้าปกหายทั้งโฟลเดอร์ เฟรมที่ผู้ใช้เลือกเองถ่ายเฟรมเดิม ไม่ให้โปรแกรมเลือกแทน (BUGS ข้อ 1526)
#[test]
fn a_lost_picture_keeps_the_frame_the_user_picked() {
    use crate::scene::testkit::{cover, scene};
    let dir = crate::app::testkit::TempDir::new("covers-lost");
    let scenes = Scenes::new(dir.path().join("scenes.json"));
    let (mut mine, mut made) = (scene("a", "x", 1.0, 3.0), scene("b", "x", 1.0, 3.0));
    (mine.cover, made.cover) = (Some(cover(2.0, false)), Some(cover(2.0, true)));
    scenes
        .edit(|all| {
            all.extend([mine, made]);
            Ok(())
        })
        .unwrap();
    Covers::new(dir.path().join("covers"), Duration::ZERO).tidy(&scenes);
    let after = scenes.read(<[Scene]>::to_vec).unwrap();
    assert!(after.iter().all(needs));
    assert_eq!(
        after.iter().map(picked).collect::<Vec<_>>(),
        [Some(2.0), None]
    );
}
