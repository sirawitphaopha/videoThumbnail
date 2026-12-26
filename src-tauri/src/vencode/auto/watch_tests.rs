//! เทสตัวเฝ้าโฟลเดอร์ (BUGS ข้อ 1171) ดิสก์กับคิวเป็นของปลอม เวลาเป็นของสมมติ
use std::path::PathBuf;
use std::sync::Mutex;

use super::super::ripe::QUIET;
use super::*;

#[derive(Default)]
struct Fake {
    files: Mutex<Vec<(String, Shape)>>,
    ours: Vec<String>,
    queued: Mutex<Vec<String>>,
    refuse: Mutex<bool>,
    gone: Mutex<bool>,
    told: Mutex<Vec<HashMap<String, String>>>,
    ids: Mutex<HashMap<String, String>>,
    asked: Mutex<u32>,
    renamed: Mutex<Vec<(String, String)>>,
}

/// ตัวเฝ้าอยู่เธรดเดียวในเทส ล็อกไม่เคยเป็นพิษ
impl World for Arc<Fake> {
    fn list(&self, _: &str, _: bool) -> Result<Vec<(String, Shape)>, String> {
        if *self.gone.lock().unwrap() {
            return Err("ไม่เจอโฟลเดอร์".into());
        }
        Ok(self.files.lock().unwrap().clone())
    }
    fn free(&self, _: &str) -> bool {
        true
    }
    fn ours(&self, file: &str, _: u64) -> Result<bool, String> {
        Ok(self.ours.iter().any(|f| f == file))
    }
    fn id(&self, file: &str) -> Option<String> {
        *self.asked.lock().unwrap() += 1;
        self.ids.lock().unwrap().get(file).cloned()
    }
    fn renamed(&self, from: &str, to: &str) {
        let pair = (from.to_string(), to.to_string());
        self.renamed.lock().unwrap().push(pair);
    }
    fn queue(&self, _: &Folder, files: &[String]) -> Result<u32, String> {
        if *self.refuse.lock().unwrap() {
            return Err("คิวเสีย".into());
        }
        self.queued.lock().unwrap().extend_from_slice(files);
        Ok(files.len() as u32)
    }
    fn closing(&self) -> bool {
        false
    }
    fn changed(&self, trouble: &HashMap<String, String>) {
        self.told.lock().unwrap().push(trouble.clone());
    }
}

struct Room {
    dir: PathBuf,
    keep: Keep,
    world: Arc<Fake>,
    rounds: Rounds,
    start: Instant,
}
impl Drop for Room {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

fn room(world: Fake, on: bool) -> Room {
    let dir =
        std::env::temp_dir().join(format!("mk-auto-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).unwrap();
    let keep = Keep::open(&dir);
    keep.edit(|s| {
        s.folders.push(Folder {
            id: "a".into(),
            dir: r"D:\เข้า".into(),
            on,
            ..Folder::default()
        });
        Ok(())
    })
    .unwrap();
    Room {
        dir,
        keep,
        world: Arc::new(world),
        rounds: Rounds::default(),
        start: Instant::now(),
    }
}

impl Room {
    fn at(&mut self, secs: u64) -> Duration {
        let now = self.start + Duration::from_secs(secs);
        self.rounds.once(&self.keep, &self.world, now)
    }
    fn queued(&self) -> Vec<String> {
        self.world.queued.lock().unwrap().clone()
    }
}

fn film(name: &str) -> (String, Shape) {
    (name.into(), Shape { size: 9, time: 1 })
}

fn with(files: &[&str]) -> Fake {
    Fake {
        files: Mutex::new(files.iter().map(|f| film(f)).collect()),
        ..Fake::default()
    }
}

#[test]
fn a_quiet_file_is_queued_once_even_after_reopening() {
    let mut r = room(with(&["a.mkv"]), true);
    assert_eq!(r.at(0), SOON);
    assert!(r.queued().is_empty());
    assert_eq!(r.at(QUIET.as_secs()), LATER);
    assert_eq!(r.queued(), ["a.mkv"]);
    assert_eq!(r.keep.read(|s| s.folders[0].added), Ok(1));
    // ปิดเปิดโปรแกรม
    r.keep = Keep::open(&r.dir);
    r.rounds = Rounds::default();
    r.at(20);
    r.at(40);
    assert_eq!(r.queued(), ["a.mkv"]);
}

#[test]
fn files_we_made_never_loop_back() {
    let fake = Fake {
        ours: vec!["ใหม่.mkv".into()],
        ..with(&["ใหม่.mkv"])
    };
    let mut r = room(fake, true);
    r.at(0);
    assert_eq!(r.at(10), LATER);
    assert!(r.queued().is_empty());
}

#[test]
fn a_folder_that_is_off_is_never_read() {
    let mut r = room(with(&["a.mkv"]), false);
    *r.world.gone.lock().unwrap() = true;
    assert_eq!(r.at(0), LATER);
    assert!(r.world.told.lock().unwrap().is_empty());
}

#[test]
fn trouble_is_told_once_and_cleared_when_it_is_gone() {
    let mut r = room(with(&["a.mkv"]), true);
    *r.world.gone.lock().unwrap() = true;
    r.at(0);
    r.at(15);
    assert_eq!(r.world.told.lock().unwrap().len(), 1);
    *r.world.gone.lock().unwrap() = false;
    r.at(30);
    let told = r.world.told.lock().unwrap().clone();
    assert_eq!(told.len(), 2);
    assert!(told[1].is_empty());
}

#[test]
fn a_file_the_queue_refused_is_tried_again() {
    let mut r = room(with(&["a.mkv"]), true);
    *r.world.refuse.lock().unwrap() = true;
    r.at(0);
    r.at(10);
    assert!(r.queued().is_empty());
    *r.world.refuse.lock().unwrap() = false;
    r.at(12);
    r.at(22);
    assert_eq!(r.queued(), ["a.mkv"]);
}

/// เปลี่ยนชื่อใน Explorer ไม่ใช่หนังใหม่ และคิวที่รอเรื่องนั้นอยู่ต้องรู้ชื่อใหม่ (BUGS ข้อ 1235)
#[test]
fn a_file_renamed_outside_is_not_queued_again() {
    let (old, new) = (r"D:\เข้า\เก่า.mkv", r"D:\เข้า\ใหม่.mkv");
    let mut r = room(with(&[old]), true);
    let id = |file: &str| HashMap::from([(file.to_string(), "7-7".to_string())]);
    *r.world.ids.lock().unwrap() = id(old);
    r.at(0);
    r.at(10);
    r.at(12);
    assert_eq!(r.queued(), [old]);
    *r.world.files.lock().unwrap() = vec![film(new)];
    *r.world.ids.lock().unwrap() = id(new);
    r.at(20);
    r.at(30);
    assert_eq!(r.queued(), [old]);
    let renamed = r.world.renamed.lock().unwrap().clone();
    assert_eq!(renamed, [(old.to_lowercase(), new.to_string())]);
}

/// ไดรฟ์เครือข่ายบางตัวไม่มีเลขประจำไฟล์ ถามครั้งเดียวพอ
#[test]
fn a_file_without_an_id_is_asked_once() {
    let mut r = room(with(&["a.mkv"]), true);
    for secs in [0, 10, 12, 30, 45, 60] {
        r.at(secs);
    }
    // ครั้งแรกตอนจะใส่คิว ครั้งที่สองตอนจำ
    assert_eq!(*r.world.asked.lock().unwrap(), 2);
}
