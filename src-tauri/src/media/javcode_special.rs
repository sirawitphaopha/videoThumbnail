//! ตัวจับรหัสแบบพิเศษ FC2 HEYZO MGS ที่มีเลขนำหน้า รหัสลงวันที่ของค่าย uncensored และ Tokyo-Hot
//! ลูกของ javcode.rs แยกออกมาตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด

use super::*;

/// 1) FC2-PPV-1234567 หรือ FC2-1234567
pub(super) fn match_fc2(s: &str) -> Option<ParsedCode> {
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

/// 4) รหัสแบบวันที่ 6 หลัก-3 หลัก (Caribbeancom 010123-001 · 1Pondo 010123_001 คงตัวคั่นเดิม)
pub(super) fn match_date_uncensored(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    let mut i = 0;
    while i + 10 <= b.len() {
        if is_boundary_before(b, i)
            && b[i..i + 6].iter().all(u8::is_ascii_digit)
            && matches!(b[i + 6], b'-' | b'_')
            && b[i + 7..i + 10].iter().all(u8::is_ascii_digit)
            && is_boundary_after(b, i + 10)
        {
            // คงตัวคั่นตามชื่อไฟล์ Caribbeancom ใช้ขีดกลาง ค่ายตระกูล 1Pondo ใช้ขีดล่าง เลขเดียวกันเป็นคนละเรื่อง (BUGS ข้อ 471.3
            // ลองแล้ว 010123-001 ของ Caribbeancom กับ 010123_001 ของ 1Pondo คนละนักแสดง เดิมแปลงเป็นขีดกลางหมด ดึงผิดค่ายได้)
            let sep = if b[i + 6] == b'_' { '_' } else { '-' };
            return Some(ParsedCode {
                code: format!("{}{sep}{}", &s[i..i + 6], &s[i + 7..i + 10]),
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
