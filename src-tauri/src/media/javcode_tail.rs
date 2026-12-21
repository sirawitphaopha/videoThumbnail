//! ตัวท้ายรหัส เลขแบบ Javinizer คำ FHD ติดหน้า T28 R18 ไม่มีขีด · แยกจาก javcode.rs (BUGS ข้อ 471.4 ตาม Convert-JVTitle.ps1 ของ Javinizer สัญญาอนุญาต MIT)
use super::*;

/// ตัดคำ FHD ที่ติดหน้ารหัส เช่น FHD-SSIS001 FHD_SSIS-001 FHDSSIS001 แบบรายการคำขยะของ Javinizer (BUGS ข้อ 471.4)
pub(crate) fn strip_fhd(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = String::with_capacity(s.len());
    let mut i = 0;
    while i < b.len() {
        let next = b.get(i + 3).copied();
        if b[i..].starts_with(b"FHD")
            && is_boundary_before(b, i)
            && next.is_some_and(|c| c == b'-' || c == b'_' || c.is_ascii_alphabetic())
        {
            i += if matches!(next, Some(b'-' | b'_')) {
                4
            } else {
                3
            };
            continue;
        }
        let ch = s[i..].chars().next().unwrap_or(' ');
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

/// เลขของรหัสแบบ Javinizer ตัดศูนย์นำหน้าแล้วเติมให้ครบ 3 หลัก (SSIS-1 SSIS-0001 เป็น SSIS-001) · เลข 6 หลักแบบวันที่คงเดิม (DMM-070807)
pub(crate) fn norm_num(raw: &str) -> String {
    if raw.len() >= 6 {
        return raw.to_string();
    }
    let t = raw.trim_start_matches('0');
    format!("{t:0>3}")
}

/// ตัวท้ายรหัสหลังเลข · Z กับ E เป็นส่วนของรหัส (IBW-123Z) · อักษร A ถึง Y ตัวเดียวคือแผ่นหรือป้าย (SSIS-001A SSIS-001C) · CH คือซับจีน
/// คืน (ส่วนที่เป็นรหัส, ตำแหน่งหลังตัวท้ายทั้งหมด) หรือ None ถ้าตัวท้ายไม่ใช่แบบนี้ (BUGS ข้อ 471.4 ตาม Convert-JVTitle ของ Javinizer)
pub(crate) fn id_tail(b: &[u8], k: usize) -> Option<(String, usize)> {
    let mut j = k;
    let mut suf = String::new();
    if b.get(j) == Some(&b'Z') && (is_boundary_after(b, j + 1) || b.get(j + 1) == Some(&b'E')) {
        suf.push('Z');
        j += 1;
    }
    if b.get(j) == Some(&b'E') && is_boundary_after(b, j + 1) {
        suf.push('E');
        j += 1;
    }
    if is_boundary_after(b, j) {
        return Some((suf, j));
    }
    if b[j..].starts_with(b"CH") && is_boundary_after(b, j + 2) {
        return Some((suf, j + 2));
    }
    if b.get(j).is_some_and(|c| (b'A'..=b'Y').contains(c)) && is_boundary_after(b, j + 1) {
        return Some((suf, j + 1));
    }
    None
}

/// T28 กับ R18 ที่ไม่มีขีด เช่น t28123 r18456 เป็น T28-123 (Javinizer แยกให้เฉพาะสองค่ายนี้)
pub(crate) fn match_t28_r18(s: &str) -> Option<ParsedCode> {
    let b = s.as_bytes();
    for i in 0..b.len().saturating_sub(5) {
        if is_boundary_before(b, i) && (b[i..].starts_with(b"T28") || b[i..].starts_with(b"R18")) {
            let d0 = i + 3;
            let mut k = d0;
            while k < b.len() && b[k].is_ascii_digit() {
                k += 1;
            }
            if (3..=5).contains(&(k - d0)) && id_tail(b, k).is_some() {
                return Some(ParsedCode {
                    code: format!("{}-{}", &s[i..d0], norm_num(&s[d0..k])),
                    kind: "standard".into(),
                    confidence: Confidence::Guess,
                    dmm_cid: None,
                });
            }
        }
    }
    None
}
