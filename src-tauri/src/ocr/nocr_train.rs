//! ฝึกฐาน nOCR จากฟอนต์ในเครื่อง กับย่อฐานให้เหลือเส้นที่บอกความต่าง (แผน OCR ขั้น 5 · BUGS ข้อ 143)
//! ตัวฝึกวาดตัวอักษรแบบซับรูปทั่วไป (ตัวขาวขอบดำบนพื้นใส) ทีละตัว ตัวที่ฐานยังอ่านไม่ออกสร้างเส้นเทียบแล้วเพิ่มเข้าฐาน
//! ตัวย่อฐานวาดตัวอักษรทุกตัวในฟอนต์ซับที่พบบ่อย แล้วเก็บเฉพาะเส้นที่ยังแยกตัวนั้นออกจากตัวที่หน้าตาคล้ายกันได้
//!
//! แปลจาก src/libuilogic/Ocr/NOcrTrainer.cs NOcrDbOptimizer.cs ExpandedOcrGroup.cs ของ Subtitle Edit สัญญา MIT
//! Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs
//! ต่างจากต้นฉบับ วาดด้วย libass ใน ffmpeg ที่โปรแกรมใช้วาดซับอยู่แล้ว แทน SkiaSharp · ขนาดฟอนต์ของ ASS คิดจากความสูงบรรทัด
//! ตัวอักษรที่ขนาดเลขเดียวกันจึงเล็กกว่าของ Subtitle Edit ราวหนึ่งในห้า ผลต่อการฝึกไม่มี เพราะตัวจับคู่ย่อขยายตามภาพอยู่แล้ว

use crate::ocr::nocr::{Bmp, NChar, NLine, NOcrDb, Piece, Placement, Pt, copy_rect};
use crate::ocr::nocr_lines::{Algo, Rng, bg_ok, fg_ok, generate};
use crate::ocr::nocr_split::split_letters;
use crate::ocr::ownocr::FontSpec;
use std::io::Read;
use std::path::Path;

const TWO_COLOR: u32 = 200;
const MAX_WRONG: i32 = 25;
const PIXELS_ARE_SPACE: i32 = 10;
const MIN_LINE_HEIGHT: i32 = 25;
const SMALL_GLYPH_AREA: i32 = 150;
const SMALL_GLYPH_SCALES: [f32; 2] = [1.5, 2.0];

/// ชุดตัวอักษรที่ฝึกตั้งต้น · ตาม NOcrTrainer.DefaultTrainingCharacters
pub const DEFAULT_CHARS: &str = concat!(
    "abcdefghijklmnopqrstuvwxyz",
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    "0123456789",
    ".,!?\"'()[]:;-+/%&$#@*=",
    "æøåäöüßéèêëáàâíìîóòôúùûñç",
    "ÆØÅÄÖÜÉÈÊËÁÀÂÍÌÎÓÒÔÚÙÛÑÇ"
);

// ---------------------------------------------------------------- ฝึกจากฟอนต์

/// ค่าที่ใช้ฝึก · ตาม NOcrTrainerSettings
#[derive(Clone)]
pub struct TrainOpts {
    pub fonts: Vec<String>,
    pub size: f32,
    pub bold: bool,
    pub italic: bool,
    /// จำนวนเส้นต่อตัว (60)
    pub lines: usize,
    /// ตัวอักษรที่ฝึก ไม่นับช่องว่าง
    pub chars: String,
    /// คู่หรือสามตัวที่มักวาดติดกัน คั่นด้วยเว้นวรรค ("fi ff rn")
    pub merged: String,
    pub algo: Algo,
    /// ค่าตั้งต้นของตัวสุ่ม ไม่ส่งได้เส้นต่างกันทุกรอบ
    pub seed: Option<u64>,
}

impl Default for TrainOpts {
    fn default() -> Self {
        TrainOpts {
            fonts: vec![],
            size: 30.0,
            bold: false,
            italic: false,
            lines: 60,
            chars: DEFAULT_CHARS.into(),
            merged: String::new(),
            algo: Algo::Random,
            seed: None,
        }
    }
}

#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrainProgress {
    pub learned: usize,
    pub skipped: usize,
    pub font: String,
    pub text: String,
}

/// แบบตัวที่ฝึก (หนา, เอียง) · ตัวปกติมีเสมอ
pub fn styles(bold: bool, italic: bool) -> Vec<(bool, bool)> {
    let mut v = vec![(false, false)];
    if bold {
        v.push((true, false));
    }
    if italic {
        v.push((false, true));
    }
    v
}

