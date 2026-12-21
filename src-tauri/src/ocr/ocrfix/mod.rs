//! ตัวแก้คำ OCR (แผน OCR ขั้น 8 · BUGS ข้อ 143) แก้ข้อความที่ตัวอ่านพลาดด้วยรายการแก้คำกับพจนานุกรม Hunspell แล้วบอกคำที่ไม่รู้จัก
//! แก้ทั้งบรรทัดด้วยรายการแก้คำ (ocrfix_list.rs) แยกคำ แล้วตรวจทีละคำ คำที่ไม่รู้จักลองแก้แบบที่ตัวจับคู่ภาพพลาดบ่อย
//! (l กับ i ตัวเอียง สระมีเครื่องหมายที่คล้ายกัน # แทนอะพอสทรอฟี / แทน l คำติดกัน * ที่อ่านไม่ออก) รับเฉพาะผลที่พจนานุกรมหรือรายชื่อรู้จัก
//! ภาษาที่ไม่มีพจนานุกรม (ไทย) แก้ได้แค่รายการแก้คำ ไม่ชี้คำที่ไม่รู้จัก (คำเคาะ ㉘ ตรวจคำผิดไทยทำทีหลัง)
//!
//! แปลจาก src/libuilogic/Ocr/FixEngine/OcrFixEngine.cs OcrFixLineResult.cs OcrFixLinePartResult.cs และ StrippableText
//! (src/libse/Common/StrippableText.cs) ของ Subtitle Edit สัญญา MIT
//! Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs

#![allow(
    dead_code,
    reason = "ระบบ OCR ตามแผน OCR (BUGS ข้อ 143) บางฟังก์ชันเรียกจากตัวคุมงานกับเทส ยังไม่ได้ต่อเข้าหน้าจอครบทุกตัว (BUGS ข้อ 571.7)"
)]

use crate::ocr::ocrfix_list::ReplaceList;
use crate::ocr::ocrfix_words::WordLists;
use std::collections::{HashMap, HashSet};
use std::path::Path;

// ---------------------------------------------------------------- ตัวตรวจคำ

/// ตัวตรวจคำ · ตาม ISpellChecker
pub trait Spell: Send + Sync {
    fn correct(&self, w: &str) -> bool;
    fn suggest(&self, w: &str) -> Vec<String>;
}

/// พจนานุกรม Hunspell (.aff .dic) ผ่านห้องสมุด spellbook
pub struct Hunspell(spellbook::Dictionary);

impl Hunspell {
    pub fn open(aff: &Path, dic: &Path) -> Result<Self, String> {
        let a = std::fs::read_to_string(aff)
            .map_err(|e| format!("อ่านไฟล์พจนานุกรม {} ไม่ได้ {e}", aff.display()))?;
        let d = std::fs::read_to_string(dic)
            .map_err(|e| format!("อ่านไฟล์พจนานุกรม {} ไม่ได้ {e}", dic.display()))?;
        spellbook::Dictionary::new(&a, &d)
            .map(Hunspell)
            .map_err(|e| format!("ไฟล์พจนานุกรมอ่านไม่ออก {e}"))
    }
}

impl Spell for Hunspell {
    fn correct(&self, w: &str) -> bool {
        !w.is_empty() && self.0.check(w)
    }
    fn suggest(&self, w: &str) -> Vec<String> {
        let mut v = vec![];
        self.0.suggest(w, &mut v);
        v
    }
}

/// ไม่มีพจนานุกรม ไม่มีคำไหนผ่าน (แบบ Subtitle Edit ที่ไม่ได้เลือกพจนานุกรม)
pub struct NoSpell;
impl Spell for NoSpell {
    fn correct(&self, _: &str) -> bool {
        false
    }
    fn suggest(&self, _: &str) -> Vec<String> {
        vec![]
    }
}

// ---------------------------------------------------------------- ข้อความตัดหัวท้าย

/// คำแรกเริ่มด้วยที่อยู่เว็บ · ตาม HtmlUtil.StartsWithUrl
fn starts_with_url(t: &str) -> bool {
    let w = t
        .trim()
        .trim_end_matches('.')
        .split_whitespace()
        .next()
        .unwrap_or("")
        .to_lowercase();
    w.starts_with("http://") || w.starts_with("https://") || w.starts_with("www.")
}

