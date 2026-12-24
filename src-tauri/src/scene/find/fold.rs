//! เทียบคำที่ค้นกับประโยคแบบที่คนอ่าน (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
//! ไม่สนเว้นวรรค เครื่องหมาย ตัวเล็กใหญ่ ตัวเต็มความกว้างของญี่ปุ่น และลำดับที่พิมพ์สระกับวรรณยุกต์ · เสียงประกอบในวงเล็บไม่นับ
//! คำที่ค้นกับประโยคผ่านตัวเดียวกัน เทียบกันตรง ๆ ได้ · จำตำแหน่งเดิมไว้ จึงไฮไลต์ในประโยคเดิมได้
use std::ops::Range;

use serde::Serialize;
use unicode_segmentation::UnicodeSegmentation;

/// ท่อนของประโยค ต่อทุกท่อนแล้วได้ประโยคเดิม
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Part {
    pub text: String,
    pub hit: bool,
}

/// วงเล็บของเสียงประกอบ เปิดกับปิด
const SOUNDS: [([char; 2], [char; 2]); 2] =
    [(['(', '（'], [')', '）']), (['[', '［'], [']', '］'])];
/// คานะครึ่งความกว้าง U+FF66 ถึง U+FF9D เรียงตามรหัส
const KANA: &str = "ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン";
/// นิคหิต ครึ่งบนของสระอำ
const NIKHAHIT: char = '\u{e4d}';

/// สระบนล่าง วรรณยุกต์ การันต์ พิมพ์ลำดับไหนตาก็เห็นเหมือนกัน
fn is_mark(c: char) -> bool {
    matches!(c, '\u{e31}' | '\u{e34}'..='\u{e3a}' | '\u{e47}'..='\u{e4e}')
}

/// คานะที่จุดขุ่นหรือวงกลมตามมาแยกตัว รวมเป็นตัวเดียว · ｶ กับ ﾞ เป็น ガ
fn voiced(base: char, mark: char) -> Option<char> {
    let step = match (mark, base) {
        ('ﾞ' | '\u{3099}', 'ウ') => return Some('ヴ'),
        ('ﾞ' | '\u{3099}', 'か'..='と' | 'は'..='ほ' | 'カ'..='ト' | 'ハ'..='ホ') => 1,
        ('ﾟ' | '\u{309a}', 'は'..='ほ' | 'ハ'..='ホ') => 2,
        _ => return None,
    };
    char::from_u32(u32::from(base) + step)
}

/// ตัวเดียวกันที่เขียนคนละความกว้าง
fn narrow(c: char) -> char {
    let from = |start: char| u32::from(c) - u32::from(start);
    match c {
        '！'..='～' => char::from_u32(from('！') + 0x21).unwrap_or(c),
        'ｦ'..='ﾝ' => KANA.chars().nth(from('ｦ') as usize).unwrap_or(c),
        _ => c,
    }
}

/// ตัวอักษรที่ใช้เทียบ กับที่ของมันในข้อความเดิม
#[derive(Default)]
struct Letters(Vec<(char, Range<usize>)>);

impl Letters {
    fn of(text: &str, skip_sounds: bool) -> Self {
        let mut letters = Self::default();
        let mut quiet_to = 0;
        for (at, c) in text.char_indices() {
            if at < quiet_to {
                continue;
            }
            if skip_sounds
                && let Some((_, close)) = SOUNDS.iter().find(|(open, _)| open.contains(&c))
                && let Some((len, close)) = text[at..].char_indices().find(|x| close.contains(&x.1))
            {
                quiet_to = at + len + close.len_utf8();
                continue;
            }
            letters.push(c, at..at + c.len_utf8());
        }
        letters
    }

