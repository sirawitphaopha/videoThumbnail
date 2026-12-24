use super::*;
use crate::app::testkit::TempDir;

fn who(version: &str) -> Identity {
    Identity {
        codec: "x265",
        name: "x265".into(),
        version: version.into(),
        modded: false,
        adds: vec![],
        switches: vec![],
    }
}

fn file(dir: &TempDir, name: &str, text: &str) -> String {
    let path = dir.path().join(name);
    std::fs::write(&path, text).unwrap();
    path.to_string_lossy().to_string()
}

/// ลองที่อยู่เดิมซ้ำคือแก้แถวเดิม · Windows ไม่แยกตัวใหญ่ตัวเล็ก
#[test]
fn trying_the_same_file_again_keeps_its_row() {
    let dir = TempDir::new("venc-list");
    let path = file(&dir, "x265.exe", "รุ่นเก่า");
    let mut set = EncodeSet::default();
    let first = put(&mut set, &path, who("4.0"), 1000).unwrap();
    std::fs::write(&path, "รุ่นใหม่กว่า").unwrap();
    let again = put(
        &mut set,
        &path.to_uppercase().replace('\\', "/"),
        who("4.1"),
        2000,
    )
    .unwrap();
    assert_eq!((first.id, set.exes.len()), (again.id, 1));
    assert_eq!(
        (again.version.as_str(), again.tried.as_str()),
        ("4.1", "2000")
    );
    assert_ne!(first.bytes, again.bytes);
}

/// ย้ายไฟล์ไปที่ใหม่แล้วเพิ่ม เรื่องในคิวที่เลือกไว้ใช้ต่อได้ · ไฟล์เก่ายังอยู่คือคนละตัว
#[test]
fn a_moved_file_keeps_its_number() {
    let dir = TempDir::new("venc-list");
    let (old, new) = (
        file(&dir, "a.exe", "ตัวเดียวกัน"),
        file(&dir, "b.exe", "ตัวเดียวกัน"),
    );
    let mut set = EncodeSet::default();
    let first = put(&mut set, &old, who("4.0"), 1000).unwrap();
    let both = put(&mut set, &new, who("4.0"), 2000).unwrap();
    assert_ne!(first.id, both.id, "ไฟล์เก่ายังอยู่ ต้องเป็นสองแถว");
    remove(&mut set, &both.id);
    std::fs::remove_file(&old).unwrap();
    let moved = put(&mut set, &new, who("4.0"), 3000).unwrap();
    assert_eq!((moved.id, moved.path), (first.id.clone(), new.clone()));
    let other = file(&dir, "c.exe", "ตัวเดียวกัน");
    std::fs::remove_file(&new).unwrap();
    let newer = put(&mut set, &other, who("4.2"), 4000).unwrap();
    assert_ne!(newer.id, first.id, "คนละรุ่นไม่ใช่การย้ายไฟล์");
}

/// 🔴 เลขเก่าใช้ซ้ำแล้ว เรื่องในคิวที่เลือกตัวเก่าจะกลายเป็นอีกตัวโดยไม่มีอะไรบอก
#[test]
fn a_removed_number_never_comes_back() {
    let dir = TempDir::new("venc-list");
    let path = file(&dir, "x265.exe", "ก");
    let mut set = EncodeSet::default();
    let first = put(&mut set, &path, who("4.0"), 1000).unwrap();
    set.exe_default.insert("x265".into(), first.id.clone());
    set.exe_default.insert("x264".into(), "x264-1".into());
    remove(&mut set, &first.id);
    assert!(set.exes.is_empty() && Path::new(&path).is_file(), "ไม่ลบไฟล์");
    assert_eq!(set.exe_default.keys().collect::<Vec<_>>(), ["x264"]);
    let again = put(&mut set, &path, who("4.0"), 2000).unwrap();
    assert_ne!(again.id, first.id);
}

#[test]
fn a_file_gone_while_trying_is_not_listed() {
    let mut set = EncodeSet::default();
    assert!(put(&mut set, "D:/ไม่มี/x265.exe", who("4.0"), 1).is_err());
    assert!(set.exes.is_empty());
}
