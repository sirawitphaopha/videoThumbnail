//! เทสไฟล์ encode-auto.json (BUGS ข้อ 1171)
use super::*;
use crate::app::testkit::TempDir;

fn room() -> TempDir {
    TempDir::new("auto-keep")
}

#[test]
fn what_is_saved_comes_back() {
    let room = room();
    let keep = Keep::open(room.path());
    keep.edit(|s| {
        s.seen.insert("a|1|1".into());
        s.folders.push(Folder::default());
        Ok(())
    })
    .unwrap();
    let again = Keep::open(room.path());
    assert_eq!(again.read(|s| (s.seen.len(), s.folders.len())), Ok((1, 1)));
}

/// ไฟล์เสียแล้วเฝ้าต่อเหมือนไม่เคยตั้ง จะใส่หนังเดิมทั้งโฟลเดอร์เข้าคิวใหม่
#[test]
fn a_broken_file_is_told_and_never_overwritten() {
    let room = room();
    let file = room.path().join("encode-auto.json");
    std::fs::write(&file, "{พัง").unwrap();
    let keep = Keep::open(room.path());
    assert!(keep.read(|_| ()).is_err());
    assert!(keep.edit(|_| Ok(())).is_err());
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "{พัง");
}

#[test]
fn a_refused_change_leaves_everything_as_it_was() {
    let room = room();
    let keep = Keep::open(room.path());
    let made = keep.edit(|s| {
        s.folders.push(Folder::default());
        Err::<(), _>("ไม่ได้".to_string())
    });
    assert_eq!(made, Err("ไม่ได้".into()));
    assert_eq!(keep.read(|s| s.folders.len()), Ok(0));
}
