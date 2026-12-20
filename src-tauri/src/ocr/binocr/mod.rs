//! Binary OCR (แผน OCR ขั้น 6 · BUGS ข้อ 143) ตัวอ่านแบบเทียบภาพทั้งตัว ฐานเก็บภาพขาวดำของตัวอักษรที่สอนไว้ ไฟล์ .db ของ Subtitle Edit
//! ตรงพอดีใช้ค่า hash · ไม่ตรงพอดีเทียบทีละจุดกับภาพขนาดเท่ากันหรือต่างกันหนึ่งถึงสามจุด ยอมจุดผิดเป็นเปอร์เซ็นต์ · ฐาน Latin เดาจุด จุลภาค
//! อะพอสทรอฟี i j l ทวิภาค อัศเจรีย์ ขีด จากรูปทรงเมื่อไม่มีในฐาน · ฐานสำรองข้ามตัวอ่าน nOCR อ่านไม่ออกให้ Binary OCR ลอง หรือกลับกัน
//!
//! แปลจาก src/libuilogic/Ocr/BinaryOcrBitmap.cs BinaryOcrDb.cs BinaryOcrMatcher.cs IsBitmapsAlike ใน NikseBitmapImageSplitter2.cs
//! src/libse/Common/MurMurHash3.cs (public domain) กับขั้นอ่านใน src/seconv/Core/BinaryOcrOcrEngine.cs และ
//! src/ui/Features/Ocr/OcrViewModel.cs (RunBinaryImageCompareOcrLoop) ของ Subtitle Edit สัญญา MIT
//! Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs

#![allow(
    dead_code,
    reason = "ระบบ OCR ตามแผน OCR (BUGS ข้อ 143) บางฟังก์ชันเรียกจากตัวคุมงานกับเทส ยังไม่ได้ต่อเข้าหน้าจอครบทุกตัว (BUGS ข้อ 571.7)"
)]

use crate::app::lock::LockExt;
use crate::ocr::nocr::{Bmp, Piece, copy_rect};
use crate::ocr::nocr_split::split_letters;
use crate::ocr::nocr_text::{
    Fallback, Hit, LineHeightTracker, LineRead, ReadOut, crop_top, merge_italic,
};
use std::collections::{HashMap, HashSet};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

// ---------------------------------------------------------------- ตัวอ่านทีละภาพ

/// ค่าที่ใช้อ่าน · ค่าตั้งต้นตาม SeConv (จุดเว้นวรรค 12 จุดผิด 0.5%)
#[derive(Clone)]
pub struct BinOpts {
    pub space_px: i32,
    pub max_err: f64,
    pub teach: bool,
}
impl Default for BinOpts {
    fn default() -> Self {
        BinOpts {
            space_px: 12,
            max_err: 0.5,
            teach: false,
        }
    }
}

/// ตัวอ่าน Binary OCR หนึ่งงาน · ตาม RunBinaryImageCompareOcrLoop กับ BinaryOcrOcrEngine.Recognize
pub struct BinReader {
    pub tracker: LineHeightTracker,
    pub matcher: Mutex<Matcher>,
}

impl BinReader {
    /// latin ตามชื่อฐานที่มีคำว่า Latin (เปิดการเดาเครื่องหมายจากรูปทรง)
    pub fn new(db_name: &str) -> Self {
        BinReader {
            tracker: LineHeightTracker::default(),
            matcher: Mutex::new(Matcher::new(db_name.to_lowercase().contains("latin"))),
        }
    }

    /// อ่านภาพซับหนึ่งภาพ · ภาพสองสีเกณฑ์ 200 ตัดแถวใสบน แบ่งชิ้นตามจุดเว้นวรรคที่ตั้ง จับคู่ แล้วประกอบแท็กตัวเอียง
    /// fallback คือ nOCR ที่ใช้เมื่อ Binary OCR อ่านไม่ออก (ผู้เรียกใส่ตัวแก้ตัวพิมพ์ของ nOCR ไว้ในนั้นแล้ว)
    pub fn read(
        &self,
        db: &BinDb,
        img: &Bmp,
        o: &BinOpts,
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
                space_px: o.space_px,
                unknown: 0,
            });
        }
        let two = crate::ocr::ocrprep::make_two_color(img, 200);
        let (parent, _) = crop_top(&two);
        let letters = split_letters(
            &parent,
            o.space_px,
            false,
            true,
            self.tracker.min_line_height(),
            true,
            self.tracker.average(),
        );
        self.tracker.update(&letters);
        let mut hits = vec![];
        let mut unknown = 0;
        let mut i = 0;
        while i < letters.len() {
            let item = &letters[i];
            if item.bmp.is_none() {
                // Subtitle Edit ไม่ผูกเว้นวรรคกับชิ้นในงานนี้ ตัวเติมเว้นวรรคในตัวเอียงจึงข้ามมัน
                if let Some(s) = &item.special {
                    hits.push(Hit::text(s, None));
                }
                i += 1;
                continue;
            }
            let (m, _) = self
                .matcher
                .lock_or_recover()
                .compare(&letters, i, db, o.max_err);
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
                        hits.push(Hit::text("*", None));
                        unknown += 1;
                        i += 1;
                        continue;
                    }
                    if let Some(t) = run_once.get(&i) {
                        hits.push(Hit::text(t, None));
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
                    hits.push(Hit::text("*", None));
                    unknown += 1;
                }
                Some(c) => {
                    let first = i;
                    if c.expand > 0 {
                        i += c.expand as usize - 1;
                    }
                    hits.push(Hit {
                        text: c.text,
                        italic: c.italic,
                        expand_count: c.expand,
                        piece: Some(first),
                        ..Default::default()
                    });
                }
            }
            i += 1;
        }
        let text = merge_italic(&hits).trim().to_string();
        ReadOut::Done(LineRead {
            text,
            hits,
            pieces: letters,
            parent,
            space_px: o.space_px,
            unknown,
        })
    }

    pub fn read_text(&self, db: &BinDb, img: &Bmp, o: &BinOpts) -> LineRead {
        let o = BinOpts {
            teach: false,
            ..o.clone()
        };
        match self.read(db, img, &o, &HashSet::new(), &HashMap::new(), None) {
            ReadOut::Done(r) => r,
            ReadOut::Teach { .. } => unreachable!(),
        }
    }
}

