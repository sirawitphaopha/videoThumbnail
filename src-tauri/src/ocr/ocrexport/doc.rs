//! แปลงผลอ่านเป็นบรรทัดซับก่อนเขียนไฟล์ (แบ่งจาก ocrexport.rs BUGS ข้อ 850)

use super::*;
use std::fmt::Write as _;

/// หนึ่งบรรทัดของผล OCR · an ตำแหน่งแบบ ASS ของแต่ละบรรทัดในข้อความ (ขาดให้ใช้ตัวสุดท้าย ไม่มีเลยคือล่างกลาง)
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct ExpRow {
    pub start: f64,
    #[serde(default)]
    pub end: Option<f64>,
    pub text: String,
    #[serde(default)]
    pub an: Vec<u8>,
}

/// คำขอส่งออก · fmt รหัสชนิดของ SeConv (SubRip AdvancedSubStationAlpha WebVTT …) · top "tag" แยกแถวเก็บไว้บนจอ "down" รวมไว้ล่างจอ
/// enc utf8bom utf8 utf16 tis · canvas ขนาดจอของซับรูป (PlayRes ของ ASS)
#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ExpReq {
    pub rows: Vec<ExpRow>,
    pub fmt: String,
    pub top: String,
    pub italic: bool,
    pub enc: String,
    pub canvas: [u32; 2],
}

/// เวลาจบที่ไม่รู้ (ภาพค้างท้ายไฟล์ หรือซับรูปที่ไม่บอกเวลาจบ) ใช้เวลาเริ่มของภาพถัดไป ไม่เกิน 5 วินาที
pub(super) fn end_of(rows: &[ExpRow], k: usize) -> f64 {
    let r = &rows[k];
    if let Some(e) = r.end.filter(|e| *e > r.start) {
        return e;
    }
    let next = rows[k + 1..].iter().map(|x| x.start).find(|s| *s > r.start);
    next.map_or(r.start + 5.0, |n| n.min(r.start + 5.0))
}

pub(super) fn strip_italic(s: &str) -> String {
    s.replace("<i>", "").replace("</i>", "")
}

/// แถวของซับที่จะเขียน (เวลาเริ่ม เวลาจบ หน่วยมิลลิวินาที ข้อความแบบ SRT) · ภาพที่ไม่มีข้อความไม่ถูกเขียน
/// แยกกลุ่มบรรทัดที่ตำแหน่งต่างกันเป็นแถวที่เวลาเดียวกัน ตาม OcrAssaAlignment.SplitTextByAlignmentGroups · กลุ่มที่ไม่ใช่ล่างกลางติดแท็ก {\anN}
pub fn lines_of(req: &ExpReq) -> Vec<(i64, i64, String)> {
    let mut out = Vec::new();
    for (k, r) in req.rows.iter().enumerate() {
        let text = if req.italic {
            r.text.clone()
        } else {
            strip_italic(&r.text)
        };
        let text = text.replace("\r\n", "\n");
        let lines: Vec<&str> = text
            .split('\n')
            .map(str::trim_end)
            .filter(|l| !l.trim().is_empty())
            .collect();
        if lines.is_empty() {
            continue;
        }
        let (s, e) = (
            (r.start * 1000.0).round() as i64,
            (end_of(&req.rows, k) * 1000.0).round() as i64,
        );
        // ตำแหน่งรายบรรทัดมาจากตอนอ่าน · ผู้ใช้แก้จนจำนวนบรรทัดไม่เท่าเดิม จับคู่บรรทัดกับตำแหน่งไม่ได้แล้ว ใช้ตำแหน่งของบรรทัดสุดท้าย (บทพูด) ทั้งภาพ
        // ไม่ให้บทพูดเลื่อนไปได้ตำแหน่งของป้ายที่ถูกลบ (ผู้ช่วยตรวจทาน T10)
        let an_ok = |a: &u8| (1..=9).contains(a);
        let an: Vec<u8> = match r.an[..] {
            [_, .., last] if r.an.len() != lines.len() => vec![last; lines.len()],
            _ => r.an.clone(),
        };
        let an_at =
            |i: usize| -> u8 { an.get(i).or(an.last()).copied().filter(an_ok).unwrap_or(2) };
        if req.top != "tag" {
            out.push((s, e, lines.join("\n")));
            continue;
        }
        let mut groups: Vec<(u8, Vec<&str>)> = Vec::new();
        for (i, l) in lines.iter().enumerate() {
            let a = an_at(i);
            match groups.last_mut() {
                Some(g) if g.0 == a => g.1.push(l),
                _ => groups.push((a, vec![l])),
            }
        }
        // แท็ก <i> <b> <u> ที่คร่อมรอยแยกกลุ่ม ปิดท้ายกลุ่มแล้วเปิดใหม่ต้นกลุ่มถัดไป · เดิมแถวหลังเสียตัวเอียงและ SRT ได้แท็กไม่ครบคู่ (ผู้ช่วยตรวจทาน T6)
        let mut open: Vec<&str> = Vec::new();
        for (a, g) in groups {
            let mut body: String = open.iter().map(|t| format!("<{t}>")).collect();
            body.push_str(&g.join("\n"));
            for tag in ["i", "b", "u"] {
                let o = body.matches(&format!("<{tag}>")).count();
                let c = body.matches(&format!("</{tag}>")).count();
                open.retain(|t| *t != tag);
                if o > c {
                    open.push(tag);
                }
            }
            for t in open.iter().rev() {
                let _ = write!(body, "</{t}>");
            }
            out.push((
                s,
                e,
                if a == 2 {
                    body
                } else {
                    format!("{{\\an{a}}}{body}")
                },
            ));
        }
    }
    out
}

