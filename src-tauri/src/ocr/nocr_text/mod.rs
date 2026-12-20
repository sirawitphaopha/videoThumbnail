//! ตัวอ่านภาพของ nOCR (แผน OCR ขั้น 5 · BUGS ข้อ 143) ประกอบชิ้นตัวอักษรที่จับคู่แล้วเป็นข้อความ
//! ตัดสินเว้นวรรคจากระยะห่างเทียบความสูงบรรทัด ใส่แท็กตัวเอียงทีละคำ แก้ตัวพิมพ์ใหญ่เล็กจากความสูง แก้ 0 กับ O จากตัวข้าง ๆ
//! ตัวอ่านทีละภาพหยุดคืนชิ้นที่ฐานไม่รู้จักให้หน้าต่างสอนตัวอักษรได้ แบบ RunNOcrLoop ของ Subtitle Edit
//!
//! แปลจาก src/libuilogic/Ocr/NOcrSpaceDetector.cs ItalicTextMerger.cs OcrDigitLetterFixer.cs NOcrCaseFixer.cs ItalicSpaceFixer.cs
//! OcrLineHeightTracker.cs ImageBaselineFinder.cs NikseBitmap2.CropTop กับขั้นอ่านใน src/seconv/Core/NOcrOcrEngine.cs และ
//! src/ui/Features/Ocr/OcrViewModel.cs (RunNOcrLoop SplitNOcrLetters) ของ Subtitle Edit สัญญา MIT
//! Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs

#![allow(
    dead_code,
    reason = "ระบบ OCR ตามแผน OCR (BUGS ข้อ 143) บางฟังก์ชันเรียกจากตัวคุมงานกับเทส ยังไม่ได้ต่อเข้าหน้าจอครบทุกตัว (BUGS ข้อ 571.7)"
)]

use crate::app::lock::LockExt;
use crate::ocr::nocr::{Bmp, NOcrDb, Piece};
use crate::ocr::nocr_split::split_letters;
use std::collections::{HashMap, HashSet};
use std::sync::Mutex;

fn round_away(v: f64) -> i32 {
    if v >= 0.0 {
        (v + 0.5).floor() as i32
    } else {
        -((-v + 0.5).floor() as i32)
    }
}

fn is_space(p: &Piece) -> bool {
    p.bmp.is_none() && p.special.as_deref() == Some(" ")
}

#[inline]
fn alpha(b: &Bmp, x: i32, y: i32) -> u8 {
    if x < 0 || y < 0 || x >= b.width() as i32 || y >= b.height() as i32 {
        0
    } else {
        b.get_pixel(x as u32, y as u32)[3]
    }
}

/// ตัวเลขฐานสิบทุกระบบที่พบบ่อย แทน char.IsDigit ของ .NET (Unicode Nd)
pub fn is_digit(c: char) -> bool {
    c.is_ascii_digit()
        || ('\u{0660}'..='\u{0669}').contains(&c)
        || ('\u{06F0}'..='\u{06F9}').contains(&c)
        || ('\u{0966}'..='\u{096F}').contains(&c)
        || ('\u{0E50}'..='\u{0E59}').contains(&c)
        || ('\u{FF10}'..='\u{FF19}').contains(&c)
}
fn is_letter(c: char) -> bool {
    c.is_alphabetic() && !is_digit(c)
}
fn is_letter_or_digit(c: char) -> bool {
    is_letter(c) || is_digit(c)
}

// ---------------------------------------------------------------- ผลจับคู่หนึ่งชิ้น

/// ตัวอักษรหนึ่งชิ้นที่อ่านได้ ชี้กลับไปที่ชิ้นในภาพ (เว้นวรรคที่ใส่เพิ่มไม่มีชิ้น) · ตาม NOcrChar ที่ผูก ImageSplitterItem
#[derive(Debug, Clone, Default)]
pub struct Hit {
    pub text: String,
    pub italic: bool,
    pub expand_count: i32,
    /// ลำดับชิ้นในรายการชิ้นของบรรทัด
    pub piece: Option<usize>,
    /// ระยะบนกับความสูงของตัวในฐานที่จับคู่ได้ ตัวแก้ตัวพิมพ์ซีริลลิกใช้
    pub margin_top: i32,
    pub height: i32,
}

impl Hit {
    pub fn text(t: &str, piece: Option<usize>) -> Self {
        Hit {
            text: t.into(),
            piece,
            ..Default::default()
        }
    }
}

// ---------------------------------------------------------------- ตัวอ่านทีละภาพ

