//! ประวัติตัวอักษรที่สอนในรอบอ่านนี้ ดู แก้ ลบ (คำสั่ง ocr_history ocr_history_update ocr_history_delete)
//! แยกจาก ocrjob/mod.rs ตอนแก้ AUDIT 2026-12-12 ข้อ 69 (BUGS ข้อ 461.9 · mod.rs เกิน 450 บรรทัด) เนื้อโค้ดยกมาทั้งก้อน
use super::*;

/// ตัวที่สอนไปแล้วในงานนี้ ใหม่สุดก่อน · ตัวที่ไม่อยู่ในฐานที่โหลดแล้ว (ลบไปจากหน้าต่างอื่น) ตัดออกแบบ ClearNotInOcrDb ของ Subtitle Edit
// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_history() -> Vec<Taught> {
    let mut g = session();
    let Some(s) = g.as_mut() else { return vec![] };
    let keep: Vec<bool> = s.history.iter().map(|t| s.taught_alive(t)).collect();
    let mut it = keep.into_iter();
    s.history.retain(|_| it.next().unwrap_or(true));
    s.history.clone()
}

impl Session {
    /// ตัวที่สอนยังอยู่ในฐานที่โหลดอยู่ไหม · ฐานไม่ได้โหลดหรือไม่มีกุญแจ ถือว่ายังอยู่ (ไม่ตัดทิ้งเอง)
    fn taught_alive(&self, t: &Taught) -> bool {
        match (&t.key, t.engine.as_str()) {
            (HistKey::N(c), "own") => self
                .own
                .as_ref()
                .filter(|o| o.0 == t.db)
                .map(|o| o.1.chars.contains(c) || o.1.expanded.contains(c))
                .unwrap_or(true),
            (HistKey::N(c), _) => self
                .nocr
                .as_ref()
                .filter(|o| o.0 == t.db)
                .map(|o| o.1.chars.contains(c) || o.1.expanded.contains(c))
                .unwrap_or(true),
            (HistKey::B(k), _) => self
                .bin
                .as_ref()
                .filter(|o| o.0 == t.db)
                .map(|o| {
                    o.1.images
                        .iter()
                        .chain(&o.1.expanded)
                        .any(|b| b.key() == *k)
                })
                .unwrap_or(true),
            (HistKey::None, _) => true,
        }
    }

    /// ฐาน nOCR หรือตัวสอนเองของรายการประวัติ
    fn hist_ndb(&mut self, t: &Taught) -> Result<&mut NOcrDb, String> {
        let slot = if t.engine == "own" {
            &mut self.own
        } else {
            &mut self.nocr
        };
        slot.as_mut()
            .filter(|o| o.0 == t.db)
            .map(|o| &mut o.1)
            .ok_or_else(|| format!("ฐาน {} ไม่ได้โหลดอยู่ เลือกฐานนี้ในแถวตัวอ่านก่อน", t.db))
    }
}

/// แก้ข้อความกับตัวเอียงของตัวที่สอนไปแล้วลำดับ k แล้วบันทึกฐาน · ตาม Update ของ NOcrCharacterHistoryViewModel
pub fn history_update(s: &mut Session, k: usize, text: &str, italic: bool) -> Result<(), String> {
    if text.is_empty() {
        return Err("ข้อความของตัวอักษรว่างไม่ได้".into());
    }
    let t = s
        .history
        .get(k)
        .cloned()
        .ok_or("หาตัวนี้ในประวัติไม่เจอ เปิดหน้าต่างใหม่")?;
    let key = match &t.key {
        HistKey::N(c) => {
            let db = s.hist_ndb(&t)?;
            let slot = db
                .chars
                .iter_mut()
                .chain(db.expanded.iter_mut())
                .find(|x| *x == c)
                .ok_or("ตัวนี้ไม่อยู่ในฐานแล้ว")?;
            slot.text = text.into();
            slot.italic = italic;
            let nk = slot.clone();
            db.clear_cache();
            ensure_parent(&db.file)?;
            db.save()?;
            HistKey::N(nk)
        }
        HistKey::B(kk) => {
            let (_, db) = s
                .bin
                .as_mut()
                .filter(|o| o.0 == t.db)
                .ok_or_else(|| format!("ฐาน {} ไม่ได้โหลดอยู่ เลือกฐานนี้ในแถวตัวอ่านก่อน", t.db))?;
            let b = db
                .images
                .iter_mut()
                .chain(db.expanded.iter_mut())
                .find(|b| b.key() == *kk)
                .ok_or("ตัวนี้ไม่อยู่ในฐานแล้ว")?;
            b.text = Some(text.into());
            b.italic = italic;
            let nk = b.key();
            ensure_parent(&db.file)?;
            db.save()?;
            HistKey::B(nk)
        }
        HistKey::None => return Err("ตัวนี้สอนก่อนเปิดหน้าต่าง แก้จากหน้าต่างฐานตัวอักษรแทน".into()),
    };
    let h = &mut s.history[k];
    h.text = text.into();
    h.italic = italic;
    h.key = key;
    Ok(())
}

/// ลบตัวที่สอนไปแล้วลำดับ k ออกจากฐานและประวัติ · ตาม Delete ของ NOcrCharacterHistoryViewModel
pub fn history_delete(s: &mut Session, k: usize) -> Result<(), String> {
    let t = s
        .history
        .get(k)
        .cloned()
        .ok_or("หาตัวนี้ในประวัติไม่เจอ เปิดหน้าต่างใหม่")?;
    match &t.key {
        HistKey::N(c) => {
            let db = s.hist_ndb(&t)?;
            if let Some(i) = db.chars.iter().position(|x| x == c) {
                db.chars.remove(i);
            } else if let Some(i) = db.expanded.iter().position(|x| x == c) {
                db.expanded.remove(i);
            } else {
                return Err("ตัวนี้ไม่อยู่ในฐานแล้ว".into());
            }
            db.clear_cache();
            ensure_parent(&db.file)?;
            db.save()?;
        }
        HistKey::B(kk) => {
            let (_, db) = s
                .bin
                .as_mut()
                .filter(|o| o.0 == t.db)
                .ok_or_else(|| format!("ฐาน {} ไม่ได้โหลดอยู่ เลือกฐานนี้ในแถวตัวอ่านก่อน", t.db))?;
            db.remove(kk);
            ensure_parent(&db.file)?;
            db.save()?;
        }
        HistKey::None => return Err("ตัวนี้สอนก่อนเปิดหน้าต่าง ลบจากหน้าต่างฐานตัวอักษรแทน".into()),
    }
    s.history.remove(k);
    Ok(())
}

// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_history_update(k: usize, text: String, italic: bool) -> Result<(), String> {
    let mut g = session();
    history_update(
        g.as_mut().ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?,
        k,
        &text,
        italic,
    )
}

// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_history_delete(k: usize) -> Result<(), String> {
    let mut g = session();
    history_delete(g.as_mut().ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?, k)
}
