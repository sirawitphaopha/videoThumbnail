//! เทสการบันทึกโฟลเดอร์ที่เฝ้ากับการหาชุดจากบรรทัดคำสั่ง (BUGS ข้อ 1171)
use std::collections::HashMap;
use std::path::PathBuf;

use super::super::ripe::Shape;
use super::*;
use crate::vencode::spec::EncodeSpec;

struct Disk(Vec<(String, Shape)>);
impl World for Disk {
    fn list(&self, dir: &str, _: bool) -> Result<Vec<(String, Shape)>, String> {
        if dir.contains("ไม่มี") {
            return Err("ไม่เจอโฟลเดอร์".into());
        }
        Ok(self.0.clone())
    }
    fn free(&self, _: &str) -> bool {
        true
    }
    fn ours(&self, _: &str, _: u64) -> Result<bool, String> {
        Ok(false)
    }
    fn id(&self, _: &str) -> Option<String> {
        None
    }
    fn renamed(&self, _: &str, _: &str) {}
    fn queue(&self, _: &Folder, _: &[String]) -> Result<u32, String> {
        Ok(0)
    }
    fn closing(&self) -> bool {
        false
    }
    fn changed(&self, _: &HashMap<String, String>) {}
}

struct Room(PathBuf);
impl Drop for Room {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}
fn room() -> (Room, Keep, Disk) {
    let dir = std::env::temp_dir().join(format!("mk-autocmd-{}", unique()));
    std::fs::create_dir_all(&dir).unwrap();
    let keep = Keep::open(&dir);
    let shape = Shape { size: 5, time: 1 };
    (
        Room(dir),
        keep,
        Disk(vec![(r"D:\เข้า\เก่า.mkv".into(), shape)]),
    )
}

fn folder(dir: &str) -> Folder {
    Folder {
        dir: dir.into(),
        on: true,
        ..Folder::default()
    }
}

/// เปิดเฝ้าโฟลเดอร์ที่มีหนังอยู่เต็ม ต้องไม่ใส่ทั้งหมดเข้าคิว เว้นแต่ผู้ใช้เลือก
#[test]
fn films_already_there_are_left_alone_unless_asked() {
    let (_room, keep, disk) = room();
    save_folder(&keep, &disk, folder(r"D:\เข้า"), false).unwrap();
    assert_eq!(keep.read(|s| s.seen.len()), Ok(1));
    let (_room, keep, disk) = self::room();
    save_folder(&keep, &disk, folder(r"D:\เข้า"), true).unwrap();
    assert_eq!(keep.read(|s| s.seen.len()), Ok(0));
}

/// ปิดเฝ้าไว้แล้วมีไฟล์มา เปิดใหม่ไม่เอาไฟล์ช่วงที่ปิด · เปลี่ยนแค่ชุดไม่นับใหม่
#[test]
fn turning_on_again_starts_from_now() {
    let (_room, keep, disk) = room();
    let mut off = folder(r"D:\เข้า");
    off.on = false;
    save_folder(&keep, &disk, off, false).unwrap();
    assert_eq!(keep.read(|s| s.seen.len()), Ok(0));
    let mut kept = keep.read(|s| s.folders[0].clone()).unwrap();
    kept.preset = "x".into();
    kept.on = true;
    save_folder(&keep, &disk, kept.clone(), false).unwrap();
    assert_eq!(keep.read(|s| (s.seen.len(), s.folders.len())), Ok((1, 1)));
    keep.edit(|s| {
        s.seen.clear();
        Ok(())
    })
    .unwrap();
    kept.start = true;
    save_folder(&keep, &disk, kept, false).unwrap();
    assert_eq!(keep.read(|s| s.seen.len()), Ok(0));
}

#[test]
fn folders_that_cannot_be_watched_are_refused() {
    let (_room, keep, disk) = room();
    assert!(save_folder(&keep, &disk, folder(""), false).is_err());
    assert!(save_folder(&keep, &disk, folder("เข้า"), false).is_err());
    assert!(save_folder(&keep, &disk, folder(r"D:\ไม่มี"), false).is_err());
    save_folder(&keep, &disk, folder(r"D:\เข้า"), false).unwrap();
    let why = save_folder(&keep, &disk, folder(r"d:\เข้า"), false).unwrap_err();
    assert!(why.contains("เฝ้าอยู่แล้ว"), "{why}");
}

#[test]
fn a_preset_is_found_by_name_or_id_and_mine_comes_first() {
    let mine = || {
        vec![mine::MyPreset {
            id: "mine-1".into(),
            name: "ดูที่ TV".into(),
            spec: EncodeSpec::default(),
        }]
    };
    let id = |want: &str| recipe_of(want, mine()).map(|r| r.preset);
    assert_eq!(id("ดูที่ tv"), Ok("mine-1".into()));
    assert_eq!(id("MINE-1"), Ok("mine-1".into()));
    assert_eq!(id(""), Ok(presets::FIRST.into()));
    assert_eq!(id(presets::FIRST), Ok(presets::FIRST.into()));
    assert!(id("ไม่มีชุดนี้").unwrap_err().contains("ไม่มีชุดนี้"));
}