/// ค่าที่ใช้อ่าน · ค่าตั้งต้นตาม Subtitle Edit
#[derive(Clone)]
pub struct ReadOpts {
    /// จุดผิดที่ยอม (หน้าจอเลือก ค่าตั้งต้น 25 ของ SeConv)
    pub max_wrong: i32,
    /// ค่าเอียงที่ใช้บิดตั้งตรงตอนจับคู่ไม่ได้ (0.2 ของ Subtitle Edit) · 0 ไม่ลอง
    pub italic: f64,
    /// จุดที่นับเป็นเว้นวรรค 0 ให้ตัดสินเองตามความสูงตัว
    pub space_px: i32,
    /// ทางสุดท้ายเดาตัวที่ใกล้ที่สุด (SeConv เปิด หน้าจอของ Subtitle Edit ปิด)
    pub last_ditch: bool,
    /// เจอชิ้นที่ฐานไม่รู้จัก หยุดคืนชิ้นนั้นให้สอน (วาดข้อความที่ไม่รู้จัก) · ปิดใส่ *
    pub teach: bool,
}

impl Default for ReadOpts {
    fn default() -> Self {
        ReadOpts {
            max_wrong: 25,
            italic: 0.2,
            space_px: 0,
            last_ditch: false,
            teach: false,
        }
    }
}

/// ผลอ่านหนึ่งภาพ เก็บชิ้นกับภาพสองสีไว้ให้หน้าต่างตรวจบรรทัด ตัวเติมเว้นวรรคในตัวเอียง และตัวสอน
pub struct LineRead {
    pub text: String,
    pub hits: Vec<Hit>,
    pub pieces: Vec<Piece>,
    pub parent: Bmp,
    pub space_px: i32,
    /// จำนวนชิ้นที่ไม่รู้จัก (ใส่ *)
    pub unknown: usize,
}

pub enum ReadOut {
    Done(LineRead),
    /// หยุดรอสอน · letter คือลำดับชิ้นที่ไม่รู้จัก ภาพกับชิ้นทั้งหมดส่งให้หน้าต่างสอนตัวอักษร
    Teach {
        letter: usize,
        parent: Bmp,
        pieces: Vec<Piece>,
    },
}

/// ฐานสำรองข้ามตัวอ่าน (ขั้น 6) · ได้ชิ้นที่ไม่รู้จักกับลำดับ คืนข้อความ ตัวเอียง จำนวนชิ้นที่ขยายจับ
pub type Fallback<'a> = &'a dyn Fn(&Bmp, &[Piece], usize) -> Option<(String, bool, i32)>;

/// ตัวอ่าน nOCR หนึ่งงาน · ตัวจำความสูงบรรทัด ตัวตรวจเว้นวรรค ตัวแก้ตัวพิมพ์ จำค่าข้ามภาพ ใช้ตัวเดียวตลอดไฟล์
#[derive(Default)]
pub struct NOcrReader {
    pub tracker: LineHeightTracker,
    pub spaces: SpaceDetector,
    pub case: Mutex<CaseFixer>,
}

impl NOcrReader {
    /// แบ่งภาพสองสีเป็นชิ้น · จุดเว้นวรรค 0 แบ่งทุกช่องแล้วให้ตัวตรวจเว้นวรรคตัดสิน · ตาม SplitNOcrLetters
    pub fn split(&self, parent: &Bmp, space_px: i32) -> (Vec<Piece>, i32) {
        let auto = space_px <= 0;
        let letters = split_letters(
            parent,
            if auto {
                SPLIT_PIXELS_ARE_SPACE
            } else {
                space_px
            },
            false,
            true,
            self.tracker.min_line_height(),
            true,
            self.tracker.average(),
        );
        if auto {
            self.spaces.remove_false_spaces(letters)
        } else {
            (letters, space_px)
        }
    }

