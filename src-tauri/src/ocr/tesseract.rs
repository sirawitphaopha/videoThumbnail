//! ตัวอ่าน Tesseract (แผน OCR ขั้น 4 · BUGS ข้อ 143)
//! Tesseract 5.5.3 แบบไม่ต้องติดตั้งแนบมาใน tools/ocr/tesseract พร้อมชุดภาษา eng tha jpn jpn_vert osd แบบ best (ขั้น 0)
//! ภาษาอื่นโหลดเพิ่มในโปรแกรมได้ (คำเคาะ ②) เก็บในโฟลเดอร์ของโปรแกรม ไม่แตะโฟลเดอร์ที่แนบมา · ออกเน็ตเฉพาะตอนกดโหลด
//!
//! แปลจาก TesseractOcr.cs TesseractEngineModeItem.cs ของ Subtitle Edit และ RetryTesseractIfNeededAsync ใน OcrViewModel.cs
//! กับ TesseractDictionary.cs (รายการภาษาและที่อยู่โหลด) สัญญา MIT
//!   Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs
//!   ① เตรียมภาพ เผื่อขอบ 10 จุด แล้วทำเป็นตัวดำบนพื้นขาว จุดที่ทึบตั้งแต่ 100 และสว่างสุดของ RGB ตั้งแต่ 90 เป็นตัวหนังสือ (MakeBlackAndWhiteForOcr)
//!      ยืดภาพได้ (ลองซ้ำ 3 × 2 เท่ากับ 4 × 2 เท่า) ด้วยตัวย่อขยายแบบลูกบาศก์
//!   ② เรียก tesseract.exe แบบ --tessdata-dir -l --psm --oem กับ -c tessedit_create_hocr=1 ได้ไฟล์ hOCR
//!   ③ อ่าน hOCR ทีละบรรทัดทีละคำ <em> เป็นตัวเอียง ถอดตัวหนีของ HTML · ของชั้นหนังเพิ่ม เก็บค่าความมั่นใจของคำ (x_wconf) ให้ระบบชี้จุดสงสัย
//!   ④ ผลแรกว่างหรือมีคำที่ไม่รู้จัก ลองซ้ำบนภาพยืด 3 × 2 เท่าแบบหาเค้าโครงเอง ว่างอีกลอง 4 × 2 เท่าแบบบรรทัดเดียว
//!      รับผลซ้ำเมื่อคำที่ไม่รู้จักน้อยลง คำที่ถูกไม่น้อยลง และไม่มีตัวเลขที่ผลแรกไม่มี · ไม่งั้นเอาเฉพาะคำที่ไม่รู้จักจากผลซ้ำมาแทนทีละคำ
//!      ตัวนับคำมาจากตัวแก้คำในขั้น 8 ส่งเข้ามาเป็นฟังก์ชัน ไม่มีตัวนับ (ไม่ใช้พจนานุกรม) ลองซ้ำเฉพาะผลที่ว่าง แบบ Subtitle Edit
//! ซับญี่ปุ่นแนวตั้งใช้ชุดภาษา jpn_vert กับการแบ่งหน้าแบบข้อความแนวตั้ง (psm 5)
// ตัวคุมงาน OCR (ขั้น 10) เป็นคนเรียกตัวอ่าน ระหว่างนี้ยังไม่มีผู้ใช้นอกเทส

use crate::app::tools::tool_command;
use image::{Rgba, RgbaImage};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// เผื่อขอบขาวรอบตัวหนังสือ ตัวชิดขอบภาพ Tesseract อ่านพลาด ("In" แทน "in")
pub const MARGIN: u32 = 10;
/// การแบ่งหน้า ก้อนข้อความก้อนเดียว (รอบแรก) · หาเค้าโครงเอง (ลองซ้ำ) · บรรทัดเดียว (ลองครั้งสุดท้าย) · ข้อความแนวตั้ง
pub const PSM_BLOCK: u32 = 6;
pub const PSM_AUTO: u32 = 3;
pub const PSM_LINE: u32 = 7;
pub const PSM_VERTICAL: u32 = 5;

