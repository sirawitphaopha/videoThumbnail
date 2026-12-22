//! จัดซับชิดล่างให้เส้นฐานเท่ากันในไฟล์ผล (BUGS ข้อ 983.1)
//! ตัวแปลงวางทุกภาพโดยดูขอบล่างของภาพ บรรทัดที่มีหางหรือสระล่าง (ญ ฤ สระอู) ภาพสูงกว่า ตัวหนังสือจึงลอยสูงกว่าบรรทัดอื่น
//! ทำหลังแปลงเสร็จ แก้เฉพาะตำแหน่งแนวตั้งในไฟล์ผลที่อยู่ในโฟลเดอร์ชั่วคราว ไม่แตะภาพ เวลา สี และไฟล์ต้นทาง
use super::*;
use crate::subtitle::vobidx::parse_idx;
use crate::subtitle::vobsub::{parse_spu, render, spu_map, spu_rgba};
use image::RgbaImage;

/// ตำแหน่งแนวตั้งบนจอของภาพหนึ่งภาพ
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Row {
    /// เส้นฐานของบรรทัดล่าง
    pub base: i32,
    /// ขอบล่างของตัวหนังสือ
    pub bottom: i32,
}

/// เส้นฐานของภาพที่วางไว้ที่ y บนจอสูง screen · ภาพว่าง หรือสูงเกินหนึ่งในสี่ของจอ (มีทั้งซับบนกับซับล่าง หรือเป็นป้าย) หรือบอกเส้นฐานไม่ได้ ได้ None ไม่เลื่อน
pub(super) fn row_of(img: &RgbaImage, y: u32, screen: u32) -> Option<Row> {
    let (_, top, _, h) = crate::ocr::ocrprep::ink_bounds(img, 40)?;
    if h > screen / 4 {
        return None;
    }
    let bottom = (y + top + h) as i32;
    Some(Row {
        base: bottom - crate::ocr::nocr_text::baseline_descent(img)?,
        bottom,
    })
}

/// ความคลาดของการวัด 4 จุดบนจอ 1080 อย่างน้อย 2 จุด · คันจิกับคานะขอบล่างไม่เท่ากันในตัว
fn slack(screen: i32) -> i32 {
    (screen / 270).max(2)
}

/// แต่ละภาพต้องเลื่อนลงกี่จุด (ลบคือเลื่อนขึ้น) · เป้าคือเส้นฐานที่ภาพส่วนมากใช้
/// ภาพที่ห่างเป้าเกินหนึ่งในสี่สิบของความสูงจอเป็นซับบนหรือป้าย ไม่เลื่อน · ไม่เลื่อนจนตัวหนังสือเลยขอบล่างของจอ
/// ต่างไม่เกินความคลาดของการวัดไม่เลื่อน ซับที่ตรงอยู่แล้วจึงไม่ขยับ
pub(super) fn shifts(rows: &[Option<Row>], screen: u32) -> Vec<i32> {
    let mut count = std::collections::BTreeMap::<i32, usize>::new();
    for r in rows.iter().flatten() {
        *count.entry(r.base).or_default() += 1;
    }
    let Some((&goal, _)) = count.iter().max_by_key(|(base, n)| (**n, **base)) else {
        return vec![0; rows.len()];
    };
    let screen = screen as i32;
    rows.iter()
        .map(|r| match r {
            Some(r) if (slack(screen) + 1..=screen / 40).contains(&(goal - r.base).abs()) => {
                (goal - r.base).min((screen - r.bottom).max(0))
            }
            _ => 0,
        })
        .collect()
}

/// จัดเส้นฐานในไฟล์ผล · คืนจำนวนภาพที่เลื่อน
pub(super) fn align(kind: &str, out: &Path) -> Result<usize, String> {
    match kind {
        "sup" => align_sup(out),
        "idx" => align_idx(out),
        _ => align_xml(out),
    }
}

fn moved(by: &[i32]) -> usize {
    by.iter().filter(|d| **d != 0).count()
}

/// PGS แก้ y ของภาพ (PCS) กับของกรอบ (WDS) ทั้งยุคด้วยระยะเดียวกัน กรอบเปลี่ยนกลางยุคไม่ได้ตามแบบของ Blu-ray
fn align_sup(out: &Path) -> Result<usize, String> {
    let mut data = std::fs::read(out).map_err(|e| e.to_string())?;
    let shows = crate::subtitle::subs::parse_sup(&data);
    let screen = shows.first().map_or(0, |s| s.canvas.1);
    let rows: Vec<_> = shows
        .iter()
        .map(|s| row_of(&s.img, s.at.1, screen))
        .collect();
    let by = shifts(&rows, screen);
    let mut epoch = 0;
    for (start, end, has, fresh, t) in sup_sets(&data) {
        if has && fresh {
            // ภาพเดิมที่ส่งซ้ำนับเป็นภาพเดียว จึงหาภาพที่ขึ้นอยู่ ณ เวลานั้น
            let on = |s: &crate::subtitle::subs::SupShow| {
                s.start <= t + 0.0015 && s.end.is_none_or(|e| e > t + 0.0015)
            };
            epoch = shows.iter().rposition(on).map_or(0, |k| by[k]);
        }
        if epoch != 0
            && let Some(set) = data.get_mut(start..end)
        {
            move_set(set, epoch);
        }
    }
    std::fs::write(out, data).map_err(|e| e.to_string())?;
    Ok(moved(&by))
}

/// บวกระยะเข้ากับเลขสองไบต์ที่ตำแหน่ง i
fn add16(d: &mut [u8], i: usize, by: i32) {
    if let Some(b) = d.get_mut(i..i + 2) {
        let v = i32::from(u16::from_be_bytes([b[0], b[1]])) + by;
        b.copy_from_slice(&(v.clamp(0, 0xFFFF) as u16).to_be_bytes());
    }
}

