//! ข้อความกับตัวเลขที่ทุกส่วนของงาน encode เขียนเหมือนกัน และของเล็กที่ถามจากที่อยู่ไฟล์ (AUDIT encode ข้อ 69 78 97)
use std::path::Path;

/// ปิดท้ายทุกครั้งที่งานหยุดหรือล้ม
pub const UNTOUCHED: &str = "ไฟล์ต้นฉบับไม่ถูกแตะ";

/// ใส่จุลภาคคั่นหลักพัน 1440 เป็น 1,440
pub fn count_text(n: u64) -> String {
    let digits = n.to_string();
    let mut text = String::with_capacity(digits.len() + digits.len() / 3);
    for (i, d) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i).is_multiple_of(3) {
            text.push(',');
        }
        text.push(d);
    }
    text
}

/// เฟรมเรตให้คนอ่าน 23.976 29.97 25
pub fn fps_text(fps: f64) -> String {
    let s = format!("{fps:.3}");
    s.trim_end_matches('0').trim_end_matches('.').to_string()
}

/// เลขในคำสั่ง ไม่มีทศนิยมเขียนแบบไม่มีจุด
pub fn number_text(v: f64) -> String {
    if v.fract().abs() < 1e-9 {
        format!("{v:.0}")
    } else {
        format!("{v}")
    }
}

/// นามสกุลไฟล์ตัวเล็ก ไม่มีได้ข้อความว่าง
pub fn extension(path: &str) -> String {
    let ext = Path::new(path.trim()).extension();
    ext.map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

/// ขนาดไฟล์ อ่านไม่ได้คือศูนย์
pub fn size_of(file: &Path) -> u64 {
    std::fs::metadata(file).map_or(0, |m| m.len())
}
