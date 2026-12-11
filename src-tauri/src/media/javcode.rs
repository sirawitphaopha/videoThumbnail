//! ตัวแกะรหัสหนังผู้ใหญ่จากชื่อไฟล์ (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 1)
//! ทำงานออฟไลน์ 100% · ไม่ใช้ regex ภายนอก · แปลงรหัสมาตรฐาน ค่าย MGS/Prestige, FC2-PPV, Uncensored และ DMM content_id

use serde::{Deserialize, Serialize};

/// ระดับความมั่นใจในการแกะรหัสจากชื่อไฟล์
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Confidence {
    Exact,
    Guess,
    None,
}

/// ผลลัพธ์การแกะรหัสจากชื่อไฟล์
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedCode {
    /// รหัสที่จัดรูปแบบมาตรฐานแล้ว เช่น "SSIS-001", "200GANA-2814", "FC2-PPV-3910421" (ว่างถ้าแกะไม่ออก)
    pub code: String,
    /// ตระกูลรหัสสำหรับเลือกแหล่งดึงข้อมูล: "standard" | "mgs" | "fc2" | "uncensored" | ""
    pub kind: String,
    /// ความมั่นใจ: exact | guess | none
    pub confidence: Confidence,
    /// รหัส content_id ของ DMM/FANZA เช่น "ssis00001" (เฉพาะตระกูล standard)
    pub dmm_cid: Option<String>,
}

/// ค่าย/รหัสที่ขายหลักบน MGStage (ไม่อยู่บน FANZA)
const MGS_PREFIXES: &[&str] = &[
    "ABP", "ABW", "ABF", "ABS", "ABU", "BGN", "CHN", "DIC", "DOCP", "EDD", "EZD",
    "GANA", "GOD", "HRV", "INU", "JOB", "KBI", "LUXU", "MAAN", "MIUM", "NAMA",
    "NTK", "ORE", "PPT", "SGA", "SIRO", "SQB", "TEM", "TRE", "YRH",
];

/// นามสกุลไฟล์วิดีโอที่ตัดทิ้งก่อนแกะรหัส
const VIDEO_EXTS: &[&str] = &["mkv", "mp4", "avi", "wmv", "mov", "m4v", "ts", "m2ts", "webm", "flv", "mpg", "mpeg"];

/// นามสกุลรูปที่ตัดทิ้งด้วย รูปปกที่โหลดจากเว็บมีรหัสในชื่อ เช่น snos145pl.jpg (BUGS ข้อ 370)
const IMAGE_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp", "bmp", "gif", "avif", "heic"];

/// ตัดโฟลเดอร์และนามสกุลไฟล์ออก
fn stem_of(name: &str) -> &str {
    let base = name.rsplit(['\\', '/']).next().unwrap_or(name);
    if let Some((s, ext)) = base.rsplit_once('.')
        && VIDEO_EXTS.iter().chain(IMAGE_EXTS).any(|e| e.eq_ignore_ascii_case(ext))
    {
        return s;
    }
    base
}

/// ล้างคำขยะนำหน้า/ต่อท้ายที่พบบ่อยในชื่อไฟล์ (โดเมนเว็บ, แท็กคุณภาพในวงเล็บ, คำต่อท้ายซับ)
fn clean_name(raw: &str) -> String {
    let mut s = stem_of(raw).trim().to_string();
    // ตัดโดเมนเว็บนำหน้าที่คั่นด้วย @ เช่น "hhd800.com@SSIS-001" หรือ "4k2.me@MIDV408"
    if let Some(at) = s.find('@') {
        let head = &s[..at];
        if head.contains('.') || head.len() <= 24 {
            s = s[at + 1..].to_string();
        }
    }
    // ตัดข้อความในวงเล็บเหลี่ยม [...] ที่มักเป็นชื่อเว็บหรือความละเอียด เช่น [FHD], [1080p]
    let mut out = String::with_capacity(s.len());
    let mut depth = 0usize;
    for ch in s.chars() {
        match ch {
            '[' => depth += 1,
            ']' => {
                if depth > 0 {
                    depth -= 1;
                    out.push(' ');
                }
            }
            _ if depth == 0 => out.push(ch),
            _ => {}
        }
    }
    // แปลงตัวอักษร ASCII เป็นตัวพิมพ์ใหญ่เพื่อให้จับรูปแบบง่าย
    out.to_ascii_uppercase()
}

/// สร้าง DMM content_id เช่น ("SSIS", "001") -> Some("ssis00001")
fn make_dmm_cid(prefix: &str, num: &str) -> Option<String> {
    if prefix.is_empty() || num.is_empty() || num.len() > 5 {
        return None;
    }
    if !prefix.bytes().all(|b| b.is_ascii_alphabetic()) || !num.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let padded = if num.len() < 5 { format!("{:0>5}", num) } else { num.to_string() };
    Some(format!("{}{}", prefix.to_ascii_lowercase(), padded))
}

