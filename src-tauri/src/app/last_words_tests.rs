use super::*;

/// ไฟล์เสียพิมพ์ข้อความยาวไม่จบ เก็บเฉพาะท้าย และเหตุต้องมาจากข้อความนั้น ไม่ใช่ประโยคกลาง ๆ (BUGS ข้อ 1534)
#[test]
fn keeps_the_last_lines_and_says_why() {
    let long: String = (0..500).map(|n| format!("บรรทัด {n}\n")).collect();
    let kept = last_words(std::io::Cursor::new(long)).join().unwrap();
    assert!(kept.len() <= TAIL, "{}", kept.len());
    assert_eq!(kept.last().unwrap(), "บรรทัด 499");
    let full = "av_interleaved_write_frame(): No space left on device\n";
    let told = why(Some(last_words(std::io::Cursor::new(full))), None);
    assert!(told.contains("เต็ม") || told.contains("ที่ว่าง"), "{told}");
}
