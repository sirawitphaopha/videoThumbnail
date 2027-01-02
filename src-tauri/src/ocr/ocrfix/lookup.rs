//! ตัวเช็กคำของตัวแก้คำ OCR แยกจาก ocrfix/mod.rs ตอนเพิ่มตัวตัดคำไทย (BUGS ข้อ 236.11 ไฟล์เดิม 604 บรรทัดเกินเพดาน 600) เนื้อโค้ดยกมาทั้งก้อน
//! คำที่รู้จัก คำที่ผ่านพจนานุกรม คำแนะนำ รายการคำของผู้ใช้ · แปลจาก OcrFixEngine.cs ของ Subtitle Edit สัญญา MIT (ประกาศเต็มอยู่หัว ocrfix/mod.rs)

use super::*;
use crate::ocr::thaiseg;

impl FixEngine {
    /// คำที่ไม่ต้องชี้ว่าไม่รู้จัก · คำไทยตัดคำด้วยตัวตัดคำที่เลือกแล้วเทียบรายการคำไทย พจนานุกรม รายชื่อ และคำของผู้ใช้ทีละชิ้น (BUGS ข้อ 236.11)
    /// ไม่ได้เลือกตัวตัดคำ หรือเป็นอักษรญี่ปุ่น จีน เกาหลี ยังนับว่ารู้จักแบบเดิม (no_dict_script)
    pub(super) fn known(&self, w: &str, line: &str) -> bool {
        let script_ok = match self.thai {
            Some(e) if thaiseg::has_thai(w) => self.thai_known(e, w),
            _ => no_dict_script(w),
        };
        script_ok
            || self.mine.skip.contains(w)
            || self.spelled(w)
            || self.lists.has_name(w)
            || self.lists.has_user_word(w)
            || self.lists.has_name_extended(w, line)
    }

    /// คำไทยที่ทุกชิ้นหลังตัดคำอยู่ในรายการคำไทย พจนานุกรม รายชื่อ คำที่ข้าม หรือคำของผู้ใช้ (BUGS ข้อ 236.11 242.4)
    /// คำทั้งวลีที่ผู้ใช้เพิ่มหรือข้ามไว้ก็นับว่ารู้จัก
    pub(super) fn thai_known(&self, e: thaiseg::ThaiEngine, w: &str) -> bool {
        if self.mine.skip.contains(w) || self.lists.has_user_word(w) || self.lists.has_name(w) {
            return true;
        }
        thaiseg::unknown_words(e, w, &|p| {
            self.mine.skip.contains(p)
                || self.spell.correct(p)
                || self.lists.has_name(p)
                || self.lists.has_user_word(p)
        })
        .is_empty()
    }

    pub(super) fn misplaced_upper(&self, split: &str) -> bool {
        split.split(' ').skip(1).any(|p| {
            p.chars().next().is_some_and(char::is_uppercase)
                && p != "I"
                && !p.starts_with("I'")
                && !self.lists.has_name(p)
        })
    }

    pub(super) fn hyphenated_parts_ok(&self, word: &str, line: &str) -> bool {
        if word.find('-').is_none_or(|i| i == 0) {
            return false;
        }
        let parts: Vec<&str> = word.split('-').filter(|p| !p.is_empty()).collect();
        parts.len() >= 2
            && parts.iter().all(|p| {
                self.mine.skip.contains(*p)
                    || self.spell.correct(p)
                    || self.lists.has_name(p)
                    || self.lists.has_name_extended(p, line)
            })
    }

    /// คำ หรือหลายคำที่คั่นด้วยเว้นวรรคหรือขีด ผ่านพจนานุกรมทุกส่วน · ตาม IsSpelledCorrect
    pub fn spelled(&self, s: &str) -> bool {
        if self.spell.correct(s) {
            return true;
        }
        if s.contains(' ') || s.contains('\n') {
            const TRIM: &[char] = &[
                '¡', '¿', ',', '.', '!', '?', ':', ';', '(', ')', '[', ']', '{', '}', '+', '-',
                '£', '\\', '"', '”', '„', '“', '«', '»', '#', '&', '%', '\r', '\n', '؟',
            ];
            return s
                .split([' ', '\r', '\n'])
                .filter(|p| !p.is_empty())
                .all(|p| self.spell.correct(p.trim_matches(TRIM)));
        }
        if s.contains('-') {
            return s
                .split('-')
                .filter(|p| !p.is_empty())
                .all(|p| self.spell.correct(p));
        }
        false
    }

    pub(super) fn word_or_name(&self, cand: &str) -> bool {
        let bare = cand.trim_matches(|c| matches!(c, '\'' | '’'));
        bare.chars().count() > 1 && (self.spelled(bare) || self.lists.has_name(bare))
    }

    pub fn do_spell(&self, w: &str) -> bool {
        self.spell.correct(w)
    }

    /// คำแนะนำ · คำที่ตัวใหญ่เกินครึ่งใส่คำแนะนำแรกแบบตัวใหญ่ไว้หน้า · ตาม GetSpellCheckSuggestions
    pub fn suggestions(&self, w: &str) -> Vec<String> {
        let mut s = self.spell.suggest(w);
        let letters = w.chars().filter(|c| is_letter(*c)).count();
        let upper = w.chars().filter(|c| c.is_uppercase()).count();
        if !s.is_empty() && upper > letters / 2 {
            let uc = s[0].to_uppercase();
            if !s.contains(&uc) {
                s.insert(0, uc);
            }
        }
        s
    }

    /// คู่ใหม่ของคำเดิมแทนคู่เก่า · ใช้ในงานนี้ก่อน แล้วค่อยบันทึกลงไฟล์ของผู้ใช้ เขียนไม่ได้คืนผิดพลาด (ผู้ช่วยตรวจทาน R13)
    pub fn change_all(&mut self, from: &str, to: &str) -> Result<(), String> {
        self.mine.change_all.insert(from.into(), to.into());
        self.replace.add_word_or_partial(from, to).map(|_| ())
    }
    pub fn skip_all(&mut self, w: &str) {
        if !w.trim().is_empty() {
            self.mine.skip.insert(w.into());
        }
    }
    pub fn add_name(&mut self, n: &str) -> Result<(), String> {
        if n.trim().is_empty() {
            Ok(())
        } else {
            self.lists.add_name(n.trim()).map(|_| ())
        }
    }
    /// เพิ่มคำลงพจนานุกรมของผู้ใช้ (บันทึกลงไฟล์ของผู้ใช้) · ตาม AddToUserDictionary
    pub fn add_user_word(&mut self, w: &str) -> Result<bool, String> {
        self.lists.add_user_word(w)
    }
}
