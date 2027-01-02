//! ซับรูป VobSub อ่านเอง เก็บภาพ วาดสีใหม่ ภาพตัวอย่างสีของหน้าต่าง OCR
//! แยกจาก subs/picture.rs ที่ยาว 456 บรรทัด (BUGS ข้อ 342 กฎแบ่งไฟล์ข้อ 173) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน · images_from_vobsub เปิดเป็น pub(crate) ให้ picture.rs เรียก
use super::*;

/// ซับรูป VobSub อ่านเอง (vobsub.rs) · ไฟล์ .idx กับ .sub ที่เปิดตรงอ่านทันที · ซับในหนังดึงคู่ไฟล์ออกมาเก็บในโฟลเดอร์ของผลก่อน
/// คู่ไฟล์ที่ดึงมาเก็บไว้กับภาพ (track.idx track.sub) ให้ OCR วาดภาพใหม่ด้วยสีที่เลือกได้ ไม่ต้องดึงจากหนังซ้ำ · ไม่ใช่ VobSub คืน Ok(None)
pub(crate) fn images_from_vobsub(
    tools: &Path,
    dir: &Path,
    path: &Path,
    ff: u64,
    on: &dyn Fn(f64),
) -> Result<Option<Vec<SubImg>>, String> {
    let (idx, sub) = if let (Some(pair), 0) = (crate::subtitle::vobsub::pair_of(path), ff) {
        pair
    } else if crate::subtitle::vobsub::is_vobsub_stream(tools, path, ff) {
        crate::subtitle::vobsub::extract_pair(tools, dir, path, ff, &|p| on(p * 0.8))?
    } else {
        return Ok(None);
    };
    let data = std::fs::read(&sub).map_err(|e| format!("อ่านไฟล์ .sub ไม่ได้ {e}"))?;
    // ไม่มี .idx หรือ .idx ไม่มีเวลา ใช้เวลาจากในไฟล์ .sub (BUGS ข้อ 326.4)
    let file = crate::subtitle::vobsub::idx_or_sub(&idx, &data, |t| decode_text(t).0);
    let t0 = std::time::Instant::now();
    let got = crate::subtitle::vobsub::read(&file, &data, 0, &|p| on(80.0 + p * 0.05));
    let shows = got.shows;
    if shows.is_empty() {
        return Err("อ่านภาพในซับ VobSub ไม่ได้สักภาพ ไฟล์ .sub อาจไม่ตรงกับไฟล์ .idx".into());
    }
    let t1 = t0.elapsed();
    let out = save_vob_shows(dir, &shows, None, &|f| on(85.0 + f * 15.0));
    // เวลาของแต่ละช่วงไว้ไล่ข้อ 151 ตอนพี่กันลองกับไฟล์จริง (ขึ้นในบันทึกของโหมดพัฒนา)
    eprintln!(
        "[ซับรูป VobSub] {} ภาพ อ่าน {:?} เก็บภาพ {:?}",
        shows.len(),
        t1,
        t0.elapsed() - t1
    );
    if got.broken > 0 {
        std::fs::write(dir.join(BROKEN), got.broken.to_string()).map_err(|e| e.to_string())?;
    }
    out.map(Some)
}

/// จำนวนภาพที่อ่านไม่ได้ เก็บข้างรายการภาพ
const BROKEN: &str = "broken.txt";

/// ซับที่ถอดไว้แล้วขาดไปกี่ภาพ · ไฟล์ขาดท้ายเดิมขึ้นเหมือนครบ (BUGS ข้อ 1526)
pub fn broken_of(work: &Path, path: &Path, ff: u64) -> usize {
    let dir = picture_shelf::folder(work, &cache_key(path, ff));
    let said = std::fs::read_to_string(dir.join(BROKEN)).ok();
    said.and_then(|n| n.trim().parse().ok()).unwrap_or(0)
}

/// ป้ายว่าไฟล์ซับขาดท้าย เก็บข้างรายการภาพ
pub(super) const CUT: &str = "cut.txt";

/// ซับที่ถอดไว้แล้วมาจากไฟล์ที่ขาดท้ายไหม · เดิมดูเหมือนซับจบแค่นั้น (BUGS ข้อ 1534)
pub fn cut_of(work: &Path, path: &Path, ff: u64) -> bool {
    picture_shelf::folder(work, &cache_key(path, ff))
        .join(CUT)
        .exists()
}

/// จำนวนภาพต่อชุดที่เขียนลงดิสก์
pub(super) const AT_ONCE: usize = 64;

/// ภาพที่วาดด้วยสีที่ผู้ใช้เลือก กับตำแหน่ง · ครอปแล้วว่างใช้ทั้งกรอบ
fn tinted(
    s: &crate::subtitle::vobsub::VobShow,
    colors: [[u8; 4]; 4],
) -> ((u32, u32), image::RgbaImage) {
    let full = s.picture(Some(colors));
    crop_ink(&full, s.at, s.canvas).unwrap_or((s.at, full))
}

