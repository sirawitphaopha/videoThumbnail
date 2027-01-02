//! จับชื่อรูปปก FANZA (เช่น 118abf387pl.jpg) กับรหัสภายในที่มีเลขค่าย (h_346rebd01086) และเทียบรหัสสองแบบว่าเรื่องเดียวกันไหม
//! ลูกของ javcode.rs แยกออกมา 12 ธ.ค. 2569 เนื้อเดิมไม่แก้ (BUGS ข้อ 430)

use super::*;

/// ข้อ 0 ชื่อรูปปกของ FANZA คือ content id ต่อท้าย PL (ปกใหญ่) PS (ปกเล็ก) หรือ JP-<เลข> (ภาพตัวอย่าง) (BUGS ข้อ 370)
/// เช่น SNOS145PL → SNOS-145 · 1START290PL → START-290 · 118ABF387PL → ABF-387 · 13DSVR02036PL → DSVR-2036
/// H_346REBD1086PL → REBD-1086 · N_707MBDD2202PL → MBDD-2202 · เลขนำหน้า (1 118 13 H_346 N_707) คือเลขค่ายของ FANZA ไม่ใช่ส่วนของรหัส
/// ใช้เฉพาะชื่อที่มีตัวท้ายนี้ จึงไม่ไปแย่งรหัส MGS ที่มีเลขนำหน้าจริง เช่น 200GANA-2814
/// MHB กับ HHB คือวิดีโอตัวอย่างของ FANZA 1FCDSS106MHB → FCDSS-106 (BUGS ข้อ 1396.8)
pub(super) fn match_fanza_cover(s: &str) -> Option<ParsedCode> {
    for tok in s.split(|c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '-')) {
        let tail = ["PL", "PS", "MHB", "HHB"]
            .iter()
            .find_map(|t| tok.strip_suffix(t));
        let body = if let Some(b) = tail {
            b
        } else if let Some(i) = tok.rfind("JP-") {
            let n = &tok[i + 3..];
            if n.is_empty() || !n.bytes().all(|c| c.is_ascii_digit()) {
                continue;
            }
            &tok[..i]
        } else {
            continue;
        };
        let Some((prefix, num)) = split_cid(body) else {
            continue;
        };
        let (prefix, num) = (prefix.as_str(), num.as_str());
        if is_noise_prefix(prefix) {
            continue;
        }
        let is_mgs = MGS_PREFIXES.contains(&prefix);
        return Some(ParsedCode {
            code: format!("{prefix}-{num}"),
            kind: if is_mgs { "mgs" } else { "standard" }.into(),
            confidence: Confidence::Exact,
            dmm_cid: if is_mgs {
                None
            } else {
                Some(body.to_ascii_lowercase())
            },
        });
    }
    None
}

/// แยก content id ของ FANZA เป็นคำนำหน้ากับเลข เช่น 118abf387 → (ABF, 387) · h_346rebd01086 → (REBD, 1086) · cawb00040 → (CAWB, 040)
/// ตัดเลขค่ายนำหน้า (เลขล้วนไม่เกิน 4 หลัก หรือ h_ n_ ตามด้วยเลข) ตัดศูนย์หน้าเลขให้เหลืออย่างน้อย 3 หลัก
/// ตัวอักษรท้ายเลข (เช่น content id ที่ลงท้าย a หรือ tk) ไม่นับ · คืนคำนำหน้าเป็นตัวพิมพ์ใหญ่
pub fn split_cid(cid: &str) -> Option<(String, String)> {
    let up = cid.trim().to_ascii_uppercase();
    let b = up.as_bytes();
    let mut i = 0;
    if b.len() > 2 && matches!(b[0], b'H' | b'N') && b[1] == b'_' {
        i = 2;
        let d0 = i;
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
        }
        if i == d0 {
            return None;
        }
    } else {
        while i < b.len() && i < 4 && b[i].is_ascii_digit() {
            i += 1;
        }
    }
    let p0 = i;
    while i < b.len() && b[i].is_ascii_alphabetic() {
        i += 1;
    }
    let prefix = &up[p0..i];
    if !(2..=8).contains(&prefix.len()) {
        return None;
    }
    let d0 = i;
    while i < b.len() && b[i].is_ascii_digit() {
        i += 1;
    }
    if !(3..=5).contains(&(i - d0))
        || !up[i..].bytes().all(|c| c.is_ascii_alphabetic())
        || up.len() - i > 3
    {
        return None;
    }
    let mut num = &up[d0..i];
    while num.len() > 3 && num.starts_with('0') {
        num = &num[1..];
    }
    Some((prefix.to_string(), num.to_string()))
}

