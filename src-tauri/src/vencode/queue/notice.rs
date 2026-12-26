//! ข้อความแจ้งเตือนของ Windows ตอนแปลงเสร็จหนึ่งเรื่อง (BUGS ข้อ 1069 · รายงานข้อ 18.2.9)
use super::EncodeItem;
use crate::app::outfile::fmt_gb;

/// หัวข้อกับเนื้อความ · left คือเหลืออีกกี่เรื่องในรอบนี้
pub(super) fn words(item: &EncodeItem, left: usize) -> Option<(String, String)> {
    let made = item.result.as_ref()?;
    let size = fmt_gb(made.total());
    // ตัดมาแค่ช่วงเดียว เทียบกับทั้งเรื่องไม่ได้
    let change = if !item.job.whole_film() || made.src_size == 0 {
        format!("ไฟล์ใหม่ {size}")
    } else {
        let percent = (made.total() as f64 / made.src_size as f64 - 1.0) * 100.0;
        match percent.round() as i64 {
            0 => format!("ขนาดเท่าเดิม {size}"),
            less if less < 0 => format!("เล็กลง {}% เหลือ {size}", -less),
            more => format!("ใหญ่ขึ้น {more}% เป็น {size}"),
        }
    };
    let hurt = if made.damaged {
        "ต้นฉบับมีจุดเสีย ภาพหรือเสียงอาจเสียบางช่วง\n"
    } else {
        ""
    };
    let rest = if left == 0 {
        "ครบทุกเรื่องในคิวแล้ว".to_string()
    } else {
        format!("เหลืออีก {left} เรื่อง")
    };
    // แจ้งเตือนโผล่มุมจอทับทุกโปรแกรมและค้างในประวัติของ Windows เรื่องจากคลังผู้ใหญ่จึงไม่บอกชื่อ
    let what = if item.adult {
        "หนึ่งเรื่อง"
    } else {
        &item.title
    };
    Some((
        format!("แปลงเสร็จ {what}"),
        format!("{change}\n{hurt}{rest}"),
    ))
}

#[cfg(test)]
#[path = "notice_tests.rs"]
mod tests;
