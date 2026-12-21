//! เทสตัวอ่าน XML กลาง (BUGS ข้อ 313.2) · ตัวอ่านที่เขียนเองก่อนเปลี่ยนเป็น crate quick-xml เก็บไว้ข้างล่างเป็นตัวเทียบ
//! เทียบผลกับไฟล์รายการคำของ Subtitle Edit ที่แนบมาทุกไฟล์ (tools/ocr/Dictionaries) ต้องได้ของเดียวกันทุกคำ
#![allow(clippy::unwrap_used, reason = "เทส")]
use super::*;
use crate::subtitle::imgconv::{BdnEvent, parse_bdn};
use std::path::Path;

// ---------------------------------------------------------------- ตัวเดิม ocr/ocrfix_words.rs
/// ถอดตัวหนีของ XML
fn old_xml_unescape(s: &str) -> String {
    s.replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&amp;", "&")
}

/// ข้อความในทุกแท็กชื่อนี้ (<name>…</name>) ตามลำดับ · ตัวอ่าน XML อย่างง่ายสำหรับรายการคำ
fn old_xml_tags(doc: &str, tag: &str) -> Vec<String> {
    let (open, close) = (format!("<{tag}>"), format!("</{tag}>"));
    let mut out = vec![];
    let mut rest = doc;
    while let Some(a) = rest.find(&open) {
        let after = &rest[a + open.len()..];
        let Some(b) = after.find(&close) else { break };
        out.push(old_xml_unescape(after[..b].trim()));
        rest = &after[b + close.len()..];
    }
    out
}

/// ส่วนของเอกสารระหว่างแท็กเปิดปิด (ไม่มีคืนว่าง) กับเอกสารที่เอาส่วนนั้นออก
fn old_xml_section<'a>(doc: &'a str, tag: &str) -> (&'a str, String) {
    let (open, close) = (format!("<{tag}>"), format!("</{tag}>"));
    match (doc.find(&open), doc.find(&close)) {
        (Some(a), Some(b)) if b > a => (
            &doc[a + open.len()..b],
            format!("{}{}", &doc[..a], &doc[b + close.len()..]),
        ),
        _ => ("", doc.to_string()),
    }
}

// ---------------------------------------------------------------- ตัวเดิม ocr/ocrfix_list.rs

/// ถอดตัวหนีของค่าใน XML รวมเลขอักขระ (&#10; &#xD;)
fn old_unescape(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(a) = rest.find('&') {
        out.push_str(&rest[..a]);
        let after = &rest[a..];
        let Some(semi) = after.find(';') else {
            out.push_str(after);
            return out;
        };
        let ent = &after[1..semi];
        let rep = match ent {
            "amp" => Some('&'),
            "lt" => Some('<'),
            "gt" => Some('>'),
            "quot" => Some('"'),
            "apos" => Some('\''),
            _ if ent.starts_with("#x") || ent.starts_with("#X") => {
                u32::from_str_radix(&ent[2..], 16)
                    .ok()
                    .and_then(char::from_u32)
            }
            _ if ent.starts_with('#') => ent[1..].parse::<u32>().ok().and_then(char::from_u32),
            _ => None,
        };
        match rep {
            Some(c) => {
                out.push(c);
                rest = &after[semi + 1..];
            }
            None => {
                out.push('&');
                rest = &after[1..];
            }
        }
    }
    out.push_str(rest);
    out
}

/// ค่าของคุณสมบัติในแท็ก (find="…" หรือ find='…')
fn old_attr(tag: &str, name: &str) -> Option<String> {
    let mut i = 0;
    while let Some(p) = tag[i..].find(name) {
        let at = i + p;
        let before_ok = at == 0 || tag.as_bytes()[at - 1].is_ascii_whitespace();
        let rest = tag[at + name.len()..].trim_start();
        if before_ok && rest.starts_with('=') {
            let v = rest[1..].trim_start();
            let q = v.chars().next()?;
            if q == '"' || q == '\'' {
                let end = v[1..].find(q)?;
                return Some(old_unescape(&v[1..1 + end]));
            }
        }
        i = at + name.len();
    }
    None
}