/// เลื่อนทุกภาพและทุกกรอบในชุดแสดงหนึ่งชุด
fn move_set(set: &mut [u8], by: i32) {
    let mut i = 0;
    while let Some(head) = set.get(i..i + 13) {
        let (kind, size) = (head[10], u16::from_be_bytes([head[11], head[12]]) as usize);
        let Some(p) = set.get_mut(i + 13..i + 13 + size) else {
            break;
        };
        match kind {
            0x16 => {
                let mut o = 11;
                for _ in 0..p.get(10).copied().unwrap_or(0) {
                    let cropped = p.get(o + 3).is_some_and(|f| f & 0x80 != 0);
                    add16(p, o + 6, by);
                    o += if cropped { 16 } else { 8 };
                }
            }
            0x17 => {
                for k in 0..p.first().copied().unwrap_or(0) as usize {
                    add16(p, 1 + k * 9 + 3, by);
                }
            }
            _ => {}
        }
        i += 13 + size;
    }
}

/// VobSub แก้กรอบแสดงผลในไฟล์ .sub · เลื่อนเป็นเลขคู่เท่านั้น แถวคู่กับแถวคี่ของ DVD จะได้ไม่สลับกัน
fn align_idx(out: &Path) -> Result<usize, String> {
    let idx =
        parse_idx(&std::fs::read_to_string(out.with_extension("idx")).map_err(|e| e.to_string())?);
    let file = out.with_extension("sub");
    let mut sub = std::fs::read(&file).map_err(|e| e.to_string())?;
    let screen = idx.size.1;
    let mut rows = vec![];
    let mut places = vec![];
    for &(_, pos) in idx.langs.iter().flat_map(|l| &l.entries) {
        let Some(map) = spu_map(&sub, pos as usize) else {
            continue;
        };
        let d: Vec<u8> = map.iter().map(|&i| sub[i]).collect();
        let Some(spu) = parse_spu(&d) else { continue };
        let Some(at) = spu.area_at.and_then(|a| map.get(a + 3..a + 6)) else {
            continue;
        };
        let img = render(&d, &spu, spu_rgba(&spu, &idx.palette));
        rows.push(row_of(&img, spu.area.1, screen));
        places.push(([at[0], at[1], at[2]], spu.area.1, spu.area.3));
    }
    let by: Vec<i32> = shifts(&rows, screen).iter().map(|d| d / 2 * 2).collect();
    for (&([a, b, c], y1, y2), &d) in places.iter().zip(&by) {
        let (y1, y2) = (y1.saturating_add_signed(d), y2.saturating_add_signed(d));
        sub[a] = (y1 >> 4) as u8;
        sub[b] = ((y1 & 15) << 4) as u8 | (y2 >> 8) as u8;
        sub[c] = y2 as u8;
    }
    std::fs::write(&file, sub).map_err(|e| e.to_string())?;
    Ok(moved(&by))
}

/// BDN XML แก้ค่า Y ของทุกภาพในไฟล์ xml ตามลำดับที่อ่านได้ · ภาพในเหตุการณ์เดียวกันเลื่อนเท่ากัน
fn align_xml(out: &Path) -> Result<usize, String> {
    let xml = std::fs::read_to_string(out).map_err(|e| e.to_string())?;
    let ((_, screen), evs) = parse_bdn(&xml);
    let dir = out.parent().ok_or("หาโฟลเดอร์ของไฟล์ xml ไม่เจอ")?;
    let mut rows = vec![];
    for ev in &evs {
        let top = ev.graphics.iter().map(|g| g.2).min().unwrap_or(0);
        let w = ev.graphics.iter().map(|g| g.1 + g.3).max().unwrap_or(0);
        let h = ev.graphics.iter().map(|g| g.2 + g.4).max().unwrap_or(0) - top;
        let mut img = RgbaImage::new(w, h);
        for (f, x, y, ..) in &ev.graphics {
            let part = image::open(dir.join(f)).map_err(|e| format!("อ่านภาพ {f} ไม่ได้ {e}"))?;
            image::imageops::overlay(
                &mut img,
                &part.to_rgba8(),
                i64::from(*x),
                i64::from(y - top),
            );
        }
        rows.push(row_of(&img, top, screen));
    }
    let by = shifts(&rows, screen);
    let each: Vec<i32> = evs
        .iter()
        .zip(&by)
        .flat_map(|(e, d)| std::iter::repeat_n(*d, e.graphics.len()))
        .collect();
    let mut parts = xml.split("<Graphic ");
    let mut done = parts.next().unwrap_or_default().to_string();
    let rest: Vec<&str> = parts.collect();
    if rest.len() != each.len() {
        return Err("จัดเส้นฐานไม่ได้ จำนวนภาพในไฟล์ xml ไม่ตรงกัน".into());
    }
    for (g, d) in rest.iter().zip(each) {
        done.push_str("<Graphic ");
        done.push_str(&move_graphic(g, d).ok_or("จัดเส้นฐานไม่ได้ ภาพในไฟล์ xml ไม่มีค่า Y")?);
    }
    std::fs::write(out, done).map_err(|e| e.to_string())?;
    Ok(moved(&by))
}

/// เปลี่ยน Y="…" ของแท็กภาพหนึ่งแท็ก
fn move_graphic(tag: &str, by: i32) -> Option<String> {
    let (a, b) = tag.split_once("Y=\"")?;
    let (y, rest) = b.split_once('"')?;
    let y = y.parse::<u32>().ok()?.saturating_add_signed(by);
    Some(format!("{a}Y=\"{y}\"{rest}"))
}

#[cfg(test)]
#[path = "baseline_tests.rs"]
mod tests;
