//! คงงานที่คนทำไว้ในรายการปก ตอนดึงข้อมูลซ้ำ · แยกจาก covers.rs ให้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 441.2)
use super::covers::CoverRec;

/// ดึงข้อมูลซ้ำ เรื่องที่คนครอปเอง ยืนยันกรอบ หรือตั้งค่าครอปเต็มรูปไว้แล้ว คงแบบปกที่เลือก กรอบ และสถานะเดิม
/// รูปปกโหลดใหม่ได้ แต่ไม่ล้างกรอบ · แบบที่เลือกไว้ไม่มีรูปในรอบใหม่ ใช้ของรอบใหม่
/// เดิมดึงซ้ำแล้วกรอบที่ทำมือหายหมด จับคู่ปกทับด้วยกรอบที่ระบบเดา (AUDIT-2026-12-12 ข้อ 8 · BUGS ข้อ 441.2)
pub fn keep_manual(old: &CoverRec, rec: &mut CoverRec) {
    let manual = old.confirmed || old.method == "manual" || old.geo.is_some();
    // ตัวเลือกจากทุกเว็บชี้ด้วยรหัสไฟล์ ดึงซ้ำแล้วยังมีไฟล์เดิมก็คงไว้ (BUGS ข้อ 476.1)
    if !manual || !super::covers::has_choice(rec, &old.chosen) { return; }
    rec.chosen = old.chosen.clone();
    rec.x = old.x;
    rec.w = old.w;
    rec.method = old.method.clone();
    rec.confident = old.confident;
    rec.confirmed = old.confirmed;
    rec.geo = old.geo.clone();
    rec.linked = old.linked;
    // ผลเทียบกับปกเดิมในเครื่องคิดใหม่ใน covers.rs หลังคงแบบที่เลือกไว้ ไม่ยกของรอบเก่ามา (Gemini ชี้ BUGS ข้อ 544)
}

/// หนังทุกไฟล์ของรายการปก ไม่ซ้ำ ไม่ว่าง (movie_id ก่อน)
pub fn all_ids(rec: &CoverRec) -> Vec<String> {
    let mut v: Vec<String> = vec![];
    for i in std::iter::once(&rec.movie_id).chain(rec.movie_ids.iter()) {
        let i = i.trim();
        if !i.is_empty() && !v.iter().any(|x| x == i) { v.push(i.to_string()); }
    }
    v
}

/// รายการไฟล์ของรหัสนี้หลังเตรียมปกให้ movie_id · ไฟล์เดิมคงไว้ ไฟล์ใหม่ต่อท้าย (AUDIT-2026-12-12 ข้อ 9 · BUGS ข้อ 444.1)
pub fn merge_ids(old: Option<&CoverRec>, movie_id: &str) -> Vec<String> {
    let mut v = old.map(all_ids).unwrap_or_default();
    let movie_id = movie_id.trim();
    if !movie_id.is_empty() && !v.iter().any(|i| i == movie_id) { v.push(movie_id.to_string()); }
    v
}
