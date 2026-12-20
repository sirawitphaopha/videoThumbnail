//! รายการแก้คำ OCR (แผน OCR ขั้น 8 · BUGS ข้อ 143) ไฟล์ <ภาษา>_OCRFixReplaceList.xml ของ Subtitle Edit แปดหมวด
//! WholeWords PartialWordsAlways PartialWords PartialLines PartialLinesAlways BeginLines EndLines WholeLines กับนิพจน์ RegularExpressions
//! และ RegularExpressionsIfSpelledCorrectly (ใช้เมื่อผลสะกดถูก) · คู่ที่ผู้ใช้เพิ่มเก็บในไฟล์ <ภาษา>_OCRFixReplaceList_User.xml ในโฟลเดอร์ของโปรแกรม
//! นิพจน์เป็นแบบ .NET (มองหน้า มองหลัง) ใช้ห้องสมุด fancy-regex
//!
//! แปลจาก src/libuilogic/Ocr/FixEngine/OcrFixReplaceList2.cs SpellCheckRegex.cs และ Utilities.AddSpaceBeforeFrenchPunctuation
//! ของ Subtitle Edit สัญญา MIT · Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
#![allow(
    dead_code,
    reason = "ระบบ OCR ตามแผน OCR (BUGS ข้อ 143) บางฟังก์ชันเรียกจากตัวคุมงานกับเทส ยังไม่ได้ต่อเข้าหน้าจอครบทุกตัว (BUGS ข้อ 571.7)"
)]

use crate::ocr::ocrfix::Spell;
use fancy_regex::Regex;
use std::path::{Path, PathBuf};

// ---------------------------------------------------------------- รายการแก้คำ

/// รายการแก้คำของหนึ่งภาษา · ตาม OcrFixReplaceList2
#[derive(Default)]
pub struct ReplaceList {
    pub words: Vec<(String, String)>,
    pub partial_lines: Vec<(String, String)>,
    partial_lines_always: Vec<(String, String)>,
    begin_lines: Vec<(String, String)>,
    end_lines: Vec<(String, String)>,
    whole_lines: Vec<(String, String)>,
    partial_words_always: Vec<(String, String)>,
    partial_words: Vec<(String, String)>,
    regex: Vec<(String, String, Regex)>,
    spell_regex: Vec<SpellRegex>,
    greek: bool,
    user_file: PathBuf,
    pub hardcoded: bool,
}

fn merge(
    base: &mut Vec<(String, String)>,
    removed: Vec<(String, String)>,
    added: Vec<(String, String)>,
) {
    for r in removed {
        base.retain(|p| p.0 != r.0);
    }
    for a in added {
        if !base.iter().any(|p| p.0 == a.0) {
            base.push(a);
        }
    }
}

fn get<'a>(v: &'a [(String, String)], k: &str) -> Option<&'a str> {
    v.iter().find(|p| p.0 == k).map(|p| p.1.as_str())
}

