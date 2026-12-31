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

/// ช่องที่คนตั้งเองในโปรแกรม ไม่ได้มาจากการอ่านไฟล์ · ช่องที่เปลี่ยนไปจาก was เอาค่าล่าสุดมาใส่
fn take_edits(to: &mut Movie, now: &Movie, was: &Movie) {
    fn newer<T: Clone + PartialEq>(to: &mut T, now: &T, was: &T) {
        if now != was {
            to.clone_from(now);
        }
    }
    newer(&mut to.rating, &now.rating, &was.rating);
    newer(&mut to.linked, &now.linked, &was.linked);
    newer(&mut to.cover_pick, &now.cover_pick, &was.cover_pick);
    newer(&mut to.pairs, &now.pairs, &was.pairs);
    newer(&mut to.likes, &now.likes, &was.likes);
    newer(&mut to.frames_saved, &now.frames_saved, &was.frames_saved);
    newer(&mut to.encode, &now.encode, &was.encode);
}

/// ของที่เปลี่ยนในคลังระหว่างอ่านโฟลเดอร์ ต้องไม่โดนผลอ่านซึ่งเริ่มจากสำเนาเก่าทับ (ผู้ช่วยตรวจโค้ดข้อ 12)
/// 1 ช่องที่คนตั้งเอง (ดาว ปกจับคู่ หัวใจ) เอาเฉพาะช่องนั้น ข้อมูลไฟล์ใช้ที่เพิ่งอ่าน
///   เดิมเอาทั้งเรื่อง กดดาวระหว่างอ่าน เรื่องที่ไฟล์เพิ่งเปลี่ยนได้ข้อมูลเก่ากับปกแตก (BUGS ข้อ 1505 · รายงานตรวจรวมข้อ 48)
/// 2 ผลตรวจที่เสร็จระหว่างอ่าน ใช้สถานะ ผลตรวจ และค่า hash ในคลัง
/// 3 โปรแกรมแก้ไฟล์เองแล้วจดคลัง (เปลี่ยนรูปแนบ) ใช้ของในคลังทั้งเรื่อง เพราะใหม่กว่าที่ตัวอ่านเห็น
pub fn keep_changes_made_during_scan(scanned: &mut [Movie], before: &[Movie], now: &[Movie]) {
    for m in scanned.iter_mut() {
        // เลขประจำไฟล์เปลี่ยนระหว่างนี้ได้ (รวมเสียงเข้าไฟล์) เรื่องเดิมที่อยู่เดิม ของที่คนตั้งต้องตามมา
        let Some(cur) = now
            .iter()
            .find(|c| c.id == m.id)
            .or_else(|| now.iter().find(|c| c.path.eq_ignore_ascii_case(&m.path)))
        else {
            continue;
        };
        let old = before.iter().find(|b| b.id == cur.id);
        let changed = old.filter(|o| *o != cur);
        if let Some(o) = changed {
            take_edits(m, cur, o);
        }
        if cur.id != m.id {
            continue;
        }
        if check_at(cur) > old.map_or(0, check_at) {
            m.status = cur.status.clone();
            m.check = cur.check.clone();
            m.sha256 = cur.sha256.clone();
        } else if let Some(o) = changed {
            let mut only_edits = o.clone();
            take_edits(&mut only_edits, cur, o);
            if only_edits != *cur {
                *m = cur.clone();
            }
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
