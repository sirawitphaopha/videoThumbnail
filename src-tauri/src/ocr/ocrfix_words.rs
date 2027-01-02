//! รายการคำของตัวแก้คำ OCR (แผน OCR ขั้น 8 · BUGS ข้อ 143) รายชื่อเฉพาะ คำของผู้ใช้ คำย่อ และตัวแยกคำที่เขียนติดกัน
//! ไฟล์ที่แนบมาอยู่โฟลเดอร์ tools/ocr/Dictionaries (en_names.xml en_US_se.xml en_abbreviations.xml eng_WordSplitList.txt)
//! คำที่ผู้ใช้เพิ่มเก็บในโฟลเดอร์ของโปรแกรม (user_dir) ชื่อไฟล์แบบเดียวกับ Subtitle Edit (en_names_user.xml en_US_user.xml)
//!
//! แปลจาก src/libuilogic/SpellCheck/SpellCheckWordLists.cs src/libse/Dictionaries/NameList.cs StringWithoutSpaceSplitToWords.cs
//! AbbreviationList.cs และ Iso639Dash2LanguageCode ของ Subtitle Edit สัญญา MIT
//! Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use crate::ocr::userdict::insert_in;

pub fn xml_escape(s: &str) -> String {
    crate::app::xml::escape(s)
}

/// ข้อความในทุกแท็กชื่อนี้ (<name>…</name>) ตามลำดับ · อ่านด้วย crate quick-xml (BUGS ข้อ 313.2) เดิมหาข้อความ <แท็ก> เอง
pub fn xml_tags(doc: &str, tag: &str) -> Vec<String> {
    crate::app::xml::elements(doc)
        .into_iter()
        .filter(|e| e.name == tag)
        .map(|e| e.text)
        .collect()
}

/// ข้อความของแท็ก tag แยกเป็นที่อยู่ในหมวด section กับที่อยู่นอกหมวด (บัญชีดำ คำที่ถอดออก) · เดิมตัดหมวดออกจากข้อความทั้งก้อน
fn xml_tags_split(doc: &str, tag: &str, section: &str) -> (Vec<String>, Vec<String>) {
    let (inside, outside): (Vec<_>, Vec<_>) = crate::app::xml::elements(doc)
        .into_iter()
        .filter(|e| e.name == tag)
        .partition(|e| e.inside(section));
    (
        inside.into_iter().map(|e| e.text).collect(),
        outside.into_iter().map(|e| e.text).collect(),
    )
}

/// ไฟล์คำ · ไม่มีไฟล์ได้ None · มีแต่อ่านไม่ได้จดลงบันทึกการใช้งาน เดิมงานอ่านเหมือนไม่เคยเพิ่มคำ (BUGS ข้อ 1534)
pub(crate) fn read(p: &Path) -> Option<String> {
    match std::fs::read_to_string(p) {
        Ok(s) => Some(s.trim_start_matches('\u{feff}').to_string()),
        Err(e) => {
            if e.kind() != std::io::ErrorKind::NotFound {
                crate::app::actlog::note("อ่านไฟล์คำของ OCR ไม่ได้", &format!("{} {e}", p.display()));
            }
            None
        }
    }
}

/// รหัสภาษาสองตัวจากรหัสสามตัว · ตาม Iso639Dash2LanguageCode.GetTwoLetterCodeFromThreeLetterCode
pub fn two_letter(lang3: &str) -> String {
    const MAP: &[(&str, &str)] = &[
        ("eng", "en"),
        ("tha", "th"),
        ("jpn", "ja"),
        ("fra", "fr"),
        ("fre", "fr"),
        ("deu", "de"),
        ("ger", "de"),
        ("spa", "es"),
        ("ita", "it"),
        ("por", "pt"),
        ("nld", "nl"),
        ("dut", "nl"),
        ("dan", "da"),
        ("swe", "sv"),
        ("nor", "no"),
        ("nob", "nb"),
        ("nno", "nn"),
        ("fin", "fi"),
        ("pol", "pl"),
        ("ces", "cs"),
        ("cze", "cs"),
        ("hun", "hu"),
        ("rus", "ru"),
        ("ukr", "uk"),
        ("ell", "el"),
        ("gre", "el"),
        ("tur", "tr"),
        ("ara", "ar"),
        ("heb", "he"),
        ("kor", "ko"),
        ("zho", "zh"),
        ("chi", "zh"),
        ("vie", "vi"),
        ("ind", "id"),
        ("msa", "ms"),
        ("may", "ms"),
        ("hrv", "hr"),
        ("srp", "sr"),
        ("slv", "sl"),
        ("slk", "sk"),
        ("slo", "sk"),
        ("ron", "ro"),
        ("rum", "ro"),
        ("bul", "bg"),
        ("bos", "bs"),
        ("cat", "ca"),
        ("eus", "eu"),
        ("baq", "eu"),
        ("glg", "gl"),
        ("isl", "is"),
        ("ice", "is"),
        ("lit", "lt"),
        ("lav", "lv"),
        ("est", "et"),
        ("fas", "fa"),
        ("per", "fa"),
        ("hin", "hi"),
        ("mkd", "mk"),
        ("mac", "mk"),
        ("khm", "km"),
        ("lao", "lo"),
        ("mya", "my"),
        ("bur", "my"),
    ];
    MAP.iter()
        .find(|m| m.0 == lang3)
        .map_or_else(|| lang3.chars().take(2).collect(), |m| m.1.to_string())
}