    /// อ่านภาพซับหนึ่งภาพ · skip ชิ้นที่ผู้ใช้กดข้าม (ใส่ *) run_once ชิ้นที่ผู้ใช้พิมพ์ใช้ครั้งเดียว ทั้งสองชี้ด้วยลำดับชิ้น
    /// ทำภาพสองสี ตัดแถวใสบน แบ่งชิ้น จับคู่ทีละชิ้น แก้ตัวพิมพ์ เอาเว้นวรรคในตัวเลขออก แล้วประกอบแท็กตัวเอียง · ตาม RunNOcrLoop กับ NOcrOcrEngine.Recognize
    pub fn read(
        &self,
        db: &NOcrDb,
        img: &Bmp,
        o: &ReadOpts,
        skip: &HashSet<usize>,
        run_once: &HashMap<usize, String>,
        fallback: Option<Fallback>,
    ) -> ReadOut {
        if img.width() == 0 || img.height() == 0 {
            return ReadOut::Done(LineRead {
                text: String::new(),
                hits: vec![],
                pieces: vec![],
                parent: img.clone(),
                space_px: 12,
                unknown: 0,
            });
        }
        let two =
            crate::ocr::ocrprep::make_two_color(img, crate::ocr::ocrprep::two_color_threshold(img));
        let (parent, _) = crop_top(&two);
        let (letters, px) = self.split(&parent, o.space_px);
        self.tracker.update(&letters);
        let mut hits = vec![];
        let mut unknown = 0;
        let mut i = 0;
        while i < letters.len() {
            let item = &letters[i];
            if item.bmp.is_none() {
                if let Some(s) = &item.special {
                    hits.push(Hit::text(s, Some(i)));
                }
                i += 1;
                continue;
            }
            let m = db.get_match(
                &parent,
                &letters,
                i,
                item.top,
                crate::ocr::nocr::Look::new(true, o.max_wrong, o.last_ditch).with_italic(o.italic),
            );
            if m.is_none() {
                if let Some((text, italic, expand)) = fallback
                    .and_then(|f| f(&parent, &letters, i))
                    .filter(|r| !r.0.is_empty())
                {
                    hits.push(Hit {
                        text,
                        italic,
                        expand_count: expand,
                        piece: Some(i),
                        ..Default::default()
                    });
                    i += expand.max(1) as usize;
                    continue;
                }
                if o.teach {
                    if skip.contains(&i) {
                        hits.push(Hit::text("*", Some(i)));
                        unknown += 1;
                        i += 1;
                        continue;
                    }
                    if let Some(t) = run_once.get(&i) {
                        hits.push(Hit::text(t, Some(i)));
                        i += 1;
                        continue;
                    }
                    return ReadOut::Teach {
                        letter: i,
                        parent,
                        pieces: letters,
                    };
                }
            }
            match m {
                None => {
                    hits.push(Hit::text("*", Some(i)));
                    unknown += 1;
                }
                Some(c) => {
                    if c.expand_count > 0 {
                        i += c.expand_count as usize - 1;
                    }
                    let raw = Hit {
                        text: c.text.clone(),
                        italic: c.italic,
                        expand_count: c.expand_count,
                        piece: Some(i),
                        margin_top: c.margin_top,
                        height: c.height,
                    };
                    // ตัวแก้ตัวพิมพ์ดูชิ้นแรกของกลุ่มที่ขยายจับ แบบ Subtitle Edit ที่ส่ง splitterItem ตัวแรก
                    let first = i + 1 - c.expand_count.max(1) as usize;
                    let text = self.case.lock_or_recover().fix(&letters[first], &raw);
                    hits.push(Hit {
                        text,
                        piece: Some(first),
                        ..raw
                    });
                }
            }
            i += 1;
        }
        remove_false_spaces_in_numbers(&mut hits, &letters, px);
        let text = merge_italic(&hits).trim().to_string();
        ReadOut::Done(LineRead {
            text,
            hits,
            pieces: letters,
            parent,
            space_px: px,
            unknown,
        })
    }

    /// อ่านแบบไม่หยุดสอน ไม่มีฐานสำรอง (แบบ SeConv)
    pub fn read_text(&self, db: &NOcrDb, img: &Bmp, o: &ReadOpts) -> LineRead {
        let o = ReadOpts {
            teach: false,
            ..o.clone()
        };
        match self.read(db, img, &o, &HashSet::new(), &HashMap::new(), None) {
            ReadOut::Done(r) => r,
            ReadOut::Teach { .. } => unreachable!(),
        }
    }
}

/// ผลที่ใส่เว้นวรรคในตัวเอียงเพิ่ม ผู้เรียกเลือกใช้เมื่อคำที่ไม่รู้จักน้อยกว่า (Subtitle Edit ลองเมื่อมีแท็ก <i> และมีคำที่ไม่รู้จัก ค่าเอียง 0.33)
pub fn italic_retry(r: &LineRead) -> Option<String> {
    if !r.text.contains("<i>") {
        return None;
    }
    Some(more_italic_spaces(
        &r.hits, &r.pieces, &r.parent, 0.33, r.space_px,
    ))
}

mod digits;
pub use digits::*;

mod italic;
pub use italic::*;

mod spaces;
pub use spaces::*;

mod case;
pub use case::*;

mod height;
pub use height::*;

#[cfg(test)]
mod tests;
