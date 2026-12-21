//! แบ่งชื่อนักแสดงอักษรโรมันที่ติดกันเป็นคำเดียว (BUGS ข้อ 514.6 พี่กันถาม "ในโปรแกรมีชื่อจดไว้อยู่นี่นา มันแก้ได้ไหม")
//!
//! นักแสดงใหม่ที่ยังไม่มีชื่ออังกฤษทางการ r18.dev ส่งตัวอ่านคานะทั้งชื่อติดกัน เช่น Matsuokamiou (松岡美桜)
//! ตารางชื่อตั้งต้นจาก Javinizer ไม่มีคนใหม่ปี 2026 จึงแก้จากตารางไม่ได้
//! ชื่อไฟล์รูปนักแสดงของ DMM เขียน นามสกุล_ชื่อ แบบคุนเร เช่น matuoka_miou.jpg · ใช้แบ่งคำ แปลงเป็นเฮปเบิร์น
//! เรียงนามสกุลก่อนแบบญี่ปุ่นทุกที่ (BUGS ข้อ 517 พี่กันเคาะ "ตามญี่ปุ่นดี เอานามสกุลก่อน") · r18.dev เขียนชื่อต้นก่อน (Rikka Ono) ตาราง Javinizer เขียนนามสกุลก่อน (Ono Rikka) ต้องเป็นแบบเดียว
//! ห้ามใช้ unsafe / unwrap / expect

/// ตัวสะกดคุนเรที่ต่างจากเฮปเบิร์น · ใช้เฉพาะต้นพยางค์ (ตัวก่อนหน้าเป็นสระ n หรือต้นคำ) กัน shu กลายเป็น sfu
const KUNREI: [(&str, &str); 16] = [
    ("sya", "sha"),
    ("syu", "shu"),
    ("syo", "sho"),
    ("tya", "cha"),
    ("tyu", "chu"),
    ("tyo", "cho"),
    ("zya", "ja"),
    ("zyu", "ju"),
    ("zyo", "jo"),
    ("si", "shi"),
    ("ti", "chi"),
    ("tu", "tsu"),
    ("hu", "fu"),
    ("zi", "ji"),
    ("di", "ji"),
    ("du", "zu"),
];

/// แปลงอักษรโรมันแบบคุนเรเป็นเฮปเบิร์น · ตัวเล็กทั้งหมด
pub(crate) fn hepburn(s: &str) -> String {
    // ตัวอักษรนอกภาษาอังกฤษไม่แปลง คืนตามเดิม · ไล่ทีละไบต์กับตัวอักษรญี่ปุ่นแล้วตัดกลางตัวอักษร โปรแกรมหยุดทำงาน (も = E3 82 82 มีไบต์ซ้ำ · Gemini ชี้ BUGS ข้อ 523)
    if !s.is_ascii() {
        return s.to_lowercase();
    }
    let low = s.to_ascii_lowercase();
    let b = low.as_bytes();
    let mut out = String::with_capacity(low.len() + 4);
    let mut i = 0;
    while i < b.len() {
        // ต้นพยางค์ ตัวก่อนหน้าเป็นสระ n หรือพยัญชนะตัวเดียวกัน (เสียงกัก っ เช่น ssi เป็น sshi tti เป็น tchi · Gemini ชี้ BUGS ข้อ 523)
        // พยัญชนะคนละตัวไม่นับ shu จึงไม่กลายเป็น sfu
        let start = i == 0
            || matches!(b[i - 1], b'a' | b'i' | b'u' | b'e' | b'o' | b'n')
            || b[i - 1] == b[i];
        let hit = if start {
            KUNREI
                .iter()
                .find(|(k, _)| b[i..].starts_with(k.as_bytes()))
        } else {
            None
        };
        match hit {
            Some((k, v)) => {
                out.push_str(v);
                i += k.len();
            }
            None => {
                out.push(char::from(b[i]));
                i += 1;
            }
        }
    }
    out
}

