//! ตัดคำไทยให้ตัวแก้คำ OCR ตรวจคำผิดภาษาไทยได้ (BUGS ข้อ 236.11 พี่กันสั่ง "เพิ่มทั้งสองตัวเลย")
//! ภาษาไทยไม่เว้นวรรคระหว่างคำ เดิมตัวแก้คำจึงข้ามคำไทยทั้งหมด (no_dict_script) · ตอนนี้ตัดเป็นคำก่อนแล้วเทียบรายการคำ
//! ตัวตัดคำสองตัวให้เลือกในหน้าต่างตัวเลือกการอ่าน
//!   kham   kham-core ของ preedep (MIT หรือ Apache-2.0) ตัดแบบ newmm มีรายการคำไทย 62,102 คำ (CC0) ฝังมาในตัว · ค่าตั้งต้น
//!   nlpo3  nlpo3 ของทีม PyThaiNLP (Apache-2.0) ตัดแบบ newmm ไม่มีรายการคำมาด้วย จึงใช้รายการคำชุดเดียวกับ kham ไม่ต้องโหลดไฟล์เพิ่ม
//! ใช้รายการคำชุดเดียวกันทั้งสองตัว ผลต่างกันแค่วิธีแบ่งคำตอนคำกำกวม

use std::collections::HashSet;
use std::ops::Range;
use std::sync::OnceLock;

use nlpo3::tokenizer::newmm::NewmmTokenizer;
use nlpo3::tokenizer::tokenizer_trait::Tokenizer as _;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ThaiEngine {
    Kham,
    Nlpo3,
}

impl ThaiEngine {
    /// ค่าจากหน้าจอ "kham" "nlpo3" · ค่าอื่นหรือว่างคือไม่ตัดคำ (ข้ามคำไทยแบบเดิม)
    pub fn from_cfg(s: &str) -> Option<Self> {
        match s {
            "kham" => Some(Self::Kham),
            "nlpo3" => Some(Self::Nlpo3),
            _ => None,
        }
    }
}

/// รายการคำไทยที่ kham ฝังมา บรรทัดละคำ
fn words() -> &'static HashSet<&'static str> {
    static W: OnceLock<HashSet<&'static str>> = OnceLock::new();
    W.get_or_init(|| {
        kham_core::dict::BUILTIN_WORDS
            .lines()
            .map(str::trim)
            .filter(|w| !w.is_empty() && !w.starts_with('#'))
            .collect()
    })
}

fn kham() -> &'static kham_core::Tokenizer {
    static K: OnceLock<kham_core::Tokenizer> = OnceLock::new();
    K.get_or_init(kham_core::Tokenizer::new)
}

fn newmm() -> &'static NewmmTokenizer {
    static N: OnceLock<NewmmTokenizer> = OnceLock::new();
    N.get_or_init(|| {
        NewmmTokenizer::from_word_list(words().iter().map(|w| (*w).to_string()).collect())
    })
}

/// พยัญชนะไทย ก ถึง ฮ · ชิ้นที่ไม่มีพยัญชนะ (ๆ ฯ เลขไทย วรรณยุกต์ลอย) ไม่นับเป็นคำที่ต้องตรวจ
fn has_consonant(s: &str) -> bool {
    s.chars().any(|c| ('\u{0E01}'..='\u{0E2E}').contains(&c))
}

/// ตัดข้อความเป็นชิ้น พร้อมบอกว่าชิ้นนั้นอยู่ในรายการคำไหม · ชิ้นที่ไม่ใช่คำไทยนับว่ารู้จัก (ให้ตัวตรวจภาษาอื่นดูแลเอง)
pub fn segment(engine: ThaiEngine, text: &str) -> Vec<(String, bool)> {
    let pieces: Vec<String> = match engine {
        ThaiEngine::Kham => kham()
            .segment(text)
            .iter()
            .map(|t| t.text.to_string())
            .collect(),
        ThaiEngine::Nlpo3 => newmm().segment_to_string(text, true, false),
    };
    pieces
        .into_iter()
        .filter(|p| !p.trim().is_empty())
        .map(|p| {
            let known = !has_consonant(&p) || words().contains(p.as_str());
            (p, known)
        })
        .collect()
}

