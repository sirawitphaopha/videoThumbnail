//! เทสไฟล์ที่เห็นแล้วเปลี่ยนชื่อหรือถูกแก้ (BUGS ข้อ 1235)
use super::*;
use crate::app::testkit::TempDir;

const OLD: Shape = Shape { size: 9, time: 1 };
const NEW: Shape = Shape { size: 12, time: 5 };

fn pair(from: &str, to: &str) -> Pair {
    (from.into(), to.into())
}

fn seen(files: &[&str]) -> (TempDir, Keep) {
    let dir = TempDir::new("follow");
    let keep = Keep::open(dir.path());
    keep.edit(|s| {
        s.seen = files.iter().map(|f| mark(f, OLD)).collect();
        Ok(())
    })
    .unwrap();
    (dir, keep)
}

fn knows(keep: &Keep, file: &str) -> bool {
    keep.read(|s| s.seen.contains(&mark(file, NEW))).unwrap()
}

/// ใส่โปสเตอร์ให้หนังเก่า ขนาดกับเวลาเปลี่ยน ไม่ใช่หนังใหม่
#[test]
fn a_seen_film_edited_by_the_program_stays_seen() {
    let (_dir, keep) = seen(&[r"D:\หนัง\A.mkv"]);
    let same = pair(r"d:\หนัง\a.mkv", r"D:\หนัง\A.mkv");
    keep.follow(&[same], &|_| Some(NEW)).unwrap();
    assert!(knows(&keep, r"D:\หนัง\A.mkv"));
}

#[test]
fn a_film_not_seen_yet_is_not_marked() {
    let (_dir, keep) = seen(&[r"D:\หนัง\A.mkv"]);
    let other = pair(r"D:\หนัง\B.mp4", r"D:\หนัง\B.mkv");
    keep.follow(&[other], &|_| Some(NEW)).unwrap();
    assert!(!knows(&keep, r"D:\หนัง\B.mkv"));
}

/// เปลี่ยนชื่อสองต่อ ชื่อกลางทางไม่มีไฟล์แล้ว
#[test]
fn a_film_renamed_through_a_passing_name_stays_seen() {
    let (_dir, keep) = seen(&["a.mkv"]);
    let pairs = [pair("a.mkv", "tmp.mkv"), pair("tmp.mkv", "b.mkv")];
    keep.follow(&pairs, &|f| (f == "b.mkv").then_some(NEW))
        .unwrap();
    assert!(knows(&keep, "b.mkv"));
    assert_eq!(keep.read(|s| s.seen.len()), Ok(2));
}

#[test]
fn only_the_same_file_in_the_same_folder_has_an_old_name() {
    let mut saved = Saved::default();
    let was = mark(r"D:\เข้า\เก่า.mkv", OLD);
    saved.ids.insert(was, "7-7".into());
    let old = |dir: &str, shape, id| {
        let name = saved.old_name(dir, r"D:\เข้า\ใหม่.mkv", shape, id);
        name.map(str::to_string)
    };
    assert_eq!(old(r"D:\เข้า", OLD, "7-7").unwrap(), r"d:\เข้า\เก่า.mkv");
    assert_eq!(old(r"D:\เข้า", NEW, "7-7"), None);
    assert_eq!(old(r"D:\เข้า", OLD, "8-8"), None);
    assert_eq!(old(r"D:\อื่น", OLD, "7-7"), None);
}

/// เลิกเฝ้าแล้วไม่ต้องจำไฟล์ของโฟลเดอร์นั้น ไฟล์ของโฟลเดอร์ที่ยังเฝ้าอยู่จำต่อแม้ไม่เห็นตัว (AUDIT encode ข้อ 88)
#[test]
fn only_watched_folders_are_remembered() {
    let place = |dir: &str| super::super::keep::Folder {
        dir: dir.into(),
        ..Default::default()
    };
    let (kept, gone) = (mark(r"D:\เข้า\ย่อย\ก.mkv", OLD), mark(r"D:\เข้า 2\ข.mkv", OLD));
    let mut saved = Saved {
        folders: vec![place(r"d:\เข้า")],
        ..Saved::default()
    };
    saved.saw(&[kept.clone(), gone.clone()]);
    for m in [&kept, &gone] {
        saved.ids.insert(m.clone(), "7-7".into());
    }
    saved.forget_left();
    assert_eq!(saved.seen, HashSet::from([kept.clone()]));
    assert_eq!(saved.ids.keys().collect::<Vec<_>>(), [&kept]);
    // ไฟล์ใหม่ทับชื่อเดิม จำแค่ตัวล่าสุด
    let new = mark(r"D:\เข้า\ย่อย\ก.mkv", NEW);
    saved.saw(std::slice::from_ref(&new));
    assert_eq!(saved.seen, HashSet::from([new]));
    assert!(saved.ids.is_empty());
}