/// แท็กลูกทุกตัวในหมวดชื่อนี้ (ทุกหมวดชื่อซ้ำ) เป็นข้อความของแท็กเปิด
fn old_section_items(doc: &str, section: &str) -> Vec<String> {
    let (open, close) = (format!("<{section}>"), format!("</{section}>"));
    let mut out = vec![];
    let mut rest = doc;
    while let Some(a) = rest.find(&open) {
        let after = &rest[a + open.len()..];
        let Some(b) = after.find(&close) else { break };
        let body = &after[..b];
        let mut r = body;
        while let Some(lt) = r.find('<') {
            let Some(gt) = r[lt..].find('>') else { break };
            let tag = &r[lt + 1..lt + gt];
            if !tag.starts_with('/') && !tag.starts_with('!') {
                out.push(tag.trim_end_matches('/').to_string());
            }
            r = &r[lt + gt + 1..];
        }
        rest = &after[b + close.len()..];
    }
    out
}

// ---------------------------------------------------------------- ตัวเดิม subtitle/imgconv/preview.rs
fn old_bdn_attr(tag: &str, k: &str) -> Option<String> {
    let i = tag.find(&format!("{k}=\""))? + k.len() + 2;
    Some(tag[i..].split('"').next()?.to_string())
}

/// อ่าน BDN XML ที่ BDSup2Sub++ เขียน · ขนาดจอจาก VideoFormat · เวลา HH:MM:SS:FF คิดด้วย FrameRate
fn old_parse_bdn(xml: &str) -> ((u32, u32), Vec<BdnEvent>) {
    let fmt = xml
        .find("<Format")
        .map(|i| &xml[i..xml[i..].find('>').map_or(xml.len(), |j| i + j)])
        .unwrap_or("");
    let canvas = match old_bdn_attr(fmt, "VideoFormat")
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "1080p" | "1080i" => (1920, 1080),
        "720p" => (1280, 720),
        "576i" | "576p" => (720, 576),
        "480i" | "480p" => (720, 480),
        "1440x1080" => (1440, 1080),
        _ => (0, 0),
    };
    let fps: f64 = old_bdn_attr(fmt, "FrameRate")
        .and_then(|v| v.parse().ok())
        .filter(|v: &f64| *v > 1.0)
        .unwrap_or(25.0);
    let tc = |s: &str| -> i64 {
        let p: Vec<f64> = s.split(':').filter_map(|x| x.parse().ok()).collect();
        if p.len() != 4 {
            return 0;
        }
        // เฟรมเรตแบบ 23.976 ใช้นาฬิกา 24 เฟรมต่อวินาทีตามที่ BDN นับ แล้วคูณ 1.001 กลับเป็นเวลาจริง
        let nominal = fps.round().max(1.0);
        let frames = (p[0] * 3600.0 + p[1] * 60.0 + p[2]) * nominal + p[3];
        (frames * 1000.0 / fps).round() as i64
    };
    let mut out = vec![];
    for chunk in xml.split("<Event ").skip(1) {
        let head = &chunk[..chunk.find('>').unwrap_or(0)];
        let mut ev = BdnEvent {
            start: tc(&old_bdn_attr(head, "InTC").unwrap_or_default()),
            end: tc(&old_bdn_attr(head, "OutTC").unwrap_or_default()),
            forced: old_bdn_attr(head, "Forced").is_some_and(|v| v.eq_ignore_ascii_case("true")),
            graphics: vec![],
        };
        let body = &chunk[..chunk.find("</Event>").unwrap_or(chunk.len())];
        for g in body.split("<Graphic").skip(1) {
            let gh = &g[..g.find('>').unwrap_or(0)];
            let file = g[g.find('>').map_or(0, |i| i + 1)..]
                .split('<')
                .next()
                .unwrap_or("")
                .trim()
                .to_string();
            let n = |k: &str| {
                old_bdn_attr(gh, k)
                    .and_then(|v| v.parse().ok())
                    .unwrap_or(0u32)
            };
            if !file.is_empty() {
                ev.graphics
                    .push((file, n("X"), n("Y"), n("Width"), n("Height")));
            }
        }
        out.push(ev);
    }
    (canvas, out)
}

