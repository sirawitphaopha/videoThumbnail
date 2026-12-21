//! ของจากคลังเดิมที่ต้องตามมากับผลอ่านโฟลเดอร์รอบใหม่ ปกจับคู่ที่จำไว้ ผลตรวจที่เสร็จระหว่างอ่าน สถานะหลังโปรแกรมแก้ไฟล์เอง
//! แยกจาก library/scan.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R1 (BUGS ข้อ 977.1) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// คืนปกจับคู่ให้เรื่องที่กลับมา ตามเลขประจำไฟล์หรือที่อยู่ · คืนรายการเรื่องที่ได้คืน
pub fn restore_parked(movies: &mut [Movie], parked: &mut Vec<ParkedCovers>) -> Vec<String> {
    let mut back = vec![];
    for m in movies
        .iter_mut()
        .filter(|m| m.linked.is_empty() || m.likes.is_empty())
    {
        if let Some(i) = parked
            .iter()
            .position(|p| p.id == m.id || p.path.eq_ignore_ascii_case(&m.path))
        {
            // เรื่องที่มีปกจับคู่อยู่แล้ว ไม่แตะปกที่จำไว้ (เดิมไม่หยิบเลย) หยิบเฉพาะหัวใจกับรายการภาพที่บันทึก (BUGS ข้อ 170)
            if !m.linked.is_empty() {
                let p = &mut parked[i];
                let mut got = false;
                if m.likes.is_empty() && !p.likes.is_empty() {
                    m.likes = std::mem::take(&mut p.likes);
                    got = true;
                }
                if m.frames_saved.is_empty() && !p.frames_saved.is_empty() {
                    m.frames_saved = std::mem::take(&mut p.frames_saved);
                    got = true;
                }
                if got {
                    back.push(m.id.clone());
                }
                continue;
            }
            let p = parked.remove(i);
            m.linked = p.linked;
            m.cover_pick = p.cover_pick;
            if m.rating == 0 {
                m.rating = p.rating;
            }
            if m.likes.is_empty() {
                m.likes = p.likes;
            }
            if m.frames_saved.is_empty() {
                m.frames_saved = p.frames_saved;
            }
            back.push(m.id.clone());
        }
    }
    back
}

/// เวลาที่ตรวจครั้งล่าสุด · ไม่เคยตรวจ = 0
fn check_at(m: &Movie) -> i64 {
    m.check
        .as_ref()
        .and_then(|c| c.get("at"))
        .and_then(serde_json::Value::as_i64)
        .unwrap_or(0)
}

/// ผลตรวจที่เสร็จระหว่างอ่านโฟลเดอร์ · เรื่องที่ผลตรวจในคลังตอนนี้ใหม่กว่าสำเนาตอนเริ่มอ่าน ใช้สถานะ ผลตรวจ และค่า hash ในคลัง
/// เรื่องที่ถูกแก้ในคลังระหว่างอ่านแบบอื่น (จดคลังหลังโปรแกรมเปลี่ยนรูปแนบเอง) ใช้ของในคลังทั้งเรื่อง เพราะใหม่กว่าที่ตัวอ่านเห็น
/// เดิมตัวอ่านเอาสำเนาตอนเริ่มมาทับ เรื่องที่เพิ่งใส่ปกได้ขนาดเก่า hash เก่า อ่านครั้งหน้าขึ้นว่าไฟล์ถูกเปลี่ยน (ผู้ช่วยตรวจโค้ดข้อ 12
/// เจอจริงในตัวเทสขั้น 4 หลังให้ตัวอ่านอ่านซ้ำเองเมื่อมีคำสั่งระหว่างอ่าน ช่วงอ่านยาวขึ้นจึงชนบ่อยขึ้น)
pub fn keep_newer_checks(scanned: &mut [Movie], before: &[Movie], now: &[Movie]) {
    for m in scanned.iter_mut() {
        let Some(cur) = now.iter().find(|c| c.id == m.id) else {
            continue;
        };
        let old = before.iter().find(|b| b.id == m.id);
        let was = old.map_or(0, check_at);
        if check_at(cur) > was {
            m.status = cur.status.clone();
            m.check = cur.check.clone();
            m.sha256 = cur.sha256.clone();
        } else if old.is_some_and(|o| o != cur) {
            *m = cur.clone();
        }
    }
}

/// สถานะหลังโปรแกรมแก้ไฟล์เอง กับควรคิดค่า hash ใหม่ไหม
/// ตรวจหลังแก้ผ่าน คงสถานะเดิม คิดค่า hash ใหม่เป็นฐาน · ไม่ผ่าน ขึ้นว่าไฟล์เปลี่ยนหลังตรวจ (เสียหายคงเสียหาย) ไม่จดค่า hash ใหม่
/// ตรวจแบบเร็วครั้งหน้าจะเห็นว่าไฟล์ไม่ตรงค่าเดิม ให้ตรวจละเอียด
/// เดิมทางที่ตรวจไม่ผ่านยังขึ้นสมบูรณ์และจดค่า hash ของไฟล์ที่น่าสงสัยทับ (AUDIT-2026-12-12 ข้อ 15 · BUGS ข้อ 441.4)
pub fn own_edit_status(old: &Movie, suspect: bool) -> (String, bool) {
    if !suspect {
        return (old.status.clone(), true);
    }
    (
        if old.status == "bad" {
            "bad".into()
        } else {
            "changed".into()
        },
        false,
    )
}
