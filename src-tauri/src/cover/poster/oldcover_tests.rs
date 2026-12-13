//! เทสรายการปกเดิมที่เก็บไว้ (AUDIT-2026-12-12 ข้อ 77 · BUGS ข้อ 482.2)
use super::oldcover::*;

fn e(id: &str, path: &str, sha: &str, at: i64) -> OldCover {
    OldCover { id: id.into(), path: path.into(), name: "cover.jpg".into(), mime: "image/jpeg".into(), file: format!("{id}.jpg"), sha: sha.into(), at, size: 10 }
}

#[test]
fn same_image_of_same_movie_is_not_kept_twice() {
    let mut l = vec![];
    assert!(add_entry(&mut l, e("a", "D:\\M\\x.mkv", "s1", 1), 10).0);
    // ที่อยู่ตัวพิมพ์ต่างกันคือไฟล์เดียวกันบน Windows
    assert!(!add_entry(&mut l, e("b", "d:\\m\\X.MKV", "s1", 2), 10).0);
    // รูปเดียวกันแต่คนละเรื่อง เก็บ
    assert!(add_entry(&mut l, e("c", "D:\\M\\y.mkv", "s1", 3), 10).0);
    assert_eq!(l.len(), 2);
}

#[test]
fn keeps_ten_newest_per_movie_and_returns_the_rest() {
    let mut l = vec![];
    for i in 0..12 { add_entry(&mut l, e(&format!("k{i}"), "x.mkv", &format!("s{i}"), 100 + i), 10); }
    add_entry(&mut l, e("other", "y.mkv", "z", 1), 10);
    let mine: Vec<&str> = l.iter().filter(|x| x.path == "x.mkv").map(|x| x.id.as_str()).collect();
    assert_eq!(mine.len(), 10);
    assert!(!mine.contains(&"k0") && !mine.contains(&"k1"), "เก่าสุดสองรูปต้องออก");
    assert!(l.iter().any(|x| x.id == "other"), "เรื่องอื่นไม่โดนลบ");
    let (_, gone) = add_entry(&mut l, e("k12", "x.mkv", "s12", 200), 10);
    assert_eq!(gone.iter().map(|x| x.id.as_str()).collect::<Vec<_>>(), ["k2"]);
}

#[test]
fn keep_count_comes_from_setting() {
    let mut l = vec![];
    for i in 0..5 { add_entry(&mut l, e(&format!("k{i}"), "x.mkv", &format!("s{i}"), i), 3); }
    assert_eq!(l.iter().map(|x| x.id.as_str()).collect::<Vec<_>>(), ["k2", "k3", "k4"], "ค่าตั้ง 3 รูป เก็บใหม่สุดสามรูป");
}
