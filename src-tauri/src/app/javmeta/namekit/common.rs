//! ส่วนกลางของตัวแปลงชื่อทุกรุ่น ตารางคานะ เฮปเบิร์นทีละท่อน ตัวยุบเสียงยาว ตัวสะกดแบบฝรั่ง
//! ยกจาก src/lib/kana.ts คำต่อคำทางตรรกะ (BUGS ข้อ 943.5) · ไม่เรียกอะไรของโปรแกรม แยกเป็นเครตได้

use std::collections::HashMap;
use std::sync::LazyLock;

/// คานะตัวเดียวเป็นอักษรโรมัน
fn base(c: char) -> Option<&'static str> {
    Some(match c {
        'あ' | 'ぁ' => "a",
        'い' | 'ぃ' => "i",
        'う' | 'ぅ' => "u",
        'え' | 'ぇ' => "e",
        'お' | 'ぉ' | 'を' => "o",
        'か' => "ka",
        'き' => "ki",
        'く' => "ku",
        'け' => "ke",
        'こ' => "ko",
        'が' => "ga",
        'ぎ' => "gi",
        'ぐ' => "gu",
        'げ' => "ge",
        'ご' => "go",
        'さ' => "sa",
        'し' => "shi",
        'す' => "su",
        'せ' => "se",
        'そ' => "so",
        'ざ' => "za",
        'じ' | 'ぢ' => "ji",
        'ず' | 'づ' => "zu",
        'ぜ' => "ze",
        'ぞ' => "zo",
        'た' => "ta",
        'ち' => "chi",
        'つ' => "tsu",
        'て' => "te",
        'と' => "to",
        'だ' => "da",
        'で' => "de",
        'ど' => "do",
        'な' => "na",
        'に' => "ni",
        'ぬ' => "nu",
        'ね' => "ne",
        'の' => "no",
        'は' => "ha",
        'ひ' => "hi",
        'ふ' => "fu",
        'へ' => "he",
        'ほ' => "ho",
        'ば' => "ba",
        'び' => "bi",
        'ぶ' => "bu",
        'べ' => "be",
        'ぼ' => "bo",
        'ぱ' => "pa",
        'ぴ' => "pi",
        'ぷ' => "pu",
        'ぺ' => "pe",
        'ぽ' => "po",
        'ま' => "ma",
        'み' => "mi",
        'む' => "mu",
        'め' => "me",
        'も' => "mo",
        'や' => "ya",
        'ゆ' => "yu",
        'よ' => "yo",
        'ら' => "ra",
        'り' => "ri",
        'る' => "ru",
        'れ' => "re",
        'ろ' => "ro",
        'わ' => "wa",
        'ん' => "n",
        'ゔ' => "vu",
        _ => return None,
    })
}

/// ゃ ゅ ょ ตัวเล็กหลังพยัญชนะ
fn yoon(c: char) -> Option<char> {
    match c {
        'ゃ' => Some('a'),
        'ゅ' => Some('u'),
        'ょ' => Some('o'),
        _ => None,
    }
}

/// เสียงควบที่เขียนด้วยสระตัวเล็ก (BUGS ข้อ 584.138)
fn digraph(a: char, b: char) -> Option<&'static str> {
    Some(match (a, b) {
        ('ふ', 'ぁ') => "fa",
        ('ふ', 'ぃ') => "fi",
        ('ふ', 'ぇ') => "fe",
        ('ふ', 'ぉ') => "fo",
        ('て', 'ぃ') => "ti",
        ('で', 'ぃ') => "di",
        ('と', 'ぅ') => "tu",
        ('ど', 'ぅ') => "du",
        ('う', 'ぃ') => "wi",
        ('う', 'ぇ') => "we",
        ('う', 'ぉ') => "wo",
        ('ゔ', 'ぁ') => "va",
        ('ゔ', 'ぃ') => "vi",
        ('ゔ', 'ぇ') => "ve",
        ('ゔ', 'ぉ') => "vo",
        ('し', 'ぇ') => "she",
        ('ち', 'ぇ') => "che",
        ('じ', 'ぇ') => "je",
        _ => return None,
    })
}

