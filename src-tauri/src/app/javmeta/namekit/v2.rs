//! ตัวแปลงชื่อรุ่น 2 (src/lib/kana.ts หลังแก้ข้อ 943.1 943.3 · BUGS ข้อ 943.5) · ห้ามแก้ ผลรุ่นนี้ล็อกไว้
//! เพิ่มจากรุ่น 1 ① う ที่เริ่มคำใหม่ตามคันจิไม่ยุบเป็นเสียงยาว 小梅 こうめ ได้ Koume ② ชื่อตัวอังกฤษใช้ตามที่เขียน
//! ③ แบ่งตรงนามสกุลที่เว็บเขียนตรงได้ด้วย 合原槻羽 กับ Tsukiha Aihara ได้ Aihara Kiu

use super::common::{
    cap, cap_words, hepburn_part, kana_tail, latin_name, loose_romaji, no_space, spellings,
    split_ws, to_hira,
};

/// คันจิที่อ่านขึ้นต้นด้วย う ในชื่อคน · う ตรงนี้เริ่มคำใหม่ ไม่ใช่เสียงยาวของ お ข้างหน้า
pub(super) fn u_start(k: char) -> &'static [&'static str] {
    match k {
        '梅' => &["うめ"],
        '内' => &["うち"],
        '浦' | '麗' => &["うら"],
        '上' | '植' => &["うえ"],
        '歌' | '詩' | '唄' => &["うた"],
        '海' => &["うみ"],
        '宇' | '卯' | '鵜' => &["う"],
        '牛' => &["うし"],
        '臼' | '碓' => &["うす"],
        '潤' => &["うる"],
        _ => &[],
    }
}

/// จุดในคานะที่ う เริ่มคำใหม่ตามคันจิของชื่อ · ต้องมีสระ お หรือ う อยู่ข้างหน้า
fn word_starts(hira: &[char], kanji: &str) -> Vec<usize> {
    let find = |r: &[char], from: usize| (from..hira.len()).find(|&i| hira[i..].starts_with(r));
    let mut out: Vec<usize> = vec![];
    for k in kanji.chars() {
        for r in u_start(k) {
            let r: Vec<char> = r.chars().collect();
            let mut at = find(&r, 1);
            while let Some(i) = at {
                let prev = hepburn_part(&hira[i - 1].to_string());
                if (prev.ends_with('o') || prev.ends_with('u')) && !out.contains(&i) {
                    out.push(i);
                }
                at = find(&r, i + 1);
            }
        }
    }
    out.sort_unstable();
    out
}

/// เฮปเบิร์นของคานะทั้งชื่อ ส่งคันจิมาด้วย う ที่เริ่มคำใหม่ไม่ถูกยุบ · คันจิว่างทำงานแบบรุ่น 1
pub fn kana_to_hepburn(kana: &str, kanji: &str) -> String {
    let hira: Vec<char> = to_hira(&no_space(kana)).chars().collect();
    let cuts = if kanji.is_empty() {
        vec![]
    } else {
        word_starts(&hira, kanji)
    };
    let mut out = String::new();
    let mut from = 0;
    for &c in cuts.iter().chain(std::iter::once(&hira.len())) {
        out.push_str(&hepburn_part(&hira[from..c].iter().collect::<String>()));
        from = c;
    }
    out
}

/// ตัวอ่านของคานะหนึ่งท่อน เฮปเบิร์นก่อน แล้วตัวสะกดแบบฝรั่งที่จดไว้
fn readings_of(part: &str, kanji: &str) -> Vec<String> {
    let mut v = vec![kana_to_hepburn(part, kanji)];
    v.extend(spellings(part).iter().cloned());
    v
}

/// แบ่งตัวอ่านเป็นสองท่อนให้ตรงชื่อสองคำ · คืน (ท่อนแรก ท่อนหลัง ตรงลำดับไหม)
pub fn kana_split(kana: &str, name: &str, kanji: &str) -> Option<(String, String, bool)> {
    let w = split_ws(name.trim());
    if w.len() != 2 {
        return None;
    }
    let ch: Vec<char> = no_space(kana).chars().collect();
    let hit = |part: &str, word: &str| {
        readings_of(part, kanji)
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

/// ตัวอ่านภาษาอังกฤษของชื่อ รู้คันจิด้วย (nameReading)
pub fn name_reading(kana: &str, kanji: &str, names: &[String]) -> String {
    let latin = latin_name(kanji);
    if !latin.is_empty() {
        return latin;
    }
    if kana.trim().is_empty() {
        return String::new();
    }
    for n in names {
        if let Some((a, b, _)) = kana_split(kana, n, kanji) {
            return format!("{} {}", cap(&a.to_lowercase()), cap(&b.to_lowercase()));
        }
    }
    let all = kana_to_hepburn(kana, kanji).to_lowercase();
    // นามสกุลอ่านต่างแต่ชื่อต้นตรง แบ่งตรงชื่อต้น (BUGS ข้อ 911.2)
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
    // ชื่อต้นอ่านต่างแต่นามสกุลตรง แบ่งตรงนามสกุล (BUGS ข้อ 943.3)
    for n in names {
        let low = n.trim().to_lowercase();
        let w = split_ws(&low);
        if w.len() != 2 {
            continue;
        }
        if let Some(head) = w
            .iter()
            .find(|x| x.len() > 2 && all.starts_with(**x) && all.len() - x.len() > 1)
        {
            return format!("{} {}", cap(head), cap(&all[head.len()..]));
        }
    }
    cap(&all)
}

/// แบ่งจากคันจิที่ลงท้ายด้วยคานะ · รุ่นนี้ส่งคันจิให้ตัวแปลงด้วย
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
        cap_words(&kana_to_hepburn(head, kanji)),
        cap_words(&kana_to_hepburn(&t, kanji))
    )
}

/// ลำดับวิธีแบ่ง ⓪ ชื่อตัวอังกฤษ ① ชื่อจากเว็บอื่น ② คันจิลงท้ายคานะ ③ แบ่งไม่ได้ · คืน (ชื่อ วิธี)
pub fn read_name(kanji: &str, kana: &str, hints: &[String]) -> (String, String) {
    let latin = latin_name(kanji);
    if !latin.is_empty() {
        return (latin, "ชื่อตัวอังกฤษ".into());
    }
    let via = name_reading(kana, kanji, hints);
    if via.contains(char::is_whitespace) {
        return (via, "ชื่อจากเว็บอื่น".into());
    }
    let k = by_kanji(kanji, kana);
    if !k.is_empty() {
        return (k, "คันจิลงท้ายคานะ".into());
    }
    (cap_words(&kana_to_hepburn(kana, kanji)), String::new())
}