/// เทียบแบบไม่สนเสียงยาวกับระบบตัวสะกด · ตารางกับเว็บมักตัดเสียงยาวทิ้ง (Shinoda Yu) รูปของ DMM เขียนเต็ม (sinoda_yuu) · เทสใหญ่ข้อ 517 เจอ 1,140 คน
/// ขีดเสียงยาว ā ī ū ē ō และ â î û ê ô เป็นสระธรรมดา (เสียงยาวตัดทิ้งตามที่พี่กันเคาะ BUGS ข้อ 520 · Satō = Sato)
pub(crate) fn fold_macrons(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            'ā' | 'â' => 'a',
            'ī' | 'î' => 'i',
            'ū' | 'û' => 'u',
            'ē' | 'ê' => 'e',
            'ō' | 'ô' => 'o',
            'Ā' | 'Â' => 'A',
            'Ī' | 'Î' => 'I',
            'Ū' | 'Û' => 'U',
            'Ē' | 'Ê' => 'E',
            'Ō' | 'Ô' => 'O',
            c => c,
        })
        .collect()
}

pub(crate) fn loose(s: &str) -> String {
    let s = fold_macrons(s);
    if !s.is_ascii() {
        return s.to_lowercase();
    }
    let mut h = hepburn(&s);
    for (a, b) in [("ou", "o"), ("oo", "o"), ("uu", "u")] {
        while h.contains(a) {
            h = h.replace(a, b);
        }
    }
    // oh ยุบเฉพาะตอนไม่มีสระตามหลัง Satoh เป็น Sato แต่ Koharu ต้องไม่เป็น Koaru (Gemini ชี้ BUGS ข้อ 522)
    let b = h.as_bytes();
    let mut out = String::with_capacity(h.len());
    for (i, &c) in b.iter().enumerate() {
        let vowel_next = b.get(i + 1).is_some_and(|n| b"aiueo".contains(n));
        if c == b'h' && i > 0 && b[i - 1] == b'o' && !vowel_next {
            continue;
        }
        out.push(char::from(c));
    }
    // m หน้า b p m เป็น n (Namba กับ Nanba · Homma กับ Honma) ความยาวเท่าเดิม จุดแบ่งคำไม่เพี้ยน (BUGS ข้อ 522 ชุดตัวอย่าง src/lib/phoneticCases.json)
    let b = out.into_bytes();
    let mut fixed = b.clone();
    for i in 0..b.len().saturating_sub(1) {
        if b[i] == b'm' && matches!(b[i + 1], b'b' | b'p' | b'm') {
            fixed[i] = b'n';
        }
    }
    String::from_utf8(fixed).unwrap_or_default()
}

fn title(s: &str) -> String {
    let mut c = s.chars();
    c.next()
        .map(|f| f.to_ascii_uppercase().to_string() + c.as_str())
        .unwrap_or_default()
}

/// นามสกุลกับชื่อจากลิงก์รูปนักแสดงของ DMM แปลงเป็นเฮปเบิร์นแล้ว (…/actjpgs/matuoka_miou.jpg → matsuoka miou)
pub(crate) fn from_thumb(thumb: &str) -> Option<(String, String)> {
    from_thumb_raw(thumb).map(|(f, g)| (hepburn(&f), hepburn(&g)))
}

/// นามสกุลกับชื่อตามที่เขียนในชื่อไฟล์รูป ยังไม่แปลง · ชื่อไฟล์แบบอื่นคืน None
pub(crate) fn from_thumb_raw(thumb: &str) -> Option<(String, String)> {
    if !thumb.contains("actjpgs") {
        return None;
    }
    // ตัด ?v= #... · ชื่อไฟล์ตัวใหญ่ก็อ่านได้ (Gemini ชี้ BUGS ข้อ 564)
    let file = thumb
        .split(['?', '#'])
        .next()?
        .rsplit('/')
        .next()?
        .to_ascii_lowercase();
    let stem = file.split('.').next()?;
    let mut parts = stem.split('_');
    let (family, given) = (parts.next()?, parts.next()?);
    // ตัวท้ายอย่าง _2 คือรูปที่สองของคนเดียวกัน ไม่ใช่ส่วนของชื่อ
    if parts.any(|p| p.is_empty() || !p.chars().all(|c| c.is_ascii_digit())) {
        return None;
    }
    let ok = |p: &str| p.len() >= 2 && p.chars().all(|c| c.is_ascii_lowercase());
    // เลขติดท้ายชื่อในรูป (kurata_mao2.jpg) คือรูปที่สองของคนเดียวกัน · เทสใหญ่ข้อ 517 เจอ 541 คน
    let given = given.trim_end_matches(|c: char| c.is_ascii_digit());
    (ok(family) && ok(given)).then(|| (family.to_string(), given.to_string()))
}