/// คาตาคานะเป็นฮิรางานะ (U+30A1 ถึง U+30F6 ลบ 0x60 · ー คงเดิม)
pub fn to_hira(s: &str) -> String {
    s.chars()
        .map(|c| {
            let n = u32::from(c);
            if (0x30a1..=0x30f6).contains(&n) {
                char::from_u32(n - 0x60).unwrap_or(c)
            } else {
                c
            }
        })
        .collect()
}

/// ตัดช่องว่างทุกชนิดออก (แบบ replace(/\s+/g, ""))
pub fn no_space(s: &str) -> String {
    s.chars().filter(|c| !c.is_whitespace()).collect()
}

/// ยุบเสียงยาวซ้ำจนนิ่ง ou oo uu เป็นตัวเดียว (BUGS ข้อ 520)
pub fn collapse_long(s: &str) -> String {
    let mut out = s.to_string();
    loop {
        let next = out.replace("ou", "o").replace("oo", "o").replace("uu", "u");
        if next == out {
            return out;
        }
        out = next;
    }
}

/// เฮปเบิร์นของคานะหนึ่งท่อน ตัวเล็กทั้งหมด ตัวที่ไม่รู้จักข้าม แล้วยุบเสียงยาว (kanaToHepburnPart)
pub fn hepburn_part(kana: &str) -> String {
    let s: Vec<char> = to_hira(kana).chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < s.len() {
        let c = s[i];
        let nx = s.get(i + 1).copied();
        if c == 'っ' {
            // ตัวซ้ำของพยัญชนะถัดไป ち เป็น tch · ตัวถัดไปเป็นสระหรือไม่มี ไม่เบิ้ล (BUGS ข้อ 584.138)
            let r = nx.and_then(base).unwrap_or("");
            if let Some(first) = r.chars().next()
                && !"aiueo".contains(first)
            {
                out.push(if r.starts_with("ch") { 't' } else { first });
            }
            i += 1;
            continue;
        }
        if let Some(d) = nx.and_then(|n| digraph(c, n)) {
            out.push_str(d);
            i += 2;
            continue;
        }
        if c == 'ー' {
            i += 1;
            continue;
        }
        let Some(b) = base(c) else {
            i += 1;
            continue;
        };
        if let Some(v) = nx.and_then(yoon) {
            let stem = &b[..b.len() - 1];
            out.push_str(stem);
            if !matches!(b, "shi" | "chi" | "ji") {
                out.push('y');
            }
            out.push(v);
            i += 2;
            continue;
        }
        out.push_str(b);
        i += 1;
    }
    collapse_long(&out)
}

/// ตัวอักษรโรมันมีเครื่องหมายเป็นตัวธรรมดา แทน NFD แล้วตัดเครื่องหมายของฝั่งหน้าจอ (Satō เป็น sato)
fn fold(c: char) -> char {
    match c {
        'à'..='å' | 'ā' | 'ă' | 'ą' => 'a',
        'è'..='ë' | 'ē' | 'ĕ' | 'ė' | 'ę' | 'ě' => 'e',
        'ì'..='ï' | 'ĩ' | 'ī' | 'ĭ' | 'į' => 'i',
        'ò'..='ö' | 'ō' | 'ŏ' | 'ő' => 'o',
        'ù'..='ü' | 'ũ' | 'ū' | 'ŭ' | 'ů' | 'ű' | 'ų' => 'u',
        'ñ' | 'ń' | 'ň' => 'n',
        'ç' | 'ć' | 'č' => 'c',
        'ý' | 'ÿ' => 'y',
        _ => c,
    }
}

/// แทนที่ตัว `from` ที่ตัวถัดไปผ่านเงื่อนไข เป็น `to` (แบบ lookahead ของ regex)
fn replace_ahead(s: &str, pat: &str, to: &str, ok: impl Fn(Option<char>) -> bool) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(i) = rest.find(pat) {
        let after = &rest[i + pat.len()..];
        out.push_str(&rest[..i]);
        out.push_str(if ok(after.chars().next()) { to } else { pat });
        rest = after;
    }
    out.push_str(rest);
    out
}

/// ยุบเสียงยาวแบบที่โปรแกรมเก็บชื่อ ไม่สนวรรคกับตัวพิมพ์ · oh ที่ไม่มีสระตาม เป็น o · m หน้า b p m เป็น n (looseRomaji)
pub fn loose_romaji(s: &str) -> String {
    let t: String = s
        .to_lowercase()
        .chars()
        .map(fold)
        .filter(char::is_ascii_lowercase)
        .collect();
    let vowel = |c: Option<char>| c.is_some_and(|c| "aiueo".contains(c));
    let t = replace_ahead(&t, "oh", "o", |c| !vowel(c));
    let t = replace_ahead(&t, "m", "n", |c| c.is_some_and(|c| "bpm".contains(c)));
    collapse_long(&t)
}

