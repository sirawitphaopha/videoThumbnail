//! เทสของ winutil.rs
use super::*;

/// AUDIT ข้อ 134 · ข้อความคลิปบอร์ดอ่านถึงตัวจบ 0 ตัวแรก ไม่มีตัวจบก็หยุดที่ขอบก้อน ไม่อ่านเลย
#[test]
fn clipboard_text_stops_at_nul_or_end() {
    let with_nul: Vec<u16> = "abc\0ทิ้ง".encode_utf16().collect();
    assert_eq!(utf16_until_nul(&with_nul), "abc");
    let no_nul: Vec<u16> = "ค่า hash".encode_utf16().collect();
    assert_eq!(utf16_until_nul(&no_nul), "ค่า hash");
    assert_eq!(utf16_until_nul(&[]), "");
}

/// BUGS ข้อ 317 · หน้าต่าง 1,296 × 839 บนจอแนวตั้งกว้าง 900 ย่อ แล้วย้ายไปจอแนวนอน 1,600 × 860 ขยายคืนเท่าเดิม
#[test]
fn fit_outer_shrinks_then_grows_back() {
    assert_eq!(fit_outer((1296, 839), (900, 1560), None, (0, 0)), Some((900, 839)));
    assert_eq!(fit_outer((900, 839), (1600, 860), Some((1296, 839)), (0, 0)), Some((1296, 839)));
    // จอใหม่ยังเล็กกว่าขนาดเดิม ขยายได้แค่เต็มพื้นที่ใช้ได้
    assert_eq!(fit_outer((900, 839), (1200, 700), Some((1296, 839)), (0, 0)), Some((1200, 700)));
    // พอดีจออยู่แล้วและไม่มีขนาดค้าง ไม่แตะ · คนขยายเองใหญ่กว่าขนาดเดิมไม่ดึงกลับ
    assert_eq!(fit_outer((1000, 700), (1600, 860), None, (0, 0)), None);
    assert_eq!(fit_outer((1400, 850), (1600, 860), Some((1296, 839)), (0, 0)), None);
}

/// BUGS ข้อ 322 · เปิดล็อกขนาดเล็กสุด จอแนวตั้งกว้าง 900 ไม่ย่อต่ำกว่า 1,296 × 808 · หน้าต่างที่โดนย่อไว้แล้วขยายคืนถึงขนาดล็อก
#[test]
fn fit_outer_keeps_locked_min() {
    assert_eq!(fit_outer((1296, 808), (900, 1560), None, (1296, 808)), None);
    assert_eq!(fit_outer((900, 808), (900, 1560), None, (1296, 808)), Some((1296, 808)));
}
