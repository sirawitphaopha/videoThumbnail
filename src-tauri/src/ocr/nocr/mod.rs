//! nOCR ตัวอ่านแบบจับคู่เส้นของ Subtitle Edit (แผน OCR ขั้น 5 · BUGS ข้อ 143) ส่วนฐานตัวอักษรกับตัวจับคู่
//! ตัวอักษรหนึ่งตัวในฐานคือชุดเส้นตรง เส้นหน้า (ต้องทับหมึก) กับเส้นหลัง (ต้องอยู่บนพื้นใส) ย่อขยายตามขนาดภาพที่จะจับคู่
//! ไฟล์ฐาน .nocr บีบด้วย gzip รูปแบบเดียวกับ Subtitle Edit เปิดฐานของ Subtitle Edit ได้ และฐานที่ชั้นหนังบันทึกเปิดใน Subtitle Edit ได้
//!
//! แปลจาก src/libuilogic/Ocr/NOcrDb.cs NOcrChar.cs NOcrLine.cs ImageSplitterItem2.cs และ UnItalic CopyRectangle ของ NikseBitmap2.cs
//! ใน Subtitle Edit สัญญา MIT · Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs
//! ตัวจับคู่ทำตามลำดับเดิมทุกขั้น ตรงขนาดพอดีไม่ผิดสักจุดก่อน แล้วตัวอักษรหลายชิ้น (เช่นเครื่องหมายคำพูดสองขีด) แล้วไล่ชั้นความเข้มงวดเจ็ดชั้น
//! เลือกตัวที่สัดส่วนจุดผิดต่ำสุดในชั้น ตัวพิมพ์ใหญ่เล็กที่หน้าตาเหมือนกันตัดสินด้วยตำแหน่งบน ตัวเอียงลองบิดภาพตั้งตรงแล้วจับคู่ใหม่
//! ตัวอักษรสองตัวที่เขียนติดกัน ตัดตามคอลัมน์ที่บางที่สุดแล้วจับคู่ทีละครึ่ง · จุด จุลภาค เครื่องหมายคำพูด ตัดสินด้วยเส้นฐานของบรรทัด

// ตัวคุมงาน OCR (ขั้น 10) เป็นคนเรียก ระหว่างนี้ยังไม่มีผู้ใช้นอกเทส
#![allow(
    dead_code,
    reason = "ระบบ OCR ตามแผน OCR (BUGS ข้อ 143) บางฟังก์ชันเรียกจากตัวคุมงานกับเทส ยังไม่ได้ต่อเข้าหน้าจอครบทุกตัว (BUGS ข้อ 571.7)"
)]

use crate::app::lock::LockExt;
use image::RgbaImage;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub type Bmp = RgbaImage;

/// เส้นฐานของชิ้นเทียบกับบรรทัด
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Placement {
    Unknown,
    OnBaseline,
    AboveBaseline,
}

/// ค่าการจับคู่ที่ส่งต่อกันทุกชั้น ลองละเอียด จุดผิดที่ยอม เดาเมื่อไม่ตรง และความเอียง · รวมไว้ก้อนเดียวแทนอาร์กิวเมนต์สี่ตัว (clippy too_many_arguments BUGS ข้อ 500.5)
#[derive(Debug, Clone, Copy)]
pub struct Look {
    pub deep: bool,
    pub max_wrong: i32,
    pub last_ditch: bool,
    pub italic: f64,
}

impl Look {
    pub const fn new(deep: bool, max_wrong: i32, last_ditch: bool) -> Self {
        Self {
            deep,
            max_wrong,
            last_ditch,
            italic: 0.0,
        }
    }
    pub const fn with_italic(self, italic: f64) -> Self {
        Self { italic, ..self }
    }
}

const SMALL_AREA: i32 = 150;
const SMALL_MAX_ASPECT: f64 = 2.0;
const SMALL_MAX_AREA_RATIO: i32 = 5;
const CASE_TWIN_MARGIN: f64 = 0.01;
const UNACCENTED_MARGIN: f64 = 0.02;
const UNPLACED_MARK_MAX: f64 = 0.15;
const ITALIC_CHALLENGE_MIN: f64 = 0.02;
const ITALIC_CHALLENGE_RATIO: f64 = 1.5;
const ITALIC_STEEPER: f64 = 1.5;
const MATCH_CACHE_MAX: usize = 5000;
pub const CYRILLIC_CASE_TWINS: &str =
    "вВгГдДжЖзЗиИкКлЛмМнНоОпПсСтТуУхХцЦчЧшШщЩъЪыЫьЬэЭюЮяЯєЄѕЅљЉњЊџЏ";
const SAME_SHAPE_CAPITALS: &str = "CKOPSUVWXZ";

