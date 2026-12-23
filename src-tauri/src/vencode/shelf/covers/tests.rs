use super::super::testkit::{encoded, movie, text};
use super::*;

#[test]
fn wanted_lists_encoded_files_first() {
    let mut film = movie("m1", "D:\\ก.mkv");
    film.has_cover = true;
    (film.size, film.mtime) = (7, 8);
    let mut away = film.clone();
    away.missing = true;
    let mut bare = film.clone();
    bare.has_cover = false;
    let e = encoded("e1", "D:\\ก.mkv", "E:\\ก.mkv");
    let mut no_cover = e.clone();
    no_cover.spec.cover = false;
    let list = wanted(&[film, away, bare], &[e, no_cover]);
    let said: Vec<_> = list
        .iter()
        .map(|w| (w.id.as_str(), text(&w.path), w.size, w.mtime))
        .collect();
    assert_eq!(
        said,
        [
            ("encode:e1", "E:\\ก.mkv".into(), 0, 0),
            ("m1", "D:\\ก.mkv".into(), 7, 8),
        ]
    );
}

/// ต้นฉบับที่ลากมาจาก Explorer ไม่ได้อยู่ในคลัง แปลงกี่ครั้งก็ดึงปกครั้งเดียว · ทิ้งต้นฉบับแล้วไม่ไปหาอีก
#[test]
fn a_source_outside_the_library_is_wanted_once() {
    let film = movie("m1", "D:\\ในคลัง.mkv");
    let mut all = vec![
        encoded("e1", "D:\\นอกคลัง.mkv", "E:\\1.mkv"),
        encoded("e2", "d:/นอกคลัง.MKV", "E:\\2.mkv"),
        encoded("e3", "D:\\ในคลัง.mkv", "E:\\3.mkv"),
        encoded("e4", "D:\\ทิ้งแล้ว.mkv", "E:\\4.mkv"),
    ];
    for e in &mut all {
        e.spec.cover = false;
        e.src_size = 9;
    }
    all[3].trashed = true;
    let list = wanted(&[film], &all);
    let said: Vec<_> = list.iter().map(|w| (text(&w.path), w.size)).collect();
    assert_eq!(said, [("D:\\นอกคลัง.mkv".into(), 9)]);
}

/// ไดรฟ์ที่ย้ายที่เก็บไปไม่ได้ต่ออยู่ ไม่ใช่ว่ายังไม่เคยเก็บ
#[test]
fn an_unplugged_store_is_not_empty() {
    let b = testkit::bench("covers-unplugged");
    std::fs::write(b.covers.dir(), "ทางเชื่อมที่ปลายทางหาย").unwrap();
    assert!(b.covers.kept().unwrap_err().contains("ไม่ได้ต่ออยู่"));
    assert!(b.covers.stock(vec![]).is_err() && b.covers.round(&b.world).is_err());
}
