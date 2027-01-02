//! ภาพตัวอย่างจากไฟล์ .sup ชุดภาพในไฟล์ ตัดช่วงเวลา เวลาแสดงแต่ละภาพ และไฟล์ต้นทางที่ใช้ทำตัวอย่าง
//! แยกจาก subtitle/imgconv/preview.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R6 (BUGS ข้อ 977.6) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

pub(crate) static PREVIEW_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// ชุดแสดงของไฟล์ PGS ทีละชุด (ตำแหน่งเริ่ม ตำแหน่งจบ มีภาพไหม เริ่มยุคใหม่ไหม เวลาวินาที) · ชุดหนึ่งคือ PCS ไปจนถึง END
pub(super) fn sup_sets(data: &[u8]) -> Vec<(usize, usize, bool, bool, f64)> {
    let mut out = vec![];
    let mut cur: Option<(usize, bool, bool, f64)> = None;
    let mut i = 0usize;
    while i + 13 <= data.len() && &data[i..i + 2] == b"PG" {
        let kind = data[i + 10];
        let size = ((data[i + 11] as usize) << 8) | data[i + 12] as usize;
        // ชุดที่ถูกตัดกลางทาง หยุดอ่าน · เดิมนับต่อ ตำแหน่งท้ายชุดเลยท้ายไฟล์ sup_cut ตัดไฟล์เกินขนาดแล้วล้ม (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 18)
        if i + 13 + size > data.len() {
            break;
        }
        let p = &data[i + 13..i + 13 + size];
        if kind == 0x16 {
            let pts = u32::from_be_bytes([data[i + 2], data[i + 3], data[i + 4], data[i + 5]])
                as f64
                / 90000.0;
            // สถานะ 0x80 เริ่มยุคใหม่ 0x40 จุดเริ่มอ่าน ทั้งสองแบบมีวัตถุครบในตัว ไม่พึ่งชุดก่อนหน้า
            let state = p.get(7).copied().unwrap_or(0);
            cur = Some((
                i,
                p.get(10).copied().unwrap_or(0) > 0,
                state & 0xC0 != 0,
                pts,
            ));
        }
        i += 13 + size;
        if kind == 0x80
            && let Some((s, has, ep, pts)) = cur.take()
        {
            out.push((s, i, has, ep, pts));
        }
    }
    out
}

/// ตัดไฟล์ PGS ให้เหลือภาพที่ขึ้นเวลา start จนถึงชุดที่ปิดภาพนั้นตอน end เริ่มจากต้นยุคของภาพ เพราะวัตถุอาจนิยามไว้ในชุดก่อนหน้า
/// เลือกจากเวลา ไม่ใช่ลำดับชุด เพราะไฟล์จริงส่งภาพเดิมซ้ำได้หลายชุด (เปลี่ยนจานสี จุดเริ่มอ่าน) ตัวแปลงนับเป็นภาพเดียว
pub(crate) fn sup_cut(data: &[u8], start: f64, end: Option<f64>) -> Option<Vec<u8>> {
    let sets = sup_sets(data);
    let near = |a: f64, b: f64| (a - b).abs() < 0.0015;
    let j = sets.iter().position(|s| s.2 && near(s.4, start))?;
    let e = (0..=j).rev().find(|&k| sets[k].3).unwrap_or(0);
    let k = end
        .and_then(|te| (j + 1..sets.len()).find(|&k| near(sets[k].4, te)))
        .unwrap_or((j + 1).min(sets.len() - 1));
    Some(data[sets[e].0..sets[k].1].to_vec())
}

