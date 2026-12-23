//! เวลาของเฟรมหลักที่บังคับให้ตรงต้นบท (BUGS ข้อ 1068 · รายงานข้อ 8.1.9)

/// เวลานับจากเฟรมแรกของไฟล์ใหม่ · บทแรกตรงเฟรมแรกอยู่แล้วไม่ต้องบังคับ
/// ลบหนึ่งในสี่เฟรม เวลาบทใน MKV ปัดเป็นมิลลิวินาที ไม่ลบแล้วเฟรมหลักจะไปตกเฟรมถัดไป
pub fn key_times(starts: &[f64], from: f64, until: Option<f64>, fps: f64) -> Vec<String> {
    let slack = 0.25 / fps.max(1.0);
    starts
        .iter()
        .filter(|t| until.is_none_or(|u| **t < u))
        .map(|t| t - from - slack)
        .filter(|t| *t > slack)
        .map(|t| format!("{t:.4}"))
        .collect()
}