/// เก็บภาพของ VobSub ทีละภาพเป็น c000001.png · ภาพที่ครอปด้วยสีจากจานสีแล้วว่างตัดทิ้ง (ลำดับภาพจึงตรงกันทุกครั้ง)
/// custom สีสี่ช่องที่ผู้ใช้เลือก (พื้น ตัว เน้น 1 เน้น 2) วาดใหม่จากข้อมูลดิบ ครอปแล้วว่างใช้ทั้งกรอบ
pub(crate) fn save_vob_shows(
    dir: &Path,
    shows: &[crate::subtitle::vobsub::VobShow],
    custom: Option<[[u8; 4]; 4]>,
    on: &dyn Fn(f64),
) -> Result<Vec<SubImg>, String> {
    let mut out = Vec::with_capacity(shows.len());
    // เขียนเป็นชุด ภาพที่วาดแล้วอยู่ในแรมไม่เกินชุดเดียว
    let mut pics = Vec::with_capacity(AT_ONCE);
    let mut n = 0usize;
    for (k, s) in shows.iter().enumerate() {
        if pics.len() >= AT_ONCE {
            save_pngs(std::mem::take(&mut pics), &|_| {})?;
            on(k as f64 / shows.len() as f64);
        }
        let Some(plain) = crop_ink(&s.picture(None), s.at, s.canvas) else {
            continue;
        };
        n += 1;
        let (at, img) = custom.map_or(plain, |c| tinted(s, c));
        let f = dir.join(format!("c{n:06}.png"));
        let r = |v: f64| (v * 1000.0).round() / 1000.0;
        out.push(SubImg {
            n,
            start: r(s.start),
            end: s.end.map(r),
            w: img.width(),
            h: img.height(),
            canvas: [s.canvas.0, s.canvas.1],
            at: [at.0, at.1],
            forced: s.forced,
            file: f.clone(),
        });
        pics.push((f, img));
    }
    save_pngs(pics, &|_| {})?;
    on(1.0);
    Ok(out)
}

/// คู่ไฟล์ .idx .sub กับโฟลเดอร์ภาพของซับรูปที่เปิด · ไฟล์ .idx ที่เปิดตรงใช้คู่เดิม ซับในหนังใช้คู่ที่ดึงเก็บไว้ตอนถอดภาพ (ไม่ดึงจากหนังซ้ำ)
fn vob_pair(work: &Path, path: &Path, ff: u64) -> Result<(PathBuf, PathBuf, PathBuf), String> {
    let dir = picture_shelf::folder(work, &cache_key(path, ff));
    let (i, s) = match (crate::subtitle::vobsub::pair_of(path), ff) {
        (Some(p), 0) => p,
        _ => (dir.join("track.idx"), dir.join("track.sub")),
    };
    // ไฟล์ .sub ที่ไม่มี .idx คู่ใช้ได้ (BUGS ข้อ 326.4) จึงเช็กแค่ไฟล์ .sub
    if !s.is_file() {
        return Err("ซับนี้ไม่ใช่ VobSub หรือยังไม่ได้อ่านภาพ เปิดซับใหม่ในหน้า OCR".into());
    }
    Ok((i, s, dir))
}

pub(crate) fn vob_shows(
    idx: &Path,
    sub: &Path,
) -> Result<Vec<crate::subtitle::vobsub::VobShow>, String> {
    let data = std::fs::read(sub).map_err(|e| format!("อ่านไฟล์ .sub ไม่ได้ {e}"))?;
    let file = crate::subtitle::vobsub::idx_or_sub(idx, &data, |t| decode_text(t).0);
    Ok(crate::subtitle::vobsub::read(&file, &data, 0, &|_| {}).shows)
}

/// วาดภาพทั้งไฟล์ของ VobSub ใหม่ด้วยสีที่เลือก (None กลับไปใช้จานสีของไฟล์) เขียนทับภาพชั่วคราวกับรายการภาพ · ตาม PickVobSubColors แล้ว RefreshOcrSubtitleItemBitmaps
pub fn vobsub_recolor(
    work: &Path,
    path: &Path,
    ff: u64,
    custom: Option<[[u8; 4]; 4]>,
) -> Result<Vec<SubImg>, String> {
    let (i, s, dir) = vob_pair(work, path, ff)?;
    let shows = vob_shows(&i, &s)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let out = save_vob_shows(&dir, &shows, custom, &|_| {})?;
    std::fs::write(
        dir.join(picture_shelf::INDEX),
        serde_json::to_string(&out).unwrap_or_default(),
    )
    .map_err(|e| e.to_string())?;
    Ok(out)
}

/// ภาพตัวอย่างลำดับ n ที่วาดด้วยสีที่เลือก ไม่เขียนทับรายการ · หน้าต่างสีของ VobSub
/// ทำในหน่วยความจำ เดิมทุกคำขอเขียนไฟล์ชื่อเดียวกัน ลากสีเร็ว ๆ ได้ภาพของสีก่อนหน้า (BUGS ข้อ 1534)
pub fn vobsub_preview(
    work: &Path,
    path: &Path,
    ff: u64,
    n: usize,
    custom: Option<[[u8; 4]; 4]>,
) -> Result<String, String> {
    let (i, s, _) = vob_pair(work, path, ff)?;
    let shows = vob_shows(&i, &s)?;
    let (show, (_, plain)) = shows
        .iter()
        .filter_map(|s| Some((s, crop_ink(&s.picture(None), s.at, s.canvas)?)))
        .nth(n.max(1) - 1)
        .ok_or("ไม่มีภาพลำดับนี้")?;
    let img = custom.map_or(plain, |c| tinted(show, c).1);
    let mut png = std::io::Cursor::new(vec![]);
    img.write_to(&mut png, image::ImageFormat::Png)
        .map_err(|e| format!("ทำภาพตัวอย่างไม่ได้ {e}"))?;
    Ok(format!(
        "data:image/png;base64,{}",
        crate::audio::audiograph::b64(png.get_ref())
    ))
}