/// ชื่ออักษรโรมันที่เว้นวรรคแล้ว นามสกุล ชื่อ · ใช้เมื่อชื่อเดิมว่างหรือติดกันเป็นคำเดียวที่ตัวอักษรตรงกับรูป
/// ชื่อเดิมที่มีวรรคอยู่แล้ว หรือตัวอักษรไม่ตรงกับรูป (รูปของคนอื่น) คืน None ไม่แตะ
pub(crate) fn spaced(romaji: &str, thumb: &str) -> Option<String> {
    let folded = fold_macrons(romaji);
    let r = folded.trim();
    if r.chars().any(char::is_whitespace) || !r.is_ascii() {
        return None;
    }
    let raw = from_thumb_raw(thumb)?;
    let (family, given) = (hepburn(&raw.0), hepburn(&raw.1));
    if r.is_empty() {
        return Some(format!("{} {}", title(&family), title(&given)));
    }
    // คงตัวสะกดของเว็บไว้ หาแค่จุดแบ่งคำจากรูป · แปลงเฮปเบิร์นทั้งชื่อทำชื่อต่างชาติเพี้ยน Anastasia เป็น Anastashia (เทสใหญ่ข้อ 517)
    let low = r.to_ascii_lowercase();
    let (lf, lg) = (loose(&family), loose(&given));
    let cut = if low == format!("{}{}", raw.0, raw.1) {
        raw.0.len()
    } else {
        // หาจุดแบ่งตรง ๆ ไม่เทียบทั้งคำก่อน สระชนรอยต่อ (Shino|umi Matsu|umi) ตัวเทียบหลวมยุบข้ามรอยต่อจนไม่ตรง (Gemini ชี้ BUGS ข้อ 564)
        (1..low.len()).find(|&i| loose(&low[..i]) == lf && loose(&low[i..]) == lg)?
    };
    Some(format!("{} {}", title(&low[..cut]), title(&low[cut..])))
}

fn words(s: &str) -> Vec<String> {
    s.split_whitespace().map(loose).collect()
}

/// ชื่อสองคำที่เรียงชื่อต้นก่อน กลับเป็นนามสกุลก่อน · รู้ว่าคำไหนคือนามสกุลจากรูปของ DMM หรือจากตารางชื่อที่ยึดคันจิ (seed)
/// รู้ไม่ได้หรือเรียงถูกอยู่แล้ว คืน None
pub(crate) fn family_first(romaji: &str, thumb: &str, seed: Option<&str>) -> Option<String> {
    // ชื่อที่มีตัวอักษรนอกภาษาอังกฤษ (ชื่อญี่ปุ่นในช่องอักษรโรมัน) ไม่แตะ · ขีดเสียงยาวยุบก่อน (Gemini ชี้ BUGS ข้อ 523)
    let folded = fold_macrons(romaji);
    if !folded.is_ascii() {
        return None;
    }
    let romaji = folded.as_str();
    let w = words(romaji);
    // สองคำเหมือนกัน กลับแล้วก็เหมือนเดิม ไม่ต้องทำ (Gemini ชี้ BUGS ข้อ 564)
    if w.len() != 2 || w[0] == w[1] {
        return None;
    }
    let parts: Vec<&str> = romaji.split_whitespace().collect();
    let flip = || {
        Some(format!(
            "{} {}",
            title(&parts[1].to_ascii_lowercase()),
            title(&parts[0].to_ascii_lowercase())
        ))
    };
    if let Some((family, given)) = from_thumb(thumb) {
        let (family, given) = (loose(&family), loose(&given));
        if w[0] == given && w[1] == family {
            return flip();
        }
        if w[0] == family && w[1] == given {
            return None;
        }
    }
    let s = words(seed?);
    (s.len() == 2 && w[0] == s[1] && w[1] == s[0])
        .then(flip)
        .flatten()
}

