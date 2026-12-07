//! ตัดคำไทยให้ตัวแก้คำ OCR ตรวจคำผิดภาษาไทยได้ (BUGS ข้อ 236.11 พี่กันสั่ง "เพิ่มทั้งสองตัวเลย")
//! ภาษาไทยไม่เว้นวรรคระหว่างคำ เดิมตัวแก้คำจึงข้ามคำไทยทั้งหมด (no_dict_script) · ตอนนี้ตัดเป็นคำก่อนแล้วเทียบรายการคำ
//! ตัวตัดคำสองตัวให้เลือกในหน้าต่างตัวเลือกการอ่าน
//!   kham   kham-core ของ preedep (MIT หรือ Apache-2.0) ตัดแบบ newmm มีรายการคำไทย 62,102 คำ (CC0) ฝังมาในตัว · ค่าตั้งต้น
//!   nlpo3  nlpo3 ของทีม PyThaiNLP (Apache-2.0) ตัดแบบ newmm ไม่มีรายการคำมาด้วย จึงใช้รายการคำชุดเดียวกับ kham ไม่ต้องโหลดไฟล์เพิ่ม
//! ใช้รายการคำชุดเดียวกันทั้งสองตัว ผลต่างกันแค่วิธีแบ่งคำตอนคำกำกวม

use std::collections::HashSet;
use std::sync::OnceLock;

use nlpo3::tokenizer::newmm::NewmmTokenizer;
use nlpo3::tokenizer::tokenizer_trait::Tokenizer as _;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ThaiEngine { Kham, Nlpo3 }

impl ThaiEngine {
    /// ค่าจากหน้าจอ "kham" "nlpo3" · ค่าอื่นหรือว่างคือไม่ตัดคำ (ข้ามคำไทยแบบเดิม)
    pub fn from_cfg(s: &str) -> Option<Self> {
        match s { "kham" => Some(Self::Kham), "nlpo3" => Some(Self::Nlpo3), _ => None }
    }
}

/// รายการคำไทยที่ kham ฝังมา บรรทัดละคำ
fn words() -> &'static HashSet<&'static str> {
    static W: OnceLock<HashSet<&'static str>> = OnceLock::new();
    W.get_or_init(|| kham_core::dict::BUILTIN_WORDS.lines().map(str::trim).filter(|w| !w.is_empty() && !w.starts_with('#')).collect())
}

fn kham() -> &'static kham_core::Tokenizer {
    static K: OnceLock<kham_core::Tokenizer> = OnceLock::new();
    K.get_or_init(kham_core::Tokenizer::new)
}

fn newmm() -> &'static NewmmTokenizer {
    static N: OnceLock<NewmmTokenizer> = OnceLock::new();
    N.get_or_init(|| NewmmTokenizer::from_word_list(words().iter().map(|w| (*w).to_string()).collect()))
}

/// พยัญชนะไทย ก ถึง ฮ · ชิ้นที่ไม่มีพยัญชนะ (ๆ ฯ เลขไทย วรรณยุกต์ลอย) ไม่นับเป็นคำที่ต้องตรวจ
fn has_consonant(s: &str) -> bool { s.chars().any(|c| ('\u{0E01}'..='\u{0E2E}').contains(&c)) }

/// ตัดข้อความเป็นชิ้น พร้อมบอกว่าชิ้นนั้นอยู่ในรายการคำไหม · ชิ้นที่ไม่ใช่คำไทยนับว่ารู้จัก (ให้ตัวตรวจภาษาอื่นดูแลเอง)
pub fn segment(engine: ThaiEngine, text: &str) -> Vec<(String, bool)> {
    let pieces: Vec<String> = match engine {
        ThaiEngine::Kham => kham().segment(text).iter().map(|t| t.text.to_string()).collect(),
        ThaiEngine::Nlpo3 => newmm().segment_to_string(text, true, false),
    };
    pieces.into_iter().filter(|p| !p.trim().is_empty()).map(|p| {
        let known = !has_consonant(&p) || words().contains(p.as_str());
        (p, known)
    }).collect()
}

/// ชิ้นคำไทยที่ไม่อยู่ในรายการคำ · extra ให้ตัวเรียกเช็กเพิ่ม (พจนานุกรม Hunspell th_TH รายชื่อ คำที่ผู้ใช้เพิ่ม)
pub fn unknown_words(engine: ThaiEngine, text: &str, extra: &dyn Fn(&str) -> bool) -> Vec<String> {
    segment(engine, text).into_iter().filter(|(p, k)| !k && !extra(p)).map(|(p, _)| p).collect()
}

/// มีอักษรไทยไหม
pub fn has_thai(s: &str) -> bool { s.chars().any(|c| ('\u{0E00}'..='\u{0E7F}').contains(&c)) }

#[cfg(test)]
#[path = "thaiseg_tests.rs"]
mod tests;
