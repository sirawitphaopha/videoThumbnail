use super::*;
use crate::vencode::spec::{EncodeResult, MadeFile};

fn done(size: u64, src_size: u64) -> EncodeItem {
    EncodeItem {
        title: "ดาวเหนือ".into(),
        result: Some(EncodeResult {
            size,
            src_size,
            ..EncodeResult::default()
        }),
        ..EncodeItem::default()
    }
}

/// ชื่อเรื่อง เล็กลงกี่เปอร์เซ็นต์ เหลือเท่าไหร่ เหลืออีกกี่เรื่อง
#[test]
fn the_notice_tells_how_much_smaller() {
    const GB: u64 = 1 << 30;
    let body = |size, src, left| words(&done(size, src), left).unwrap().1;
    assert_eq!(words(&done(GB, 4 * GB), 0).unwrap().0, "แปลงเสร็จ ดาวเหนือ");
    assert_eq!(
        body(GB, 4 * GB, 0),
        "เล็กลง 75% เหลือ 1.0 GB\nครบทุกเรื่องในคิวแล้ว"
    );
    assert_eq!(
        body(3 * GB, 2 * GB, 2),
        "ใหญ่ขึ้น 50% เป็น 3.0 GB\nเหลืออีก 2 เรื่อง"
    );
    assert_eq!(body(GB, GB, 1), "ขนาดเท่าเดิม 1.0 GB\nเหลืออีก 1 เรื่อง");
    assert_eq!(body(GB, 0, 1), "ไฟล์ใหม่ 1.0 GB\nเหลืออีก 1 เรื่อง");
}

/// แบ่งเป็นหลายไฟล์ คิดจากทุกไฟล์รวมกัน ไม่ใช่ไฟล์แรก
#[test]
fn every_piece_counts_in_the_notice() {
    let mut item = done(1 << 30, 4 << 30);
    let rest = MadeFile {
        path: "2".into(),
        size: 1 << 30,
    };
    item.result.as_mut().unwrap().rest = vec![rest];
    assert_eq!(
        words(&item, 0).unwrap().1,
        "เล็กลง 50% เหลือ 2.0 GB\nครบทุกเรื่องในคิวแล้ว"
    );
}

/// ต้นฉบับมีจุดเสีย แจ้งเตือนต้องบอก ไม่ใช่เสร็จเฉย ๆ
#[test]
fn a_damaged_source_is_told() {
    let mut item = done(1 << 30, 4 << 30);
    item.result.as_mut().unwrap().damaged = true;
    assert_eq!(
        words(&item, 0).unwrap().1,
        "เล็กลง 75% เหลือ 1.0 GB\nต้นฉบับมีจุดเสีย ภาพหรือเสียงอาจเสียบางช่วง\nครบทุกเรื่องในคิวแล้ว"
    );
}

/// แจ้งเตือนขึ้นทับทุกโปรแกรมและค้างในประวัติของ Windows
#[test]
fn an_adult_title_never_leaves_the_program() {
    let mut item = done(1 << 30, 4 << 30);
    item.adult = true;
    let (title, body) = words(&item, 0).unwrap();
    assert_eq!(title, "แปลงเสร็จ หนึ่งเรื่อง");
    assert!(!format!("{title}{body}").contains("ดาวเหนือ"));
}

/// ตัดมาช่วงเดียว ไม่บอกว่าเล็กลงจากทั้งเรื่อง
#[test]
fn a_cut_is_not_compared_with_the_whole_film() {
    let mut item = done(1 << 20, 4 << 30);
    item.job.cut = Some([0.0, 5.0]);
    assert_eq!(words(&item, 1).unwrap().1, "ไฟล์ใหม่ 1 MB\nเหลืออีก 1 เรื่อง");
    item.result = None;
    assert_eq!(words(&item, 1), None);
}