impl ReplaceList {
    /// เปิดรายการของภาษา (รหัสสามตัว) · ไม่มีไฟล์ได้รายการว่าง (ภาษาไทยยังไม่มีรายการของ Subtitle Edit)
    pub fn from_lang(dict_dir: &Path, user_dir: &Path, lang3: &str) -> Self {
        let file = dict_dir.join(format!("{lang3}_OCRFixReplaceList.xml"));
        let user_file = user_dir.join(format!("{lang3}_OCRFixReplaceList_User.xml"));
        let read = |p: &Path| {
            std::fs::read_to_string(p)
                .map(|s| s.trim_start_matches('\u{feff}').to_string())
                .unwrap_or_default()
        };
        let (doc, user) = (read(&file), read(&user_file));
        let mut l = ReplaceList {
            greek: lang3 == "ell",
            user_file,
            hardcoded: true,
            ..Default::default()
        };
        l.words = load_pairs(&doc, "WholeWords", true);
        l.partial_words_always = load_pairs(&doc, "PartialWordsAlways", true);
        l.partial_words = load_pairs(&doc, "PartialWords", false);
        l.partial_lines = load_pairs(&doc, "PartialLines", true);
        l.partial_lines_always = load_pairs(&doc, "PartialLinesAlways", true);
        l.begin_lines = load_pairs(&doc, "BeginLines", true);
        l.end_lines = load_pairs(&doc, "EndLines", true);
        l.whole_lines = load_pairs(&doc, "WholeLines", true);
        merge(
            &mut l.words,
            load_pairs(&user, "RemovedWholeWords", true),
            load_pairs(&user, "WholeWords", true),
        );
        merge(
            &mut l.partial_lines,
            load_pairs(&user, "RemovedPartialLines", true),
            load_pairs(&user, "PartialLines", true),
        );
        for r in load_pairs(&user, "RemovedPartialWords", true) {
            l.partial_words.retain(|p| p.0 != r.0);
        }
        for a in load_pairs(&user, "PartialWords", false) {
            if !l.partial_words.contains(&a) {
                l.partial_words.push(a);
            }
        }
        merge(
            &mut l.partial_words_always,
            load_pairs(&user, "RemovedPartialWordsAlways", true),
            load_pairs(&user, "PartialWordsAlways", true),
        );
        merge(
            &mut l.partial_lines_always,
            load_pairs(&user, "RemovedPartialLinesAlways", true),
            load_pairs(&user, "PartialLinesAlways", true),
        );
        merge(
            &mut l.begin_lines,
            load_pairs(&user, "RemovedBeginLines", true),
            load_pairs(&user, "BeginLines", true),
        );
        merge(
            &mut l.end_lines,
            load_pairs(&user, "RemovedEndLines", true),
            load_pairs(&user, "EndLines", true),
        );
        merge(
            &mut l.whole_lines,
            load_pairs(&user, "RemovedWholeLines", true),
            load_pairs(&user, "WholeLines", true),
        );
        let mut rx = load_regex_list(&doc, "RegularExpressions");
        for a in load_regex_list(&user, "RegularExpressions") {
            if !rx.iter().any(|p| p.0 == a.0) {
                rx.push(a);
            }
        }
        for r in load_regex_list(&user, "RemovedRegularExpressions") {
            rx.retain(|p| p.0 != r.0);
        }
        // นิพจน์ทั้งรายการใช้แบบหลายบรรทัด (RegexOptions.Multiline)
        l.regex = rx
            .into_iter()
            .filter_map(|(f, r)| {
                Regex::new(&format!("(?m){f}"))
                    .ok()
                    .map(|re| (f, net_replacement(&r), re))
            })
            .collect();
        let mut sr = SpellRegex::load(&doc, "RegularExpressionsIfSpelledCorrectly");
        for s in SpellRegex::load(&user, "RegularExpressionsIfSpelledCorrectly") {
            if !sr.iter().any(|x| x.find == s.find) {
                sr.push(s);
            }
        }
        let removed: Vec<String> =
            section_items(&user, "RemovedRegularExpressionsIfSpelledCorrectly")
                .iter()
                .filter_map(|t| t.attr("find"))
                .collect();
        sr.retain(|s| !removed.contains(&s.find));
        l.spell_regex = sr;
        l
    }