fn is_boundary_before(b: &[u8], i: usize) -> bool {
    i == 0 || !b[i - 1].is_ascii_alphanumeric()
}

fn is_boundary_after(b: &[u8], i: usize) -> bool {
    i >= b.len() || !b[i].is_ascii_alphanumeric()
}

/// ตรวจว่าเป็นคำความละเอียด/โคเดกที่ไม่ใช่รหัสหนัง
fn is_noise_prefix(p: &str) -> bool {
    matches!(
        p,
        "HD" | "FHD" | "UHD" | "SD" | "MP" | "MKV" | "AVI" | "WMV" | "AVC" | "HEVC"
            | "H264" | "H265" | "X264" | "X265" | "AAC" | "AC3" | "FLAC" | "DTS"
            | "FPS" | "BIT" | "CH" | "CD" | "PART" | "DISC" | "VOL"
    )
}

/// ข้อ 0 ชื่อรูปปกของ FANZA คือ content id ต่อท้าย PL (ปกใหญ่) PS (ปกเล็ก) หรือ JP-<เลข> (ภาพตัวอย่าง) (BUGS ข้อ 370)
/// เช่น SNOS145PL → SNOS-145 · 1START290PL → START-290 · 118ABF387PL → ABF-387 · 13DSVR02036PL → DSVR-2036
/// H_346REBD1086PL → REBD-1086 · N_707MBDD2202PL → MBDD-2202 · เลขนำหน้า (1 118 13 H_346 N_707) คือเลขค่ายของ FANZA ไม่ใช่ส่วนของรหัส
/// ใช้เฉพาะชื่อที่มีตัวท้ายนี้ จึงไม่ไปแย่งรหัส MGS ที่มีเลขนำหน้าจริง เช่น 200GANA-2814
fn match_fanza_cover(s: &str) -> Option<ParsedCode> {
    for tok in s.split(|c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '-')) {
        let body = if let Some(b) = tok.strip_suffix("PL").or_else(|| tok.strip_suffix("PS")) {
            b
        } else if let Some(i) = tok.rfind("JP-") {
            let n = &tok[i + 3..];
            if n.is_empty() || !n.bytes().all(|c| c.is_ascii_digit()) { continue; }
            &tok[..i]
        } else {
            continue;
        };
        let Some((prefix, num)) = split_cid(body) else { continue };
        let (prefix, num) = (prefix.as_str(), num.as_str());
        if is_noise_prefix(prefix) { continue; }
        let is_mgs = MGS_PREFIXES.contains(&prefix);
        return Some(ParsedCode {
            code: format!("{prefix}-{num}"),
            kind: if is_mgs { "mgs" } else { "standard" }.into(),
            confidence: Confidence::Exact,
            dmm_cid: if is_mgs { None } else { Some(body.to_ascii_lowercase()) },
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
        while i < b.len() && b[i].is_ascii_digit() { i += 1; }
        if i == d0 { return None; }
    } else {
        while i < b.len() && i < 4 && b[i].is_ascii_digit() { i += 1; }
    }
    let p0 = i;
    while i < b.len() && b[i].is_ascii_alphabetic() { i += 1; }
    let prefix = &up[p0..i];
    if !(2..=8).contains(&prefix.len()) { return None; }
    let d0 = i;
    while i < b.len() && b[i].is_ascii_digit() { i += 1; }
    if !(3..=5).contains(&(i - d0)) || !up[i..].bytes().all(|c| c.is_ascii_alphabetic()) || up.len() - i > 3 { return None; }
    let mut num = &up[d0..i];
    while num.len() > 3 && num.starts_with('0') { num = &num[1..]; }
    Some((prefix.to_string(), num.to_string()))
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
    if a2 == b2 { return true; }
    match (key(&a2), key(&b2)) { (Some(x), Some(y)) => x == y, _ => false }
}

/// 1) FC2-PPV-1234567 หรือ FC2-1234567
fn match_fc2(s: &str) -> Option<ParsedCode> {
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
fn match_heyzo(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let mut i = 0;
    while i + 5 <= b.len() {
        if is_boundary_before(b, i) && &b[i..i + 5] == b"HEYZO" {
            let mut j = i + 5;
            while j < b.len() && matches!(b[j], b'-' | b'_' | b' ') {
                j += 1;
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
fn match_mgs_numbered(s: &str) -> Option<ParsedCode> {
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
            if (2..=5).contains(&plen) {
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
                        confidence: if had_sep { Confidence::Exact } else { Confidence::Guess },
                        dmm_cid: None,
                    });
                }
            }
        }
        i += 1;
    }
    None
}

/// 4) รหัสแบบวันที่ 6 หลัก-3 หลัก (Caribbeancom / 1Pondo) เช่น 010123-001
fn match_date_uncensored(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let mut i = 0;
    while i + 10 <= b.len() {
        if is_boundary_before(b, i)
            && b[i..i + 6].iter().all(u8::is_ascii_digit)
            && matches!(b[i + 6], b'-' | b'_')
            && b[i + 7..i + 10].iter().all(u8::is_ascii_digit)
            && is_boundary_after(b, i + 10)
        {
            return Some(ParsedCode {
                code: format!("{}-{}", &s[i..i + 6], &s[i + 7..i + 10]),
                kind: "uncensored".into(),
                confidence: Confidence::Exact,
                dmm_cid: None,
            });
        }
        i += 1;
    }
    None
}

/// 2b) Tokyo-Hot รุ่นเก่า เช่น n0123, k0456
fn match_tokyohot(s: &str) -> Option<ParsedCode> {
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

/// 5) รหัสมาตรฐานมีขีดคั่น (Exact) หรือติดกัน (Guess) เช่น SSIS-001, ABW-312, MIDV408, T28-123, 1STARS-123, ssis00001
fn match_standard(s: &str, require_sep: bool) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let mut i = 0;
    while i < b.len() {
        // ตัดเลข 1 นำหน้าแบบ SOD/DMM เช่น 1STARS-123 -> STARS-123
        let sod_lead = b[i] == b'1' && is_boundary_before(b, i) && i + 2 < b.len() && b[i + 1].is_ascii_alphabetic();
        let start = if sod_lead { i + 1 } else { i };
        if (sod_lead || is_boundary_before(b, start)) && b[start].is_ascii_alphabetic() {
            let mut j = start;
            if require_sep {
                // รองรับรหัสที่มีตัวเลขแทรกในคำนำหน้า เช่น T28-612, S2MBD-123 (หยุดที่ '-' หรือ '_')
                while j < b.len() && (b[j].is_ascii_alphabetic() || (j > start && j - start < 5 && b[j].is_ascii_digit())) {
                    j += 1;
                }
            } else {
                while j < b.len() && b[j].is_ascii_alphabetic() {
                    j += 1;
                }
            }
            let prefix = &s[start..j];
            let plen = prefix.len();
            if (2..=6).contains(&plen) && !is_noise_prefix(prefix) {
                let mut k = j;
                let has_sep = k < b.len() && matches!(b[k], b'-' | b'_');
                if require_sep && !has_sep {
                    i = j;
                    continue;
                }
                if !require_sep && has_sep {
                    i = j;
                    continue;
                }
                if has_sep {
                    k += 1;
                }
                let d0 = k;
                while k < b.len() && b[k].is_ascii_digit() {
                    k += 1;
                }
                let dlen = k - d0;
                let min_d = if require_sep { 2 } else { 3 };
                if (min_d..=5).contains(&dlen) {
                    let trailing_ok = is_boundary_after(b, k)
                        || (k + 1 == b.len() && matches!(b[k], b'C' | b'R'))
                        || (k + 1 < b.len() && matches!(b[k], b'C' | b'R') && !b[k + 1].is_ascii_alphanumeric());
                    if trailing_ok {
                        // DMM content_id ดิบ 5 หลักที่มี 00 นำหน้า เช่น ssis00001 -> SSIS-001
                        let raw_num = &s[d0..k];
                        let num = if !require_sep && raw_num.len() == 5 && raw_num.starts_with("00") {
                            &raw_num[2..]
                        } else {
                            raw_num
                        };
                        let is_mgs = MGS_PREFIXES.contains(&prefix);
                        let kind = if is_mgs { "mgs" } else { "standard" };
                        let dmm_cid = if is_mgs { None } else { make_dmm_cid(prefix, num) };
                        return Some(ParsedCode {
                            code: format!("{prefix}-{num}"),
                            kind: kind.into(),
                            confidence: if require_sep { Confidence::Exact } else { Confidence::Guess },
                            dmm_cid,
                        });
                    }
                }
            }
            i = j.max(i + 1);
        } else {
            i += 1;
        }
    }
    None
}

/// แกะรหัสหนังผู้ใหญ่จากชื่อไฟล์หรือที่อยู่ไฟล์เต็ม
pub fn parse_code(filename: &str) -> ParsedCode {
    let cleaned = clean_name(filename);
    if cleaned.is_empty() {
        return ParsedCode { code: String::new(), kind: String::new(), confidence: Confidence::None, dmm_cid: None };
    }
    if let Some(r) = match_fanza_cover(&cleaned) {
        return r;
    }
    if let Some(r) = match_fc2(&cleaned) {
        return r;
    }
    if let Some(r) = match_heyzo(&cleaned) {
        return r;
    }
    if let Some(r) = match_tokyohot(&cleaned) {
        return r;
    }
    if let Some(r) = match_mgs_numbered(&cleaned) {
        return r;
    }
    if let Some(r) = match_date_uncensored(&cleaned) {
        return r;
    }
    if let Some(r) = match_standard(&cleaned, true) {
        return r;
    }
    if let Some(r) = match_standard(&cleaned, false) {
        return r;
    }
    ParsedCode { code: String::new(), kind: String::new(), confidence: Confidence::None, dmm_cid: None }
}

#[cfg(test)]
#[path = "javcode_tests.rs"]
mod tests;
