//! อ่านไฟล์ซับรูป .sup (PGS) เป็นภาพทีละภาพ ถอดรหัส RLE ตามจานสี เวลาแสดง และแปลงทั้งไฟล์เป็นภาพ PNG
//! แยกจาก subtitle/subs/picture.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R6 (BUGS ข้อ 977.6) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ภาพซับหนึ่งภาพที่อ่านจากไฟล์ .sup · ตำแหน่งบนจอกับภาพเฉพาะกรอบที่มีตัวหนังสือ
/// forced คือซับบังคับ (ธงในส่วนองค์ประกอบของ PGS) ไว้ใช้กับตัวกรองเฉพาะซับบังคับของ OCR
pub struct SupShow {
    pub start: f64,
    pub end: Option<f64>,
    pub canvas: (u32, u32),
    pub at: (u32, u32),
    pub img: image::RgbaImage,
    pub forced: bool,
}

/// ถอดภาพตามแบบ RLE ของ PGS · ไบต์ไม่ศูนย์คือสีหนึ่งจุด · 0 ตามด้วยตัวบอกความยาวและสี · 0 0 จบแถว
pub(super) fn pgs_rle(data: &[u8], w: usize, h: usize, pal: &[[u8; 4]; 256]) -> image::RgbaImage {
    let mut img = image::RgbaImage::new(w as u32, h as u32);
    let (mut x, mut y, mut i) = (0usize, 0usize, 0usize);
    let mut put = |x: &mut usize, y: usize, n: usize, c: u8| {
        for _ in 0..n {
            if *x < w && y < h {
                img.put_pixel(*x as u32, y as u32, image::Rgba(pal[c as usize]));
            }
            *x += 1;
        }
    };
    while i < data.len() && y < h {
        let b = data[i];
        i += 1;
        if b != 0 {
            put(&mut x, y, 1, b);
            continue;
        }
        let Some(&f) = data.get(i) else { break };
        i += 1;
        if f == 0 {
            x = 0;
            y += 1;
            continue;
        }
        let mut n = (f & 0x3F) as usize;
        if f & 0x40 != 0 {
            let Some(&lo) = data.get(i) else { break };
            i += 1;
            n = (n << 8) | lo as usize;
        }
        let c = if f & 0x80 != 0 {
            let Some(&c) = data.get(i) else { break };
            i += 1;
            c
        } else {
            0
        };
        put(&mut x, y, n, c);
    }
    img
}

/// ภาพหนึ่งชิ้นในชุดแสดง
struct Shown {
    id: u16,
    x: u32,
    y: u32,
    /// เปิดให้เห็นแค่ส่วนนี้ของภาพ ซ้าย บน กว้าง สูง
    part: Option<[u32; 4]>,
}

impl Shown {
    /// แผ่นที่ค่อย ๆ เปิดข้อความใช้ภาพใหญ่ภาพเดียวแล้วเลื่อนกรอบ เดิมเห็นทั้งภาพทุกครั้ง OCR จึงได้ข้อความก่อนเวลา (AUDIT รอบ 2 ข้อ 44 · BUGS ข้อ 1533)
    /// กรอบว่างหรืออยู่นอกภาพคือไม่เห็นอะไร
    fn cut(&self, img: image::RgbaImage) -> Option<image::RgbaImage> {
        let Some([x, y, w, h]) = self.part else {
            return Some(img);
        };
        let wide = w.min(img.width().saturating_sub(x));
        let tall = h.min(img.height().saturating_sub(y));
        (wide > 0 && tall > 0).then(|| image::imageops::crop_imm(&img, x, y, wide, tall).to_image())
    }
}