/// วรรณยุกต์ ไม้ไต่คู้ ทัณฑฆาต ไม้ยมก ของไทยไม่อยู่ในกลุ่มตัวอักษรของ Unicode (is_alphabetic เป็นเท็จ) ตัวแยกคำจึงหั่นคำตรงวรรณยุกต์
/// "ที่นี่" กลายเป็น ที ่ นี ่ · นับเครื่องหมายบนล่างของไทยเป็นส่วนของคำ (ผู้ช่วยตรวจทาน T13 · BUGS ข้อ 162.6) ไม้ยมกเป็นคำของตัวเอง ไม่นับ
fn thai_mark(c: char) -> bool {
    matches!(c, '\u{e31}' | '\u{e34}'..='\u{e3a}' | '\u{e47}'..='\u{e4e}')
}
fn is_letter(c: char) -> bool {
    (c.is_alphabetic() || thai_mark(c)) && !crate::ocr::nocr_text::is_digit(c)
}
fn is_lod(c: char) -> bool {
    c.is_alphanumeric() || thai_mark(c)
}

// ---------------------------------------------------------------- ตัวแก้

/// ตัวแก้คำหนึ่งงาน · ตาม OcrFixEngine
pub struct FixEngine {
    pub lang3: String,
    pub lang2: String,
    spell: Box<dyn Spell>,
    pub lists: WordLists,
    pub replace: ReplaceList,
    split_list: Vec<String>,
    abbreviations: HashSet<String>,
    skip: HashSet<String>,
    change_all: HashMap<String, String>,
    /// เติม * ในคำเมื่อมีตัวอักษรเดียวที่ทำให้เป็นคำในพจนานุกรม (ใช้กับ nOCR Binary OCR)
    pub fill_unknown: bool,
    /// แก้ที่ตัวจับคู่ภาพพลาด # แทนอะพอสทรอฟี / แทน l ช่องหลังจุดพันในตัวเลข (ใช้กับ nOCR Binary OCR)
    pub image_misreads: bool,
    /// กฎในโค้ด (อะพอสทรอฟีโค้ง จุดสามจุดที่เว้นห่าง) · ค่าตั้งต้นเปิด
    pub hardcoded: bool,
    /// แยกคำติดด้วยรายการคำ · ค่าตั้งต้นปิดแบบ Subtitle Edit
    pub word_split: bool,
    /// มีพจนานุกรม (ไม่ใช่ NoSpell) · ไม่มีไม่ชี้คำที่ไม่รู้จัก
    pub dictionary: bool,
    /// ตัวตัดคำไทยที่ใช้ตรวจคำไทย (BUGS ข้อ 236.11) · None ข้ามคำไทยแบบเดิม
    pub thai: Option<crate::ocr::thaiseg::ThaiEngine>,
}

impl FixEngine {
    /// เตรียมตัวแก้ของภาษา (รหัสสามตัว เช่น eng tha) · dict_dir โฟลเดอร์รายการแก้คำและรายชื่อ · five ชื่อพจนานุกรม (en_US) ว่างคือไม่มี
    pub fn new(
        dict_dir: &Path,
        user_dir: &Path,
        lang3: &str,
        five: &str,
        spell: Box<dyn Spell>,
    ) -> Self {
        let lang2 = crate::ocr::ocrfix_words::two_letter(lang3);
        let lists = WordLists::load(dict_dir, user_dir, five);
        let split_list =
            crate::ocr::ocrfix_words::load_split_list(dict_dir, lang3, &lists.all_names());
        FixEngine {
            lang3: lang3.into(),
            lang2,
            spell,
            lists,
            replace: ReplaceList::from_lang(dict_dir, user_dir, lang3),
            split_list,
            abbreviations: crate::ocr::ocrfix_words::load_abbreviations(dict_dir, five),
            skip: HashSet::new(),
            change_all: HashMap::new(),
            fill_unknown: false,
            image_misreads: false,
            hardcoded: true,
            word_split: false,
            dictionary: !five.is_empty(),
            thai: None,
        }
    }

    pub fn spell(&self) -> &dyn Spell {
        self.spell.as_ref()
    }

