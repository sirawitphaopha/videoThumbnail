//! ซับรูป ถอดภาพจาก PGS VobSub และทางเดิมที่ให้ ffmpeg วาด เขียนภาพ ตัดหมึก
//! แยกจาก subs/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;
use crate::app::lock::LockExt;

// ---------------------------------------------------------------- ซับรูป

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SubImg {
    pub n: usize,
    pub start: f64,
    pub end: Option<f64>,
    pub w: u32,
    pub h: u32,
    /// ขนาดภาพเต็มของซับ (จอที่ซับวางอยู่)
    pub canvas: [u32; 2],
    /// ตำแหน่งบนจอ x y
    pub at: [u32; 2],
    /// ซับบังคับ (forced) · ซับรูปที่ ffmpeg วาดให้ไม่รู้ค่านี้ เป็น false
    #[serde(default)]
    pub forced: bool,
    #[serde(skip)]
    pub file: PathBuf,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ImgPage {
    pub total: usize,
    /// ภาพที่ไฟล์บอกว่ามีแต่อ่านไม่ได้
    pub broken: usize,
    /// ไฟล์ขาดท้าย ภาพหลังจากที่เห็นอ่านไม่ได้
    pub cut: bool,
    pub items: Vec<ImgItem>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ImgItem {
    #[serde(flatten)]
    pub img: SubImg,
    /// data URL ของภาพที่ครอปแล้ว
    pub png: String,
}

pub(crate) fn cache_key(path: &Path, ff: u64) -> String {
    let meta = std::fs::metadata(path).ok();
    let mt = meta
        .as_ref()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs());
    let mut h: u64 = 1469598103934665603;
    for b in format!(
        "{}|{}|{}|{ff}",
        path.display(),
        meta.map_or(0, |m| m.len()),
        mt
    )
    .bytes()
    {
        h ^= b as u64;
        h = h.wrapping_mul(1099511628211);
    }
    format!("{h:016x}")
}

/// ถอดซับรูปทั้งแทร็กเป็นภาพ · ใช้ผลที่ถอดไว้แล้วถ้ามี
/// ซับรูปที่กำลังถอดอยู่ (ตาม cache_key) · คำขอที่สองของซับเดียวกันรอผลของงานแรก ไม่ลบโฟลเดอร์แล้วถอดซ้อน
/// (ผู้ช่วยตรวจขั้น 10 ข้อ 5 · เดิมปิดหน้าต่างแล้วเปิดซ้ำระหว่างถอด ffmpeg สองตัวเขียนโฟลเดอร์เดียวกัน ผลที่เก็บไว้เพี้ยนถาวร)
static IMG_BUSY: std::sync::OnceLock<std::sync::Mutex<std::collections::HashSet<String>>> =
    std::sync::OnceLock::new();
struct BusyGuard(String);
impl Drop for BusyGuard {
    fn drop(&mut self) {
        IMG_BUSY
            .get_or_init(Default::default)
            .lock_or_recover()
            .remove(&self.0);
    }
}

/// ตัดภาพให้เหลือเฉพาะตัวหนังสือแล้วเผื่อขอบ 4 จุด · ภาพที่ PGS กับ VobSub ให้มามีขอบใสรอบตัวหนังสือ หน้าจอวางภาพที่ตำแหน่งเดิม
/// ภาพไม่มีหมึกเลยคืน None
pub(crate) fn crop_ink(
    img: &image::RgbaImage,
    at: (u32, u32),
    canvas: (u32, u32),
) -> Option<((u32, u32), image::RgbaImage)> {
    let (iw, ih) = img.dimensions();
    let (mut x0, mut y0, mut x1, mut y1) = (iw, ih, 0u32, 0u32);
    for (x, y, p) in img.enumerate_pixels() {
        if p[3] > 8 {
            x0 = x0.min(x);
            y0 = y0.min(y);
            x1 = x1.max(x);
            y1 = y1.max(y);
        }
    }
    if x1 < x0 {
        return None;
    }
    let pad = 4u32;
    let (cx, cy) = (
        (at.0 + x0).saturating_sub(pad),
        (at.1 + y0).saturating_sub(pad),
    );
    let (ex, ey) = (
        (at.0 + x1 + pad + 1).min(canvas.0.max(at.0 + iw)),
        (at.1 + y1 + pad + 1).min(canvas.1.max(at.1 + ih)),
    );
    let mut out = image::RgbaImage::new(ex - cx, ey - cy);
    image::imageops::overlay(
        &mut out,
        img,
        at.0 as i64 - cx as i64,
        at.1 as i64 - cy as i64,
    );
    Some(((cx, cy), out))
}

/// เขียนภาพซับทีละไฟล์แบบสี่เธรดพร้อมกัน · on บอกสัดส่วนที่เขียนแล้ว 0–1 ทุก 1% (BUGS ข้อ 151)
/// ซับยาวเป็นพันภาพ เขียนทีละไฟล์ทีละภาพช่วงนี้ไม่มีความคืบหน้า แถบค้าง 100% ระหว่างที่ยังเขียนภาพอยู่
/// on ถูกเรียกจากเธรดที่เรียกฟังก์ชันนี้เท่านั้น (ตัวรับความคืบหน้าไม่ต้องข้ามเธรดได้)
pub(crate) fn save_pngs(
    items: Vec<(PathBuf, image::RgbaImage)>,
    on: &dyn Fn(f64),
) -> Result<(), String> {
    let total = items.len();
    if total == 0 {
        return Ok(());
    }
    let threads = std::thread::available_parallelism()
        .map_or(2, std::num::NonZero::get)
        .clamp(1, 4);
    let mut lanes: Vec<Vec<(PathBuf, image::RgbaImage)>> =
        (0..threads).map(|_| Vec::new()).collect();
    for (k, it) in items.into_iter().enumerate() {
        lanes[k % threads].push(it);
    }
    let (tx, rx) = std::sync::mpsc::channel::<Result<(), String>>();
    std::thread::scope(|sc| {
        for lane in lanes {
            let tx = tx.clone();
            sc.spawn(move || {
                for (f, img) in lane {
                    // เขียนไฟล์ชั่วคราวแล้วแทนทีเดียว · วาดสีใหม่ทับภาพเดิมระหว่างที่ตัวอ่านเปิดไฟล์เดียวกันอยู่ ตัวอ่านไม่ได้ไฟล์ครึ่งไฟล์ (ผู้ช่วยตรวจทาน R1)
                    let tmp = f.with_extension("png.part");
                    let r = img
                        .save_with_format(&tmp, image::ImageFormat::Png)
                        .and_then(|_| std::fs::rename(&tmp, &f).map_err(image::ImageError::IoError))
                        .map_err(|e| {
                            let _ = std::fs::remove_file(&tmp);
                            format!("เก็บภาพซับไม่ได้ {e}")
                        });
                    let bad = r.is_err();
                    if tx.send(r).is_err() || bad {
                        return;
                    }
                }
            });
        }
        drop(tx);
        let (mut done, mut last) = (0usize, usize::MAX);
        for r in rx {
            r?;
            done += 1;
            let pct = done * 100 / total;
            if pct != last {
                last = pct;
                on(done as f64 / total as f64);
            }
        }
        if done < total {
            return Err("เก็บภาพซับไม่ครบ".to_string());
        }
        Ok(())
    })
}

/// ถอดแบบไม่รายงานความคืบหน้า ใช้ในเทส
#[cfg(test)]
pub fn images(tools: &Path, work: &Path, path: &Path, ff: u64) -> Result<Vec<SubImg>, String> {
    images_with(tools, work, path, ff, &|_| {})
}

/// ถอดซับรูปทั้งแทร็กพร้อมบอกความคืบหน้า 0–100 · หนังยาวส่วนที่นานคืออ่านไฟล์หนังทั้งไฟล์ (BUGS ข้อ 144)
pub fn images_with(
    tools: &Path,
    work: &Path,
    path: &Path,
    ff: u64,
    on: &dyn Fn(f64),
) -> Result<Vec<SubImg>, String> {
    // ซับ HD DVD ffmpeg อ่านไม่ได้ ถอดจากไฟล์ PGS ที่ BDSup2Sub++ แปลงไว้ในโฟลเดอร์ทำงานแทน (BUGS ข้อ 129)
    // กุญแจตัวหยุดใช้ไฟล์กับแทร็กที่หน้าจอขอ ก่อนแปลงซับ HD DVD ปุ่มยกเลิกส่งค่าชุดเดียวกันมา
    let (stop_path, stop_ff) = (path.to_path_buf(), ff);
    let stop_path = stop_path.as_path();
    let hd;
    let (path, ff) = if crate::subtitle::imgconv::is_hddvd_sup(path) {
        hd = crate::subtitle::imgconv::hddvd_pgs(tools, work, path)?.0;
        (hd.as_path(), 0)
    } else {
        (path, ff)
    };
    let key = cache_key(path, ff);
    // v2 ใส่ -copyts แล้ว ผลที่ถอดไว้ก่อนหน้านี้เวลาเริ่มที่ศูนย์ผิด ใช้ชื่อใหม่ไม่ให้หยิบของเก่า (BUGS ข้อ 125 เจอ 15 พ.ย. 2569)
    // v3 อ่าน VobSub เองและเก็บธงซับบังคับ ผลเก่าของ VobSub เป็นภาพที่ ffmpeg วาด ไม่มีคู่ไฟล์ให้ OCR วาดสีใหม่ (แผน OCR ขั้น 1)
    let dir = picture_shelf::folder(work, &key);
    let idx = dir.join(picture_shelf::INDEX);
    let cached = || -> Option<Vec<SubImg>> {
        let mut v =
            serde_json::from_str::<Vec<SubImg>>(&std::fs::read_to_string(&idx).ok()?).ok()?;
        for i in &mut v {
            i.file = dir.join(format!("c{:06}.png", i.n));
        }
        // ไฟล์ภาพถูกลบไปบางส่วน ถอดใหม่ทั้งชุด เดิมขึ้นเป็นช่องว่างทุกครั้งที่เปิด (BUGS ข้อ 1534)
        if !picture_shelf::whole(&dir, &v) {
            return None;
        }
        picture_shelf::touch(&idx);
        Some(v)
    };
    // คำขอนี้ได้ตัวหยุดของตัวเอง ยกเลิกด้วยไฟล์กับแทร็กเดียวกัน · ไม่ล้างตัวหยุดของรอบที่ยกเลิกไปแล้ว (AUDIT-2026-12-12 ข้อ 22 · BUGS ข้อ 438.5)
    let _stop = crate::subtitle::imgstop::begin(&crate::subtitle::imgstop::key(stop_path, stop_ff));
    let _busy = loop {
        if let Some(v) = cached() {
            return Ok(v);
        }
        if crate::subtitle::vobsub::img_stopped() {
            return Err(crate::subtitle::vobsub::IMG_CANCELLED.into());
        }
        let mut set = IMG_BUSY.get_or_init(Default::default).lock_or_recover();
        if set.insert(key.clone()) {
            break BusyGuard(key.clone());
        }
        drop(set);
        std::thread::sleep(Duration::from_millis(300));
    };
    if let Some(v) = cached() {
        return Ok(v);
    }
    let raw = dir.join("raw");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&raw).map_err(|e| e.to_string())?;
    on(0.0);
    let save = |out: Vec<SubImg>| -> Result<Vec<SubImg>, String> {
        let _ = std::fs::remove_dir_all(&raw);
        let _ = std::fs::write(&idx, serde_json::to_string(&out).unwrap_or_default());
        on(100.0);
        Ok(out)
    };
    // VobSub อ่านเองตามตำแหน่งในไฟล์ .idx (BUGS ข้อ 144) · ล้มกลางทางบอกสาเหตุ ไม่ไปวาดด้วย ffmpeg ซ้ำอีกรอบที่นานกว่า
    if let Some(out) = images_from_vobsub(tools, &dir, path, ff, on).inspect_err(|_| {
        let _ = std::fs::remove_dir_all(&dir);
    })? {
        return save(out);
    }
    // ซับ PGS อ่านจากไฟล์ .sup ตรง ๆ เร็วกว่าให้ ffmpeg วาดภาพเต็มจอหลายเท่า · ชนิดอื่นหรืออ่านไม่ได้ใช้ทางเดิมข้างล่าง
    if let Some(out) = images_from_sup(tools, &dir, path, ff, on) {
        return save(out);
    }
    // ยกเลิกระหว่างลอกแทร็ก ทางเร็วคืน None ไม่ไปวาดด้วย ffmpeg ต่อ
    if crate::subtitle::vobsub::img_stopped() {
        let _ = std::fs::remove_dir_all(&dir);
        return Err(crate::subtitle::vobsub::IMG_CANCELLED.into());
    }
    let out = images_by_render(tools, &dir, &raw, path, ff, on).inspect_err(|_| {
        let _ = std::fs::remove_dir_all(&dir);
    })?;
    save(out)
}