/// ฝึกฐานจากฟอนต์ เพิ่มเฉพาะตัวที่ฐานยังอ่านไม่ออก · คืนจำนวนตัวที่เพิ่ม กดหยุดคืนเท่าที่ได้ · ตาม NOcrTrainer.Train
pub fn train(
    tools: &Path,
    work: &Path,
    o: &TrainOpts,
    db: &mut NOcrDb,
    abort: &dyn Fn() -> bool,
    progress: &dyn Fn(&TrainProgress),
) -> Result<usize, String> {
    let mut rng = o.seed.map_or_else(Rng::from_time, Rng::new);
    let mut singles: Vec<String> = vec![];
    for c in o.chars.chars() {
        let s = c.to_string();
        if !c.is_whitespace() && !singles.contains(&s) {
            singles.push(s);
        }
    }
    let mut merged: Vec<String> = vec![];
    for s in o.merged.split(' ').map(str::trim) {
        let n = s.chars().count();
        if n > 1 && n <= 3 && !merged.iter().any(|m| m == s) {
            merged.push(s.into());
        }
    }
    let all: Vec<String> = singles.iter().chain(merged.iter()).cloned().collect();
    let (mut learned, mut skipped) = (0, 0);
    for font in &o.fonts {
        // วาดทุกตัวทุกแบบตัวก่อน · ชุดตัวเดียวเป็นตัวคล้ายที่ตัวใหม่ต้องไม่ตรง ชุดขนาด 1.5 กับ 2 เท่าใช้กับตัวเล็ก
        let mut per_style = vec![];
        for (bold, italic) in styles(o.bold, o.italic) {
            // วาดครบทุกแบบใช้หลายวินาทีต่อฟอนต์ กดหยุดแล้วไม่ต้องรอ
            if abort() {
                return Ok(learned);
            }
            let spec = |size| FontSpec {
                name: font,
                size,
                bold,
                italic,
            };
            let base = render(tools, work, &all, spec(o.size))?;
            let mut bigger = vec![];
            for s in SMALL_GLYPH_SCALES {
                bigger.push(render(tools, work, &all, spec(o.size * s))?);
            }
            let look: Vec<(String, Bmp)> = singles
                .iter()
                .zip(&base)
                .filter_map(|(t, r)| {
                    let p = r.as_ref()?.target()?;
                    Some((t.clone(), p.bmp.clone()?))
                })
                .collect();
            per_style.push(((bold, italic), base, bigger, look));
        }
        for (k, text) in all.iter().enumerate() {
            if abort() {
                return Ok(learned);
            }
            let is_merged = text.chars().count() > 1;
            for ((_, italic), base, bigger, look) in &per_style {
                let big: Vec<Option<&Bmp>> = bigger
                    .iter()
                    .map(|b| b[k].as_ref().and_then(|r| two_glyph_target(r)))
                    .collect();
                let ok = base[k].as_ref().is_some_and(|r| {
                    let g = OneGlyph {
                        text,
                        r,
                        italic: *italic,
                        is_merged,
                        bigger: &big,
                        look,
                    };
                    train_one(o, db, &g, &mut rng)
                });
                if ok { learned += 1 } else { skipped += 1 }
            }
            progress(&TrainProgress {
                learned,
                skipped,
                font: font.clone(),
                text: text.clone(),
            });
        }
    }
    Ok(learned)
}

/// ตัวที่ฝึกในภาพที่วาดใหญ่ขึ้น เมื่อออกมาเป็นชิ้นเดียว (ภาพมีชิ้นภาพสองชิ้น) · ตาม RenderTarget
fn two_glyph_target(r: &Rendered) -> Option<&Bmp> {
    let g: Vec<&Bmp> = r.pieces.iter().filter_map(|p| p.bmp.as_ref()).collect();
    match g[..] {
        [_, b] => Some(b),
        _ => None,
    }
}

/// ตัวที่จะฝึกในแบบตัวหนึ่ง
struct OneGlyph<'a> {
    text: &'a str,
    r: &'a Rendered,
    italic: bool,
    /// คู่ตัวติดกัน
    is_merged: bool,
    /// ตัวเดียวกันที่วาดใหญ่ขึ้น
    bigger: &'a [Option<&'a Bmp>],
    /// ตัวเดี่ยวทุกตัวของแบบนี้ ไว้หาเส้นที่แยกตัวหน้าตาคล้ายกัน
    look: &'a [(String, Bmp)],
}