pub(super) fn enc_of(name: &str) -> Enc {
    match name {
        "utf8" => Enc {
            charset: "UTF-8".into(),
            bom: false,
        },
        "utf16" => Enc {
            charset: "UTF-16LE".into(),
            bom: true,
        },
        "tis" => Enc {
            charset: "TIS-620".into(),
            bom: false,
        },
        _ => Enc {
            charset: "UTF-8".into(),
            bom: true,
        },
    }
}

/// เอกสาร SRT จากแถวที่จะเขียน (แบบท้าย subdoc::to_srt)
pub(super) fn srt_doc(lines: &[(i64, i64, String)]) -> SubDoc {
    let crlf = "\r\n".to_string();
    let events = lines
        .iter()
        .enumerate()
        .map(|(k, (s, e, t))| Event {
            id: k as u32 + 1,
            start: *s,
            end: *e,
            text: t.clone(),
            ..Default::default()
        })
        .collect();
    SubDoc {
        kind: "srt".into(),
        enc: Enc {
            charset: "UTF-8".into(),
            bom: true,
        },
        eol: crlf.clone(),
        exact: true,
        bad: 0,
        renumber: true,
        skeleton: vec![
            Item::Events,
            Item::Line {
                t: String::new(),
                e: crlf,
            },
        ],
        style_format: vec![],
        event_format: vec![],
        styles: vec![],
        events,
        source: None,
        note: String::new(),
    }
}

/// เอกสารตามชนิด · SubRip เป็น SRT ชนิดอื่นทั้งหมดเป็น ASS (เก็บตำแหน่งกับตัวเอียงไว้ให้ SeConv แปลงต่อ) ขนาดภาพตามจอของซับรูป
pub fn doc_of(req: &ExpReq) -> SubDoc {
    let srt = srt_doc(&lines_of(req));
    let mut d = if req.fmt == SRT {
        srt
    } else {
        let (w, h) = (req.canvas[0], req.canvas[1]);
        subdoc::to_ass(
            &srt,
            if w >= 16 && h >= 16 {
                (w, h)
            } else {
                (1920, 1080)
            },
        )
    };
    d.enc = enc_of(&req.enc);
    d
}