/// ทางเดิม ให้ ffmpeg วาดซับแบบ sub2video เป็นภาพเต็มจอทุกครั้งที่ซับเปลี่ยน แล้วหากรอบตัวหนังสือ · ใช้กับ DVB DivX และไฟล์ที่ทางเร็วอ่านไม่ได้
pub(crate) fn images_by_render(
    tools: &Path,
    dir: &Path,
    raw: &Path,
    path: &Path,
    ff: u64,
    on: &dyn Fn(f64),
) -> Result<Vec<SubImg>, String> {
    // sub2video ได้ภาพทุกครั้งที่ซับเปลี่ยน · showinfo บอกเวลาของแต่ละภาพ
    // -copyts คงเวลาจริงของไฟล์ เดิมไม่ใส่ ffmpeg เลื่อนภาพแรกให้เริ่มที่ศูนย์ ซับที่ภาพแรกอยู่ 2:12.48 ขึ้นว่า 0:00.0 (เจอตอนทำหน้าต่างแปลงซับภาพ 15 พ.ย. 2569)
    // -progress pipe:1 บอกเวลาที่อ่านถึงทางช่องออก ใช้คิดเปอร์เซ็นต์ (BUGS ข้อ 144) · showinfo ยังออกทางช่องผิดพลาดเหมือนเดิม
    let args: Vec<OsString> = vec![
        "-v".into(),
        "info".into(),
        "-nostdin".into(),
        "-nostats".into(),
        "-progress".into(),
        "pipe:1".into(),
        "-copyts".into(),
        "-i".into(),
        path.into(),
        "-filter_complex".into(),
        format!("[0:{ff}]format=rgba,showinfo[v]").into(),
        "-map".into(),
        "[v]".into(),
        "-fps_mode".into(),
        "passthrough".into(),
        "-f".into(),
        "image2".into(),
        raw.join("%06d.png").into(),
    ];
    let (whole, tail, log) = crate::subtitle::vobsub::run_progress(
        tools,
        "ffmpeg",
        &args,
        duration_of(tools, path),
        &|p| on(p * 0.9),
    )?;
    // อ่านหนังไม่จบได้ภาพครึ่งเรื่อง เก็บไว้ใช้ต่อแล้วเปิดกี่ครั้งก็ได้ครึ่งเดียวโดยไม่รู้ (BUGS ข้อ 1526)
    if !whole {
        return Err(format!(
            "อ่านซับรูปไม่จบ จึงไม่เก็บผลไว้  {}",
            crate::app::tools::explain_fail("ffmpeg", &tail, None).line()
        ));
    }
    let times: Vec<f64> = log
        .lines()
        .filter(|l| l.contains("Parsed_showinfo") && l.contains(" n:"))
        .filter_map(|l| {
            let p = l.split("pts_time:").nth(1)?;
            p.split_whitespace().next()?.parse::<f64>().ok()
        })
        .collect();
    if times.is_empty() {
        let _ = std::fs::remove_dir_all(dir);
        return Err(format!(
            "ถอดซับรูปไม่ได้  {}",
            log.lines()
                .rfind(|l| l.contains("rror"))
                .unwrap_or("ffmpeg ไม่ได้ภาพ")
        ));
    }
    let mut out: Vec<SubImg> = Vec::new();
    let mut last_sig: Option<(u32, u32, u32, u32, u64)> = None;
    for (i, &t) in times.iter().enumerate() {
        let f = raw.join(format!("{:06}.png", i + 1));
        let img = image::open(&f)
            .map_err(|e| format!("ภาพซับที่ {} จาก {} อ่านไม่ได้ {e}", i + 1, times.len()))?;
        let img = img.to_rgba8();
        let (w, h) = img.dimensions();
        let (mut x0, mut y0, mut x1, mut y1) = (w, h, 0u32, 0u32);
        let mut sum: u64 = 0;
        for (x, y, p) in img.enumerate_pixels() {
            if p[3] > 8 {
                x0 = x0.min(x);
                y0 = y0.min(y);
                x1 = x1.max(x);
                y1 = y1.max(y);
                sum = sum
                    .wrapping_add((p[0] as u64) ^ ((p[1] as u64) << 8) ^ ((p[2] as u64) << 16))
                    .wrapping_add((x as u64) << 32 ^ y as u64);
            }
        }
        // ภาพว่างคือตอนซับหาย · ปิดภาพก่อนหน้า
        if x1 < x0 {
            if let Some(prev) = out.last_mut()
                && prev.end.is_none()
            {
                prev.end = Some(t);
            }
            last_sig = None;
            continue;
        }
        let sig = (x0, y0, x1, y1, sum);
        // ภาพเดิมซ้ำ (ซับเดิมยังขึ้นอยู่) ไม่นับเป็นภาพใหม่
        if last_sig == Some(sig) {
            continue;
        }
        if let Some(prev) = out.last_mut()
            && prev.end.is_none()
        {
            prev.end = Some(t);
        }
        last_sig = Some(sig);
        let pad = 4;
        let (cx, cy) = (x0.saturating_sub(pad), y0.saturating_sub(pad));
        let (cw, ch) = ((x1 + pad + 1).min(w) - cx, (y1 + pad + 1).min(h) - cy);
        let crop = image::imageops::crop_imm(&img, cx, cy, cw, ch).to_image();
        let n = out.len() + 1;
        let file = dir.join(format!("c{n:06}.png"));
        crop.save(&file).map_err(|e| format!("เก็บภาพซับไม่ได้ {e}"))?;
        out.push(SubImg {
            n,
            start: (t * 1000.0).round() / 1000.0,
            end: None,
            w: cw,
            h: ch,
            canvas: [w, h],
            at: [cx, cy],
            forced: false,
            file,
        });
    }
    // ภาพสุดท้ายที่ไม่มีภาพว่างตามมา หรือเวลาจบห่างเกิน 60 วินาที (ภาพปิดท้ายไฟล์) ไม่รู้เวลาจบ
    for i in &mut out {
        if let Some(e) = i.end {
            if e - i.start > 60.0 || e < i.start {
                i.end = None;
            } else {
                i.end = Some((e * 1000.0).round() / 1000.0);
            }
        }
    }
    let _ = std::fs::remove_dir_all(raw);
    Ok(out)
}