/// อ่านไฟล์ซับรูป PGS (.sup) ตรง ๆ ได้ภาพกับเวลาจากในไฟล์ · ไม่ต้องให้ ffmpeg วาดภาพเต็มจอทุกครั้งที่ซับเปลี่ยน
/// เดิมเปิดดูซับ PGS ของหนังหนึ่งเรื่องนานมาก (พี่กันทัก 15 พ.ย. 2569 "เราเปิดดู PGS นานมากกก")
/// ภาพที่เหมือนภาพก่อนหน้า (แสดงซ้ำ) รวมเป็นภาพเดียว · สีแปลงตาม BT.709 เมื่อจอสูงตั้งแต่ 720 นอกนั้น BT.601 แบบ pgs::rgb_of
pub fn parse_sup(data: &[u8]) -> Vec<SupShow> {
    let mut out = vec![];
    read_sup(data, &mut |s| out.push(s));
    out
}

/// แบบเดียวกัน แต่ส่งทีละภาพเมื่อรู้เวลาจบ ไม่ถือทุกภาพไว้ในแรม สองพันภาพเคยกินเกิน 1 GB (BUGS ข้อ 1534)
/// คืนว่าอ่านถึงท้ายไฟล์ไหม · ไฟล์เสียกลางทาง โหลดมาไม่ครบ หรือชุดแสดงสุดท้ายไม่มีตัวปิดได้ false
pub(crate) fn read_sup(data: &[u8], give: &mut dyn FnMut(SupShow)) -> bool {
    let be16 = |p: &[u8], i: usize| -> usize {
        p.get(i..i + 2)
            .map_or(0, |b| ((b[0] as usize) << 8) | b[1] as usize)
    };
    // ภาพล่าสุด ยังไม่ส่งจนกว่าจะรู้ว่าจบเมื่อไร หรือต่อเวลาด้วยภาพเดิม
    let mut last: Option<SupShow> = None;
    let mut pals: std::collections::HashMap<u8, [[u8; 4]; 256]> = Default::default();
    let mut objs: std::collections::HashMap<u16, (usize, usize, Vec<u8>)> = Default::default();
    // องค์ประกอบของชุดแสดงที่กำลังอ่าน (เวลา จอ จานสี และวัตถุพร้อมตำแหน่ง)
    type Pcs = (f64, (u32, u32), u8, Vec<Shown>, bool);
    let mut pcs: Option<Pcs> = None;
    let mut i = 0usize;
    // ชุดแสดงล่าสุดปิดด้วย END แล้ว
    let mut closed = true;
    while i + 13 <= data.len() {
        if &data[i..i + 2] != b"PG" {
            break;
        }
        let pts = u32::from_be_bytes([data[i + 2], data[i + 3], data[i + 4], data[i + 5]]) as f64
            / 90000.0;
        let kind = data[i + 10];
        let size = be16(data, i + 11);
        let Some(p) = data.get(i + 13..i + 13 + size) else {
            break;
        };
        i += 13 + size;
        closed = kind == 0x80;
        match kind {
            0x16 => {
                let (w, h) = (be16(p, 0) as u32, be16(p, 2) as u32);
                let pal_id = p.get(9).copied().unwrap_or(0);
                let n = p.get(10).copied().unwrap_or(0) as usize;
                let mut list = Vec::new();
                let mut forced = false;
                let mut o = 11;
                for _ in 0..n {
                    if o + 8 > p.len() {
                        break;
                    }
                    let id = be16(p, o) as u16;
                    let cropped = p[o + 3] & 0x80 != 0;
                    forced |= p[o + 3] & 0x40 != 0;
                    let at = |n: usize| be16(p, o + n) as u32;
                    list.push(Shown {
                        id,
                        x: at(4),
                        y: at(6),
                        part: cropped.then(|| [at(8), at(10), at(12), at(14)]),
                    });
                    o += if cropped { 16 } else { 8 };
                }
                pcs = Some((pts, (w, h), pal_id, list, forced));
            }
            0x14 => {
                let bt709 = pcs.as_ref().is_none_or(|c| c.1.1 >= 720);
                let id = p.first().copied().unwrap_or(0);
                let pal = pals.entry(id).or_insert([[0; 4]; 256]);
                for e in p.get(2..).unwrap_or(&[]).as_chunks::<5>().0 {
                    let [r, g, b] = crate::subtitle::pgs::rgb_of(e[1], e[2], e[3], bt709);
                    pal[e[0] as usize] = [r, g, b, e[4]];
                }
            }
            0x15 => {
                let id = be16(p, 0) as u16;
                let seq = p.get(3).copied().unwrap_or(0);
                if seq & 0x80 != 0 {
                    let (w, h) = (be16(p, 7), be16(p, 9));
                    // ไฟล์เสียบอกขนาดเป็นขยะได้ถึง 65535 × 65535 จองหน่วยความจำไม่ได้แล้วโปรแกรมปิดตัว · ข้ามวัตถุที่ใหญ่เกินจอ 4K (ผู้ช่วยตรวจทาน R10)
                    if w == 0 || h == 0 || w > 4096 || h > 2304 {
                        continue;
                    }
                    objs.insert(id, (w, h, p.get(11..).unwrap_or(&[]).to_vec()));
                } else if let Some(o) = objs.get_mut(&id) {
                    o.2.extend_from_slice(p.get(4..).unwrap_or(&[]));
                }
            }
            0x80 => {
                let Some((t, canvas, pal_id, list, forced)) = pcs.take() else {
                    continue;
                };
                // ชุดแสดงที่ไม่มีวัตถุคือซับหาย ปิดภาพก่อนหน้า
                if let Some(prev) = &mut last
                    && prev.end.is_none()
                {
                    prev.end = Some(t);
                }
                if list.is_empty() {
                    continue;
                }
                let pal = pals.get(&pal_id).copied().unwrap_or([[0; 4]; 256]);
                let parts: Vec<(u32, u32, image::RgbaImage)> = list
                    .iter()
                    .filter_map(|one| {
                        let (w, h, d) = objs.get(&one.id)?;
                        Some((one.x, one.y, one.cut(pgs_rle(d, *w, *h, &pal))?))
                    })
                    .collect();
                let (Some(x0), Some(y0), Some(x1), Some(y1)) = (
                    parts.iter().map(|p| p.0).min(),
                    parts.iter().map(|p| p.1).min(),
                    parts.iter().map(|p| p.0 + p.2.width()).max(),
                    parts.iter().map(|p| p.1 + p.2.height()).max(),
                ) else {
                    continue;
                };
                if x1 - x0 > 4096 || y1 - y0 > 2304 {
                    continue;
                }
                let mut img = image::RgbaImage::new(x1 - x0, y1 - y0);
                for (x, y, part) in &parts {
                    image::imageops::overlay(&mut img, part, (*x - x0) as i64, (*y - y0) as i64);
                }
                if img.pixels().all(|p| p[3] <= 8) {
                    continue;
                }
                // ภาพเดิมแสดงซ้ำ (เริ่ม epoch ใหม่) ต่อเวลาภาพเดิม ไม่นับเป็นภาพใหม่
                if let Some(prev) = &mut last
                    && prev.end == Some(t)
                    && prev.at == (x0, y0)
                    && prev.img == img
                {
                    prev.end = None;
                    continue;
                }
                let next = SupShow {
                    start: t,
                    end: None,
                    canvas,
                    at: (x0, y0),
                    img,
                    forced,
                };
                if let Some(done) = last.replace(next) {
                    give(done);
                }
            }
            _ => {}
        }
    }
    if let Some(done) = last {
        give(done);
    }
    // ศูนย์ท้ายไฟล์ไม่ใช่ซับ บางโปรแกรมเติมไว้
    closed
        && data
            .get(i..)
            .is_none_or(|rest| rest.iter().all(|b| *b == 0))
}