/// ชิ้นคำไทยที่ไม่อยู่ในรายการคำ · extra ให้ตัวเรียกเช็กเพิ่ม (พจนานุกรม Hunspell th_TH รายชื่อ คำที่ผู้ใช้เพิ่ม)
pub fn unknown_words(engine: ThaiEngine, text: &str, extra: &dyn Fn(&str) -> bool) -> Vec<String> {
    segment(engine, text)
        .into_iter()
        .filter(|(p, k)| !k && !extra(p))
        .map(|(p, _)| p)
        .collect()
}

/// คำที่ไม่รู้จักแบบที่คนอ่านรู้เรื่อง ใช้ขึ้นป้ายในหน้าแก้ซับ (BUGS ข้อ 242.6)
/// ชิ้นไม่รู้จักที่ติดกันรวมเป็นก้อนเดียว ก้อนที่สั้นกว่า 3 ตัวอักษร (เช่น "ง" จาก พรุ/ง/นี้) รวมชิ้นไทยข้างหน้าและข้างหลังเข้าด้วย
pub fn unknown_spans(engine: ThaiEngine, text: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for at in unknown_ranges(engine, text) {
        let word = text[at].trim().to_string();
        if !word.is_empty() && !out.contains(&word) {
            out.push(word);
        }
    }
    out
}

/// ช่วงไบต์ของคำที่ไม่รู้จัก เรียงจากซ้ายไปขวา
pub fn unknown_ranges(engine: ThaiEngine, text: &str) -> Vec<Range<usize>> {
    let mut from = 0;
    let segs: Vec<(String, bool, Range<usize>)> = segment(engine, text)
        .into_iter()
        .filter_map(|(piece, known)| {
            let at = from + text.get(from..)?.find(piece.as_str())?;
            from = at + piece.len();
            Some((piece, known, at..from))
        })
        .collect();
    let thai_piece = |i: usize| {
        segs.get(i)
            .is_some_and(|(p, ..)| has_thai(p) && !p.trim().is_empty())
    };
    let mut out = vec![];
    let mut i = 0;
    while i < segs.len() {
        if segs[i].1 {
            i += 1;
            continue;
        }
        let (mut a, mut b) = (i, i);
        while b + 1 < segs.len() && !segs[b + 1].1 {
            b += 1;
        }
        let n: usize = segs[a..=b].iter().map(|(p, ..)| base_len(p)).sum();
        if n < 3 {
            if a > 0 && thai_piece(a - 1) {
                a -= 1;
            }
            if thai_piece(b + 1) {
                b += 1;
            }
        }
        out.push(segs[a].2.start..segs[b].2.end);
        i = b + 1;
    }
    out
}

/// ตำแหน่งไบต์ที่ตัดคำได้ (ท้ายของแต่ละชิ้น) ใช้ตัดบรรทัดซับตรงรอยคำ (BUGS ข้อ 241.6)
/// หาชิ้นในข้อความทีละชิ้นจากซ้ายไปขวา ตัวตัดคำบางตัวทิ้งช่องว่าง ตำแหน่งจึงอิงข้อความจริงเสมอ
pub fn boundaries(engine: ThaiEngine, text: &str) -> Vec<usize> {
    let pieces: Vec<String> = match engine {
        ThaiEngine::Kham => kham()
            .segment(text)
            .iter()
            .map(|t| t.text.to_string())
            .collect(),
        ThaiEngine::Nlpo3 => newmm().segment_to_string(text, true, false),
    };
    let mut out = Vec::new();
    let mut at = 0usize;
    for p in pieces.iter().filter(|p| !p.is_empty()) {
        let Some(rel) = text.get(at..).and_then(|rest| rest.find(p.as_str())) else {
            continue;
        };
        at += rel + p.len();
        out.push(at);
    }
    out
}

/// จำนวนตัวอักษรที่ไม่ลอย ไม่นับสระบน สระล่าง วรรณยุกต์ การันต์ ไม้ไต่คู้ ("ลร์" นับ 2)
fn base_len(s: &str) -> usize {
    s.chars()
        .filter(|c| !matches!(*c, '\u{0E31}' | '\u{0E34}'..='\u{0E3A}' | '\u{0E47}'..='\u{0E4E}'))
        .count()
}

/// มีอักษรไทยไหม
pub fn has_thai(s: &str) -> bool {
    s.chars().any(|c| ('\u{0E00}'..='\u{0E7F}').contains(&c))
}

#[cfg(test)]
#[path = "thaiseg_tests.rs"]
mod tests;