// ---------------------------------------------------------------- รายชื่อเฉพาะ

/// รายชื่อเฉพาะของภาษา · ไฟล์ของผู้ใช้ก่อน แล้วไฟล์ภาษา ไฟล์ภาษากับประเทศ และ names.xml · ชื่อในบัญชีดำเอาออก · ตาม NameList
#[derive(Default)]
pub struct NameList {
    pub names: HashSet<String>,
    pub multi: HashSet<String>,
    multi_upper: HashSet<String>,
    black: HashSet<String>,
    user_file: PathBuf,
    part_index: HashMap<String, Vec<String>>,
}

impl NameList {
    pub fn load(dict_dir: &Path, user_dir: &Path, five: &str) -> Self {
        let two: String = five.chars().take(2).collect::<String>().to_lowercase();
        let mut n = NameList {
            user_file: user_dir.join(format!("{two}_names_user.xml")),
            ..Default::default()
        };
        let files = [
            n.user_file.clone(),
            dict_dir.join(format!("{two}_names.xml")),
            dict_dir.join(format!("{five}_names.xml")),
            dict_dir.join("names.xml"),
        ];
        for f in &files {
            let Some(doc) = read(f) else { continue };
            let (black, rest) = xml_tags_split(&doc, "name", "blacklist");
            n.black.extend(black);
            for name in rest {
                if name.is_empty() {
                    continue;
                }
                if name.contains(' ') {
                    n.multi.insert(name);
                } else {
                    n.names.insert(name);
                }
            }
        }
        for b in &n.black {
            n.names.remove(b);
            n.multi.remove(b);
        }
        n.multi_upper = n.multi.iter().map(|m| m.to_uppercase()).collect();
        for m in &n.multi {
            for p in m.split(' ').filter(|p| !p.is_empty()) {
                n.part_index
                    .entry(p.to_string())
                    .or_default()
                    .push(m.clone());
            }
        }
        n
    }

    pub fn all(&self) -> Vec<String> {
        self.names.iter().chain(&self.multi).cloned().collect()
    }

    /// คำนี้เป็นส่วนของชื่อหลายคำที่อยู่ในข้อความไหม · ตาม IsInNamesMultiWordList
    pub fn in_multi(&self, input: &str, word: &str) -> bool {
        if input.is_empty() || word.is_empty() {
            return false;
        }
        if self.multi.contains(word) || self.multi_upper.contains(word) {
            return true;
        }
        let Some(c) = self.part_index.get(word) else {
            return false;
        };
        let text = input
            .replace("\r\n", " ")
            .replace('\n', " ")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        c.iter().any(|m| text.contains(m.as_str()))
    }

    /// เพิ่มชื่อลงไฟล์ของผู้ใช้ (ไฟล์เดิมลงถังขยะ) · ตาม NameList.Add · เขียนไฟล์ไม่ได้คืนผิดพลาด (ผู้ช่วยตรวจทาน R13)
    pub fn add(&mut self, name: &str) -> Result<(), String> {
        // อ่านไฟล์ก่อนแก้ในงาน อ่านไม่ได้แล้วงานกับไฟล์ไม่ต่างกัน
        let mut doc = crate::ocr::userdict::read_or_new(
            &self.user_file,
            "<names><blacklist></blacklist></names>",
        )?
        .trim_start_matches('\u{feff}')
        .to_string();
        if !xml_tags(&doc, "name").iter().any(|x| x == name) {
            let item = format!("<name>{}</name>", xml_escape(name));
            insert_in(&mut doc, "names", &item)?;
            write_user(&self.user_file, &doc)?;
        }
        self.black.remove(name);
        if name.contains(' ') {
            self.multi.insert(name.into());
        } else {
            self.names.insert(name.into());
        }
        Ok(())
    }
}