/// แบ่งชื่อติดกันคำเดียวด้วยตารางนามสกุลกับชื่อต้น ใช้เมื่อไม่มีรูปของ DMM บอกจุดแบ่ง (BUGS ข้อ 584.115 584.116 พี่กัน "ระบบเเบ่งชื่อเธอมีปัญหานะ")
/// ต้องเจอทั้งนามสกุลในตารางนามสกุล และส่วนที่เหลือในตารางชื่อต้น ถึงจะแบ่ง · แบ่งได้หลายแบบ (Asami Nami กับ Asa Minami) คืน None ไม่เดา (Gemini เสนอ BUGS ข้อ 584.117)
pub(crate) fn by_parts(
    romaji: &str,
    family: &std::collections::HashSet<String>,
    given: &std::collections::HashSet<String>,
) -> Option<String> {
    let folded = fold_macrons(romaji);
    let r = folded.trim();
    if r.len() < 5 || !r.is_ascii() || !r.chars().all(|c| c.is_ascii_alphabetic()) {
        return None;
    }
    let low = r.to_ascii_lowercase();
    // ชื่อคำเดียวที่มีในตารางอยู่แล้ว (Minami Sakura Hitomi) ไม่หั่น (Gemini เสนอ BUGS ข้อ 584.132)
    let full = loose(&low);
    if given.contains(&full) || family.contains(&full) {
        return None;
    }
    let cuts: Vec<usize> = (2..low.len() - 1)
        .filter(|&i| family.contains(&loose(&low[..i])) && given.contains(&loose(&low[i..])))
        .collect();
    match cuts.as_slice() {
        [cut] => Some(format!("{} {}", title(&low[..*cut]), title(&low[*cut..]))),
        _ => None,
    }
}

/// แบ่งชื่อติดกันคำเดียวด้วยชื่อที่เขียนเว้นวรรคในข้อความของเรื่องเดียวกัน (ชื่อเรื่องภาษาอังกฤษ) · หลักฐานจริง ไม่เดา
/// ข้อความเขียนชื่อต้นก่อน (Nami Asami) ก็ได้ผลนามสกุลก่อนตามลำดับของ romaji เดิม · เจอจุดแบ่งต่างกันในข้อความเดียว คืน None
/// (Gemini เสนอ BUGS ข้อ 584.117 พี่กัน "เอาไปปรับได้" · เคส CAWB-025 r18.dev ส่ง Asaminami ชื่อเรื่องเขียน Asami Nami)
pub(crate) fn spaced_from_text(romaji: &str, text: &str) -> Option<String> {
    let folded = fold_macrons(romaji);
    let r = folded.trim();
    if r.len() < 4 || !r.is_ascii() || !r.chars().all(|c| c.is_ascii_alphabetic()) {
        return None;
    }
    let low = r.to_ascii_lowercase();
    // ยุบขีดเสียงยาวในข้อความก่อน Satō เป็น Sato · ตัด 's แสดงความเป็นเจ้าของ Nami's เป็น Nami (Gemini เสนอ BUGS ข้อ 584.132)
    let text = fold_macrons(text);
    let toks: Vec<String> = text
        .split_whitespace()
        .map(|w| {
            let w = w
                .trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '\'' && c != '\u{2019}');
            let w = ["'s", "'S", "\u{2019}s", "\u{2019}S"]
                .iter()
                .find_map(|s| w.strip_suffix(s))
                .unwrap_or(w);
            w.trim_matches(|c: char| !c.is_ascii_alphanumeric())
        })
        .filter(|w| w.len() >= 2 && w.chars().all(|c| c.is_ascii_alphabetic()))
        .map(loose)
        .collect();
    let mut found: Option<usize> = None;
    for pair in toks.windows(2) {
        let (a, b) = (&pair[0], &pair[1]);
        for i in 1..low.len() {
            let (x, y) = (loose(&low[..i]), loose(&low[i..]));
            if (x == *a && y == *b) || (x == *b && y == *a) {
                match found {
                    Some(f) if f != i => return None,
                    _ => found = Some(i),
                }
            }
        }
    }
    let cut = found?;
    Some(format!("{} {}", title(&low[..cut]), title(&low[cut..])))
}