/// ฝึกหนึ่งตัวในแบบตัวหนึ่ง · คืนจริงเมื่อเพิ่มเข้าฐาน · ตาม TrainCharacter
fn train_one(o: &TrainOpts, db: &mut NOcrDb, g: &OneGlyph, rng: &mut Rng) -> bool {
    let OneGlyph {
        text,
        r,
        italic,
        is_merged,
        bigger,
        look,
    } = *g;
    if let Some(item) = r.target()
        && let Some(b) = item.bmp.as_ref()
    {
        let (m, _) = db.match_single(
            b,
            item.top,
            crate::ocr::nocr::Look::new(false, MAX_WRONG, false),
            false,
            Placement::Unknown,
        );
        if m.is_some_and(|m| m.text == text || same_shape_sans(&m.text, text)) {
            return false;
        }
        // แท่งตรงเป็น l ของฟอนต์ไม่มีเชิงส่วนใหญ่ด้วย ตัว I จะเสมอกันแล้วแพ้ชนะตามลำดับ ปล่อยให้ตัวแก้คำตัดสิน I กับ l
        if matches!(text, "I" | "|") && solid_bar(b) {
            return false;
        }
        let mut c = NChar {
            text: text.into(),
            width: b.width() as i32,
            height: b.height() as i32,
            margin_top: item.top,
            italic,
            ..Default::default()
        };
        generate(
            o.lines + if is_merged { 20 } else { 0 },
            false,
            &mut c,
            b,
            o.algo,
            rng,
        );
        if ((b.width() * b.height()) as i32) < SMALL_GLYPH_AREA {
            keep_lines_fitting_larger(&mut c, bigger);
        }
        for (ot, ob) in look {
            if !ot.to_lowercase().eq(&text.to_lowercase()) {
                add_discriminative_lines(&mut c, b, ob, rng);
            }
        }
        return db.add(c).is_ok();
    }
    // ตัวที่มีหลายชิ้นโดยออกแบบ (" % ? สระกับพยัญชนะ) ฝึกเป็นตัวขยายจับ · คู่ตัวติดกันฝึกเฉพาะตอนวาดออกมาเป็นชิ้นเดียว
    let n = r.pieces.len();
    if !is_merged && (n == 4 || n == 5) && can_be_multi_part(text) {
        let Some(g) = Group::create(&r.two, &r.pieces, 2, n - 2) else {
            return false;
        };
        if db
            .match_expanded(&r.two, &r.pieces, 2)
            .is_some_and(|e| e.text == text)
        {
            return false;
        }
        let mut c = g.nchar(&r.pieces);
        c.text = text.into();
        c.italic = italic;
        generate(
            o.lines + if n == 5 { 10 } else { 5 },
            false,
            &mut c,
            &g.preview,
            o.algo,
            rng,
        );
        return db.add(c).is_ok();
    }
    false
}

/// I l | เป็นแท่งเดียวกันในฟอนต์ไม่มีเชิง · ตาม IsSameShapeInSansSerif
fn same_shape_sans(a: &str, b: &str) -> bool {
    matches!(a, "I" | "l" | "|") && matches!(b, "I" | "l" | "|")
}

/// แท่งตั้ง สูงอย่างน้อยสามเท่าของความกว้าง หมึกเกือบเต็ม · ตาม IsSolidBar
fn solid_bar(b: &Bmp) -> bool {
    if b.height() < b.width() * 3 {
        return false;
    }
    let ink = b.pixels().filter(|p| p[3] > 150).count() as u32;
    ink * 10 >= b.width() * b.height() * 9
}

/// จุด จุลภาค เครื่องหมายคำพูด เส้นส่วนใหญ่วิ่งตามขอบเบลอ ใช้ได้ที่ขนาดที่ฝึกแต่พลาดที่ขนาดอื่น · เก็บเฉพาะเส้นที่ใช้ได้กับภาพใหญ่ 1.5 และ 2 เท่าด้วย
/// เหลือน้อยไปคืนเส้นเดิม · ตาม KeepLinesThatFitLargerSizes
fn keep_lines_fitting_larger(c: &mut NChar, bigger: &[Option<&Bmp>]) {
    let mut fg = c.fg.clone();
    let mut bg = c.bg.clone();
    for b in bigger {
        let Some(b) = b else { return };
        fg.retain(|l| fg_ok(l, false, b, c));
        bg.retain(|l| bg_ok(l, false, b, c));
    }
    if fg.len() + bg.len() >= 4.max((c.fg.len() + c.bg.len()) / 4) {
        c.fg = fg;
        c.bg = bg;
    }
}

