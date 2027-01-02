//! เทสของ covers_same.rs ไฟล์ปกเหมือนกันทุกไบต์เก็บใบเดียว (BUGS ข้อ 1008)
use super::super::covers_cands::CoverCand;
use super::*;
use std::sync::atomic::{AtomicUsize, Ordering};

static N: AtomicUsize = AtomicUsize::new(0);
struct Dir(PathBuf);
impl Dir {
    fn new(files: &[(&str, &str)]) -> Self {
        let n = N.fetch_add(1, Ordering::SeqCst);
        let d = std::env::temp_dir().join(format!("ms-same-{}-{n}", std::process::id()));
        fs::create_dir_all(&d).expect("สร้างโฟลเดอร์ทดสอบ");
        for (name, text) in files {
            fs::write(d.join(name), text).expect("เขียนไฟล์");
        }
        Self(d)
    }
    fn at(&self, name: &str) -> String {
        self.0.join(name).to_string_lossy().into_owned()
    }
    fn names(&self) -> Vec<String> {
        let mut v: Vec<String> = fs::read_dir(&self.0)
            .expect("อ่านโฟลเดอร์")
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        v.sort();
        v
    }
}
impl Drop for Dir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
fn cand(path: String) -> CoverCand {
    CoverCand {
        path,
        ..Default::default()
    }
}

#[test]
fn twins_are_removed_and_the_record_points_to_the_one_left() {
    let d = Dir::new(&[
        ("ABC-001.jpg", "ใหญ่"),
        ("ABC-001-dvd.jpg", "ดีวีดี"),
        ("ABC-001-c1.jpg", "ใหญ่"),
        ("ABC-001-c2.jpg", "ดีวีดี"),
        ("ABC-001-c3.jpg", "อื่นๆ"),
    ]);
    let mut rec = CoverRec {
        digital: Some(d.at("ABC-001.jpg")),
        dvd: Some(d.at("ABC-001-dvd.jpg")),
        cands: ["ABC-001-c1.jpg", "ABC-001-c2.jpg", "ABC-001-c3.jpg"]
            .map(|n| cand(d.at(n)))
            .to_vec(),
        ..Default::default()
    };
    let extra = settle(&d.0, "ABC-001", &mut rec, &Outside::of(""));
    assert_eq!(d.names().len(), 5, "ยังไม่ลบจนกว่าทะเบียนลงดิสก์");
    assert_eq!(remove(&extra).0, 2);
    assert_eq!(
        d.names(),
        ["ABC-001-c3.jpg", "ABC-001-dvd.jpg", "ABC-001.jpg"]
    );
    let paths: Vec<_> = rec.cands.iter().map(|c| c.path.clone()).collect();
    assert_eq!(
        paths,
        [
            d.at("ABC-001.jpg"),
            d.at("ABC-001-dvd.jpg"),
            d.at("ABC-001-c3.jpg")
        ]
    );
}

#[test]
fn a_file_the_shelf_uses_is_the_one_that_stays() {
    let d = Dir::new(&[("ABC-001.jpg", "เดียวกัน"), ("ABC-001-c1.jpg", "เดียวกัน")]);
    let mut rec = CoverRec {
        digital: Some(d.at("ABC-001.jpg")),
        ..Default::default()
    };
    let shelf = serde_json::json!({ "source": d.at("abc-001-C1.jpg") }).to_string();
    remove(&settle(&d.0, "ABC-001", &mut rec, &Outside::of(&shelf)));
    assert_eq!(d.names(), ["ABC-001-c1.jpg"]);
    assert_eq!(rec.digital, Some(d.at("ABC-001-c1.jpg")));

    // ชั้นวางใช้ทั้งสองใบ ไม่ลบเลย
    let d = Dir::new(&[("ABC-001.jpg", "เดียวกัน"), ("ABC-001-c1.jpg", "เดียวกัน")]);
    let both = serde_json::json!([d.at("ABC-001.jpg"), d.at("ABC-001-c1.jpg")]).to_string();
    assert!(
        settle(
            &d.0,
            "ABC-001",
            &mut CoverRec::default(),
            &Outside::of(&both)
        )
        .is_empty()
    );
}

#[test]
fn other_titles_and_unknown_files_are_never_touched() {
    let d = Dir::new(&[
        ("ABC-001.jpg", "เดียวกัน"),
        ("ABC-0012.jpg", "เดียวกัน"),
        ("ABC-001-cx.jpg", "เดียวกัน"),
        ("ABC-001.new.jpg", "เดียวกัน"),
        ("ABC-001.json", "เดียวกัน"),
    ]);
    assert!(settle(&d.0, "ABC-001", &mut CoverRec::default(), &Outside::of("")).is_empty());
    assert_eq!(d.names().len(), 5);
}

#[test]
fn same_size_but_different_bytes_are_both_kept() {
    let d = Dir::new(&[("ABC-001.jpg", "aaaa"), ("ABC-001-c1.jpg", "aaab")]);
    assert!(settle(&d.0, "ABC-001", &mut CoverRec::default(), &Outside::of("")).is_empty());
}

/// ไฟล์ตัวเลือกชื่อตามเนื้อรูปกับแบบเก่าตามลำดับ นับเป็นของเรื่องนี้ทั้งคู่ (BUGS ข้อ 1526)
#[test]
fn both_ways_of_naming_a_cover_are_known() {
    let of = |tail: &str| rank(&format!("ABC-001{tail}"), "ABC-001");
    assert_eq!(
        (of("-c12.jpg"), of("-c-0123456789ab.webp")),
        (Some(2), Some(2))
    );
    for other in [
        "-c-0123.jpg",
        "-c-0123456789xy.jpg",
        "-c.jpg",
        "-c.99-1.new",
        "-cx.jpg",
    ] {
        assert_eq!(of(other), None, "{other}");
    }
}

/// หาไฟล์ของเรื่องจากชื่อที่เรียงไว้ ได้เท่ากับไล่ทั้งโฟลเดอร์ (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 112)
#[test]
fn files_of_a_title_are_found_without_walking_the_folder() {
    let d = Dir::new(&[
        ("ABC-001.jpg", "a"),
        ("abc-001-dvd.JPG", "b"),
        ("ABC-001-c2.png", "c"),
        ("ABC-0010.jpg", "d"),
        ("ABB-001.jpg", "e"),
        ("covers.json", "f"),
    ]);
    let names = by_name(&d.0);
    for key in ["ABC-001", "abc-001", "ABC-0010", "ABD-001"] {
        let mut want: Vec<_> = d
            .names()
            .iter()
            .filter_map(|n| rank(n, key).map(|r| (r, d.0.join(n))))
            .collect();
        let mut got = files_of(&names, key);
        want.sort();
        got.sort();
        assert_eq!(got, want, "{key}");
    }
    assert_eq!(files_of(&names, "ABC-001").len(), 3);
}