fn tags(doc: &str, tag: &str) -> Vec<String> {
    elements(doc)
        .into_iter()
        .filter(|e| e.name == tag)
        .map(|e| e.text)
        .collect()
}

fn dicts() -> Vec<std::path::PathBuf> {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("tools/ocr/Dictionaries");
    let mut v: Vec<_> = std::fs::read_dir(&dir)
        .map(|r| {
            r.flatten()
                .map(|e| e.path())
                .filter(|p| p.extension().is_some_and(|x| x == "xml"))
                .collect()
        })
        .unwrap_or_default();
    v.sort();
    v
}

/// ตัดคอมเมนต์ <!-- --> ออก ให้ตัวเดิมเห็นเอกสารแบบเดียวกับตัวใหม่ (ตัวเดิมนับชื่อในคอมเมนต์ด้วย เป็นบั๊กของตัวเดิม)
fn no_comments(doc: &str) -> String {
    let mut out = String::new();
    let mut rest = doc;
    while let Some(a) = rest.find("<!--") {
        out.push_str(&rest[..a]);
        let Some(b) = rest[a..].find("-->") else {
            return out;
        };
        rest = &rest[a + b + 3..];
    }
    out.push_str(rest);
    out
}

/// แท็กหมวดที่มีแอตทริบิวต์ (<หมวด language="da">) เป็นแท็กเปล่า ให้ตัวเดิมหาเจอ (ตัวเดิมหาแค่ <หมวด> ตรงตัว เป็นบั๊กของตัวเดิม)
fn plain_section(doc: &str, sec: &str) -> String {
    let open = format!("<{sec} ");
    let mut out = String::new();
    let mut rest = doc;
    while let Some(a) = rest.find(&open) {
        let Some(gt) = rest[a..].find('>') else { break };
        out.push_str(&rest[..a]);
        out.push_str(&format!("<{sec}>"));
        rest = &rest[a + gt + 1..];
    }
    out.push_str(rest);
    out
}

fn read(p: &Path) -> String {
    std::fs::read_to_string(p)
        .unwrap()
        .trim_start_matches('\u{feff}')
        .to_string()
}

/// รายชื่อ คำ คำย่อ ในไฟล์ที่แนบมาทุกไฟล์ ตัวใหม่ได้ของเดียวกับตัวเดิมทุกคำ แยกในบัญชีดำกับคำที่ถอดออกได้ตรงกัน
#[test]
fn shipped_word_lists_same_as_old_reader() {
    let files = dicts();
    let mut checked = 0;
    for p in &files {
        let doc = read(p);
        let plain = no_comments(&doc);
        let name = p.file_name().unwrap().to_string_lossy().to_string();
        for (sec, tag) in [("blacklist", "name"), ("removed", "word")] {
            let (inside_old, rest_old) = old_xml_section(&plain, sec);
            let els = elements(&doc);
            let inside: Vec<String> = els
                .iter()
                .filter(|e| e.name == tag && e.inside(sec))
                .map(|e| e.text.clone())
                .collect();
            let rest: Vec<String> = els
                .iter()
                .filter(|e| e.name == tag && !e.inside(sec))
                .map(|e| e.text.clone())
                .collect();
            assert_eq!(
                inside,
                old_xml_tags(inside_old, tag),
                "{name} <{tag}> ใน <{sec}>"
            );
            assert_eq!(
                rest,
                old_xml_tags(&rest_old, tag),
                "{name} <{tag}> นอก <{sec}>"
            );
        }
        assert_eq!(
            tags(&doc, "Item"),
            old_xml_tags(&plain, "Item"),
            "{name} <Item>"
        );
        checked += 1;
    }
    eprintln!("เทียบไฟล์รายการคำ {checked} ไฟล์");
    assert!(
        files.is_empty() || checked >= 50,
        "ต้องเจอไฟล์รายการคำที่แนบมาอย่างน้อย 50 ไฟล์ ได้ {checked}"
    );
}