/// เส้นสุ่มเก็บเฉพาะเส้นที่หมึกหนาสามจุดขึ้นไป ขีดบาง (ทับของ ø สระบน คานของ e ฟอนต์บาง) จึงไม่มีเส้น ตัวใหม่ตรงกับตัวคล้ายแบบไม่ผิดเลย
/// เพิ่มเส้นที่เริ่มตรงจุดที่สองภาพต่างกันจนตัวคล้ายผิดชัด · ตาม AddDiscriminativeLines
pub fn add_discriminative_lines(c: &mut NChar, own: &Bmp, other: &Bmp, rng: &mut Rng) {
    let (oa, ta) = (
        own.height() as f64 / own.width() as f64,
        other.height() as f64 / other.width() as f64,
    );
    if oa.max(ta) / oa.min(ta) > 1.6 {
        return;
    }
    let (mut errors, points) = count_errors(c, other);
    let wanted = 8.max(points * 6 / 100);
    if points == 0 || errors >= 4.max(points * 3 / 100) {
        return;
    }
    let (ow, oh) = (other.width() as i32, other.height() as i32);
    let ink = |b: &Bmp, x: i32, y: i32| b.get_pixel(x as u32, y as u32)[3] > 150;
    let (mut here, mut there) = (vec![], vec![]);
    for y in 0..own.height() as i32 {
        for x in 0..own.width() as i32 {
            let p = NLine::new(x, y, x, y).scaled_start(c, ow, oh);
            if p.x < 0 || p.y < 0 || p.x >= ow || p.y >= oh {
                continue;
            }
            match (ink(own, x, y), ink(other, p.x, p.y)) {
                (true, false) => here.push(Pt { x, y }),
                (false, true) => there.push(Pt { x, y }),
                _ => {}
            }
        }
    }
    if here.is_empty() && there.is_empty() {
        return;
    }
    let mut attempt = 0;
    while attempt < 3000 && errors < wanted {
        let fg = there.is_empty() || (!here.is_empty() && attempt % 2 == 0);
        attempt += 1;
        let starts = if fg { &here } else { &there };
        let s = starts[rng.next(starts.len() as i32) as usize];
        let e = Pt {
            x: (s.x + rng.next(17) - 8).clamp(0, c.width - 1),
            y: (s.y + rng.next(17) - 8).clamp(0, c.height - 1),
        };
        if (s.x - e.x).abs() < 2 && (s.y - e.y).abs() < 2 {
            continue;
        }
        let line = NLine { start: s, end: e };
        if !(if fg {
            fg_ok(&line, false, own, c)
        } else {
            bg_ok(&line, false, own, c)
        }) {
            continue;
        }
        let le = line
            .scaled_points(c, ow, oh)
            .iter()
            .filter(|p| p.x >= 0 && p.y >= 0 && p.x < ow && p.y < oh && ink(other, p.x, p.y) != fg)
            .count() as i32;
        if le >= 2 {
            if fg {
                c.fg.push(line)
            } else {
                c.bg.push(line)
            }
            errors += le;
        }
    }
}

/// จุดผิดกับจุดที่ตรวจทั้งหมดของตัวในฐานเทียบภาพ · ตาม CountErrors
fn count_errors(c: &NChar, b: &Bmp) -> (i32, i32) {
    let (w, h) = (b.width() as i32, b.height() as i32);
    let (mut e, mut n) = (0, 0);
    for (lines, fg) in [(&c.fg, true), (&c.bg, false)] {
        for l in lines {
            for p in l.scaled_points(c, w, h) {
                if p.x >= 0 && p.y >= 0 && p.x < w && p.y < h {
                    n += 1;
                    if (b.get_pixel(p.x as u32, p.y as u32)[3] > 150) != fg {
                        e += 1;
                    }
                }
            }
        }
    }
    (e, n)
}

/// ตัวที่ออกแบบให้มีหลายชิ้น ฝึกเป็นตัวขยายจับได้ · ตัวอักษรธรรมดาที่แตกเพราะฟอนต์บาง ห้าม ไม่งั้นไปจับคู่ตัวธรรมดาสองตัว ("t." อ่านเป็น f) · ตาม CanBeMultiPart
pub fn can_be_multi_part(text: &str) -> bool {
    let mut it = text.chars();
    let (Some(c), None) = (it.next(), it.next()) else {
        return false;
    };
    if c.is_alphanumeric() {
        return crate::ocr::nocr::unicode_normalization_lite::decomposed_len(text) > 1
            || matches!(c, 'Ø' | 'ø' | 'ы' | 'Ы');
    }
    matches!(
        c,
        '"' | '%'
            | ';'
            | ':'
            | '?'
            | '!'
            | '='
            | '÷'
            | '¡'
            | '¿'
            | '‰'
            | '«'
            | '»'
            | '‹'
            | '›'
            | '“'
            | '”'
            | '„'
            | '‟'
            | '″'
            | '‴'
            | '…'
            | '‼'
            | '⁇'
            | '⁈'
            | '⁉'
    )
}

mod render;
pub use render::*;

mod optimize;
pub use optimize::*;

#[cfg(test)]
#[path = "nocr_train_tests.rs"]
mod tests;