    fn push(&mut self, c: char, at: Range<usize>) {
        let last = self.0.last().map(|l| l.0);
        if let Some(joined) = last.and_then(|base| voiced(base, c)) {
            self.swap_last(joined);
        } else if c == 'ำ' {
            self.mark(NIKHAHIT, at.clone());
            self.0.push(('า', at));
        } else if is_mark(c) {
            self.mark(c, at);
        } else if c == 'เ' && last == Some('เ') {
            // พิมพ์สระเอสองตัวแทนสระแอ ตาเห็นเหมือนกัน
            self.swap_last('แ');
        } else {
            for c in narrow(c).to_lowercase().filter(|c| c.is_alphanumeric()) {
                self.0.push((c, at.clone()));
            }
        }
    }

    fn swap_last(&mut self, c: char) {
        if let Some(last) = self.0.last_mut() {
            last.0 = c;
        }
    }

    /// ใส่เรียงตามรหัสในกลุ่มที่ติดกัน · วรรณยุกต์ที่พิมพ์หลังสระอำย้ายมาอยู่ก่อนสระอา
    fn mark(&mut self, c: char, at: Range<usize>) {
        let split_am = matches!(&self.0[..], [.., (NIKHAHIT, _), ('า', _)]);
        let aa = if split_am { self.0.pop() } else { None };
        let same = self.0.iter().rev().take_while(|l| is_mark(l.0));
        let after = same.take_while(|l| l.0 > c).count();
        self.0.insert(self.0.len() - after, (c, at));
        self.0.extend(aa);
    }

    fn text(&self) -> String {
        self.0.iter().map(|l| l.0).collect()
    }
}

/// คำที่ค้น · วงเล็บที่พิมพ์มาเองไม่ใช่เสียงประกอบ
pub fn needle(typed: &str) -> String {
    Letters::of(typed, false).text()
}

/// ประโยคทั้งเรื่องแบบที่ใช้เทียบ บรรทัดละประโยค ลำดับเดิม
pub fn fold<'a>(lines: impl Iterator<Item = &'a str>) -> String {
    let mut all = String::new();
    for line in lines {
        all.extend(Letters::of(line, true).0.iter().map(|l| l.0));
        all.push('\n');
    }
    all
}

/// ประโยคที่เท่าไหร่บ้างมีคำนี้ นับจากศูนย์
pub fn rows(folded: &str, needle: &str) -> Vec<usize> {
    let mut found = vec![];
    if needle.is_empty() {
        return found;
    }
    let (mut row, mut seen) = (0, 0);
    for (at, _) in folded.match_indices(needle) {
        row += folded.as_bytes()[seen..at]
            .iter()
            .filter(|b| **b == b'\n')
            .count();
        seen = at;
        if found.last() != Some(&row) {
            found.push(row);
        }
    }
    found
}

/// ตัดประโยคเป็นท่อนที่เจอกับไม่เจอ · ไม่ตัดกลางพยัญชนะกับสระหรือวรรณยุกต์ของมัน
pub fn cut(line: &str, needle: &str) -> Vec<Part> {
    let letters = Letters::of(line, true).0;
    let want: Vec<char> = needle.chars().collect();
    let mut spans: Vec<Range<usize>> = vec![];
    let mut from = 0;
    while !want.is_empty()
        && let Some(here) = letters.get(from..from + want.len())
    {
        if here.iter().map(|l| l.0).eq(want.iter().copied()) {
            let start = here.iter().map(|l| l.1.start).min();
            let end = here.iter().map(|l| l.1.end).max();
            spans.extend(start.zip(end).map(|(start, end)| start..end));
            from += want.len();
        } else {
            from += 1;
        }
    }
    let mut parts: Vec<Part> = vec![];
    for (at, seen) in line.grapheme_indices(true) {
        let hit = spans
            .iter()
            .any(|s| s.start < at + seen.len() && at < s.end);
        match parts.last_mut() {
            Some(last) if last.hit == hit => last.text += seen,
            _ => parts.push(Part {
                text: seen.into(),
                hit,
            }),
        }
    }
    parts
}

#[cfg(test)]
#[path = "fold_tests.rs"]
mod tests;