/// ภาพที่ส่งให้ Tesseract · เผื่อขอบใส 10 จุด แล้วทำเป็นตัวดำบนพื้นขาว (ทึบตั้งแต่ 100 และค่าสว่างสุดของ RGB ตั้งแต่ 90 คือตัวหนังสือ)
/// ดูค่าสว่างสุดของสามช่อง ซับสีเหลืองหรือแดงจึงไม่หาย · ยืดภาพ sx × sy เท่าด้วยตัวย่อขยายแบบลูกบาศก์ · ตาม PrepareImage
pub fn prepare(img: &RgbaImage, sx: u32, sy: u32) -> RgbaImage {
    let (w, h) = img.dimensions();
    let mut out = RgbaImage::from_pixel(w + MARGIN * 2, h + MARGIN * 2, Rgba([255, 255, 255, 255]));
    for (x, y, p) in img.enumerate_pixels() {
        let text = p[3] >= 100 && p[0].max(p[1]).max(p[2]) >= 90;
        out.put_pixel(
            x + MARGIN,
            y + MARGIN,
            if text {
                Rgba([0, 0, 0, 255])
            } else {
                Rgba([255, 255, 255, 255])
            },
        );
    }
    if sx <= 1 && sy <= 1 {
        return out;
    }
    image::imageops::resize(
        &out,
        out.width() * sx.max(1),
        out.height() * sy.max(1),
        image::imageops::FilterType::CatmullRom,
    )
}

/// อ่านภาพหนึ่งครั้ง · work โฟลเดอร์ทำงานของโปรแกรม (ไฟล์ภาพกับ hOCR ชั่วคราว ลบเมื่อจบ)
pub fn ocr_once(
    ocr: &Path,
    data: &Path,
    work: &Path,
    img: &RgbaImage,
    lang: &str,
    (oem, psm): (u32, u32),
    (sx, sy): (u32, u32),
) -> Result<TessOut, String> {
    let exe = exe(ocr);
    if !exe.is_file() {
        return Err("ไม่มี tesseract.exe ในโฟลเดอร์เครื่องมือ ลองติดตั้งโปรแกรมใหม่".into());
    }
    let id = crate::cover::poster_image::unique();
    let png = work.join(format!("tess-{id}.png"));
    let base = work.join(format!("tess-{id}"));
    prepare(img, sx, sy)
        .save(&png)
        .map_err(|e| format!("เขียนภาพให้ Tesseract ไม่ได้ {e}"))?;
    let args: Vec<OsString> = vec![
        png.clone().into(),
        base.clone().into(),
        "--tessdata-dir".into(),
        data.into(),
        "-l".into(),
        lang.into(),
        "--psm".into(),
        psm.to_string().into(),
        "--oem".into(),
        oem.to_string().into(),
        "-c".into(),
        "tessedit_create_hocr=1".into(),
        "-c".into(),
        "tessedit_create_txt=0".into(),
    ];
    // tesseract.exe อยู่โฟลเดอร์ของตัวเองพร้อม DLL ที่ต้องใช้ · เรียกด้วยที่อยู่เต็ม ไม่ผ่านโฟลเดอร์เครื่องมือหลัก
    // จำกัดเธรดของ OpenMP เท่าที่ PaddleOCR ใช้ ไม่กินทุกเธรดของเครื่อง (AUDIT 2026-12-12 ข้อ 69)
    let mut cmd = tool_command(exe.parent().unwrap_or(Path::new(".")), "tesseract", &args);
    cmd.env("OMP_THREAD_LIMIT", omp_threads().to_string());
    let r = crate::app::tools::run_command_timeout(cmd, "tesseract", Duration::from_secs(120));
    let _ = std::fs::remove_file(&png);
    let o = r?;
    let hocr = ["hocr", "html"]
        .iter()
        .map(|e| base.with_extension(e))
        .find(|p| p.is_file());
    let text = hocr.as_ref().and_then(|p| std::fs::read_to_string(p).ok());
    for e in ["hocr", "html"] {
        let _ = std::fs::remove_file(base.with_extension(e));
    }
    if !crate::app::tools::tool_succeeded("tesseract", &o.status) {
        let lines = crate::app::tools::tool_lines(&String::from_utf8_lossy(&o.stderr));
        let all = lines.join(" ").to_lowercase();
        if all.contains("legacy") || all.contains("tessedit_ocr_engine_mode") {
            return Err(format!(
                "ชุดภาษา {lang} ไม่มีเครื่องยนต์แบบเก่า (Legacy) โหลดชุดภาษาแบบมาตรฐานเพิ่ม หรือเลือกโหมด LSTM"
            ));
        }
        if all.contains("failed loading language") || all.contains("couldn't load any languages") {
            return Err(format!(
                "ไม่มีชุดภาษา {lang} ในเครื่อง โหลดเพิ่มในหน้าต่างตัวอ่านและชุดภาษา"
            ));
        }
        return Err(format!(
            "Tesseract อ่านไม่สำเร็จ {}",
            crate::app::tools::explain_fail("tesseract", &lines, Some(&o.status)).line()
        ));
    }
    result_of(text)
}