/// ตัวแรกเป็นตัวใหญ่ (cap ของ kana.ts)
pub fn cap(s: &str) -> String {
    let mut ch = s.chars();
    ch.next()
        .map_or_else(String::new, |f| f.to_uppercase().chain(ch).collect())
}

/// ตัวแรกของทุกคำ a ถึง z เป็นตัวใหญ่ (cap ของสคริปต์)
pub fn cap_words(s: &str) -> String {
    let mut out = String::new();
    let mut start = true;
    for c in s.chars() {
        out.push(if start && c.is_ascii_lowercase() {
            c.to_ascii_uppercase()
        } else {
            c
        });
        start = c.is_whitespace();
    }
    out
}

/// ชื่อเดียวกันไหม ไม่สนลำดับนามสกุลกับชื่อต้น ไม่สนเสียงยาว ii กับ i (sameName ของสคริปต์)
pub fn same_name(a: &str, b: &str) -> bool {
    let w = |s: &str| {
        let mut v: Vec<String> = split_ws(s)
            .iter()
            .map(|x| loose_romaji(x).replace("ii", "i"))
            .collect();
        v.sort();
        v.join(" ")
    };
    w(a) == w(b)
}

/// แบ่งตามช่องว่างแบบ split(/\s+/) ของ JavaScript ตรงทุกกรณี · ช่องว่างหัวหรือท้ายได้คำว่างหนึ่งคำ
/// ข้อความว่างได้คำว่างหนึ่งคำ ("Fuyuka Shirai \n\n" ได้สามคำ คำท้ายว่าง แบบเดียวกับสคริปต์เดิม)
pub fn split_ws(s: &str) -> Vec<&str> {
    let mut out = vec![];
    let mut start = 0;
    let mut in_ws = false;
    for (i, c) in s.char_indices() {
        if c.is_whitespace() {
            if !in_ws {
                out.push(&s[start..i]);
                in_ws = true;
            }
        } else if in_ws {
            start = i;
            in_ws = false;
        }
    }
    out.push(if in_ws { "" } else { &s[start..] });
    out
}

/// ตัวสะกดแบบฝรั่งที่จดไว้ ありす เป็น Alice (BUGS ข้อ 584.191) ไฟล์เดียวกับหน้าจอ
static SPELLINGS: LazyLock<HashMap<String, Vec<String>>> = LazyLock::new(|| {
    let raw = include_str!("../../../../../src/lib/nameSpellings.json");
    serde_json::from_str::<serde_json::Value>(raw)
        .ok()
        .and_then(|v| v.get("map").cloned())
        .and_then(|m| serde_json::from_value(m).ok())
        .unwrap_or_default()
});

/// ตัวสะกดแบบฝรั่งของคานะหนึ่งท่อน
pub fn spellings(part: &str) -> &'static [String] {
    SPELLINGS.get(&to_hira(part)).map_or(&[], Vec::as_slice)
}

/// คานะต่อท้ายคันจิ 森沢かな ได้ かな · ไม่มีคืน None
pub fn kana_tail(kanji: &str) -> Option<String> {
    let is_kana = |c: char| matches!(u32::from(c), 0x3041..=0x3096 | 0x30a1..=0x30fa | 0x30fc);
    let tail: Vec<char> = kanji.chars().rev().take_while(|&c| is_kana(c)).collect();
    if tail.is_empty() {
        None
    } else {
        Some(tail.into_iter().rev().collect())
    }
}

/// ชื่อที่เขียนด้วยตัวอังกฤษอยู่แล้ว (AIKA JULIA EMILY) ใช้ตามที่เขียน (latinName · BUGS ข้อ 943.1)
pub fn latin_name(name: &str) -> String {
    let t = name.trim();
    let mut ch = t.chars();
    let ok = ch.next().is_some_and(|c| c.is_ascii_alphabetic())
        && ch.all(|c| c.is_ascii_alphabetic() || matches!(c, ' ' | '.' | '\'' | '-'));
    if ok { t.to_string() } else { String::new() }
}
