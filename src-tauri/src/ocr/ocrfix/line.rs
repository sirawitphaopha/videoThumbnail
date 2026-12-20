//! ผลแก้หนึ่งบรรทัด บริบทบรรทัดข้าง ๆ และข้อความที่ตัดหัวท้าย (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PartKind {
    Word,
    Whitespace,
    Tag,
    Special,
}

/// ชิ้นหนึ่งของบรรทัด · ตาม OcrFixLinePartResult
#[derive(Clone, Debug)]
pub struct Part {
    pub kind: PartKind,
    pub index: usize,
    pub word: String,
    pub fixed: String,
    pub ok: Option<bool>,
    pub guess_used: bool,
    /// คู่ที่รายการแก้คำเปลี่ยน (เดิม ใหม่)
    pub replacement: Option<(String, String)>,
}

/// ผลแก้หนึ่งบรรทัด · ตาม OcrFixLineResult
#[derive(Clone, Debug, Default)]
pub struct LineFix {
    pub line: usize,
    pub parts: Vec<Part>,
    pub replacement: Option<(String, String)>,
}

impl LineFix {
    pub fn text(&self) -> String {
        self.parts
            .iter()
            .map(|p| {
                if p.fixed.is_empty() {
                    p.word.as_str()
                } else {
                    p.fixed.as_str()
                }
            })
            .collect()
    }
    /// คำที่ไม่รู้จัก
    pub fn unknown(&self) -> Vec<&Part> {
        self.parts
            .iter()
            .filter(|p| p.kind == PartKind::Word && p.ok == Some(false))
            .collect()
    }
    /// คำที่เดาแก้
    pub fn guesses(&self) -> Vec<(&str, &str)> {
        self.parts
            .iter()
            .filter(|p| p.guess_used)
            .map(|p| (p.word.as_str(), p.fixed.as_str()))
            .collect()
    }
}

/// บรรทัดรอบข้างที่ตัวแก้ต้องรู้ · prev ข้อความของบรรทัดก่อนที่อ่านแล้ว (ตัวพิมพ์ใหญ่ต้นประโยค)
/// next_soon_lower บรรทัดถัดไปขึ้นภายใน 600 ms และขึ้นต้นด้วยตัวเล็ก (กฎลงท้ายบรรทัดไม่เติมจุด · ตาม SkipAddLineEnding)
#[derive(Default, Clone, Copy)]
pub struct Ctx<'a> {
    pub prev: Option<&'a str>,
    pub next_soon_lower: bool,
}

impl<'a> Ctx<'a> {
    /// จากเวลาของบรรทัดนี้กับบรรทัดถัดไป (มิลลิวินาที) และข้อความถัดไป
    pub fn new(prev: Option<&'a str>, end_ms: f64, next: Option<(f64, &str)>) -> Self {
        let next_soon_lower = next.is_some_and(|(start, t)| {
            let t = remove_tags(t);
            start - end_ms <= 600.0
                && t.chars()
                    .next()
                    .is_some_and(|c| c.is_alphabetic() && c.to_lowercase().next() == Some(c))
        });
        Ctx {
            prev,
            next_soon_lower,
        }
    }
}

/// ข้อความที่ตัดเครื่องหมายกับแท็กหน้าหลังออก · ตาม StrippableText
pub struct Strippable {
    pub pre: String,
    pub text: String,
    pub post: String,
}

impl Strippable {
    pub fn new(input: &str) -> Self {
        Self::with(input, " >-\"„”“['‘`´¶(♪¿¡.…—", " -\"”“]'`´¶)♪.!?:…—؛،؟")
    }
    pub fn with(input: &str, s_start: &str, s_end: &str) -> Self {
        let c: Vec<char> = input.chars().collect();
        let (mut start, mut end) = (0usize, c.len());
        let find = |ch: char, from: usize| (from..c.len()).find(|&i| c[i] == ch);
        if end > 0 && (c[0] == '<' || c[0] == '{' || s_start.contains(c[0])) {
            loop {
                let begin = start;
                while start < end && s_start.contains(c[start]) {
                    start += 1;
                }
                if let Some(e) = find('}', start)
                    && e > start
                    && start + 1 < end
                    && c[start] == '{'
                    && c[start + 1] == '\\'
                {
                    let next = if start + 2 < end {
                        find('{', start + 2)
                    } else {
                        None
                    };
                    if next.is_none_or(|n| n > e) {
                        start = e + 1;
                    }
                }
                if start < end
                    && c[start] == '<'
                    && let Some(e) = find('>', start)
                    && e - start >= 2
                {
                    start = e + 1;
                }
                if start <= begin {
                    break;
                }
            }
        }
        let ends_with = |end: usize, tag: &str| {
            let t: Vec<char> = tag.chars().collect();
            end >= t.len() && c[end - t.len()..end] == t[..]
        };
        if end > start && (c[end - 1] == '>' || s_end.contains(c[end - 1])) {
            loop {
                let begin = end;
                while end > start && s_end.contains(c[end - 1]) {
                    end -= 1;
                }
                if end > start && c[end - 1] == '>' {
                    if end - start >= 4
                        && (ends_with(end, "</i>")
                            || ends_with(end, "</b>")
                            || ends_with(end, "</u>"))
                    {
                        end -= 4;
                    }
                    if end - start >= 7 && ends_with(end, "</font>") {
                        end -= 7;
                    }
                    if end > start
                        && c[end - 1] == '>'
                        && let Some(lt) = (start..end - 1).rev().find(|&i| c[i] == '<')
                    {
                        let tag: String = c[lt + 1..end - 1].iter().collect();
                        if tag.starts_with("/c.") && !tag.contains(' ') && !tag.contains('\n') {
                            end = lt;
                        }
                    }
                }
                if end >= begin {
                    break;
                }
            }
        }
        Strippable {
            pre: c[..start].iter().collect(),
            text: c[start..end].iter().collect(),
            post: c[end..].iter().collect(),
        }
    }
}
