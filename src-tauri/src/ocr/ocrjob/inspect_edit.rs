//! งาน OCR ตรวจบรรทัด แก้ตัวที่จับคู่ได้ ลบ วาดเส้นใหม่ และส่งไปหน้าต่างสอน
//! แยกจาก ocrjob/inspect.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R3 (BUGS ข้อ 977.3) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด · เป็นโมดูลลูกของ inspect.rs ป้าย unwrap หัวไฟล์นั้นครอบไฟล์นี้ด้วย
use super::*;

/// บันทึกข้อความ ตัวเอียง และเส้นที่วาด (พิกัดของภาพที่แสดง) ของตัวที่ชิ้น li จับคู่ได้ · ตาม Update ของ NOcrInspectViewModel
/// Binary OCR บันทึกข้อความกับตัวเอียง (BinaryOcrInspectViewModel)
pub fn inspect_update(
    s: &mut Session,
    cfg: &OcrCfg,
    li: usize,
    text: &str,
    italic: bool,
    lines: Option<&DrawnLines>,
) -> Result<InspView, String> {
    if text.is_empty() {
        return Err("ข้อความของตัวอักษรว่างไม่ได้".into());
    }
    let engine = s
        .insp
        .as_ref()
        .ok_or("ยังไม่ได้เปิดหน้าต่างตรวจบรรทัด")?
        .engine
        .clone();
    if engine == "binary" {
        let key = s
            .insp
            .as_ref()
            .and_then(|p| p.bm.get(li).cloned().flatten())
            .and_then(|m| m.name)
            .ok_or("ตัวนี้ไม่มีคู่ในฐาน")?;
        let (name, db) = s
            .bin
            .as_mut()
            .ok_or("ฐานไม่ได้โหลดอยู่ เปิดหน้าต่างตรวจบรรทัดใหม่")?;
        let b = db
            .images
            .iter_mut()
            .chain(db.expanded.iter_mut())
            .find(|b| b.key() == key)
            .ok_or("ตัวนี้ไม่อยู่ในฐานแล้ว")?;
        b.text = Some(text.into());
        b.italic = italic;
        let (name, saved) = (name.clone(), store_bin(db));
        s.kept("binary", &name, saved)?;
    } else {
        let disp = {
            let p = s.insp.as_ref().ok_or("ยังไม่ได้เปิดหน้าต่างตรวจบรรทัด")?;
            let n =
                p.nm.get(li)
                    .cloned()
                    .flatten()
                    .map_or(1, |c| c.expand_count.max(1) as usize);
            Session::insp_display(p, li, n).map(|x| (x.1.2, x.1.3))
        };
        let (db, k) = s.insp_ndb(li)?;
        let nc = db.chars.len();
        let c = if k < nc {
            &mut db.chars[k]
        } else {
            &mut db.expanded[k - nc]
        };
        c.text = text.into();
        c.italic = italic;
        // เส้นที่วาดในพิกัดภาพที่แสดง แปลงเป็นพิกัดของตัว ปัดครึ่งออกจากศูนย์แบบ MidpointRounding.AwayFromZero
        if let (Some(l), Some((bw, bh))) = (lines, disp) {
            let sx = |v: i32| ((v as f64) * c.width as f64 / bw.max(1) as f64).round() as i32;
            let sy = |v: i32| ((v as f64) * c.height as f64 / bh.max(1) as f64).round() as i32;
            c.fg =
                l.fg.iter()
                    .map(|a| NLine::new(sx(a[0]), sy(a[1]), sx(a[2]), sy(a[3])))
                    .collect();
            c.bg =
                l.bg.iter()
                    .map(|a| NLine::new(sx(a[0]), sy(a[1]), sx(a[2]), sy(a[3])))
                    .collect();
        }
        db.clear_cache();
        let saved = store_nocr(db);
        s.kept_loaded(&engine, saved)?;
    }
    s.insp_match(cfg)?;
    s.insp_view()
}