    /// แก้ทั้งบรรทัด ทั้งบรรทัดตรงพอดี ขึ้นต้นบรรทัด ลงท้ายบรรทัด ส่วนของบรรทัดตามขอบคำ ส่วนของบรรทัดเสมอ นิพจน์ แล้วนิพจน์ที่ใช้เมื่อสะกดถูก
    /// skip_end ลงท้ายที่เติมจุดไม่ต้องเติม เพราะบรรทัดถัดไปขึ้นภายใน 600 ms ด้วยตัวเล็ก · ตาม FixOcrErrorViaLineReplaceList
    #[allow(
        clippy::too_many_arguments,
        reason = "พารามิเตอร์แต่ละตัวเป็นค่าของขั้นตอนนี้โดยตรง รวมเป็นโครงสร้างแล้วอ่านยากกว่าและไม่มีที่อื่นใช้ร่วม (BUGS ข้อ 571.7)"
    )]
    pub fn fix_line(
        &self,
        input: &str,
        skip_end: bool,
        _index: usize,
        spell: &dyn Spell,
        ignore: &mut Vec<String>,
        spelled_ok: bool,
        known: &dyn Fn(&str) -> bool,
    ) -> String {
        if let Some(w) = get(&self.whole_lines, input) {
            return w.into();
        }
        let mut t = input.to_string();
        let mut pre = String::new();
        if t.starts_with("<i>") {
            pre.push_str("<i>");
            t = t[3..].to_string();
        }
        while t.chars().count() > 1 && " -\"['¶(".contains(t.chars().next().unwrap()) {
            let c = t.remove(0);
            pre.push(c);
        }
        if t.starts_with("<i>") {
            pre.push_str("<i>");
            t = t[3..].to_string();
        }
        let mut lines: Vec<String> = vec![];
        for l in t.split("\r\n").flat_map(|x| x.split(['\r', '\n'])) {
            let mut s = l.to_string();
            for (from, with) in &self.begin_lines {
                if !s.contains(from.as_str()) {
                    continue;
                }
                if s.starts_with(from.as_str()) {
                    s = format!("{with}{}", &s[from.len()..]);
                }
                for p in [". ", "! ", "? "] {
                    s = s.replace(&format!("{p}{from}"), &format!("{p}{with}"));
                }
                if s.starts_with(&format!("\"{from}")) && !from.starts_with('"') {
                    s = s.replace(&format!("\"{from}"), &format!("\"{with}"));
                }
            }
            lines.push(s);
        }
        let mut t = format!("{pre}{}", lines.join("\n").trim_end_matches(['\r', '\n']));
        let mut post = "";
        if t.ends_with("</i>") {
            t.truncate(t.len() - 4);
            post = "</i>";
        }
        for (from, to) in &self.end_lines {
            if t.ends_with(from.as_str())
                && !(skip_end && to.ends_with('.') && !from.ends_with('.'))
            {
                let p = t.len() - from.len();
                t = format!("{}{to}", &t[..p]);
            }
        }
        t.push_str(post);
        for (from, to) in &self.partial_lines {
            if t.contains(from.as_str()) {
                t = replace_word(&t, from, to);
            }
        }
        for (from, to) in &self.partial_lines_always {
            if t.contains(from.as_str()) {
                t = t.replace(from.as_str(), to);
            }
        }
        for (_, rep, re) in &self.regex {
            t = re.replace_all(&t, rep.as_str()).into_owned();
        }
        if !spelled_ok {
            let dict = |w: &str| spell.correct(w);
            for sr in &self.spell_regex {
                t = sr.apply(&t, ignore, known, &dict);
            }
        }
        t
    }

    /// แก้หนึ่งคำ อักษรควบ อะพอสทรอฟีโค้ง ทั้งคำ ส่วนของคำเสมอ ? กลางคำ I 1 0 l ในคำ · ตาม FixCommonWordErrors
    pub fn fix_common_word_errors(&self, input: &str) -> String {
        let mut word = input.to_string();
        if self.hardcoded {
            word = word
                .replace('ﬀ', "ff")
                .replace('ﬁ', "fi")
                .replace('ﬂ', "fl")
                .replace('ﬃ', "ffi")
                .replace('ﬄ', "ffl");
            if !self.greek {
                word = word.replace('ν', "v");
            }
            word = word.replace(['’', '`', '´', '‘'], "'");
        }
        let (wp, ww, wq) = strip_affixes(&word);
        if !ww.is_empty()
            && let Some(r) = self.replace_word_lookup(&wp, &ww, &wq)
        {
            return r;
        }
        for (k, v) in &self.partial_words_always {
            word = word.replace(k.as_str(), v);
        }
        let (pre, mut w, post) = strip_affixes(&word);
        let whole = format!("{pre}{w}{post}");
        if w.is_empty() {
            return whole;
        }
        if w.contains('?') {
            let c: Vec<char> = w.chars().collect();
            let letter = |x: char| {
                "ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅÄÖÉÈÀÙÂÊÎÔÛËÏabcdefghijklmnopqrstuvwxyzæøåäöéèàùâêîôûëï".contains(x)
            };
            if let Some(i) = (1..c.len().saturating_sub(1))
                .find(|&i| !c[i - 1].is_whitespace() && c[i] == '?' && letter(c[i + 1]))
            {
                let mut cc = c.clone();
                cc.insert(i + 1, ' ');
                w = cc.iter().collect();
            }
        }
        if let Some(r) = self.replace_word_lookup(&pre, &w, &post) {
            return r;
        }
        let old = w.clone();
        if self.hardcoded {
            w = fix_i_or_1_inside_lower(&w);
            w = fix_0_inside_lower(&w);
            w = fix_i_or_1_inside_lower(&w);
            w = fix_lower_l_inside_upper(&w);
        }
        if old != w
            && let Some(r) = self.replace_word_lookup(&pre, &w, &post)
        {
            return r;
        }
        whole
    }

    fn replace_word_lookup(&self, pre: &str, w: &str, post: &str) -> Option<String> {
        if pre.is_empty() && post.is_empty() {
            return get(&self.words, w).map(String::from);
        }
        if let Some(r) = get(&self.words, &format!("{pre}{w}{post}")) {
            return Some(r.into());
        }
        if let Some(r) = get(&self.words, &format!("{pre}{w}")) {
            return Some(format!("{r}{post}"));
        }
        if let Some(r) = get(&self.words, &format!("{w}{post}")) {
            return Some(format!("{pre}{r}"));
        }
        get(&self.words, w).map(|r| format!("{pre}{r}{post}"))
    }
}

mod xml;
pub use xml::*;

mod affix;
pub use affix::*;

mod spell_regex;
pub use spell_regex::*;

mod pairs;

#[cfg(test)]
#[path = "ocrfix_list_tests.rs"]
mod tests;