/// รายการแก้คำ OCR ทุกภาษาที่แนบมา ทุกหมวด แอตทริบิวต์ของแท็กลูกตรงกับตัวเดิมทุกตัว
#[test]
fn shipped_replace_lists_same_as_old_reader() {
    const SECTIONS: [&str; 10] = [
        "WholeWords",
        "PartialWordsAlways",
        "PartialWords",
        "PartialLines",
        "PartialLinesAlways",
        "BeginLines",
        "EndLines",
        "WholeLines",
        "RegularExpressions",
        "RegularExpressionsIfSpelledCorrectly",
    ];
    const KEYS: [&str; 7] = [
        "from",
        "to",
        "find",
        "replaceWith",
        "spellCheck",
        "replaceAllFrom",
        "replaceAllTo",
    ];
    let mut items = 0;
    for p in dicts()
        .iter()
        .filter(|p| p.to_string_lossy().ends_with("_OCRFixReplaceList.xml"))
    {
        let doc = read(p);
        let els = elements(&doc);
        for sec in SECTIONS {
            let plain = plain_section(&no_comments(&doc), sec);
            let old: Vec<Vec<Option<String>>> = old_section_items(&plain, sec)
                .iter()
                .map(|t| KEYS.iter().map(|k| old_attr(t, k)).collect())
                .collect();
            let new: Vec<Vec<Option<String>>> = els
                .iter()
                .filter(|e| e.parent() == Some(sec))
                .map(|e| KEYS.iter().map(|k| e.attr(k)).collect())
                .collect();
            assert_eq!(new, old, "{} หมวด {sec}", p.display());
            items += new.len();
        }
    }
    eprintln!("เทียบรายการแก้คำ {items} รายการ");
}

/// บั๊กของตัวเดิมที่เจอตอนเทียบไฟล์ที่แนบมา (BUGS ข้อ 313.2)
/// ① รายชื่อภาษารัสเซียมีชื่อที่ Subtitle Edit ปิดไว้ในคอมเมนต์ ตัวเดิมนับเป็นชื่อที่ใช้
/// ② รายการแก้คำภาษาเดนมาร์กมีหมวด <RegularExpressionsIfSpelledCorrectly language="da"> ตัวเดิมข้ามทั้งหมวด
#[test]
fn shipped_files_old_reader_bugs() {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("tools/ocr/Dictionaries");
    if !dir.join("ru_names.xml").exists() {
        return;
    }
    let ru = read(&dir.join("ru_names.xml"));
    let hk = "Гонконг (САР)".to_string();
    assert!(
        old_xml_tags(&ru, "name").contains(&hk),
        "ตัวเดิมนับชื่อในคอมเมนต์"
    );
    assert!(!tags(&ru, "name").contains(&hk), "ตัวใหม่ไม่นับชื่อในคอมเมนต์");
    let da = read(&dir.join("dan_OCRFixReplaceList.xml"));
    let sec = "RegularExpressionsIfSpelledCorrectly";
    let old = old_section_items(&da, sec).len();
    let new = elements(&da)
        .iter()
        .filter(|e| e.parent() == Some(sec))
        .count();
    eprintln!("ภาษาเดนมาร์ก นิพจน์เช็กการสะกด ตัวเดิม {old} ตัวใหม่ {new}");
    assert!(new > old, "ตัวใหม่ต้องอ่านหมวดที่มี language=\"da\" ด้วย");
}