/// จัดชื่ออักษรโรมันให้เป็นแบบเดียว แบ่งคำที่ติดกัน แล้วเรียงนามสกุลก่อน · seed คือชื่อจากตารางตั้งต้นของคันจินั้น (นามสกุลก่อนอยู่แล้ว)
pub(crate) fn normalize(romaji: &str, thumb: &str, seed: Option<&str>) -> Option<String> {
    // ลำดับหลักฐาน รูปของ DMM ก่อน แล้วตารางนามสกุลกับชื่อต้น · ชื่อในชื่อเรื่องแบ่งไว้ก่อนแล้วที่ split_from_title (names.rs merge.rs)
    // ชื่อที่ตารางตั้งต้นบอกว่าเป็นคำเดียว ไม่เอาตารางรวมมาหั่น (Gemini เสนอ BUGS ข้อ 584.132)
    let one_word_seed = seed.is_some_and(|s| !s.trim().contains(' '));
    let s = spaced(romaji, thumb).or_else(|| {
        if one_word_seed {
            return None;
        }
        let (f, g) = super::names_seed::name_parts();
        by_parts(romaji, f, g)
    });
    let base = s.as_deref().unwrap_or(romaji);
    family_first(base, thumb, seed).or(s)
}

/// ชื่ออักษรโรมันเฮปเบิร์นเป็นคุนเร Sato Shiori เป็น Sato Siori (BUGS ข้อ 520)
/// พี่กันเคาะเฮปเบิร์นเป็นหลัก เก็บคุนเรไว้ด้วย สลับได้ในหน้าตั้งค่า · เสียงยาวตัดทิ้งทั้งสองแบบ เทียบกันได้ตรงตัว
/// ชื่อที่มีตัวอักษรนอกภาษาอังกฤษคืนค่าว่าง
pub(crate) fn kunrei(romaji: &str) -> String {
    let folded = fold_macrons(romaji);
    let r = folded.trim();
    if r.is_empty() || !r.is_ascii() {
        return String::new();
    }
    r.split_whitespace()
        .map(kunrei_word)
        .collect::<Vec<_>>()
        .join(" ")
}

const HEP_TO_KUN: &[(&str, &str)] = &[
    ("tcha", "ttya"),
    ("tchu", "ttyu"),
    ("tcho", "ttyo"),
    ("tchi", "tti"),
    ("sha", "sya"),
    ("shu", "syu"),
    ("sho", "syo"),
    ("shi", "si"),
    ("cha", "tya"),
    ("chu", "tyu"),
    ("cho", "tyo"),
    ("chi", "ti"),
    ("tsu", "tu"),
    ("ja", "zya"),
    ("ju", "zyu"),
    ("jo", "zyo"),
    ("ji", "zi"),
    ("fu", "hu"),
];

fn kunrei_word(w: &str) -> String {
    let low = w.to_ascii_lowercase();
    let mut out = String::new();
    let mut i = 0;
    while i < low.len() {
        let rest = &low[i..];
        if let Some((h, k)) = HEP_TO_KUN.iter().find(|(h, _)| rest.starts_with(h)) {
            out.push_str(k);
            i += h.len();
        } else {
            out.push_str(&rest[..1]);
            i += 1;
        }
    }
    // คงตัวใหญ่ตัวแรกตามชื่อเดิม
    if w.chars().next().is_some_and(|c| c.is_ascii_uppercase()) {
        let mut c = out.chars();
        return c
            .next()
            .map(|f| f.to_ascii_uppercase().to_string() + c.as_str())
            .unwrap_or_default();
    }
    out
}