fn is_case_twin(t: &str) -> bool {
    let mut c = t.chars();
    matches!((c.next(), c.next()), (Some(ch), None) if "cCoOsSuUvVwWxXzZøØ".contains(ch) || CYRILLIC_CASE_TWINS.contains(ch))
}
fn first_char(t: &str) -> char {
    t.chars().next().unwrap_or(' ')
}
fn all_letter_digit(t: &str) -> bool {
    t.chars().all(char::is_alphanumeric)
}
fn is_dotted_i(t: &str) -> bool {
    let mut c = t.chars();
    matches!((c.next(), c.next()), (Some(ch), None) if "iìíîïjĵÌÍÎÏĴ".contains(ch))
}
fn is_baseline_mark(t: &str) -> bool {
    matches!(t, "." | "…" | "," | "„" | "_")
}

/// ฐานตัวอักษรของ nOCR
pub struct NOcrDb {
    pub file: PathBuf,
    pub chars: Vec<NChar>,
    pub expanded: Vec<NChar>,
    cache: Mutex<HashMap<CacheKey, CachePair>>,
}

#[derive(Hash, PartialEq, Eq)]
struct CacheKey {
    px: Vec<u8>,
    w: u32,
    top: i32,
    max: i32,
    deep: bool,
    last: bool,
    italic: u64,
    place: u8,
}

impl NOcrDb {
    // ------------------------------------------------------------ จับคู่ตัวอักษรหลายชิ้น

    // ------------------------------------------------------------ จับคู่หลัก

    /// จับคู่ชิ้นหนึ่งในบรรทัด · italic มากกว่าศูนย์ ลองบิดภาพตั้งตรงเมื่อจับคู่ตัวตรงไม่ได้หรือได้แบบหลวม · ตาม GetMatch
    pub fn get_match(
        &self,
        parent: &Bmp,
        list: &[Piece],
        idx: usize,
        top_margin: i32,
        look: Look,
    ) -> Option<NChar> {
        let item = list.get(idx)?;
        let bmp = item.bmp.as_ref()?;
        let place = baseline_placement(list, idx);
        let mut m = self.match_inner(parent, list, idx, top_margin, look, place);
        if place == Placement::OnBaseline
            && m.as_ref()
                .is_some_and(|c| c.text == "„" && c.expand_count == 2)
        {
            // จุลภาคกับจุดติดกัน (",..") ก็เข้ากับเครื่องหมายคำพูดล่างสองชิ้น ชิ้นถัดไปไม่ห้อยใต้เส้นฐานให้อ่านชิ้นแรกตัวเดียว
            if list.get(idx + 1).is_some_and(|n| !hangs_below(n)) {
                m = self.match_single(bmp, top_margin, look, false, place).0;
            }
        }
        let m = m.or_else(|| self.match_unplaced_mark(item, place));
        place_mark(m, place, item)
    }

