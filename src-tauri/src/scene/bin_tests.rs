use std::cell::RefCell;
use std::path::PathBuf;

use super::*;
use crate::app::testkit::TempDir;
use crate::scene::testkit::{cut_file, scene};

fn file(path: &Path, body: &str) -> SceneFile {
    std::fs::write(path, body).unwrap();
    cut_file(&path.to_string_lossy(), body.len() as u64)
}

/// ถังขยะจำลอง จดว่าส่งอะไรแล้วลบจริง
fn send(sent: &RefCell<Vec<PathBuf>>) -> impl Fn(&Path) -> Result<(), String> + '_ {
    move |path| {
        sent.borrow_mut().push(path.into());
        std::fs::remove_file(path).map_err(|e| e.to_string())
    }
}

#[test]
fn sends_the_cut_files_and_forgets_those_already_gone() {
    let room = TempDir::new("scene-bin");
    let at = |name: &str| room.path().join(name);
    std::fs::write(at("หนัง.mkv"), "หนังทั้งเรื่อง").unwrap();
    let mut one = scene("a", &at("หนัง.mkv").to_string_lossy(), 1.0, 2.0);
    one.files = vec![file(&at("1.mkv"), "หนึ่ง"), file(&at("2.mkv"), "สอง")];
    std::fs::remove_file(at("2.mkv")).unwrap();
    let sent = RefCell::default();
    let (gone, done) = toss(&[one], &send(&sent));
    assert_eq!(done, Ok(()));
    assert_eq!(*sent.borrow(), [at("1.mkv")]);
    assert_eq!(
        (gone.paths.len(), gone.sent),
        (2, 1),
        "ที่หายไปก่อนแล้วไม่นับว่าส่ง"
    );
    assert!(at("หนัง.mkv").exists());
}

/// ไฟล์เดียวไม่ผ่าน ไม่ส่งสักไฟล์
#[test]
fn never_the_film_itself_nor_a_file_that_changed() {
    let room = TempDir::new("scene-bin-no");
    let at = |name: &str| room.path().join(name);
    let film = at("หนัง.mkv");
    let good = file(&at("1.mkv"), "หนึ่ง");
    let as_film = file(&film, "หนังทั้งเรื่อง");
    std::fs::hard_link(&film, at("ชื่ออื่น.mkv")).unwrap();
    let twin = cut_file(&at("ชื่ออื่น.mkv").to_string_lossy(), as_film.bytes);
    let mut changed = file(&at("3.mkv"), "สาม");
    changed.bytes += 1;
    for (bad, why) in [(as_film, "ต้นฉบับ"), (twin, "ต้นฉบับ"), (changed, "ขนาด")]
    {
        let mut one = scene("a", &film.to_string_lossy(), 1.0, 2.0);
        one.files = vec![good.clone(), bad];
        let sent = RefCell::default();
        let (gone, done) = toss(&[one], &send(&sent));
        assert!(done.unwrap_err().contains(why));
        assert!(gone.paths.is_empty() && sent.borrow().is_empty());
    }
    assert!(film.exists() && at("1.mkv").exists());
}

/// ไดรฟ์ที่เก็บคลิปไม่ได้ต่อ ไม่บอกว่าส่งลงถังขยะแล้ว (BUGS ข้อ 1526)
#[test]
fn an_unplugged_drive_is_not_an_empty_folder() {
    let letter = ('D'..='Z')
        .rev()
        .find(|l| !Path::new(&format!("{l}:\\")).exists());
    let Some(letter) = letter else { return };
    let mut one = scene("a", "C:\\หนัง.mkv", 1.0, 2.0);
    one.files = vec![cut_file(&format!("{letter}:\\คลิป\\1.mkv"), 5)];
    let sent = RefCell::default();
    let (gone, done) = toss(&[one], &send(&sent));
    assert!(done.unwrap_err().contains("ไม่ได้ต่ออยู่"));
    assert!(gone.paths.is_empty() && gone.sent == 0);
}