fn write_user(file: &Path, doc: &str) -> Result<(), String> {
    crate::app::outfile::save_over(file, doc.as_bytes(), false)
}

// ---------------------------------------------------------------- รายชื่อกับคำของผู้ใช้

const PERIOD_AND_DASH: [char; 2] = ['.', '-'];

/// รายชื่อเฉพาะ คำของผู้ใช้ วลี และชื่อที่มีจุดหรือขีด · ตาม SpellCheckWordLists
#[derive(Default)]
pub struct WordLists {
    lang: String,
    pub names: NameList,
    upper: HashSet<String>,
    apostrophe: HashSet<String>,
    dashed: HashSet<String>,
    dashed_by_part: HashMap<String, Vec<String>>,
    user_words: HashSet<String>,
    user_phrases: HashSet<String>,
    removed: HashSet<String>,
    /// ใช้ในงานแล้วแต่ยังเขียนลงไฟล์ไม่ได้ กดเพิ่มซ้ำต้องลองเขียนอีก
    unsaved: HashSet<String>,
    user_file: PathBuf,
}

impl WordLists {
    /// five ชื่อพจนานุกรม (en_US) ว่างคือไม่มีภาษา
    pub fn load(dict_dir: &Path, user_dir: &Path, five: &str) -> Self {
        let names = NameList::load(dict_dir, user_dir, five);
        let mut w = WordLists {
            lang: five.into(),
            user_file: user_dir.join(format!("{five}_user.xml")),
            ..Default::default()
        };
        w.upper = names.names.iter().map(|n| n.to_uppercase()).collect();
        if five.to_lowercase().starts_with("en_") {
            for n in &names.names {
                if !n.ends_with('s') {
                    w.apostrophe.insert(format!("{n}'s"));
                    w.apostrophe.insert(format!("{n}’s"));
                } else if !n.ends_with('\'') {
                    w.apostrophe.insert(format!("{n}'"));
                }
            }
        }
        let two: String = five.chars().take(2).collect::<String>().to_lowercase();
        let mut paths = vec![
            user_dir.join(format!("{five}_user.xml")),
            dict_dir.join(format!("{five}_se.xml")),
            user_dir.join(format!("{two}_user.xml")),
            dict_dir.join(format!("{two}_se.xml")),
        ];
        paths.dedup();
        let (mut user_file_words, mut shipped_removed, mut user_removed) =
            (HashSet::new(), HashSet::new(), HashSet::new());
        for p in &paths {
            let Some(doc) = read(p) else { continue };
            let is_user = p.to_string_lossy().to_lowercase().ends_with("_user.xml");
            let (removed, rest) = xml_tags_split(&doc, "word", "removed");
            for word in rest {
                if word.contains(' ') {
                    w.user_phrases.insert(word);
                } else {
                    if is_user {
                        user_file_words.insert(word.clone());
                    }
                    w.user_words.insert(word);
                }
            }
            let r: HashSet<String> = removed.into_iter().collect();
            if is_user {
                user_removed.extend(r)
            } else {
                shipped_removed.extend(r)
            }
        }
        for u in &user_file_words {
            shipped_removed.remove(u);
        }
        w.removed.extend(user_removed);
        w.removed.extend(shipped_removed);
        for r in &w.removed {
            w.user_words.remove(r);
        }
        let all: Vec<String> = names
            .multi
            .iter()
            .chain(&names.names)
            .chain(&w.user_words)
            .chain(&w.user_phrases)
            .cloned()
            .collect();
        for word in all {
            if word.contains(PERIOD_AND_DASH) {
                w.add_dashed(&word);
            }
        }
        w.names = names;
        w
    }

    fn add_dashed(&mut self, word: &str) {
        if !self.dashed.insert(word.into()) {
            return;
        }
        for p in word.split(PERIOD_AND_DASH).filter(|p| !p.is_empty()) {
            self.dashed_by_part
                .entry(p.into())
                .or_default()
                .push(word.into());
        }
    }

    pub fn all_names(&self) -> Vec<String> {
        self.names.all()
    }