/// ตัวท้ายที่เป็นส่วนของรหัส Z E ZE · ตัวท้ายอื่นคือแผ่นหรือป้าย ไม่นับ
fn edition(code: &str) -> &str {
    let tail = code.rsplit(|c: char| c.is_ascii_digit()).next();
    tail.filter(|t| matches!(*t, "Z" | "E" | "ZE"))
        .unwrap_or("")
}

/// รหัสสองตัวเป็นเรื่องเดียวกันไหม เทียบคำนำหน้ากับค่าตัวเลข ไม่สนขีดกับศูนย์นำหน้า · SSIS-001 = ssis00001 = SSIS001
/// ใช้กันเว็บส่งเรื่องอื่นมา (BUGS ข้อ 370.7 r18.dev ขอ CAWB-040 ได้ cawb00004)
pub fn same_code(a: &str, b: &str) -> bool {
    fn key(s: &str) -> Option<(String, u64)> {
        let u = s.trim().to_ascii_uppercase();
        if let Some((p, n)) = split_cid(&u.replace(['-', ' '], "")) {
            return n.parse().ok().map(|v| (p, v));
        }
        let (p, n) = u.rsplit_once('-')?;
        Some((p.to_string(), n.parse().ok()?))
    }
    let (a2, b2) = (a.trim().to_ascii_uppercase(), b.trim().to_ascii_uppercase());
    if a2 == b2 {
        return true;
    }
    // S-Cute-453 เป็นเลขของเว็บค่ายเอง SCUTE-453 เป็นเลขของร้าน คนละเรื่องกัน (BUGS ข้อ 1396.9 libredmm ส่งคนละคนมาแล้วเทียบผ่าน)
    if a2.starts_with("S-CUTE-") != b2.starts_with("S-CUTE-") {
        return false;
    }
    // IBW-123Z คนละฉบับกับ IBW-123 (id_tail ใน javcode_tail.rs · BUGS ข้อ 1534)
    if edition(&a2) != edition(&b2) {
        return false;
    }
    match (key(&a2), key(&b2)) {
        (Some(x), Some(y)) => x == y,
        _ => false,
    }
}

/// ข้อ 0.1 ชื่อไฟล์ที่เป็นรหัสภายในของ FANZA แบบมีเลขค่าย h_ หรือ n_ เช่น h_346rebd01086.mp4 → REBD-1086
/// (BUGS ข้อ 374 เดิมได้ 346REBD-01086 ผิด เพราะตัวจับรหัส MGS อ่านเลขค่ายเป็นส่วนของรหัส)
pub(super) fn match_prefixed_cid(s: &str) -> Option<ParsedCode> {
    for tok in s.split(|c: char| !(c.is_ascii_alphanumeric() || c == '_')) {
        let b = tok.as_bytes();
        if b.len() < 6 || !matches!(b[0], b'H' | b'N') || b[1] != b'_' || !b[2].is_ascii_digit() {
            continue;
        }
        let Some((prefix, num)) = split_cid(tok) else {
            continue;
        };
        if is_noise_prefix(&prefix) {
            continue;
        }
        return Some(ParsedCode {
            code: format!("{prefix}-{num}"),
            kind: "standard".into(),
            confidence: Confidence::Exact,
            dmm_cid: Some(tok.to_ascii_lowercase()),
        });
    }
    None
}
