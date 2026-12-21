//! ป้ายเวอร์ชันกับเลขแผ่นจากชื่อไฟล์หนังผู้ใหญ่ (BUGS ข้อ 374 ข้อ 1 · Claude chat เสนอ พี่กันเคาะ "สำคัญคือสิ่งที่บอกว่าอันเซ็นแหละ")
//! ตัวท้ายรหัสอย่าง -UC -leak -C -4K ไม่ใช่ส่วนของรหัส แต่บอกว่าไฟล์นี้เป็นฉบับไหน เก็บเป็นป้าย ไม่ตัดทิ้ง
//! -C ชนกับไฟล์หลายแผ่นแบบ -A -B -C · ดูจากชื่อไฟล์อย่างเดียวตัดสินไม่ได้ จึงบอกว่ากำกวม ให้หน้าจอดูไฟล์ข้างเคียงประกอบ

use serde::Serialize;

use super::javcode::{ParsedCode, clean_name, parse_code};

/// ผลแกะชื่อไฟล์ครบชุด รหัส ป้ายเวอร์ชัน เลขแผ่น
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedName {
    #[serde(flatten)]
    pub parsed: ParsedCode,
    /// uncensored · leak · chinese-sub · 4k · 1080p · 720p · thai-sub · reduced-mosaic · bluray · debut
    pub tags: Vec<String>,
    /// เลขแผ่นเมื่อชื่อบอกชัด (CD2 PART2 DISC2 หรือ -A -B -D)
    pub disc: Option<u32>,
    /// ตัวท้าย -C ตัวเดียว เป็นได้ทั้งซับจีนและแผ่นที่ 3
    pub c_ambiguous: bool,
}