/// เวลาขึ้นกับเวลาหายของทุกภาพในไฟล์ PGS จากตัวอ่านของตัวดูซับ (subs::parse_sup นับภาพเดิมที่ส่งซ้ำเป็นภาพเดียว ได้เท่ากับ BDSup2Sub++)
/// ตัวอ่านถอดภาพทุกภาพ ไฟล์ 439 ภาพราว 2 วินาที จึงจำผลไว้ข้างไฟล์ที่ดึงมา ไฟล์เปลี่ยนแล้วอ่านใหม่
pub(super) fn sup_shows(work: &Path, src: &Path, data: &[u8]) -> Vec<(f64, Option<f64>)> {
    let meta = std::fs::metadata(src).ok();
    let stamp = format!(
        "{}|{:?}|{:?}",
        src.display(),
        meta.as_ref().map(std::fs::Metadata::len),
        meta.and_then(|m| m.modified().ok())
    );
    let mut h: u64 = 0xcbf29ce484222325;
    for b in stamp.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    let keep = work.join(format!("imgconv-shows-{h:016x}.txt"));
    if let Ok(s) = std::fs::read_to_string(&keep) {
        return s
            .lines()
            .filter_map(|l| {
                let mut it = l.split(' ');
                Some((
                    it.next()?.parse().ok()?,
                    it.next().and_then(|e| e.parse().ok()),
                ))
            })
            .collect();
    }
    let shows: Vec<(f64, Option<f64>)> = crate::subtitle::subs::parse_sup(data)
        .into_iter()
        .map(|s| (s.start, s.end))
        .collect();
    let text: Vec<String> = shows
        .iter()
        .map(|(a, b)| format!("{a} {}", b.map(|b| b.to_string()).unwrap_or_default()))
        .collect();
    let _ = std::fs::write(&keep, text.join("\n"));
    shows
}

/// ชื่อ keep มีได้เฉพาะไฟล์ที่คัดลอกครบ คนถัดไปเห็นชื่อนี้แล้วใช้เลย · ล้มกลางทางไม่เหลือไฟล์ครึ่งเดียว (AUDIT รอบ 2 ข้อ 40)
fn keep_copy(from: &Path, keep: &Path) -> Result<(), String> {
    let part = keep.with_extension("sup.part");
    std::fs::copy(from, &part)
        .and_then(|_| std::fs::rename(&part, keep))
        .map_err(|e| {
            let _ = std::fs::remove_file(&part);
            e.to_string()
        })
}

/// แทร็ก PGS ในหนังดึงออกมาครั้งเดียวแล้วเก็บไว้ ภาพตัวอย่างครั้งต่อไปไม่ต้องอ่านหนังทั้งไฟล์อีก · ไฟล์หนังเปลี่ยน (ขนาดหรือเวลาแก้ไข) ดึงใหม่
pub(super) fn sup_source(
    tools: &Path,
    work: &Path,
    req: &ImgReq,
    cancel: &dyn Fn() -> bool,
) -> Result<PathBuf, String> {
    let src = PathBuf::from(&req.src);
    if !req.in_movie {
        return Ok(src);
    }
    let meta =
        std::fs::metadata(&src).map_err(|_| "หาไฟล์ต้นทางไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string())?;
    let stamp = format!(
        "{}|{}|{}|{}|{:?}",
        req.src,
        req.tid,
        req.ff,
        meta.len(),
        meta.modified().ok()
    );
    let mut h: u64 = 0xcbf29ce484222325;
    for b in stamp.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    let keep = work.join(format!("imgconv-src-{h:016x}.sup"));
    // ปรับตัวเลือกระหว่างดึงครั้งแรก คำขอใหม่รอผลของงานแรก ไม่อ่านหนังซ้อนกัน (BUGS ข้อ 1526)
    let Some(_turn) = crate::app::turn::take(&keep.to_string_lossy(), cancel) else {
        return Err("stopped".into());
    };
    if keep.exists() {
        return Ok(keep);
    }
    // คำขอแรกดึงจนจบแม้ตัวเลือกเปลี่ยนแล้ว ผลใช้กับทุกตัวเลือกได้ หยุดแล้วเริ่มใหม่ทุกครั้งจะช้ากว่า
    let (input, _tmp) = input_file(tools, work, req, &|| false)?;
    keep_copy(&input, &keep)?;
    // เก็บไว้ 3 แทร็กล่าสุด
    let mut v: Vec<(std::time::SystemTime, PathBuf)> = std::fs::read_dir(work)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with("imgconv-src-") && e.path() != keep)
        .map(|e| {
            (
                e.metadata()
                    .and_then(|m| m.modified())
                    .unwrap_or(std::time::UNIX_EPOCH),
                e.path(),
            )
        })
        .collect();
    v.sort_by_key(|x| std::cmp::Reverse(x.0));
    for (_, p) in v.into_iter().skip(2) {
        let _ = std::fs::remove_file(p);
    }
    Ok(keep)
}

#[cfg(test)]
#[path = "preview_sup_tests.rs"]
mod tests;
