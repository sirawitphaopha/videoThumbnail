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
    "ABP", "ABW", "ABF", "ABS", "ABU", "BGN", "CHN", "DIC", "DOCP", "EDD", "EZD", "GANA", "GOD",
    "HRV", "INU", "JOB", "KBI", "LUXU", "MAAN", "MIUM", "NAMA", "NTK", "ORE", "PPT", "SGA", "SIRO",
    "SQB", "TEM", "TRE", "YRH",
];

/// ค่ายที่ชื่อยาวเกิน 6 ตัว รับทีละชื่อ ไม่ขยายความยาวให้ทุกคำ ไม่งั้น Episode-001 กลายเป็นรหัส (BUGS ข้อ 1396.8)
const LONG_LABELS: &[&str] = &["MURIKURI"];

/// นามสกุลไฟล์วิดีโอที่ตัดทิ้งก่อนแกะรหัส
const VIDEO_EXTS: &[&str] = &[
    "mkv", "mp4", "avi", "wmv", "mov", "m4v", "ts", "m2ts", "webm", "flv", "mpg", "mpeg",
];

/// นามสกุลรูปที่ตัดทิ้งด้วย รูปปกที่โหลดจากเว็บมีรหัสในชื่อ เช่น snos145pl.jpg (BUGS ข้อ 370)
const IMAGE_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp", "bmp", "gif", "avif", "heic"];

/// ตัดโฟลเดอร์และนามสกุลไฟล์ออก
fn stem_of(name: &str) -> &str {
    let base = name.rsplit(['\\', '/']).next().unwrap_or(name);
    if let Some((s, ext)) = base.rsplit_once('.')
        && VIDEO_EXTS
            .iter()
            .chain(IMAGE_EXTS)
            .any(|e| e.eq_ignore_ascii_case(ext))
    {
        return s;
    }
    base
}

/// แปลงตัวอักษรเต็มความกว้างแบบญี่ปุ่นเป็นตัวปกติ ＳＳＩＳ－００１ → SSIS-001 (BUGS ข้อ 374 ข้อ 2 · ทำแบบ NFKC เฉพาะช่วงตัวอักษร ASCII เต็มความกว้าง ไม่ใช้ห้องสมุดเพิ่ม)
pub(crate) fn to_halfwidth(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '\u{FF01}'..='\u{FF5E}' => char::from_u32(c as u32 - 0xFEE0).unwrap_or(c),
            '\u{3000}' => ' ',
            _ => c,
        })
        .collect()
}

/// ล้างคำขยะนำหน้า/ต่อท้ายที่พบบ่อยในชื่อไฟล์ (โดเมนเว็บ, แท็กคุณภาพในวงเล็บ, คำต่อท้ายซับ)
pub(crate) fn clean_name(raw: &str) -> String {
    let half = to_halfwidth(raw);
    let mut s = stem_of(&half).trim().to_string();
    // ตัดโดเมนเว็บนำหน้าที่คั่นด้วย @ เช่น "hhd800.com@SSIS-001" หรือ "4k2.me@MIDV408"
    if let Some(at) = s.find('@') {
        let head = &s[..at];
        // ตัดเฉพาะชื่อเว็บ (มีจุด) หรือคำสั้นที่ไม่มีตัวเลข · SSIS-001@1080p หน้า @ คือรหัส ห้ามตัด (Gemini ชี้ BUGS ข้อ 572)
        if head.contains('.') || (head.len() <= 24 && !head.bytes().any(|c| c.is_ascii_digit())) {
            s = s[at + 1..].to_string();
        }
    }
    // ตัดข้อความในวงเล็บเหลี่ยม [...] ที่มักเป็นชื่อเว็บหรือความละเอียด เช่น [FHD], [1080p]
    // ตัดเฉพาะคู่ที่มี ] ปิดจริง · [ ที่ไม่มีตัวปิดเป็นช่องว่าง ข้อความหลังจากนั้นคงไว้ (เดิมลบทิ้งจนจบชื่อ [FHD SSIS-001 ได้ค่าว่าง · Gemini ชี้ BUGS ข้อ 572)
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::with_capacity(s.len());
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '[' {
            if let Some(close) = chars[i + 1..].iter().position(|&c| c == ']') {
                out.push(' ');
                i += close + 2;
                continue;
            }
            out.push(' ');
        } else if chars[i] == ']' {
            out.push(' ');
        } else {
            out.push(chars[i]);
        }
        i += 1;
    }
    // แปลงตัวอักษร ASCII เป็นตัวพิมพ์ใหญ่เพื่อให้จับรูปแบบง่าย
    strip_fhd(&out.to_ascii_uppercase())
}