    /// แก้หนึ่งบรรทัด · ctx บรรทัดก่อนกับบรรทัดถัดไป · guess ลองเดาคำที่ไม่รู้จัก · ตาม FixOcrErrors
    pub fn fix(&self, index: usize, text: &str, ctx: &Ctx, guess: bool) -> LineFix {
        let prev = ctx.prev;
        let mut ignore: Vec<String> = vec![];
        let mut t = text.to_string();
        if self.fill_unknown {
            t = self.fill_unknown_chars(&t);
        }
        if self.image_misreads {
            t = self.fix_hash(&t);
            t = self.fix_slash(&t);
            t = fix_spaced_thousands(&t);
            t = fix_space_before_closing_quote(&t, matches!(self.lang3.as_str(), "fra" | "fre"));
        }
        let mut line = self.replace_line(index, &t, ctx.next_soon_lower, &mut ignore);
        if self.hardcoded {
            line = normalize_apostrophes(&line);
            line = normalize_spaced_ellipses(&line);
        }
        line = self.upper_after_sentence_end(&line, prev);
        let mut res = split_line(&line, index);
        if line != text {
            res.replacement = Some((text.into(), line.clone()));
        }
        for i in 0..res.parts.len() {
            if res.parts[i].kind != PartKind::Word {
                res.parts[i].fixed = res.parts[i].word.clone();
                res.parts[i].ok = Some(true);
                continue;
            }
            // คำไทยตัดคำแล้วเทียบรายการคำทีละชิ้น ทำก่อนทางพจนานุกรม เพราะ Hunspell ตรวจวลีไทยที่ไม่เว้นวรรคไม่ได้ (BUGS ข้อ 242.4)
            // ใช้ได้ทั้งตอนมีและไม่มีพจนานุกรม th_TH · ไม่ลองเดาคำ วลีไทยยาวเดาช้าและเดาผิด
            // อักษรไทย ญี่ปุ่น จีน เกาหลี ไม่ส่งให้ Hunspell ตรวจทั้งวลี · ไม่เลือกตัวตัดคำ นับว่ารู้จักแบบเดิม
            // (เจอตอนลอง OCR ซับไทยจริง 17 ภาพ ตั้งไม่ตรวจคำไทยคู่ th_TH แล้วขึ้นไม่รู้จัก 29 คำครบทุกภาพ)
            if no_dict_script(&res.parts[i].word) {
                let w = res.parts[i].word.clone();
                let fixed = self
                    .change_all
                    .get(&w)
                    .cloned()
                    .unwrap_or_else(|| self.replace.fix_common_word_errors(&w));
                if fixed != w {
                    res.parts[i].replacement = Some((w, fixed.clone()));
                }
                res.parts[i].ok = Some(match self.thai {
                    Some(e) if crate::ocr::thaiseg::has_thai(&fixed) => self.thai_known(e, &fixed),
                    _ => true,
                });
                res.parts[i].fixed = fixed;
                continue;
            }
            // ภาษาที่ไม่มีพจนานุกรม (ไทย) แก้ได้แค่รายการแก้คำ ไม่ชี้คำที่ไม่รู้จัก (คำเคาะ ㉘ ตรวจคำผิดไทยทำทีหลัง)
            if !self.dictionary {
                res.parts[i].fixed = self.replace.fix_common_word_errors(&res.parts[i].word);
                res.parts[i].ok = Some(true);
                continue;
            }
            if ignore.contains(&res.parts[i].word) {
                res.parts[i].ok = Some(true);
                continue;
            }
            self.check_word(&mut res, i, guess);
        }
        res
    }

    fn replace_line(
        &self,
        index: usize,
        text: &str,
        next_soon_lower: bool,
        ignore: &mut Vec<String>,
    ) -> String {
        let ok = self.spelled(text);
        let line = self.replace.fix_line(
            text,
            next_soon_lower,
            index,
            self.spell(),
            ignore,
            ok,
            &|w| self.known(w, text),
        );
        if self.lang2 == "fr" {
            crate::ocr::ocrfix_list::add_space_before_french_punctuation(&line)
        } else {
            line
        }
    }