/// ซับภาพ BDN แบบที่ BDSup2Sub++ เขียน ได้เหมือนตัวเดิม
#[test]
fn bdn_same_as_old_reader() {
    let x = r#"<?xml version="1.0" encoding="UTF-8"?><BDN Version="0.93"><Description><Format VideoFormat="1080p" FrameRate="23.976" DropFrame="False"/></Description><Events>
<Event Forced="True" InTC="00:00:01:00" OutTC="00:00:02:12"><Graphic Width="100" Height="20" X="10" Y="900">a_0001_0.png</Graphic><Graphic Width="50" Height="10" X="5" Y="50">a_0001_1.png</Graphic></Event>
<Event Forced="False" InTC="00:01:00:00" OutTC="00:01:01:00"><Graphic Width="1" Height="2" X="3" Y="4">b.png</Graphic></Event></Events></BDN>"#;
    assert_eq!(parse_bdn(x), old_parse_bdn(x));
    assert_eq!(parse_bdn(x).1.len(), 2);
}

/// ของที่ตัวเดิมอ่านพลาด ตัวใหม่อ่านถูก
#[test]
fn reads_what_old_reader_missed() {
    // เลขอักขระ ตัวเดิมของรายการคำถอดไม่ได้
    assert_eq!(
        tags("<names><name>&#x0E01;&#3586;</name></names>", "name"),
        vec!["กข"]
    );
    assert_eq!(
        old_xml_tags("<names><name>&#x0E01;</name></names>", "name"),
        vec!["&#x0E01;"]
    );
    // คอมเมนต์ที่มีแท็กอยู่ข้างใน ตัวเดิมนับเป็นชื่อ
    let c = "<names><!-- <name>ตัวอย่าง</name> --><name>Bill</name></names>";
    assert_eq!(tags(c, "name"), vec!["Bill"]);
    assert_eq!(old_xml_tags(c, "name"), vec!["ตัวอย่าง", "Bill"]);
    // CDATA
    assert_eq!(
        tags("<words><word><![CDATA[R&D]]></word></words>", "word"),
        vec!["R&D"]
    );
    // แท็กมีแอตทริบิวต์ ตัวเดิมหา <name> ตรงตัวจึงไม่เจอ
    assert_eq!(
        tags(r#"<names><name lang="en">Bill</name></names>"#, "name"),
        vec!["Bill"]
    );
    assert!(old_xml_tags(r#"<names><name lang="en">Bill</name></names>"#, "name").is_empty());
    // BDN ชื่อไฟล์มี &amp; กับแอตทริบิวต์ใช้เครื่องหมายคำพูดเดี่ยว
    let b = r#"<BDN><Description><Format FrameRate='25' VideoFormat='720p'/></Description><Events><Event InTC='00:00:01:00' OutTC='00:00:02:00' Forced='False'><Graphic X='1' Y='2' Width='3' Height='4'>Tom &amp; Jerry_0001.png</Graphic></Event></Events></BDN>"#;
    let ((w, h), ev) = parse_bdn(b);
    assert_eq!((w, h), (1280, 720));
    assert_eq!(
        ev,
        vec![BdnEvent {
            start: 1000,
            end: 2000,
            forced: false,
            graphics: vec![("Tom & Jerry_0001.png".into(), 1, 2, 3, 4)]
        }]
    );
    let (_, old) = old_parse_bdn(b);
    assert_ne!(old, ev, "ตัวเดิมอ่านแอตทริบิวต์เครื่องหมายคำพูดเดี่ยวไม่ได้");
}

#[test]
fn escape_round_trip() {
    for s in ["AT&T", "<b>", "it's \"ok\"", "ไทย &amp; ไทย"] {
        assert_eq!(unescape(&escape(s)), s);
        assert_eq!(
            tags(&format!("<w>{}</w>", escape(s)), "w"),
            vec![s.to_string()]
        );
    }
    assert_eq!(unescape("a&#10;b&#xD;"), "a\nb\r");
}

#[test]
fn broken_document_keeps_what_was_read() {
    let e = elements("<names><name>A</name><name>B</nam></names><name>C");
    let names: Vec<_> = e
        .iter()
        .filter(|e| e.name == "name")
        .map(|e| e.text.as_str())
        .collect();
    assert_eq!(names[..2], ["A", "B"]);
}