/// มีคำนี้ทั้งคำไหม · ก่อนและหลังคำต้องไม่ใช่ตัวอักษรหรือตัวเลขอังกฤษ
fn has_word(s: &str, w: &str) -> bool {
    s.match_indices(w).any(|(i, _)| {
        let before = s[..i]
            .chars()
            .next_back()
            .is_none_or(|c| !c.is_ascii_alphanumeric());
        let after = s[i + w.len()..]
            .chars()
            .next()
            .is_none_or(|c| !c.is_ascii_alphanumeric());
        before && after
    })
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
    // คำทั้งชื่อ ไม่สนตำแหน่ง · หาจากชื่อเต็มก่อนตัดวงเล็บ ป้ายที่อยู่ในวงเล็บอย่าง [Uncensored] [4K] [Reducing Mosaic] จึงไม่หาย
    // (BUGS ข้อ 511 เดิมหาจากชื่อที่ตัดวงเล็บเหลี่ยมแล้ว 27 ไฟล์ใน D:\AV test ได้ป้ายว่างทุกไฟล์)
    let whole = super::javcode::to_halfwidth(filename).to_uppercase();
    let up = cleaned.as_str();
    for (needle, tag) in [
        ("REDUCING MOSAIC", "reduced-mosaic"),
        ("REDUCED MOSAIC", "reduced-mosaic"),
        ("REDUCING_MOSAIC", "reduced-mosaic"),
        ("REDUCED_MOSAIC", "reduced-mosaic"),
        ("REDUCING-MOSAIC", "reduced-mosaic"),
        ("REDUCED-MOSAIC", "reduced-mosaic"),
        ("BLU-RAY", "bluray"),
        ("BLURAY", "bluray"),
        ("BLU RAY", "bluray"),
        ("[4K]", "4k"),
        ("(4K)", "4k"),
    ] {
        if whole.contains(needle) {
            push(&mut tags, tag);
        }
    }
    for (needle, tag) in [
        ("UNCENSORED", "uncensored"),
        ("無修正", "uncensored"),
        ("無碼", "uncensored"),
        ("流出", "leak"),
        ("LEAKED", "leak"),
        ("2160P", "4k"),
        ("1080P", "1080p"),
        ("720P", "720p"),
        ("ซับไทย", "thai-sub"),
        ("中文字幕", "chinese-sub"),
    ] {
        if up.contains(needle) || whole.contains(needle) {
            push(&mut tags, tag);
        }
    }
    // เรื่องเดบิวต์ คำว่า Debut ทั้งคำ (ไม่จับ Debutante) หรือ デビュー (BUGS ข้อ 584.24 พี่กัน "เพิ่ม tag Debut หน่อย")
    if has_word(&whole, "DEBUT") || whole.contains("デビュー") {
        push(&mut tags, "debut");
    }
    // ตัวท้ายที่ตามหลังรหัส แยกด้วย - _ ช่องว่าง จุด
    if !parsed.code.is_empty() {
        let num = parsed.code.rsplit('-').next().unwrap_or_default();
        // หาเลขท้ายรหัสหลังส่วนหน้าของรหัส · เดิม find(num) จับเลขตัวแรกในชื่อ 259LUXU-259-C จับ 259 ของส่วนหน้า ป้าย -C หาย (Gemini ชี้ BUGS ข้อ 526)
        let head = parsed.code.rsplit_once('-').map_or("", |(h, _)| h);
        let from = up
            .find(head)
            .filter(|_| !head.is_empty())
            .map_or(0, |p| p + head.len());
        if let Some(pos) = up[from..].find(num).map(|p| from + p) {
            let rest = &up[pos + num.len()..];
            let toks: Vec<&str> = rest
                .split(['-', '_', ' ', '.', '(', ')'])
                .filter(|t| !t.is_empty())
                .collect();
            // ป้ายสั้น (U UC CH C LEAK 4K) นับเฉพาะกลุ่มที่ติดหลังรหัส ก่อนเริ่มชื่อเรื่อง · SSIS-001 I Love U ไม่ใช่ฉบับ uncensored (Gemini ชี้ BUGS ข้อ 526)
            let mut lead = true;
            for (k, t) in toks.iter().enumerate() {
                let disc_word = ["CD", "PART", "PT", "DISC", "DISK"].iter().any(|p| {
                    t.strip_prefix(p)
                        .is_some_and(|d| d.is_empty() || d.chars().all(|c| c.is_ascii_digit()))
                });
                // ตามด้วยตัวเลขล้วนคือเลขตอน ไม่ใช่ป้าย (Ch.1 คือตอนที่ 1 ไม่ใช่ซับจีน)
                let numbered = toks
                    .get(k + 1)
                    .is_some_and(|n| n.chars().all(|c| c.is_ascii_digit()));
                let is_tag = !numbered
                    && (matches!(*t, "UC" | "U" | "LEAK" | "LEAKED" | "CH" | "4K")
                        || (*t == "C" && k == 0));
                if lead && is_tag {
                    match *t {
                        "UC" => {
                            push(&mut tags, "uncensored");
                            push(&mut tags, "chinese-sub");
                        }
                        "U" => push(&mut tags, "uncensored"),
                        "LEAK" | "LEAKED" => push(&mut tags, "leak"),
                        "CH" => push(&mut tags, "chinese-sub"),
                        "4K" => push(&mut tags, "4k"),
                        _ => {
                            push(&mut tags, "chinese-sub");
                            c_ambiguous = true;
                        }
                    }
                } else if !disc_word && !t.chars().all(|c| c.is_ascii_digit()) {
                    lead = false;
                }
                // เลขแผ่น CD2 PART2 PT2 DISC2 · หรือมีวรรคหรือขีดคั่น Part 2 CD 2 Disc-2 (Gemini ชี้ BUGS ข้อ 526)
                for pre in ["CD", "PART", "PT", "DISC", "DISK"] {
                    let n = match t.strip_prefix(pre) {
                        Some("") => toks.get(k + 1).and_then(|d| d.parse::<u32>().ok()),
                        Some(d) => d.parse::<u32>().ok(),
                        None => None,
                    };
                    if let Some(n) = n
                        && (1..=20).contains(&n)
                    {
                        disc = Some(n);
                    }
                }
                // ตัวอักษรเดี่ยวหลังรหัส A B D ถึง H คือแผ่น (C แยกไว้ข้างบน)
                // เฉพาะตอนเป็นคำสุดท้ายของชื่อ ชื่อเรื่องที่ขึ้นต้นด้วยคำว่า A เช่น FC2PPV 4820182 A Swollen ไม่ใช่แผ่นที่ 1 (BUGS ข้อ 511)
                if k == 0 && t.len() == 1 && toks.len() == 1 {
                    let c = t.as_bytes()[0];
                    if matches!(c, b'A' | b'B' | b'D'..=b'H') {
                        disc = Some(u32::from(c - b'A') + 1);
                    }
                }
            }
            // C ติดเลขโดยไม่มีขีด เช่น SSIS001C
            if rest.starts_with('C')
                && rest[1..]
                    .chars()
                    .next()
                    .is_none_or(|c| !c.is_ascii_alphanumeric())
            {
                push(&mut tags, "chinese-sub");
                c_ambiguous = true;
            }
        }
    }
    // แผ่นที่สองแบบ _2 ท้ายชื่อไฟล์ (FC2PPV 4929849 … _2.ts ใน D:\AV test · BUGS ข้อ 511) · เลข 2 ถึง 9 เท่านั้น
    if disc.is_none() {
        let stem = filename
            .rsplit_once('.')
            .map_or(filename, |(s, _)| s)
            .trim_end();
        let b = stem.as_bytes();
        if b.len() >= 3 && b[b.len() - 2] == b'_' && (b'2'..=b'9').contains(&b[b.len() - 1]) {
            disc = Some(u32::from(b[b.len() - 1] - b'0'));
        }
    }
    ParsedName {
        parsed,
        tags,
        disc,
        c_ambiguous,
    }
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
        assert!(
            parse_name("SSIS-001-U.mkv")
                .tags
                .contains(&"uncensored".to_string())
        );
        assert!(
            parse_name("SSIS-001-leak.mkv")
                .tags
                .contains(&"leak".to_string())
        );
        assert!(
            parse_name("SSIS-001 無修正.mkv")
                .tags
                .contains(&"uncensored".to_string())
        );
        assert!(
            parse_name("SSIS-001-4K.mkv")
                .tags
                .contains(&"4k".to_string())
        );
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
