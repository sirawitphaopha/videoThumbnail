//! ตัวจับรหัสแบบพิเศษ FC2 HEYZO MGS ที่มีเลขนำหน้า รหัสลงวันที่ของค่าย uncensored และ Tokyo-Hot
//! ลูกของ javcode.rs แยกออกมาตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด

use super::*;

/// FC2 ที่ต้นชื่อขาดเหลือ 2PPV-1234567 หรือ PPV-1234567 · รับเฉพาะหน้าชื่อกับเลข 6 ถึง 8 หลัก (BUGS ข้อ 1396.8)
fn cut_fc2(s: &str) -> Option<ParsedCode> {
    let t = s.trim_start();
    let rest = t
        .strip_prefix("2PPV")
        .or_else(|| t.strip_prefix("PPV"))?
        .trim_start_matches(['-', '_', ' ']);
    let n = rest.bytes().take_while(u8::is_ascii_digit).count();
    ((6..=8).contains(&n) && is_boundary_after(rest.as_bytes(), n)).then(|| ParsedCode {
        code: format!("FC2-PPV-{}", &rest[..n]),
        kind: "fc2".into(),
        confidence: Confidence::Guess,
        dmm_cid: None,
    })
}

/// 1) FC2-PPV-1234567 หรือ FC2-1234567
pub(super) fn match_fc2(s: &str) -> Option<ParsedCode> {
    if let Some(r) = cut_fc2(s) {
        return Some(r);
    }
    let b = s.as_bytes();
    let mut i = 0;
    while i + 3 <= b.len() {
        if is_boundary_before(b, i) && &b[i..i + 3] == b"FC2" {
            let mut j = i + 3;
            while j < b.len() && matches!(b[j], b'-' | b'_' | b' ') {
                j += 1;
            }
            if j + 3 <= b.len() && &b[j..j + 3] == b"PPV" {
                j += 3;
                while j < b.len() && matches!(b[j], b'-' | b'_' | b' ') {
                    j += 1;
                }
            }
            let d0 = j;
            while j < b.len() && b[j].is_ascii_digit() {
                j += 1;
            }
            let dlen = j - d0;
            if (5..=8).contains(&dlen) && is_boundary_after(b, j) {
                return Some(ParsedCode {
                    code: format!("FC2-PPV-{}", &s[d0..j]),
                    kind: "fc2".into(),
                    confidence: Confidence::Exact,
                    dmm_cid: None,
                });
            }
        }
        i += 1;
    }
    None
}

/// 2) HEYZO-1234
pub(super) fn match_heyzo(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let mut i = 0;
    while i + 5 <= b.len() {
        if is_boundary_before(b, i) && &b[i..i + 5] == b"HEYZO" {
            let mut j = i + 5;
            while j < b.len() && matches!(b[j], b'-' | b'_' | b' ') {
                j += 1;
            }
            // heyzo_hd_1234 คำว่า HD คั่นกลาง (BUGS ข้อ 471.4)
            if b[j..].starts_with(b"HD") && matches!(b.get(j + 2), Some(b'-' | b'_' | b' ')) {
                j += 3;
                // HEYZO - HD - 1234 ตัวคั่นหลายตัว (Gemini ชี้ BUGS ข้อ 572)
                while j < b.len() && matches!(b[j], b'-' | b'_' | b' ') {
                    j += 1;
                }
            }
            let d0 = j;
            while j < b.len() && b[j].is_ascii_digit() {
                j += 1;
            }
            if j - d0 == 4 && is_boundary_after(b, j) {
                return Some(ParsedCode {
                    code: format!("HEYZO-{}", &s[d0..j]),
                    kind: "uncensored".into(),
                    confidence: Confidence::Exact,
                    dmm_cid: None,
                });
            }
        }
        i += 1;
    }
    None
}