    #[allow(
        clippy::unwrap_used,
        reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
    )]
    fn match_inner(
        &self,
        parent: &Bmp,
        list: &[Piece],
        idx: usize,
        top: i32,
        look: Look,
        place: Placement,
    ) -> Option<NChar> {
        let Look {
            deep,
            max_wrong,
            last_ditch,
            italic,
        } = look;
        let item = &list[idx];
        let bmp = item.bmp.as_ref().unwrap();
        let key = CacheKey {
            px: bmp.as_raw().clone(),
            w: bmp.width(),
            top,
            max: max_wrong,
            deep,
            last: last_ditch,
            italic: italic.to_bits(),
            place: place as u8,
        };
        if let Some((exact, single)) = self.cache.lock_or_recover().get(&key).cloned() {
            if let Some(e) = exact {
                return self.compose_yery(Some(e), list, idx, deep, max_wrong, last_ditch);
            }
            return self
                .match_expanded(parent, list, idx)
                .or_else(|| self.compose_yery(single, list, idx, deep, max_wrong, last_ditch));
        }
        if let Some(e) = self.exact_single(bmp, top, place) {
            self.cache_put(key, (Some(e.clone()), None));
            return self.compose_yery(Some(e), list, idx, deep, max_wrong, last_ditch);
        }
        if let Some(x) = self.match_expanded(parent, list, idx) {
            return Some(x);
        }
        let (mut single, rate) =
            self.match_single(bmp, top, Look::new(deep, max_wrong, false), true, place);
        // ตัวเอียงมักเข้ากับตัวตรงบางตัวแบบหลวม (t เอียงเป็น f) ลองภาพที่บิดตั้งตรงทั้งแบบตามค่าและชันกว่า เก็บตัวที่เข้ากันดีกว่าชัดเจน
        if let Some(s) = single.as_ref()
            && italic > 0.0
            && rate > ITALIC_CHALLENGE_MIN
            && (bmp.width() * bmp.height()) as i32 >= SMALL_AREA
        {
            let mut best: Option<(NChar, f64)> = None;
            for f in [italic, italic * ITALIC_STEEPER] {
                let st = un_italic(bmp, f);
                if st.width() == 0 || st.height() == 0 {
                    continue;
                }
                if let (Some(c), r) =
                    self.match_single(&st, top, Look::new(deep, max_wrong, false), false, place)
                    && best.as_ref().is_none_or(|b| r < b.1)
                {
                    best = Some((c, r));
                }
            }
            if let Some((c, r)) = best
                && r * ITALIC_CHALLENGE_RATIO <= rate
                && (all_letter_digit(&s.text) || all_letter_digit(&c.text))
            {
                single = Some(NChar {
                    italic: true,
                    ..c.copy()
                });
            }
        }
        // ตัวอักษรสองตัวเขียนติดกัน อ่านเป็นสองตัว เว้นแต่ทางสุดท้ายเจอตัวเดียวที่เข้ากันดีกว่าครึ่งที่แย่กว่า
        if single.is_none() {
            let (pair, pr) = self.touching(bmp, top, max_wrong, 0, false);
            let (guess, gr) = if last_ditch {
                self.match_single(bmp, top, Look::new(deep, max_wrong, true), true, place)
            } else {
                (None, f64::MAX)
            };
            single = match (pair, guess) {
                (Some(p), g) if g.is_none() || pr < gr => Some(p),
                (_, g) => g,
            };
        }
        // ไม่เข้ากับอะไรเลยแบบตัวตรง บิดตั้งตรงแล้วลองอีกครั้ง ทั้งตัวเดียวและตัวติดกัน ได้แล้วติดป้ายตัวเอียง
        if single.is_none() && italic > 0.0 {
            let st = un_italic(bmp, italic);
            if st.width() > 0 && st.height() > 0 {
                let m = self
                    .match_single(
                        &st,
                        top,
                        Look::new(deep, max_wrong, last_ditch),
                        false,
                        place,
                    )
                    .0
                    .or_else(|| self.touching(&st, top, max_wrong, 0, true).0);
                if let Some(m) = m {
                    single = Some(NChar {
                        italic: true,
                        ..m.copy()
                    });
                }
            }
        }
        self.cache_put(key, (None, single.clone()));
        self.compose_yery(single, list, idx, deep, max_wrong, last_ditch)
    }

    fn cache_put(&self, k: CacheKey, v: (Option<NChar>, Option<NChar>)) {
        let mut c = self.cache.lock_or_recover();
        if c.len() >= MATCH_CACHE_MAX {
            c.clear();
        }
        c.insert(k, v);
    }
}

/// ตัวอักษรที่ตัดเครื่องหมายได้ (NFD ยาวกว่าหนึ่ง) แบบย่อ ไม่พึ่งห้องสมุดเพิ่ม · ใช้ตัดสินว่าเป็นตัวมีเครื่องหมายเช่น û é
pub(crate) mod unicode_normalization_lite {
    pub fn decomposed_len(s: &str) -> usize {
        // ช่วงตัวอักษรละตินที่มีเครื่องหมาย (Latin-1 Supplement ถึง Latin Extended Additional) กับซีริลลิกที่มีเครื่องหมาย ถือว่าแตกได้สองส่วน
        s.chars()
            .map(|c| match c as u32 {
                0xC0..=0xFF
                    if c != '×'
                        && c != '÷'
                        && c != 'ß'
                        && c != 'Æ'
                        && c != 'æ'
                        && c != 'Ø'
                        && c != 'ø'
                        && c != 'Ð'
                        && c != 'ð'
                        && c != 'Þ'
                        && c != 'þ' =>
                {
                    2
                }
                0x100..=0x17F | 0x1E00..=0x1EFF | 0x400..=0x40F | 0x450..=0x45F | 0x4C1..=0x4FF => {
                    2
                }
                _ => 1,
            })
            .sum()
    }
}

mod matching;
pub use matching::*;
/// เทียบแบบนับจุด (แยกไฟล์ BUGS ข้อ 977.3)
mod matching_ink;
pub use matching_ink::*;

mod bitmap;
pub use bitmap::*;

mod chars;
pub use chars::*;

mod db;
pub use db::*;

mod single;
use single::*;

mod pairs;

#[cfg(test)]
mod tests;

/// ผลที่จำไว้ของแต่ละภาพ ตัวที่ตรงที่สุดกับตัวที่ตรงรองลงมา (clippy type_complexity BUGS ข้อ 500.7)
type CachePair = (Option<NChar>, Option<NChar>);