/// ผลจากเนื้อไฟล์ hOCR
fn result_of(hocr: Option<String>) -> Result<TessOut, String> {
    hocr.map(|t| parse_hocr(&t)).ok_or_else(|| NO_RESULT.into())
}

/// Tesseract บอกว่าเสร็จแต่ไม่มีไฟล์ผล · เดิมนับว่าอ่านได้ข้อความว่าง (BUGS ข้อ 1534)
const NO_RESULT: &str = "Tesseract ไม่ได้เขียนไฟล์ผล ตรวจที่ว่างของไดรฟ์ที่เก็บข้อมูลโปรแกรม";

/// ตัวนับคำของผลอ่าน (คำที่ไม่รู้จัก, คำที่ถูก, รายการคำที่ไม่รู้จัก) จากตัวแก้คำ (ขั้น 8) · None = ไม่ได้ใช้พจนานุกรม
pub type Scorer<'a> = &'a dyn Fn(&str) -> Option<(usize, usize, Vec<String>)>;

/// ผลซ้ำมีตัวเลขที่ผลแรกไม่มี (ภาพยืดอ่านจุดขอบเป็น 7 "18 months" เป็น "718 months") · ตาม RetryIntroducesDigit
pub fn retry_adds_digit(first: &str, retry: &str) -> bool {
    retry
        .chars()
        .any(|c| c.is_ascii_digit() && !first.contains(c))
}

/// แยกข้อความเป็นคำสลับกับช่องว่าง (ช่องว่างอยู่ตำแหน่งคี่) แบบ Regex.Split(@"(\s+)")
fn tokens(s: &str) -> Vec<String> {
    let mut out = vec![String::new()];
    let mut ws = false;
    for c in s.chars() {
        match out.last_mut() {
            Some(last) if c.is_whitespace() == ws => last.push(c),
            _ => {
                out.push(c.into());
                ws = !ws;
            }
        }
    }
    out
}

/// คำของ token (ช่วงตัวอักษร ตัวเลข ' ’ -) ตรงกับคำที่ไม่รู้จักทั้งคำ · ตาม ContainsUnknownWord
fn has_unknown(token: &str, unknown: &[String]) -> bool {
    let is_w = |c: char| c.is_alphanumeric() || c == '\'' || c == '’' || c == '-';
    token
        .split(|c: char| !is_w(c))
        .filter(|w| !w.is_empty())
        .any(|w| {
            unknown
                .iter()
                .any(|u| u == w || u == w.trim_matches(['\'', '’', '-']))
        })
}