/// 3) รหัสสาย MGS ที่มีตัวเลข 3 หลักนำหน้า เช่น 200GANA-2814, 300MIUM-567, 259LUXU-1234
pub(super) fn match_mgs_numbered(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let mut i = 0;
    while i + 7 <= b.len() {
        if is_boundary_before(b, i)
            && b[i].is_ascii_digit()
            && b[i + 1].is_ascii_digit()
            && b[i + 2].is_ascii_digit()
        {
            let p0 = i + 3;
            let mut j = p0;
            while j < b.len() && b[j].is_ascii_alphabetic() {
                j += 1;
            }
            let plen = j - p0;
            // ชื่อค่ายต้องไม่ใช่คำความละเอียดหรือเลขแผ่น 001CD-001 001HD-1080 (Gemini ชี้ BUGS ข้อ 572)
            if (2..=5).contains(&plen) && !is_noise_prefix(&s[p0..j]) {
                let mut k = j;
                let had_sep = k < b.len() && matches!(b[k], b'-' | b'_');
                if had_sep {
                    k += 1;
                }
                let d0 = k;
                while k < b.len() && b[k].is_ascii_digit() {
                    k += 1;
                }
                let dlen = k - d0;
                if (3..=5).contains(&dlen) && is_boundary_after(b, k) {
                    return Some(ParsedCode {
                        code: format!("{}-{}", &s[i..j], &s[d0..k]),
                        kind: "mgs".into(),
                        confidence: if had_sep {
                            Confidence::Exact
                        } else {
                            Confidence::Guess
                        },
                        dmm_cid: None,
                    });
                }
            }
        }
        i += 1;
    }
    None
}

/// คำในชื่อไฟล์ที่บอกค่าย เขียนติดหน้ารหัสก็ได้ 1pondo022113_536 (BUGS ข้อ 1396.8) กับชื่อเว็บของค่ายนั้น (ชื่อเดียวกับ fetch_uncensored.rs D2PASS) · คำยาวมาก่อนคำที่เป็นส่วนต้นของมัน
const DATE_HOUSES: &[(&str, &str)] = &[
    ("CARIBBEANCOMPR", "CaribbeancomPR"),
    ("CARIBPR", "CaribbeancomPR"),
    ("CARIBBEANCOM", "Caribbeancom"),
    ("CARIB", "Caribbeancom"),
    ("PACOPACOMAMA", "pacopacomama"),
    ("PACOMA", "pacopacomama"),
    ("PACO", "pacopacomama"),
    ("10MUSUME", "10musume"),
    ("10MU", "10musume"),
    ("1PONDO", "1Pondo"),
    ("1PON", "1Pondo"),
];

/// ค่ายของรหัสแบบวันที่ ดูจากคำในชื่อไฟล์ เช่น 010123_001-paco-1080p · ค่ายตระกูล 1Pondo ใช้เลขแบบเดียวกัน เลขเดียวกันเป็นคนละเรื่อง (BUGS ข้อ 1518)
pub fn date_house(name: &str) -> Option<&'static str> {
    let s = name.to_ascii_uppercase();
    let b = s.as_bytes();
    DATE_HOUSES.iter().find_map(|(word, site)| {
        s.match_indices(word)
            .any(|(i, _)| {
                let after = b.get(i + word.len());
                is_boundary_before(b, i) && !after.is_some_and(u8::is_ascii_alphabetic)
            })
            .then_some(*site)
    })
}

/// เลขท้ายของรหัสแบบวันที่มีกี่หลัก · 10musume ใช้สองหลัก รับเมื่อชื่อไฟล์บอกค่ายนี้ หรือทั้งข้อความเป็นรหัสล้วน ไม่งั้นชนกับวันที่ทั่วไป
fn date_tail(s: &str, i: usize) -> Option<usize> {
    let b = s.as_bytes();
    let digits = b
        .get(i + 7..)?
        .iter()
        .take_while(|c| c.is_ascii_digit())
        .count();
    let two =
        b.get(i + 6) == Some(&b'_') && (s.trim().len() == 9 || date_house(s) == Some("10musume"));
    (digits == 3 || (digits == 2 && two)).then_some(digits)
}