    /// ตรวจและแก้หนึ่งคำ · ตาม CheckAndFixWord
    fn check_word(&self, res: &mut LineFix, idx: usize, guess: bool) {
        let s = res.parts[idx].word.clone();
        let mut ok;
        let mut result;
        if let Some(c) = self.change_all.get(&s) {
            result = c.clone();
            ok = true;
        } else {
            result = self.replace.fix_common_word_errors(&s);
            if result != s {
                res.parts[idx].replacement = Some((s.clone(), result.clone()));
            }
            ok = self.spell.correct(&result);
            if result.contains(' ') {
                res.parts[idx].ok = Some(self.spelled(&result));
                res.parts[idx].fixed = result;
                return;
            }
            if !ok
                && (self.skip.contains(&s)
                    || self.skip.contains(&result)
                    || self.lists.has_user_word(&result)
                    || self.lists.has_name(&result))
            {
                ok = true;
            }
            let line = if ok { String::new() } else { res.text() };
            if !ok && self.lists.has_name_extended(&result, &line) {
                ok = true;
            }
            let mut w = result.trim_matches('-').to_string();
            let alt_ok = |w: &str| {
                self.skip.contains(w)
                    || self.spell.correct(w)
                    || self.lists.has_name(w)
                    || self.lists.has_name_extended(w, &line)
            };
            if !ok && w != result && alt_ok(&w) {
                ok = true;
            }
            w = result.trim_matches('\'').to_string();
            if !ok && w != result && alt_ok(&w) {
                ok = true;
            }
            w = result
                .trim_matches(|c| matches!(c, '\'' | '"' | '-'))
                .to_string();
            if !ok && w != result && alt_ok(&w) {
                ok = true;
            }
            if !ok && self.hyphenated_parts_ok(&result, &line) {
                ok = true;
            }
            if !ok && let Some(f) = self.l_misread_as_i(&result) {
                result = f;
                res.parts[idx].guess_used = true;
                ok = true;
            }
            if !ok && self.dutch_capital_accent(&result) {
                ok = true;
            }
            if !ok && let Some(f) = self.accent_misread(&result) {
                result = f;
                res.parts[idx].guess_used = true;
                ok = true;
            }
            if !result.is_empty() && !ok {
                let mut guesses: Vec<String> = vec![];
                let standalone = standalone(res, idx);
                if w.chars().count() > 4 && standalone && self.word_split {
                    let skip_in = self.lang3 == "eng"
                        && w.ends_with("in")
                        && result.contains(&format!("{w}'"))
                        && self.do_spell(&format!("{w}g"));
                    if !skip_in {
                        let sw =
                            crate::ocr::ocrfix_words::split_word(&self.split_list, &w, &self.lang3);
                        if sw != w && !self.misplaced_upper(&sw) {
                            guesses.push(sw);
                        }
                    }
                }
                if guess && standalone && self.word_split {
                    guesses.extend(crate::ocr::ocrfix_guess::guesses_from_letters(
                        &result,
                        &self.lang3,
                    ));
                }
                if guess && w.chars().count() > 4 {
                    guesses.extend(self.replace.guesses_from_letters(&result, &self.lang3));
                }
                for g in guesses {
                    let gw = g.trim_matches(|c| matches!(c, '\'' | '"' | '-'));
                    if self.spelled(&g) || self.spelled(gw) || self.lists.has_name(gw) {
                        result = g;
                        res.parts[idx].guess_used = true;
                        ok = true;
                        break;
                    }
                }
            }
        }
        if !ok
            && self.image_misreads
            && let Some(f) = bar_misread_by_case(&result)
        {
            result = f;
            res.parts[idx].guess_used = true;
            ok = self.spelled(&result)
                || self
                    .lists
                    .has_name(result.trim_matches(|c| matches!(c, '\'' | '-')));
        }
        if !ok
            && self.image_misreads
            && let Some(f) = self.split_at_overhang(&result)
        {
            result = f;
            res.parts[idx].guess_used = true;
            ok = true;
        }
        res.parts[idx].fixed = result;
        res.parts[idx].ok = Some(ok);
    }

    // ---- ที่ตัวจับคู่ภาพพลาด
}

mod lookup;
mod words;
pub use words::*;
/// จัดข้อความทั้งบรรทัด (แยกไฟล์ BUGS ข้อ 977.3)
mod words_tidy;
pub use words_tidy::*;

mod line;
pub use line::*;

mod misread;

mod symbols;

mod sentence;

#[cfg(test)]
mod tests;