/// เอาคำจากผลซ้ำมาแทนเฉพาะคำที่ผลแรกไม่รู้จัก · สองผลแยกคำไม่ตรงกัน หรือไม่มีคำที่เปลี่ยน คืน None · ตาม MergeRetryUnknownWords
pub fn merge_unknown(first: &str, retry: &str, unknown: &[String]) -> Option<String> {
    if unknown.is_empty() {
        return None;
    }
    let (mut a, b) = (tokens(first), tokens(retry));
    if a.len() != b.len() {
        return None;
    }
    let mut changed = false;
    for i in 0..a.len() {
        if a[i] == b[i] {
            continue;
        }
        if i % 2 == 1 {
            return None;
        }
        if !has_unknown(&a[i], unknown) {
            continue;
        }
        a[i].clone_from(&b[i]);
        changed = true;
    }
    changed.then(|| a.concat())
}

/// ค่าตั้งของตัวอ่าน Tesseract
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct TessOpts {
    pub lang: String,
    pub oem: u32,
    /// อ่านทีละบรรทัด (แบ่งด้วย ocrprep) แทนอ่านทั้งภาพ · ผลเทียบกับซับ ACCA ทีละบรรทัดแม่นกว่าเล็กน้อย
    pub per_line: bool,
    /// แนวตั้ง auto on off · ภาษาญี่ปุ่นแนวตั้งใช้ jpn_vert
    pub vertical: String,
}

impl Default for TessOpts {
    fn default() -> Self {
        TessOpts {
            lang: "eng".into(),
            oem: 3,
            per_line: false,
            vertical: "auto".into(),
        }
    }
}

/// ข้อความเมื่อกดหยุดระหว่างอ่านทีละบรรทัด · หน้าจอคืนบรรทัดนั้นเป็นรออ่าน ไม่นับว่าอ่านพลาด
pub const STOPPED: &str = "หยุดอ่านแล้ว";

/// อ่านทั้งภาพตามวิธีของ Subtitle Edit พร้อมลองซ้ำ (RetryTesseractIfNeededAsync)
pub fn read(
    ocr: &Path,
    user: &Path,
    work: &Path,
    img: &RgbaImage,
    o: &TessOpts,
    score: Option<Scorer>,
) -> Result<TessOut, String> {
    let upright = ["jpn", "chi_sim", "chi_tra", "kor"]
        .iter()
        .any(|l| o.lang.starts_with(l));
    let vertical = crate::ocr::paddle::is_vertical(img, &o.vertical, upright);
    // ชุดแนวตั้งของจีนกับเกาหลีต้องโหลดเพิ่ม ยังไม่มีใช้ชุดปกติ
    let tall = format!("{}_vert", o.lang);
    let lang = if vertical && data_dir_for(ocr, user, &tall).is_some() {
        tall
    } else {
        o.lang.clone()
    };
    let data = data_dir_for(ocr, user, &lang)
        .ok_or_else(|| format!("ไม่มีชุดภาษา {lang} ในเครื่อง โหลดเพิ่มในหน้าต่างตัวอ่านและชุดภาษา"))?;
    if o.per_line && !vertical {
        let mut lines = vec![];
        let mut conf = f32::INFINITY;
        let mut blank = 0;
        for l in crate::ocr::ocrprep::split_lines(img) {
            if stopped() {
                return Err(STOPPED.into());
            }
            let r = retry(ocr, &data, work, &l.img, &lang, (o.oem, PSM_LINE), score)?;
            if !r.text.is_empty() {
                conf = conf.min(r.conf);
                lines.push(r.text);
            } else {
                blank += 1;
            }
        }
        return Ok(TessOut {
            text: lines.join("\n"),
            conf: if lines.is_empty() { 0.0 } else { conf },
            blank,
        });
    }
    retry(
        ocr,
        &data,
        work,
        img,
        &lang,
        (o.oem, if vertical { PSM_VERTICAL } else { PSM_BLOCK }),
        score,
    )
}

/// จำนวนเธรดที่ให้ Tesseract ใช้ เท่ากับ PaddleOCR ครึ่งหนึ่งของเครื่อง ไม่เกิน 4
pub fn omp_threads() -> usize {
    std::thread::available_parallelism()
        .map_or(4, std::num::NonZero::get)
        .div_ceil(2)
        .clamp(1, 4)
}

