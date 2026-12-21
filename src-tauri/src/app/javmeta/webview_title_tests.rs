use super::{clear, set, take};

/// สองแท็บส่งผลพร้อมกัน แต่ละงานต้องได้ผลของแท็บตัวเอง (BUGS ข้อ 968 เดิมช่องเดียว ผลทับกัน)
#[test]
fn take_reads_only_its_own_tab() {
    set("t968-a", "PFX{\"a\":1}".into());
    set("t968-b", "PFX{\"b\":2}".into());
    assert_eq!(take("t968-a", "PFX").as_deref(), Some("{\"a\":1}"));
    assert_eq!(take("t968-a", "PFX"), None, "อ่านแล้วต้องเอาออก ไม่อ่านผลเดิมซ้ำ");
    assert_eq!(take("t968-b", "PFX").as_deref(), Some("{\"b\":2}"));
}

/// ชื่อหน้าเว็บธรรมดายังไม่ใช่ผล ต้องรอต่อ และไม่ลบทิ้ง
#[test]
fn plain_title_is_not_a_result() {
    set("t968-c", "หน้าเว็บธรรมดา".into());
    assert_eq!(take("t968-c", "PFX"), None);
    assert_eq!(
        take("t968-c", "หน้า").as_deref(),
        Some("เว็บธรรมดา"),
        "ยังไม่อ่านต้องยังอยู่"
    );
    set("t968-c", "PFXเก่า".into());
    clear("t968-c");
    assert_eq!(take("t968-c", "PFX"), None, "ล้างแล้วต้องไม่ได้ผลเก่า");
}