/// สร้าง DMM content_id เช่น ("SSIS", "001") -> Some("ssis00001")
fn make_dmm_cid(prefix: &str, num: &str) -> Option<String> {
    if prefix.is_empty() || num.is_empty() || num.len() > 5 {
        return None;
    }
    if !prefix.bytes().all(|b| b.is_ascii_alphabetic()) || !num.bytes().all(|b| b.is_ascii_digit())
    {
        return None;
    }
    let padded = if num.len() < 5 {
        format!("{:0>5}", num)
    } else {
        num.to_string()
    };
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
            // รหัสมีขีดรับเลขหลักเดียวแล้ว (BUGS ข้อ 471.4) คำที่มักมีเลขตามในชื่อไฟล์ทั่วไปไม่นับเป็นรหัส
            | "EP" | "SEASON" | "TRACK" | "DISK" | "SCENE" | "CLIP" | "SAMPLE"
            // คลิปจากกล้องกับมือถือ MVI_1234 IMG_0001 Record_2018 และเสียงแบบ VC-1 (BUGS ข้อ 1396.8)
            | "MVI" | "IMG" | "VID" | "VIDEO" | "RECORD" | "VC" | "GMT" | "COVID"
            // นามสกุลไฟล์ที่ติดเลขได้ MP4-1080 M2TS (Gemini ชี้ BUGS ข้อ 572)
            | "MP4" | "M4V" | "M2TS" | "WEBM" | "MOV" | "FLV" | "MPG" | "MPEG"
            // ที่มาของไฟล์แบบ Radarr กับ Sonarr WEBDL-1080p Bluray-1080p (BUGS ข้อ 1526)
            | "BLURAY" | "WEBDL" | "WEBRIP" | "WEB" | "HDTV" | "REMUX" | "BD" | "BDRIP" | "BRRIP"
            | "DVD" | "DVDRIP" | "HDRIP" | "HDR" | "SDR" | "XVID" | "DIVX"
    )
}

/// เลขความสูงของภาพตามด้วย P หรือ I ไม่ใช่เลขของรหัส ไม่ว่าคำหน้าเป็นอะไร
fn is_picture_height(num: &str, next: Option<&u8>) -> bool {
    matches!(
        num,
        "480" | "576" | "720" | "1080" | "1440" | "2160" | "4320"
    ) && matches!(next, Some(b'P' | b'I'))
}