/// กดหยุดงานอ่าน · ตั้งโดย ocr_stop ก่อนรอล็อกของงาน ล้างตอนเริ่มอ่านภาพใหม่ (ocr_read)
/// รอบลองซ้ำกับการอ่านทีละบรรทัดเช็กก่อนเรียก tesseract ครั้งถัดไป (AUDIT 2026-12-12 ข้อ 69 · เดิมกดหยุดแล้วต้องรอครบทุกรอบ หลายนาที)
pub static TESS_STOP: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
fn stopped() -> bool {
    TESS_STOP.load(std::sync::atomic::Ordering::SeqCst)
}

fn retry(
    ocr: &Path,
    data: &Path,
    work: &Path,
    img: &RgbaImage,
    lang: &str,
    (oem, psm): (u32, u32),
    score: Option<Scorer>,
) -> Result<TessOut, String> {
    let read = |psm, zoom| ocr_once(ocr, data, work, img, lang, (oem, psm), zoom);
    best_of(&read, psm, score, &stopped)
}

/// ผลที่ดีที่สุดของรอบแรกกับรอบลองซ้ำ · `read` อ่านหนึ่งรอบตามแบบหน้ากระดาษกับอัตราขยาย
/// กดหยุดแล้วไม่ลองซ้ำ มีข้อความใช้รอบแรก ยังว่างอยู่คือยังอ่านไม่จบ คืน STOPPED ให้หน้าจอตั้งเป็นรออ่าน
/// เดิมคืนผลว่างเป็นอ่านเสร็จ กดอ่านต่อแล้วข้ามภาพนั้น (BUGS ข้อ 1534)
fn best_of(
    read: &dyn Fn(u32, (u32, u32)) -> Result<TessOut, String>,
    psm: u32,
    score: Option<Scorer>,
    stopped: &dyn Fn() -> bool,
) -> Result<TessOut, String> {
    let unless_cut = |out: TessOut| {
        if out.text.trim().is_empty() && stopped() {
            Err(STOPPED.to_string())
        } else {
            Ok(out)
        }
    };
    let first = read(psm, (1, 1))?;
    if stopped() {
        return unless_cut(first);
    }
    let blank = first.text.trim().is_empty();
    let s1 = if blank {
        None
    } else {
        score.and_then(|f| f(&first.text))
    };
    if !blank && s1.as_ref().is_none_or(|s| s.0 == 0 && s.1 > 0) {
        return Ok(first);
    }
    let mut again = read(PSM_AUTO, (3, 2))?;
    if again.text.trim().is_empty() && !stopped() {
        again = read(PSM_LINE, (4, 2))?;
    }
    if again.text.trim().is_empty() {
        return unless_cut(first);
    }
    if blank {
        return Ok(again);
    }
    let (Some(s1), Some(f)) = (s1, score) else {
        return Ok(first);
    };
    let Some(s2) = f(&again.text) else {
        return Ok(first);
    };
    if s2.0 < s1.0 && s2.1 >= s1.1 && !retry_adds_digit(&first.text, &again.text) {
        return Ok(again);
    }
    if let Some(m) = merge_unknown(&first.text, &again.text, &s1.2)
        && let Some(s3) = f(&m)
        && s3.0 < s1.0
        && s3.1 >= s1.1
    {
        return Ok(TessOut {
            text: m,
            conf: first.conf.min(again.conf),
            blank: 0,
        });
    }
    Ok(first)
}

#[cfg(test)]
#[path = "tesseract_tests.rs"]
mod tests;

/// รายชื่อภาษากับชุดภาษาในเครื่อง (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "tesseract_langs.rs"]
mod langs;
pub use langs::*;

/// แกะผล hOCR (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "tesseract_hocr.rs"]
mod hocr;
pub use hocr::*;

/// โหลดชุดภาษากับคำสั่งหน้าจอ (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "tesseract_download.rs"]
pub mod download;

#[path = "tesseract_editions.rs"]
pub mod editions;