/// 4) รหัสแบบวันที่ 6 หลัก-3 หลัก (Caribbeancom 010123-001 · 1Pondo 010123_001 คงตัวคั่นเดิม)
pub(super) fn match_date_uncensored(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let mut i = 0;
    while i + 9 <= b.len() {
        if (is_boundary_before(b, i)
            || (s.is_char_boundary(i) && DATE_HOUSES.iter().any(|(w, _)| s[..i].ends_with(w))))
            && b[i..i + 6].iter().all(u8::is_ascii_digit)
            && matches!(b[i + 6], b'-' | b'_')
            && let Some(tail) = date_tail(s, i)
            && is_boundary_after(b, i + 7 + tail)
        {
            // คงตัวคั่นตามชื่อไฟล์ Caribbeancom ใช้ขีดกลาง ค่ายตระกูล 1Pondo ใช้ขีดล่าง เลขเดียวกันเป็นคนละเรื่อง (BUGS ข้อ 471.3
            // ลองแล้ว 010123-001 ของ Caribbeancom กับ 010123_001 ของ 1Pondo คนละนักแสดง เดิมแปลงเป็นขีดกลางหมด ดึงผิดค่ายได้)
            let sep = if b[i + 6] == b'_' { '_' } else { '-' };
            return Some(ParsedCode {
                code: format!("{}{sep}{}", &s[i..i + 6], &s[i + 7..i + 7 + tail]),
                kind: "uncensored".into(),
                confidence: Confidence::Exact,
                dmm_cid: None,
            });
        }
        i += 1;
    }
    None
}

/// 2c) Heydouga สองชุดเลข ค่ายกับเรื่อง · heydouga4030-1642 hey-4030-1594 เป็น HEYDOUGA-4030-1642 (BUGS ข้อ 1396.8)
/// HEY-034 เลขชุดเดียวเป็นรหัสของค่ายอื่น ไม่เข้าข้อนี้
pub(super) fn match_heydouga(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let digits = |from: usize| b[from..].iter().take_while(|c| c.is_ascii_digit()).count();
    for (i, _) in s.match_indices("HEY") {
        if !is_boundary_before(b, i) {
            continue;
        }
        let mut j = i + if s[i..].starts_with("HEYDOUGA") { 8 } else { 3 };
        if matches!(b.get(j), Some(b'-' | b'_' | b' ')) {
            j += 1;
        }
        let shop = j;
        if digits(shop) != 4 || !matches!(b.get(shop + 4), Some(b'-' | b'_')) {
            continue;
        }
        j = shop + 5;
        if s[j..].starts_with("PPV") {
            j += 3;
        }
        let n = digits(j);
        if (3..=5).contains(&n) && is_boundary_after(b, j + n) {
            return Some(ParsedCode {
                code: format!("HEYDOUGA-{}-{}", &s[shop..shop + 4], norm_num(&s[j..j + n])),
                kind: "uncensored".into(),
                confidence: Confidence::Exact,
                dmm_cid: None,
            });
        }
    }
    None
}

/// 2d) รหัสที่มีขีดอยู่ในชื่อค่าย · S-Cute-453 เลขของเว็บค่ายเอง · MKD-S75 MKBD-S143 ตัว S เป็นส่วนของรหัส (BUGS ข้อ 1396.8)
/// ชื่อค่าย S-Cute ในชื่อเรื่องที่มีรหัสอื่นอยู่แล้ว ต้องมีเลขตามติดด้วยขีดถึงจะนับ
pub(super) fn match_scute_or_mkd(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    for (word, kind) in [
        ("S-CUTE-", "standard"),
        ("MKD-S", "uncensored"),
        ("MKBD-S", "uncensored"),
    ] {
        for (i, _) in s.match_indices(word) {
            let d0 = i + word.len();
            let n = b[d0..].iter().take_while(|c| c.is_ascii_digit()).count();
            if is_boundary_before(b, i) && (2..=4).contains(&n) && is_boundary_after(b, d0 + n) {
                return Some(ParsedCode {
                    code: s[i..d0 + n].to_string(),
                    kind: kind.into(),
                    confidence: Confidence::Exact,
                    dmm_cid: None,
                });
            }
        }
    }
    None
}

/// 2b) Tokyo-Hot รุ่นเก่า เช่น n0123, k0456
pub(super) fn match_tokyohot(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let mut i = 0;
    while i + 5 <= b.len() {
        if is_boundary_before(b, i)
            && matches!(b[i], b'N' | b'K')
            && b[i + 1..i + 5].iter().all(u8::is_ascii_digit)
            && is_boundary_after(b, i + 5)
        {
            return Some(ParsedCode {
                code: s[i..i + 5].to_ascii_lowercase(),
                kind: "uncensored".into(),
                confidence: Confidence::Exact,
                dmm_cid: None,
            });
        }
        i += 1;
    }
    None
}
