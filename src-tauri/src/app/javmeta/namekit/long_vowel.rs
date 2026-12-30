//! สะกดเสียงยาวของชื่อโรมันแบบเดียวทั้งคลัง ตัดเสียงยาวทิ้งตามที่เคาะไว้ (BUGS ข้อ 520 1424.3) Ooba Ohba Ouba เป็น Oba
//! ชื่อที่แปลงจากคานะตัดอยู่แล้ว ชื่อที่ใช้ตามเว็บยังไม่ตัด คลังเดียวจึงมีทั้ง Ooba กับ Otori
//! ตรงกับ src/lib/longVowel.ts ชุดตัวอย่างร่วมกัน src/lib/longVowelCases.json แก้ที่หนึ่งแก้อีกที่ด้วย

use super::common::hepburn_part;
use super::v2::u_start;

/// คำอ่านที่ขึ้นต้นด้วย う ซึ่งเจอบ่อยในนามสกุล ใช้ตอนไม่รู้คันจิ Inoue Koume Setouchi Matsuura
const U_WORDS: [&str; 4] = ["ue", "ume", "uchi", "ura"];

/// เขียนแบบโรมันญี่ปุ่นไหม · ชื่อฝรั่งอย่าง Cooper Louise ไม่แตะ
fn is_japanese(word: &str) -> bool {
    let w: Vec<char> = word.to_ascii_lowercase().chars().collect();
    let next = |i: usize| w.get(i + 1).copied();
    w.iter().enumerate().all(|(i, &c)| match c {
        'l' | 'q' | 'v' | 'x' => false,
        'c' => matches!(next(i), Some('h' | 'c')),
        _ => c.is_ascii_lowercase(),
    }) && w.last().is_some_and(|c| "aiueonh".contains(*c))
}

/// คำอ่านที่ う เริ่มคำใหม่ในชื่อนี้ ไม่ใช่เสียงยาวของตัวข้างหน้า
fn u_words(kanji: &str) -> Vec<String> {
    let mut out: Vec<String> = kanji
        .chars()
        .flat_map(u_start)
        .map(|r| hepburn_part(r))
        .collect();
    let has_han = kanji.chars().any(|c| matches!(c, '\u{4e00}'..='\u{9fff}'));
    if !has_han || kanji.contains('う') {
        out.extend(U_WORDS.map(str::to_string));
    }
    out
}

fn short_word(word: &str, starts: &[String]) -> String {
    if !is_japanese(word) {
        return word.to_string();
    }
    let low = word.to_ascii_lowercase();
    let mut out = String::with_capacity(word.len());
    let mut prev = ' ';
    for (i, c) in word.char_indices() {
        let rest = &low[i..];
        let l = c.to_ascii_lowercase();
        let long = match (prev, l) {
            ('o' | 'u', 'u') => !starts.iter().any(|s| rest.starts_with(s.as_str())),
            ('o', 'o') => true,
            ('o', 'h') => !rest[1..].starts_with(['a', 'i', 'u', 'e', 'o']),
            _ => false,
        };
        if !long {
            out.push(c);
            prev = l;
        }
    }
    out
}

/// ตัดเสียงยาวทุกคำในชื่อ · คันจิช่วยบอกว่า う ตัวไหนเริ่มคำใหม่ ว่างได้
pub fn short_long(roman: &str, kanji: &str) -> String {
    // ชื่อฝรั่งเขียนคาตาคานะคั่นจุด ใช้ตามที่เว็บเขียน
    if !roman.is_ascii() || kanji.contains('・') {
        return roman.to_string();
    }
    let starts = u_words(kanji);
    roman
        .split(' ')
        .map(|w| short_word(w, &starts))
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(test)]
#[path = "long_vowel_tests.rs"]
mod tests;