/// ความยาวของไฟล์ (วินาที) ไว้คิดเปอร์เซ็นต์ของ ffmpeg · ไม่รู้คืน 0
pub(super) fn duration_of(tools: &Path, path: &Path) -> f64 {
    crate::subtitle::vobsub::stream_codec(tools, path, u64::MAX).1
}

/// ทางเร็วของซับรูป PGS · ลอกแทร็กออกมาเป็น .sup (ไม่ถอดภาพหนัง) แล้วอ่านเอง · อ่านไม่ได้หรือไม่ใช่ PGS คืน None ให้ใช้ทางเดิม
/// การลอกแทร็กอ่านไฟล์หนังทั้งไฟล์ บอกเปอร์เซ็นต์ตามเวลาที่ ffmpeg อ่านถึง (BUGS ข้อ 144)
pub(crate) fn images_from_sup(
    tools: &Path,
    dir: &Path,
    path: &Path,
    ff: u64,
    on: &dyn Fn(f64),
) -> Option<Vec<SubImg>> {
    let is_sup = path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("sup"));
    let data = if is_sup && ff == 0 {
        std::fs::read(path).ok()?
    } else {
        let sup = dir.join("track.sup");
        let args: Vec<OsString> = vec![
            "-v".into(),
            "error".into(),
            "-nostdin".into(),
            "-nostats".into(),
            "-y".into(),
            "-progress".into(),
            "pipe:1".into(),
            "-copyts".into(),
            "-i".into(),
            path.into(),
            "-map".into(),
            format!("0:{ff}").into(),
            "-c".into(),
            "copy".into(),
            "-f".into(),
            "sup".into(),
            sup.clone().into(),
        ];
        let (ok, _, _) = crate::subtitle::vobsub::run_progress(
            tools,
            "ffmpeg",
            &args,
            duration_of(tools, path),
            &|p| on(p * 0.85),
        )
        .ok()?;
        if !ok {
            let _ = std::fs::remove_file(&sup);
            return None;
        }
        let d = std::fs::read(&sup).ok()?;
        let _ = std::fs::remove_file(&sup);
        d
    };
    save_sup(dir, &data, &|f| on(85.0 + f * 15.0))
}