/// ผลที่ใส่เว้นวรรคในตัวเอียงเพิ่มของ Binary OCR (เกณฑ์จุดเว้นวรรคตามที่ตั้ง ไม่จำกัดด้วยความสูง)
pub fn italic_retry(r: &LineRead) -> Option<String> {
    if !r.text.contains("<i>") {
        return None;
    }
    Some(crate::ocr::nocr_text::more_italic_spaces_with(
        &r.hits, &r.pieces, &r.parent, 0.33, r.space_px, false,
    ))
}

/// ภาพที่สอนจากชิ้นในบรรทัด · count มากกว่าหนึ่งเป็นตัวขยายจับ ชิ้นตามมาเก็บเป็นภาพย่อยไม่มีข้อความ
/// ตาม BinaryOcrBitmap(nbmp, italic, expandCount, text, x, y) กับ ExpandedOcrGroup.CreateBinaryOcrBitmap
pub fn teach_bitmap(
    list: &[Piece],
    idx: usize,
    count: usize,
    text: &str,
    italic: bool,
) -> Option<BBmp> {
    let p = list.get(idx)?;
    let mut b = BBmp::from_bmp(p.bmp.as_ref()?);
    b.x = p.x;
    b.y = p.top;
    b.text = Some(text.into());
    b.italic = italic;
    if count > 1 {
        b.expand = count as i32;
        for q in list.get(idx + 1..idx + count)? {
            let mut s = BBmp::from_bmp(q.bmp.as_ref()?);
            s.x = q.x;
            s.y = q.top;
            b.expanded.push(s);
        }
    }
    Some(b)
}

/// nOCR เป็นฐานสำรองของ Binary OCR · ทางสุดท้ายเปิด แก้ตัวพิมพ์ด้วยตัวแก้ของ nOCR · ตาม RunBinaryImageCompareOcrLoop
pub fn nocr_fallback<'a>(
    db: &'a crate::ocr::nocr::NOcrDb,
    case: &'a Mutex<crate::ocr::nocr_text::CaseFixer>,
    max_wrong: i32,
    italic: f64,
) -> impl Fn(&Bmp, &[Piece], usize) -> Option<(String, bool, i32)> + 'a {
    move |parent, list, i| {
        let m = db.get_match(
            parent,
            list,
            i,
            list[i].top,
            crate::ocr::nocr::Look::new(true, max_wrong, true).with_italic(italic),
        )?;
        if m.text.is_empty() {
            return None;
        }
        let hit = Hit {
            text: m.text.clone(),
            italic: m.italic,
            expand_count: m.expand_count,
            piece: Some(i),
            margin_top: m.margin_top,
            height: m.height,
        };
        let text = case.lock_or_recover().fix(&list[i], &hit);
        Some((text, m.italic, m.expand_count))
    }
}

/// Binary OCR เป็นฐานสำรองของ nOCR · จุดผิดตามที่ตั้งของ Binary OCR · ตาม RunNOcrLoop
pub fn binary_fallback<'a>(
    db: &'a BinDb,
    matcher: &'a Mutex<Matcher>,
    max_err: f64,
) -> impl Fn(&Bmp, &[Piece], usize) -> Option<(String, bool, i32)> + 'a {
    move |_, list, i| {
        let (m, _) = matcher.lock_or_recover().compare(list, i, db, max_err);
        m.filter(|m| !m.text.is_empty())
            .map(|m| (m.text, m.italic, m.expand))
    }
}

mod matcher;
pub use matcher::*;

mod bbmp;
pub use bbmp::*;

mod db;
pub use db::*;

#[cfg(test)]
mod tests;
