use super::inside;

/// ชื่อโฟลเดอร์ขึ้นต้นเหมือนกันไม่ใช่โฟลเดอร์เดียวกัน · ตัวใหญ่ตัวเล็กกับทับท้ายไม่มีผล
#[test]
fn a_folder_with_the_same_beginning_is_another_folder() {
    assert!(inside("D:\\หนัง\\ก.mkv", "D:\\หนัง"));
    assert!(inside("d:/หนัง/ย่อย/ก.mkv", "D:\\หนัง\\"));
    assert!(!inside("D:\\หนังเก่า\\ก.mkv", "D:\\หนัง"));
    assert!(!inside("D:\\หนัง", "D:\\หนัง"));
    assert!(!inside("D:\\หนัง\\ก.mkv", ""));
}