/// เขียนภาพของไฟล์ .sup ลงโฟลเดอร์ทีละชุด คืนรายการภาพ · ไม่มีภาพหรือเขียนไม่ได้ได้ None
fn save_sup(dir: &Path, data: &[u8], on: &dyn Fn(f64)) -> Option<Vec<SubImg>> {
    let mut out: Vec<SubImg> = Vec::new();
    let mut pics = Vec::with_capacity(AT_ONCE);
    let mut ok = true;
    let whole = read_sup(data, &mut |s| {
        let Some((at, img)) = crop_ink(&s.img, s.at, s.canvas) else {
            return;
        };
        let n = out.len() + 1;
        let file = dir.join(format!("c{n:06}.png"));
        // เวลาจบห่างเกิน 60 วินาที (ภาพค้างท้ายไฟล์) ถือว่าไม่รู้เวลาจบ เหมือนทางเดิม
        let end = s
            .end
            .filter(|e| *e >= s.start && e - s.start <= 60.0)
            .map(|e| (e * 1000.0).round() / 1000.0);
        out.push(SubImg {
            n,
            start: (s.start * 1000.0).round() / 1000.0,
            end,
            w: img.width(),
            h: img.height(),
            canvas: [s.canvas.0, s.canvas.1],
            at: [at.0, at.1],
            forced: s.forced,
            file: file.clone(),
        });
        pics.push((file, img));
        if pics.len() >= AT_ONCE {
            ok &= save_pngs(std::mem::take(&mut pics), &|_| {}).is_ok();
        }
    });
    ok &= save_pngs(pics, on).is_ok();
    if !whole {
        // ขีดเตือนหาย ตัวเตือนหายไปด้วย ภาพยังใช้ได้
        let _ = std::fs::write(dir.join(CUT), "");
    }
    (ok && !out.is_empty()).then_some(out)
}