/// ลบตัวที่ชิ้น li จับคู่ได้ออกจากฐาน แล้วจับคู่ใหม่ · ตาม Delete ของ NOcrInspectViewModel
pub fn inspect_delete(s: &mut Session, cfg: &OcrCfg, li: usize) -> Result<InspView, String> {
    let engine = s
        .insp
        .as_ref()
        .ok_or("ยังไม่ได้เปิดหน้าต่างตรวจบรรทัด")?
        .engine
        .clone();
    if engine == "binary" {
        let key = s
            .insp
            .as_ref()
            .and_then(|p| p.bm.get(li).cloned().flatten())
            .and_then(|m| m.name)
            .ok_or("ตัวนี้ไม่มีคู่ในฐาน")?;
        let (name, db) = s
            .bin
            .as_mut()
            .ok_or("ฐานไม่ได้โหลดอยู่ เปิดหน้าต่างตรวจบรรทัดใหม่")?;
        db.remove(&key);
        let (name, saved) = (name.clone(), store_bin(db));
        s.kept("binary", &name, saved)?;
    } else {
        let (db, k) = s.insp_ndb(li)?;
        let nc = db.chars.len();
        if k < nc {
            db.chars.remove(k);
        } else {
            db.expanded.remove(k - nc);
        }
        db.clear_cache();
        let saved = store_nocr(db);
        s.kept_loaded(&engine, saved)?;
    }
    s.insp_match(cfg)?;
    s.insp_view()
}

/// วาดเส้นเทียบใหม่ตามจำนวนที่ตั้ง บนภาพที่แสดงของชิ้น li · ยังไม่บันทึก กดบันทึกจึงเก็บ · ตาม DrawAgain
pub fn inspect_draw(
    s: &mut Session,
    cfg: &OcrCfg,
    li: usize,
    n_lines: usize,
) -> Result<BoxPair, String> {
    let p = s.insp.as_ref().ok_or("ยังไม่ได้เปิดหน้าต่างตรวจบรรทัด")?;
    let n =
        p.nm.get(li)
            .cloned()
            .flatten()
            .map_or(1, |c| c.expand_count.max(1) as usize);
    let (img, (_, _, w, h), _) = Session::insp_display(p, li, n).ok_or("ชิ้นนี้ไม่มีภาพ")?;
    let mut c = NChar {
        width: w,
        height: h,
        ..Default::default()
    };
    let rng = s.rng.get_or_insert_with(Rng::from_time);
    generate(n_lines, false, &mut c, &img, cfg.algo, rng);
    let f = |v: &[NLine]| {
        v.iter()
            .map(|l| [l.start.x, l.start.y, l.end.x, l.end.y])
            .collect()
    };
    Ok((f(&c.fg), f(&c.bg)))
}

/// เพิ่มคู่ที่ดีกว่าให้ชิ้น li · ตั้งตัวที่รอสอนแล้วคืนคำขอสอนให้หน้าต่างสอนตัวอักษร ตอบผ่าน ocr_teach ตามปกติ · ตาม AddBetterMatch
pub fn inspect_teach(s: &mut Session, cfg: &OcrCfg, li: usize) -> Result<TeachReq, String> {
    let p = s.insp.as_ref().ok_or("ยังไม่ได้เปิดหน้าต่างตรวจบรรทัด")?;
    if p.letters.get(li).and_then(|x| x.bmp.as_ref()).is_none() {
        return Err("ชิ้นนี้ไม่มีภาพ".into());
    }
    let (index, engine, parent, pieces) = (
        p.index,
        p.engine.clone(),
        p.parent.clone(),
        p.letters.clone(),
    );
    let c2 = OcrCfg {
        engine: engine.clone(),
        ..cfg.clone()
    };
    let req = teach_req(s, &c2, index, li, &parent, &pieces);
    s.pending = Some(Pending {
        index,
        engine,
        letter: li,
        parent,
        pieces,
    });
    Ok(req)
}
