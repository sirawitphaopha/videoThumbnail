//! แก้ * # / ที่ตัวจับคู่ภาพใส่แทนตัวอักษรที่อ่านไม่ออก (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

impl FixEngine {
    /// * กลางคำลองทุกตัวอักษร เปลี่ยนเมื่อมีคำในพจนานุกรมคำเดียว · * ท้ายคำไม่แตะ ช่องเกินสองหรืออักษรน้อยกว่าสามไม่แตะ · ตาม FillUnknownCharactersInWords
    #[allow(
        clippy::unwrap_used,
        reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
    )]
    pub fn fill_unknown_chars(&self, text: &str) -> String {
        if !text.contains('*') {
            return text.into();
        }
        let c: Vec<char> = text.chars().collect();
        let part = |x: char| is_lod(x) || x == '\'' || x == '*';
        let mut out = String::new();
        let mut i = 0;
        while i < c.len() {
            if !part(c[i]) {
                out.push(c[i]);
                i += 1;
                continue;
            }
            let mut j = i;
            while j < c.len() && part(c[j]) {
                j += 1;
            }
            let m: String = c[i..j].iter().collect();
            i = j;
            if !m.contains('*') {
                out.push_str(&m);
                continue;
            }
            let word = m.trim_end_matches('*').to_string();
            let trailing = &m[word.len()..];
            let (mut gaps, mut letters, mut digit) = (0, 0, false);
            for ch in word.chars() {
                if ch == '*' {
                    gaps += 1
                } else if is_letter(ch) {
                    letters += 1
                } else if crate::ocr::nocr_text::is_digit(ch) {
                    digit = true
                }
            }
            if digit || gaps == 0 || gaps > 2 || letters < 3 {
                out.push_str(&m);
                continue;
            }
            let mut chars: Vec<char> = word.chars().collect();
            let mut found: Option<String> = None;
            if !self.fill_gap(&mut chars, 0, &mut found) || found.is_none() {
                out.push_str(&m);
                continue;
            }
            out.push_str(&found.unwrap());
            out.push_str(trailing);
        }
        out
    }

    pub(super) fn fill_gap(
        &self,
        chars: &mut Vec<char>,
        start: usize,
        found: &mut Option<String>,
    ) -> bool {
        let Some(gap) = (start..chars.len()).find(|&k| chars[k] == '*') else {
            let cand: String = chars.iter().collect();
            if cand.starts_with('\'') || cand.ends_with('\'') || !self.do_spell(&cand) {
                return true;
            }
            if let Some(f) = found {
                return f.to_lowercase() == cand.to_lowercase();
            }
            *found = Some(cand);
            return true;
        };
        let set = if gap == 0 {
            "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
        } else {
            "abcdefghijklmnopqrstuvwxyz'"
        };
        for ch in set.chars() {
            chars[gap] = ch;
            if !self.fill_gap(chars, gap + 1, found) {
                chars[gap] = '*';
                return false;
            }
        }
        chars[gap] = '*';
        true
    }

    /// # ระหว่างตัวอักษรคืออะพอสทรอฟีตัวเอียง เมื่อพจนานุกรมหรือรายชื่อรู้จักผล · ตาม FixHashMisreadAsApostrophe
    pub(super) fn fix_hash(&self, text: &str) -> String {
        if !text.contains('#') {
            return text.into();
        }
        replace_tokens(
            text,
            |c, i| !(i > 0 && (is_lod(c[i - 1]) || matches!(c[i - 1], '#' | '/' | '\'' | '’'))),
            |x| is_letter(x) || matches!(x, '\'' | '’' | '/' | '#'),
            |t| {
                let c: Vec<char> = t.chars().collect();
                (1..c.len().saturating_sub(1)).any(|k| {
                    c[k] == '#'
                        && (is_letter(c[k - 1]) || c[k - 1] == '/')
                        && (is_letter(c[k + 1]) || c[k + 1] == '/')
                })
            },
            |m| {
                let cand = m.replace('#', "'");
                if cand.contains('/') {
                    return cand;
                }
                let bare = cand.trim_matches(|c| matches!(c, '\'' | '’'));
                if bare.chars().count() > 1 && (self.spelled(bare) || self.lists.has_name(bare)) {
                    cand
                } else {
                    m.into()
                }
            },
        )
    }

    /// / ที่ติดตัวอักษรคือ l i I ตัวเอียง · / ยืนเดี่ยวคือ I · ตาม FixSlashMisreadAsL
    pub(super) fn fix_slash(&self, text: &str) -> String {
        if !text.contains('/') {
            return text.into();
        }
        let mut text = text.to_string();
        if self.spelled("I") && has_lone_slash(&text) {
            let c: Vec<char> = text.chars().collect();
            let mut out = String::new();
            for (i, &ch) in c.iter().enumerate() {
                let lone = ch == '/'
                    && (i == 0 || c[i - 1].is_whitespace() || c[i - 1] == '>')
                    && (i + 1 == c.len() || c[i + 1].is_whitespace() || c[i + 1] == '<');
                if lone && !separator_slash(&c, i) {
                    out.push('I');
                } else {
                    out.push(ch);
                }
            }
            text = out;
        }
        let snapshot = text.clone();
        let cs: Vec<char> = snapshot.chars().collect();
        replace_tokens_at(
            &snapshot,
            |c, i| !(i > 0 && (is_lod(c[i - 1]) || matches!(c[i - 1], '/' | '\'' | '’' | '<'))),
            |x| is_letter(x) || matches!(x, '\'' | '’' | '/'),
            |t| {
                let c: Vec<char> = t.chars().collect();
                (0..c.len()).any(|k| {
                    (k > 0 && c[k] == '/' && is_letter(c[k - 1]))
                        || (c[k] == '/'
                            && (c.get(k + 1).is_some_and(|x| is_letter(*x))
                                || (c.get(k + 1).is_some_and(|x| matches!(x, '\'' | '’'))
                                    && c.get(k + 2).is_some_and(|x| is_letter(*x)))))
                })
            },
            |token, at| self.slash_token(token, &cs, &snapshot, at),
        )
    }

    #[allow(
        clippy::unwrap_used,
        reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
    )]
    pub(super) fn slash_token(&self, token: &str, _cs: &[char], text: &str, at: usize) -> String {
        // ตำแหน่งไบต์ของชิ้นนี้จริง ไม่ใช่ของคำแรกที่หน้าตาเหมือนกัน (ผู้ช่วยตรวจทาน R22)
        let idx = text
            .char_indices()
            .nth(at)
            .map(|(b, _)| b)
            .unwrap_or(text.len());
        if token.starts_with("//") || (idx > 0 && text[..idx].ends_with(':')) {
            return token.into();
        }
        let parts: Vec<&str> = token.split('/').filter(|p| !p.is_empty()).collect();
        if parts.len() > 1
            && parts
                .iter()
                .all(|p| p.chars().count() > 1 && self.spelled(p))
        {
            return token.into();
        }
        let tc: Vec<char> = token.chars().collect();
        let mut chars: Vec<char> = tc.iter().map(|&c| if c == '/' { 'l' } else { c }).collect();
        for i in 1..chars.len() {
            if chars[i] == 'I' && chars[i - 1].is_lowercase() {
                chars[i] = 'l';
            }
        }
        let cand: String = chars.iter().collect();
        if self.word_or_name(&cand) {
            return cand;
        }
        let slashes: Vec<usize> = (0..tc.len()).filter(|&i| tc[i] == '/').collect();
        if slashes.len() > 4 {
            return token.into();
        }
        let start = sentence_start(text, idx);
        let readings: Vec<&str> = slashes
            .iter()
            .map(|&s| {
                if s != 0 {
                    "li"
                } else if start {
                    "lIi"
                } else {
                    "liI"
                }
            })
            .collect();
        let mut picks = vec![0usize; readings.len()];
        loop {
            for (k, &s) in slashes.iter().enumerate() {
                chars[s] = readings[k].chars().nth(picks[k]).unwrap();
            }
            let cand: String = chars.iter().collect();
            if self.word_or_name(&cand) {
                return cand;
            }
            let mut p = picks.len() as i64 - 1;
            while p >= 0 {
                picks[p as usize] += 1;
                if picks[p as usize] == readings[p as usize].chars().count() {
                    picks[p as usize] = 0;
                    p -= 1;
                } else {
                    break;
                }
            }
            if p < 0 {
                break;
            }
        }
        token.into()
    }
}
