//! เทสของ localcovers.rs (BUGS ข้อ 562) · แยกจากไฟล์โค้ดตามกฎวางไฟล์
use super::{collect_images, judge_all};
use crate::media::imghash::Compare;
use std::collections::BTreeMap;

/// ข้อ 562 ลึกหนึ่งชั้น · นามสกุลตัวใหญ่ · โฟลเดอร์แม่กับลูกคู่กันไม่คืนซ้ำ
#[test]
fn collect_images_depth_case_and_dedupe() {
    let d = std::env::temp_dir().join(format!("ms-localcovers-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(d.join("a").join("b")).expect("สร้างโฟลเดอร์ทดสอบ");
    std::fs::write(d.join("top.JPG"), b"x").expect("เขียนไฟล์");
    std::fs::write(d.join("a").join("one.jpg"), b"x").expect("เขียนไฟล์");
    std::fs::write(d.join("a").join("b").join("deep.jpg"), b"x").expect("เขียนไฟล์");
    std::fs::write(d.join("note.txt"), b"x").expect("เขียนไฟล์");
    let root = d.to_string_lossy().to_string();
    let sub = d.join("a").to_string_lossy().to_string();
    let names: Vec<String> = collect_images(&[root, sub, "  ".into()])
        .iter()
        .filter_map(|p| p.file_name().map(|n| n.to_string_lossy().to_string()))
        .collect();
    assert_eq!(
        names.iter().filter(|n| *n == "one.jpg").count(),
        1,
        "แม่กับลูกคู่กันไม่ซ้ำ"
    );
    assert!(names.contains(&"top.JPG".to_string()), "นามสกุลตัวใหญ่");
    assert_eq!(
        names.iter().filter(|n| *n == "deep.jpg").count(),
        1,
        "ได้จากโฟลเดอร์ลูกที่ลึกหนึ่งชั้นครั้งเดียว"
    );
    assert!(!names.contains(&"note.txt".to_string()));
    let only_root: Vec<String> = collect_images(&[d.to_string_lossy().to_string()])
        .iter()
        .filter_map(|p| p.file_name().map(|n| n.to_string_lossy().to_string()))
        .collect();
    assert!(!only_root.contains(&"deep.jpg".to_string()), "ลึกสองชั้นไม่ดึง");
    let _ = std::fs::remove_dir_all(&d);
}

/// โฟลเดอร์มีรูปหลายร้อยเรื่อง ในแรมต้องมีไม่เกินสองรูปพร้อมกัน (ปกที่เลือกกับรูปที่กำลังเทียบ) และปกที่เลือกเปิดครั้งเดียวต่อเรื่อง (BUGS ข้อ 1526)
#[test]
fn comparing_many_films_holds_two_pictures_at_most() {
    use std::cell::{Cell, RefCell};
    struct Pic<'a>(&'a Cell<usize>);
    impl Drop for Pic<'_> {
        fn drop(&mut self) {
            self.0.set(self.0.get() - 1);
        }
    }
    let (held, most, opened) = (Cell::new(0), Cell::new(0), RefCell::new(vec![]));
    let open = |p: &str| {
        opened.borrow_mut().push(p.to_string());
        held.set(held.get() + 1);
        most.set(most.get().max(held.get()));
        Some(Pic(&held))
    };
    let groups: BTreeMap<String, Vec<String>> = (0..50)
        .map(|i| {
            (
                format!("ABC-{i:03}"),
                vec![format!("{i}a.jpg"), format!("{i}b.jpg")],
            )
        })
        .collect();
    let got = judge_all(
        groups,
        &|code| Some(format!("{code}-front.jpg")),
        &open,
        &|_, _| Compare {
            dhash: 0,
            ahash: 0,
            verdict: "same".into(),
        },
    );
    assert_eq!((got.len(), most.get(), held.get()), (50, 2, 0));
    let fronts = opened
        .borrow()
        .iter()
        .filter(|p| p.ends_with("-front.jpg"))
        .count();
    assert_eq!(fronts, 50);
}