    pub fn has_name(&self, w: &str) -> bool {
        self.names.names.contains(w)
            || ((w.starts_with('\'') || w.ends_with('\''))
                && self.names.names.contains(w.trim_matches('\'')))
    }

    /// ชื่อตัวใหญ่ล้วน ชื่อที่มี 's ส่วนของชื่อหลายคำ หรือส่วนของชื่อที่มีจุดหรือขีด ที่อยู่ในข้อความ · ตาม HasNameExtended
    pub fn has_name_extended(&self, w: &str, text: &str) -> bool {
        self.upper.contains(w)
            || self.apostrophe.contains(w)
            || self.names.in_multi(text, w)
            || (!w.is_empty()
                && self
                    .dashed_by_part
                    .get(w)
                    .is_some_and(|c| c.iter().any(|x| text.contains(x.as_str()))))
    }

    pub fn has_user_word(&self, w: &str) -> bool {
        if self.user_words.is_empty() {
            return false;
        }
        let s = normalize_user_word(w);
        self.user_words.contains(&s)
            || ((s.starts_with('\'') || s.ends_with('\''))
                && self.user_words.contains(s.trim_matches('\'')))
    }

    /// เพิ่มชื่อ · ภาษาอังกฤษเพิ่มรูป s และ 's ให้ด้วย · ตาม AddName
    pub fn add_name(&mut self, w: &str) -> Result<bool, String> {
        if w.is_empty() || self.names.names.contains(w) && !self.unsaved.contains(w) {
            return Ok(false);
        }
        self.names.names.insert(w.into());
        self.upper.insert(w.to_uppercase());
        if self.lang.starts_with("en_") && !w.ends_with('s') {
            self.names.names.insert(format!("{w}s"));
            self.upper.insert(format!("{}S", w.to_uppercase()));
        }
        if !w.ends_with('s') {
            self.apostrophe.insert(format!("{w}'s"));
            self.upper.insert(format!("{}'S", w.to_uppercase()));
        }
        if !w.ends_with('\'') {
            self.apostrophe.insert(format!("{w}'"));
        }
        if w.contains(PERIOD_AND_DASH) {
            self.add_dashed(w);
        }
        let saved = self.names.add(w);
        self.remember(w, saved)
    }

    /// ผลเขียนไฟล์ของคำที่เพิ่งเพิ่ม · เขียนไม่ได้จำไว้ กดซ้ำจะได้ไม่ตอบว่ามีอยู่แล้วทั้งที่ไฟล์ไม่มี (BUGS ข้อ 1534)
    fn remember(&mut self, w: &str, saved: Result<(), String>) -> Result<bool, String> {
        if saved.is_ok() {
            self.unsaved.remove(w);
        } else {
            self.unsaved.insert(w.into());
        }
        saved.map(|()| true)
    }

    /// เพิ่มคำลงพจนานุกรมของผู้ใช้ · ตาม AddUserWord
    pub fn add_user_word(&mut self, w: &str) -> Result<bool, String> {
        let w = normalize_user_word(w);
        if w.is_empty() || self.user_words.contains(&w) && !self.unsaved.contains(&w) {
            return Ok(false);
        }
        // ใช้ในงานนี้เสมอ เขียนไฟล์ไม่ได้ผู้เรียกบอกบนจอ (ผู้ช่วยตรวจทาน R13)
        self.removed.remove(&w);
        if w.contains(' ') {
            self.user_phrases.insert(w.clone());
        } else {
            self.user_words.insert(w.clone());
        }
        let saved = self.write_word(&w);
        self.remember(&w, saved)
    }

    /// เขียนคำลงไฟล์ของผู้ใช้
    fn write_word(&self, w: &str) -> Result<(), String> {
        let mut doc = crate::ocr::userdict::read_or_new(&self.user_file, "<words></words>")?
            .trim_start_matches('\u{feff}')
            .to_string();
        let item = format!("<word>{}</word>", xml_escape(w));
        insert_in(&mut doc, "words", &item)?;
        write_user(&self.user_file, &doc)
    }
}

/// อะพอสทรอฟีโค้งเป็นตัวตรง ตัดช่องว่างหัวท้าย · ตาม Utilities.NormalizeUserDictionaryWord
pub fn normalize_user_word(w: &str) -> String {
    w.trim().replace(['’', '‘'], "'")
}

#[cfg(test)]
#[path = "ocrfix_words_tests.rs"]
mod tests;

/// คำย่อกับคำที่เขียนติดกัน (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "ocrfix_words_split.rs"]
mod split;
pub use split::*;