/// 5) รหัสมาตรฐานมีขีดคั่น (Exact) หรือติดกัน (Guess) เช่น SSIS-001, ABW-312, MIDV408, T28-123, 1STARS-123, ssis00001
fn match_standard(s: &str, require_sep: bool) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let mut i = 0;
    while i < b.len() {
        // ตัดเลข 1 นำหน้าแบบ SOD/DMM เช่น 1STARS-123 -> STARS-123
        let sod_lead = b[i] == b'1'
            && is_boundary_before(b, i)
            && i + 2 < b.len()
            && b[i + 1].is_ascii_alphabetic();
        let start = if sod_lead { i + 1 } else { i };
        if (sod_lead || is_boundary_before(b, start)) && b[start].is_ascii_alphabetic() {
            let mut j = start;
            if require_sep {
                // รองรับรหัสที่มีตัวเลขแทรกในคำนำหน้า เช่น T28-612, S2MBD-123 (หยุดที่ '-' หรือ '_')
                while j < b.len()
                    && (b[j].is_ascii_alphabetic()
                        || (j > start && j - start < 5 && b[j].is_ascii_digit()))
                {
                    j += 1;
                }
            } else {
                while j < b.len() && b[j].is_ascii_alphabetic() {
                    j += 1;
                }
            }
            let prefix = &s[start..j];
            let plen = prefix.len();
            if ((2..=6).contains(&plen) || LONG_LABELS.contains(&prefix))
                && !is_noise_prefix(prefix)
            {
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
                // มีขีดรับเลข 1 ถึง 6 หลักแบบ Javinizer (SSIS-1 DMM-070807) ไม่มีขีดรับ 3 ถึง 5 หลัก (BUGS ข้อ 471.4)
                // ขีดล่างต้องมีเลข 3 หลักขึ้นไป _2 ท้ายชื่อคือไฟล์ซ้ำที่วินโดวส์หรือตัวโหลดเติมให้ ไม่ใช่รหัส (BUGS ข้อ 1396.8)
                let (min_d, max_d) = match (require_sep, b[d0 - 1]) {
                    (true, b'_') => (3, 6),
                    (true, _) => (1, 6),
                    (false, _) => (3, 5),
                };
                if (min_d..=max_d).contains(&dlen) && !is_picture_height(&s[d0..k], b.get(k)) {
                    // ตัวท้าย Z E เป็นส่วนของรหัส อักษรแผ่น A ถึง Y กับ CH ซับจีน ไม่ใช่ส่วนของรหัส
                    if let Some((suf, _)) = id_tail(b, k) {
                        // DMM content_id ดิบ 5 หลักที่มี 00 นำหน้า เช่น ssis00001 -> SSIS-001
                        let raw_num = &s[d0..k];
                        let num_raw =
                            if !require_sep && raw_num.len() == 5 && raw_num.starts_with("00") {
                                &raw_num[2..]
                            } else {
                                raw_num
                            };
                        let num_s = norm_num(num_raw);
                        let num = num_s.as_str();
                        let is_mgs = MGS_PREFIXES.contains(&prefix);
                        let kind = if is_mgs { "mgs" } else { "standard" };
                        let dmm_cid = if is_mgs {
                            None
                        } else {
                            make_dmm_cid(prefix, num)
                        };
                        return Some(ParsedCode {
                            code: format!("{prefix}-{num}{suf}"),
                            kind: kind.into(),
                            confidence: if require_sep {
                                Confidence::Exact
                            } else {
                                Confidence::Guess
                            },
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
    let none = || ParsedCode {
        code: String::new(),
        kind: String::new(),
        confidence: Confidence::None,
        dmm_cid: None,
    };
    let cleaned = clean_name(filename);
    if let Some(r) = parse_cleaned(&cleaned) {
        return r;
    }
    // แกะไม่ได้ ลองอีกรอบโดยไม่ตัดเนื้อในวงเล็บกับหน้า @ ([SSIS-001] Title · Gemini ชี้ BUGS ข้อ 572)
    let half = to_halfwidth(filename);
    let alt = strip_fhd(
        &stem_of(&half)
            .replace(['[', ']', '@'], " ")
            .to_ascii_uppercase(),
    );
    if alt != cleaned
        && let Some(r) = parse_cleaned(&alt)
    {
        return r;
    }
    none()
}

/// แกะรหัสจากชื่อที่จัดแล้ว (ตัวพิมพ์ใหญ่ ตัดวงเล็บ) · ไม่เจอคืน None
fn parse_cleaned(cleaned: &str) -> Option<ParsedCode> {
    if cleaned.trim().is_empty() || is_camera_name(cleaned) || is_dated_scene(cleaned) {
        return None;
    }
    let cleaned = strip_glued(cleaned);
    if let Some(r) = match_fanza_cover(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_prefixed_cid(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_fc2(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_heyzo(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_heydouga(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_scute_or_mkd(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_mgs_numbered(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_date_uncensored(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_standard(&cleaned, true) {
        return Some(r);
    }
    // Tokyo-Hot หลังรหัสมีขีด SSIS-001_K2026 ไม่โดนจับเป็น Tokyo-Hot (Gemini ชี้ BUGS ข้อ 572)
    if let Some(r) = match_tokyohot(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_t28_r18(&cleaned) {
        return Some(r);
    }
    if let Some(r) = match_standard(&cleaned, false) {
        return Some(r);
    }
    None
}

// ตัวจับชื่อรูปปก FANZA กับรหัสภายในที่มีเลขค่าย และตัวเทียบรหัส แยกไป javcode_match.rs ให้ไฟล์นี้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 430)
#[path = "javcode_match.rs"]
mod matchers;
use matchers::{match_fanza_cover, match_prefixed_cid};
pub use matchers::{same_code, split_cid};
// ตัวท้ายรหัส เลขแบบ Javinizer FHD ติดหน้า T28 R18 ไม่มีขีด แยกไป javcode_tail.rs ตอนแก้ตามตัวแกะของ Javinizer ไฟล์นี้เกิน 450 บรรทัด (BUGS ข้อ 471.4)
#[path = "javcode_tail.rs"]
mod tail;
pub(crate) use tail::is_month_day;
use tail::{
    id_tail, is_camera_name, is_dated_scene, match_t28_r18, norm_num, strip_fhd, strip_glued,
};
// ตัวจับรหัสแบบพิเศษ แยกไป javcode_special.rs ตอนจัดบรรทัดทั้งโปรเจกต์ ไฟล์นี้เกิน 450 บรรทัด (BUGS ข้อ 977.5)
#[path = "javcode_special.rs"]
mod special;
pub use special::date_house;
use special::*;

#[cfg(test)]
#[path = "javcode_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "javcode_javsp_tests.rs"]
mod javsp_tests;
