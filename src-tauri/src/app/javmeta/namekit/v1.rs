//! ตัวแปลงชื่อรุ่น 1 ตัวเดิมที่ใช้แปลงรอบแรก (src/lib/kana.ts ที่ commit 96a4a0b · BUGS ข้อ 943.2)
//! แปลงจากคานะล้วน ไม่รู้คันจิ · แบ่งนามสกุลด้วยชื่อเว้นวรรคจากเว็บอื่น แบ่งตรงชื่อต้นได้อย่างเดียว · ห้ามแก้ ผลรุ่นนี้ล็อกไว้

use super::common::{
    cap, cap_words, hepburn_part, kana_tail, loose_romaji, no_space, spellings, split_ws, to_hira,
};

/// เฮปเบิร์นของคานะทั้งชื่อ ตัดช่องว่างก่อน
pub fn kana_to_hepburn(kana: &str) -> String {
    hepburn_part(&no_space(kana))
}

/// ตัวอ่านของคานะหนึ่งท่อน เฮปเบิร์นก่อน แล้วตัวสะกดแบบฝรั่งที่จดไว้
fn readings_of(part: &str) -> Vec<String> {
    let mut v = vec![kana_to_hepburn(part)];
    v.extend(spellings(part).iter().cloned());
    v
}

/// แบ่งตัวอ่านเป็นสองท่อนให้ตรงชื่อสองคำ · คืน (ท่อนแรก ท่อนหลัง ตรงลำดับไหม)
pub fn kana_split(kana: &str, name: &str) -> Option<(String, String, bool)> {
    let w = split_ws(name.trim());
    if w.len() != 2 {
        return None;
    }
    let ch: Vec<char> = no_space(kana).chars().collect();
    let hit = |part: &str, word: &str| {
        readings_of(part)
            .into_iter()
            .find(|r| loose_romaji(r) == loose_romaji(word))
            .filter(|r| !r.is_empty())
    };
    for i in 1..ch.len() {
        let a: String = ch[..i].iter().collect();
        let b: String = ch[i..].iter().collect();
        if let (Some(x), Some(y)) = (hit(&a, w[0]), hit(&b, w[1])) {
            return Some((x, y, true));
        }
        if let (Some(x), Some(y)) = (hit(&a, w[1]), hit(&b, w[0])) {
            return Some((x, y, false));
        }
    }
    None
}

/// ตัวอ่านภาษาอังกฤษของคานะ แบ่งนามสกุลกับชื่อต้นถ้าเทียบชื่อได้ (englishReading รุ่นเดิม)
pub fn english_reading(kana: &str, names: &[String]) -> String {
    if kana.trim().is_empty() {
        return String::new();
    }
    for n in names {
        if let Some((a, b, _)) = kana_split(kana, n) {
            return format!("{} {}", cap(&a.to_lowercase()), cap(&b.to_lowercase()));
        }
    }
    // นามสกุลอ่านต่างแต่ชื่อต้นตรง แบ่งตรงชื่อต้น (BUGS ข้อ 911.2)
    let all = kana_to_hepburn(kana).to_lowercase();
    for n in names {
        let low = n.trim().to_lowercase();
        let w = split_ws(&low);
        if w.len() != 2 {
            continue;
        }
        if let Some(tail) = w
            .iter()
            .find(|x| x.len() > 2 && all.ends_with(**x) && all.len() - x.len() > 1)
        {
            return format!("{} {}", cap(&all[..all.len() - tail.len()]), cap(tail));
        }
    }
    cap(&all)
}

/// แบ่งจากคันจิที่ลงท้ายด้วยคานะ 森沢かな กับ もりさわかな ได้ Morisawa Kana · แบ่งไม่ได้คืนค่าว่าง
pub fn by_kanji(kanji: &str, kana: &str) -> String {
    let Some(tail) = kana_tail(kanji) else {
        return String::new();
    };
    if tail.chars().count() == kanji.chars().count() {
        return String::new();
    }
    let k = to_hira(&no_space(kana));
    let t = to_hira(&tail);
    if !k.ends_with(&t) || k.len() == t.len() {
        return String::new();
    }
    let head = &k[..k.len() - t.len()];
    format!(
        "{} {}",
        cap_words(&kana_to_hepburn(head)),
        cap_words(&kana_to_hepburn(&t))
    )
}

/// ลำดับวิธีแบ่ง ① ชื่อเว้นวรรคจากเว็บอื่น ② คันจิลงท้ายคานะ ③ แบ่งไม่ได้ ติดกันทั้งชื่อ · คืน (ชื่อ วิธี)
pub fn read_name(kanji: &str, kana: &str, hints: &[String]) -> (String, String) {
    let via = english_reading(kana, hints);
    if via.contains(char::is_whitespace) {
        return (via, "ชื่อจากเว็บอื่น".into());
    }
    let k = by_kanji(kanji, kana);
    if !k.is_empty() {
        return (k, "คันจิลงท้ายคานะ".into());
    }
    (cap_words(&kana_to_hepburn(kana)), String::new())
}
