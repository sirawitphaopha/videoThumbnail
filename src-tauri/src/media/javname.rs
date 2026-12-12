//! ป้ายเวอร์ชันกับเลขแผ่นจากชื่อไฟล์หนังผู้ใหญ่ (BUGS ข้อ 374 ข้อ 1 · Claude chat เสนอ พี่กันเคาะ "สำคัญคือสิ่งที่บอกว่าอันเซ็นแหละ")
//! ตัวท้ายรหัสอย่าง -UC -leak -C -4K ไม่ใช่ส่วนของรหัส แต่บอกว่าไฟล์นี้เป็นฉบับไหน เก็บเป็นป้าย ไม่ตัดทิ้ง
//! -C ชนกับไฟล์หลายแผ่นแบบ -A -B -C · ดูจากชื่อไฟล์อย่างเดียวตัดสินไม่ได้ จึงบอกว่ากำกวม ให้หน้าจอดูไฟล์ข้างเคียงประกอบ

use serde::Serialize;

use super::javcode::{clean_name, parse_code, ParsedCode};

/// ผลแกะชื่อไฟล์ครบชุด รหัส ป้ายเวอร์ชัน เลขแผ่น
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedName {
    #[serde(flatten)]
    pub parsed: ParsedCode,
    /// uncensored · leak · chinese-sub · 4k · 1080p · 720p · thai-sub
    pub tags: Vec<String>,
    /// เลขแผ่นเมื่อชื่อบอกชัด (CD2 PART2 DISC2 หรือ -A -B -D)
    pub disc: Option<u32>,
    /// ตัวท้าย -C ตัวเดียว เป็นได้ทั้งซับจีนและแผ่นที่ 3
    pub c_ambiguous: bool,
}

fn push(tags: &mut Vec<String>, t: &str) {
    if !tags.iter().any(|x| x == t) {
        tags.push(t.to_string());
    }
}

/// แกะรหัสพร้อมป้ายเวอร์ชันกับเลขแผ่น
pub fn parse_name(filename: &str) -> ParsedName {
    let parsed = parse_code(filename);
    let cleaned = clean_name(filename);
    let mut tags = vec![];
    let mut disc = None;
    let mut c_ambiguous = false;
    // คำทั้งชื่อ ไม่สนตำแหน่ง
    let up = cleaned.as_str();
    for (needle, tag) in [("UNCENSORED", "uncensored"), ("無修正", "uncensored"), ("無碼", "uncensored"), ("流出", "leak"), ("LEAKED", "leak"), ("2160P", "4k"), ("1080P", "1080p"), ("720P", "720p"), ("ซับไทย", "thai-sub"), ("中文字幕", "chinese-sub")] {
        if up.contains(needle) {
            push(&mut tags, tag);
        }
    }
    // ตัวท้ายที่ตามหลังรหัส แยกด้วย - _ ช่องว่าง จุด
    if !parsed.code.is_empty() {
        let num = parsed.code.rsplit('-').next().unwrap_or_default();
        if let Some(pos) = up.find(num) {
            let rest = &up[pos + num.len()..];
            let toks: Vec<&str> = rest.split(['-', '_', ' ', '.', '(', ')']).filter(|t| !t.is_empty()).collect();
            for (k, t) in toks.iter().enumerate() {
                match *t {
                    "UC" => { push(&mut tags, "uncensored"); push(&mut tags, "chinese-sub"); }
                    "U" => push(&mut tags, "uncensored"),
                    "LEAK" | "LEAKED" => push(&mut tags, "leak"),
                    "CH" => push(&mut tags, "chinese-sub"),
                    "4K" => push(&mut tags, "4k"),
                    "C" if k == 0 => { push(&mut tags, "chinese-sub"); c_ambiguous = true; }
                    _ => {}
                }
                // เลขแผ่น CD2 PART2 PT2 DISC2
                for pre in ["CD", "PART", "PT", "DISC", "DISK"] {
                    if let Some(n) = t.strip_prefix(pre).and_then(|d| d.parse::<u32>().ok())
                        && (1..=20).contains(&n)
                    {
                        disc = Some(n);
                    }
                }
                // ตัวอักษรเดี่ยวหลังรหัส A B D ถึง H คือแผ่น (C แยกไว้ข้างบน)
                if k == 0 && t.len() == 1 {
                    let c = t.as_bytes()[0];
                    if matches!(c, b'A' | b'B' | b'D'..=b'H') { disc = Some(u32::from(c - b'A') + 1); }
                }
            }
            // C ติดเลขโดยไม่มีขีด เช่น SSIS001C
            if rest.starts_with('C') && rest[1..].chars().next().is_none_or(|c| !c.is_ascii_alphanumeric()) {
                push(&mut tags, "chinese-sub");
                c_ambiguous = true;
            }
        }
    }
    ParsedName { parsed, tags, disc, c_ambiguous }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edition_tags_and_discs() {
        let n = parse_name("SSIS-001-UC.mp4");
        assert_eq!(n.parsed.code, "SSIS-001");
        assert!(n.tags.contains(&"uncensored".to_string()));
        assert!(n.tags.contains(&"chinese-sub".to_string()));
        assert!(parse_name("SSIS-001-U.mkv").tags.contains(&"uncensored".to_string()));
        assert!(parse_name("SSIS-001-leak.mkv").tags.contains(&"leak".to_string()));
        assert!(parse_name("SSIS-001 無修正.mkv").tags.contains(&"uncensored".to_string()));
        assert!(parse_name("SSIS-001-4K.mkv").tags.contains(&"4k".to_string()));
        let c = parse_name("SSIS-001-C.mp4");
        assert!(c.c_ambiguous && c.tags.contains(&"chinese-sub".to_string()));
        assert_eq!(parse_name("SSIS-001-A.mp4").disc, Some(1));
        assert_eq!(parse_name("SSIS-001-B.mp4").disc, Some(2));
        assert_eq!(parse_name("SSIS-001-CD2.mp4").disc, Some(2));
        assert_eq!(parse_name("SSIS-001 part3.mp4").disc, Some(3));
        let plain = parse_name("SSIS-001.mp4");
        assert!(plain.tags.is_empty() && plain.disc.is_none() && !plain.c_ambiguous);
    }

    #[test]
    fn fullwidth_and_prefixed_cid_names() {
        assert_eq!(parse_code("ＳＳＩＳ－００１.mp4").code, "SSIS-001");
        let h = parse_code("h_346rebd01086.mp4");
        assert_eq!(h.code, "REBD-1086", "เดิมได้ 346REBD-01086");
        assert_eq!(h.dmm_cid.as_deref(), Some("h_346rebd01086"));
        assert_eq!(parse_code("n_707mbdd2202.mp4").code, "MBDD-2202");
        assert_eq!(parse_code("1start00608.mp4").code, "START-608");
    }
}
