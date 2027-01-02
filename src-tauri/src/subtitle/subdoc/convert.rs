//! หน้าแก้ซับ แปลงชนิดซับ ASS SSA SRT VTT (ยกจาก Aegisub)
//! แยกจาก subdoc/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;
use std::fmt::Write as _;

// ---------------------------------------------------------------- แปลงชนิด

/// สิ่งที่หายตอนเปลี่ยน ASS เป็น SRT · คีย์ไว้ให้หน้าจอแปลเป็นประโยค กับจำนวนบรรทัดที่โดน
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Lost {
    pub key: String,
    pub n: usize,
}

/// แท็กใน {} แยกเป็นชื่อกับค่า · \b1 → ("b","1") · \fnArial → ("fn","Arial") · \pos(1,2) → ("pos","(1,2)")
fn tags_of(block: &str) -> Vec<(String, String)> {
    block
        .split('\\')
        .filter(|t| !t.is_empty())
        .map(|t| {
            let name_len = t
                .find(|c: char| !c.is_ascii_alphabetic())
                .unwrap_or(t.len());
            let (mut name, mut val) = (t[..name_len].to_string(), t[name_len..].to_string());
            // ชื่อที่มีตัวเลขต่อท้ายเป็นส่วนของชื่อ (\1c \2a) ตัวเลขนำหน้าชื่อ
            if name.is_empty() {
                let d = t.find(|c: char| !c.is_ascii_digit()).unwrap_or(t.len());
                let rest = &t[d..];
                let l = rest
                    .find(|c: char| !c.is_ascii_alphabetic())
                    .unwrap_or(rest.len());
                name = format!("{}{}", &t[..d], &rest[..l]);
                val = rest[l..].to_string();
            }
            (name, val.trim().to_string())
        })
        .collect()
}

/// ข้อความ ASS เป็น SRT · เก็บได้แค่ตัวหนา ตัวเอียง ขีดเส้นใต้ ขีดฆ่า แบบ SRTSubtitleFormat::ConvertTags
/// \N \n เป็นขึ้นบรรทัด \h เป็นเว้นวรรค · ส่วนที่เป็นรูปวาด (\p1) ทิ้ง · ปิดแท็กที่ค้างท้ายบรรทัด
pub fn ass_to_srt_text(text: &str) -> String {
    let mut out = String::new();
    let mut state = [('b', false), ('i', false), ('s', false), ('u', false)];
    let mut drawing = false;
    let mut rest = text;
    while !rest.is_empty() {
        let block = rest.strip_prefix('{').and_then(|t| t.split_once('}'));
        if let Some((block, after)) = block {
            for (name, val) in tags_of(block) {
                if name == "p" {
                    drawing = val.parse::<i32>().unwrap_or(0) > 0;
                    continue;
                }
                let Some(ch) = name.chars().next().filter(|_| name.len() == 1) else {
                    continue;
                };
                if let Some(st) = state.iter_mut().find(|s| s.0 == ch) {
                    let on = val.parse::<i32>().is_ok_and(|v| v != 0);
                    if on && !st.1 {
                        let _ = write!(out, "<{ch}>");
                    }
                    if !on && st.1 {
                        let _ = write!(out, "</{ch}>");
                    }
                    st.1 = on;
                }
            }
            rest = after;
        } else {
            // ปีกกาที่ไม่มีตัวปิดเป็นข้อความธรรมดาแบบที่ libass วาด · เดิมข้อความตั้งแต่ตรงนั้นหายทั้งบรรทัด (BUGS ข้อ 1532)
            let open = usize::from(rest.starts_with('{'));
            let k = rest[open..].find('{').map_or(rest.len(), |k| k + open);
            if !drawing {
                out.push_str(
                    &rest[..k]
                        .replace("\\N", "\n")
                        .replace("\\n", "\n")
                        .replace("\\h", " "),
                );
            }
            rest = &rest[k..];
        }
    }
    for (ch, on) in state {
        if on {
            let _ = write!(out, "</{ch}>");
        }
    }
    out
}

/// ข้อความที่เห็นบนจอจริง ไม่นับแท็กตัวหนา ตัวเอียง ขีดเส้นใต้ ขีดฆ่า ที่ ass_to_srt_text ใส่ให้
pub(crate) fn bare(text: &str) -> String {
    let tags = ['b', 'i', 's', 'u'].map(|c| [format!("<{c}>"), format!("</{c}>")]);
    let plain = tags
        .iter()
        .flatten()
        .fold(text.to_string(), |t, tag| t.replace(tag, ""));
    plain.trim().into()
}

/// สี SRT (#RRGGBB ชื่อสีพื้นฐาน) เป็นสีแท็ก ASS &HBBGGRR&
fn srt_color(v: &str) -> Option<String> {
    let v = v.trim().trim_start_matches('#').to_ascii_lowercase();
    let hex = match v.as_str() {
        "white" => "ffffff",
        "black" => "000000",
        "red" => "ff0000",
        "green" => "008000",
        "blue" => "0000ff",
        "yellow" => "ffff00",
        "cyan" | "aqua" => "00ffff",
        "magenta" | "fuchsia" => "ff00ff",
        "silver" => "c0c0c0",
        "gray" | "grey" => "808080",
        "orange" => "ffa500",
        h if h.len() == 6 && h.chars().all(|c| c.is_ascii_hexdigit()) => h,
        _ => return None,
    };
    Some(format!("&H{}{}{}&", &hex[4..6], &hex[2..4], &hex[0..2]).to_ascii_uppercase())
}

/// ค่าของคุณสมบัติในแท็ก <font face="…" size=… color='…'>
fn attr(attrs: &str, key: &str) -> Option<String> {
    let lower = attrs.to_ascii_lowercase();
    let mut from = 0;
    while let Some(k) = lower[from..].find(key) {
        let at = from + k;
        let before_ok = at == 0 || lower.as_bytes()[at - 1].is_ascii_whitespace();
        let after = lower[at + key.len()..].trim_start();
        if before_ok && after.starts_with('=') {
            let v = attrs[attrs.len() - after.len() + 1..].trim_start();
            let (q, body) = match v.chars().next() {
                Some(c @ ('"' | '\'')) => (Some(c), &v[1..]),
                _ => (None, v),
            };
            let end = match q {
                Some(c) => body.find(c).unwrap_or(body.len()),
                None => body.find(char::is_whitespace).unwrap_or(body.len()),
            };
            return Some(body[..end].to_string());
        }
        from = at + key.len();
    }
    None
}

/// ข้อความ SRT เป็น ASS แบบ SrtTagParser::ToAss · แท็กที่ไม่รู้จักคงไว้ตามเดิม · ขึ้นบรรทัดเป็น \N · รวม }{ เป็นก้อนเดียว
pub fn srt_to_ass_text(srt: &str) -> String {
    let mut out = String::new();
    let mut lv = [('b', 0), ('i', 0), ('u', 0), ('s', 0)];
    let mut fonts: Vec<[String; 3]> = Vec::new();
    let mut rest = srt;
    while let Some(k) = rest.find('<') {
        out.push_str(&rest[..k]);
        let after = &rest[k + 1..];
        let Some(end) = after.find('>') else {
            out.push_str(&rest[k..]);
            rest = "";
            break;
        };
        let inner = &after[..end];
        let name_len = inner
            .find(|c: char| c.is_whitespace())
            .unwrap_or(inner.len());
        let name = inner[..name_len].to_ascii_lowercase();
        let attrs = &inner[name_len..];
        let toggle = |out: &mut String, lv: &mut [(char, i32); 4], ch: char, open: bool| {
            let Some(s) = lv.iter_mut().find(|x| x.0 == ch) else {
                return;
            };
            if open {
                if s.1 == 0 {
                    let _ = write!(out, "{{\\{ch}1}}");
                }
                s.1 += 1;
            } else {
                if s.1 == 1 {
                    let _ = write!(out, "{{\\{ch}}}");
                }
                if s.1 > 0 {
                    s.1 -= 1;
                }
            }
        };
        match name.as_str() {
            "b" | "i" | "u" | "s" | "/b" | "/i" | "/u" | "/s" => {
                let open = !name.starts_with('/');
                if let Some(ch) = name.chars().last() {
                    toggle(&mut out, &mut lv, ch, open);
                }
            }
            "font" => {
                let old = fonts.last().cloned().unwrap_or_default();
                let mut new = old.clone();
                if let Some(v) = attr(attrs, "face") {
                    new[0] = format!("{{\\fn{v}}}");
                }
                if let Some(v) = attr(attrs, "size") {
                    new[1] = format!("{{\\fs{v}}}");
                }
                if let Some(v) = attr(attrs, "color").and_then(|c| srt_color(&c)) {
                    new[2] = format!("{{\\c{v}}}");
                }
                for x in 0..3 {
                    if new[x] != old[x] {
                        out.push_str(&new[x]);
                    }
                }
                fonts.push(new);
            }
            "/font" => {
                if let Some(cur) = fonts.pop() {
                    let old = fonts.last().cloned().unwrap_or_default();
                    let reset = ["{\\fn}", "{\\fs}", "{\\c}"];
                    for x in 0..3 {
                        if cur[x] != old[x] {
                            out.push_str(if old[x].is_empty() { reset[x] } else { &old[x] });
                        }
                    }
                }
            }
            _ => {
                out.push('<');
                out.push_str(inner);
                out.push('>');
            }
        }
        rest = &after[end + 1..];
    }
    out.push_str(rest);
    out.replace("}{", "")
        .replace("\r\n", "\n")
        .replace('\n', "\\N")
}

/// ASS เป็น SRT · เรียงตามเวลาเริ่ม ตัดบรรทัดความคิดเห็น (แบบ SRTSubtitleFormat::WriteFile) · คืนรายการสิ่งที่หาย
pub fn to_srt(doc: &SubDoc) -> (SubDoc, Vec<Lost>) {
    let mut lost: Vec<Lost> = Vec::new();
    let mut count = |key: &str, n: usize| {
        if n > 0 {
            lost.push(Lost { key: key.into(), n });
        }
    };
    let ev = &doc.events;
    let is_ass = doc.kind == "ass" || doc.kind == "ssa";
    if is_ass {
        let styles: std::collections::BTreeSet<&str> = ev
            .iter()
            .filter(|e| !e.comment)
            .map(|e| e.style.as_str())
            .collect();
        count("comment", ev.iter().filter(|e| e.comment).count());
        count("actor", ev.iter().filter(|e| !e.actor.is_empty()).count());
        count("layer", ev.iter().filter(|e| e.layer != 0).count());
        count(
            "style",
            if styles.len() > 1 || doc.styles.len() > 1 {
                ev.iter()
                    .filter(|e| !e.comment && e.style != "Default")
                    .count()
                    .max(1)
            } else {
                0
            },
        );
        count("effect", ev.iter().filter(|e| !e.effect.is_empty()).count());
        count(
            "margin",
            ev.iter()
                .filter(|e| e.margin_l != 0 || e.margin_r != 0 || e.margin_v != 0)
                .count(),
        );
        count(
            "tags",
            ev.iter()
                .filter(|e| {
                    let mut t = e.text.as_str();
                    let mut other = false;
                    while let Some((block, after)) =
                        t.split_once('{').and_then(|(_, t)| t.split_once('}'))
                    {
                        other |= tags_of(block)
                            .iter()
                            .any(|(n, _)| !matches!(n.as_str(), "b" | "i" | "u" | "s"));
                        t = after;
                    }
                    other
                })
                .count(),
        );
        let sections = doc.skeleton.iter().filter(|i| matches!(i, Item::Line { t, .. } if matches!(section_of(t).as_deref(), Some("fonts" | "graphics")))).count();
        count("fonts", sections);
    } else {
        count(
            "settings",
            ev.iter().filter(|e| !e.suffix.trim().is_empty()).count(),
        );
    }
    let is_vtt = doc.kind == "vtt";
    if is_vtt {
        let said: Vec<vtt_tags::Plain> = ev.iter().map(|e| vtt_tags::plain(&e.text)).collect();
        count(
            "actor",
            said.iter().filter(|p| !p.speaker.is_empty()).count(),
        );
        count("vtttags", said.iter().filter(|p| p.dropped).count());
    }
    let mut keep: Vec<&Event> = ev.iter().filter(|e| !e.comment).collect();
    keep.sort_by_key(|e| e.start);
    let mut kept: Vec<(&Event, String)> = keep
        .into_iter()
        .map(|e| {
            let text = if is_ass {
                ass_to_srt_text(&e.text)
            } else if is_vtt {
                vtt_tags::plain(&e.text).text
            } else {
                e.text.clone()
            };
            (e, text)
        })
        .collect();
    if is_ass {
        // ป้ายที่เป็นรูปวาดไม่มีข้อความ เดิมได้บล็อกว่างในไฟล์ SRT หลายร้อยบล็อก (BUGS ข้อ 1532)
        let all = kept.len();
        kept.retain(|(_, text)| !bare(text).is_empty());
        count("empty", all - kept.len());
    }
    let events = kept
        .into_iter()
        .enumerate()
        .map(|(k, (e, text))| Event {
            id: k as u32 + 1,
            start: e.start,
            end: e.end,
            text,
            ..Default::default()
        })
        .collect();
    let crlf = "\r\n".to_string();
    (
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
        },
        lost,
    )
}

/// SRT VTT เป็น ASS · หัวไฟล์ตามขนาดภาพ สไตล์ Default เดียว (แคลร์ตั้ง ฟอนต์ Tahoma อ่านไทยชัด ขนาดราว 6.5% ของความสูงภาพ)
pub fn to_ass(doc: &SubDoc, play_res: (u32, u32)) -> SubDoc {
    to_ass_lost(doc, play_res).0
}

/// แบบเดียวกัน พร้อมรายการสิ่งที่หาย · VTT มีของที่ ASS เก็บไม่ได้
pub fn to_ass_lost(doc: &SubDoc, play_res: (u32, u32)) -> (SubDoc, Vec<Lost>) {
    if doc.kind == "ass" || doc.kind == "ssa" {
        return (doc.clone(), vec![]);
    }
    let is_vtt = doc.kind == "vtt";
    let (mut finer, mut dropped) = (0, 0);
    let (w, h) = play_res;
    let eol = "\r\n".to_string();
    let l = |t: &str| Item::Line {
        t: t.into(),
        e: eol.clone(),
    };
    let size = ((h as f64) * 0.065).round().max(16.0);
    let style = Style {
        id: 1,
        fields: fmt_list(&format!(
            "Default,Tahoma,{size},&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,{m},{m},{v},222",
            m = (w as f64 * 0.03).round(),
            v = (h as f64 * 0.04).round()
        )),
        ..Default::default()
    };
    let events = doc
        .events
        .iter()
        .enumerate()
        .map(|(k, e)| {
            let mut event = Event {
                id: k as u32 + 2,
                // ปัดตั้งแต่ตอนแปลง อ่านไฟล์กลับมาแล้วตรงกับที่แก้ ไม่ขึ้นว่าซับไม่ตรง (BUGS ข้อ 1526)
                start: to_centi(e.start),
                end: to_centi(e.end),
                style: "Default".into(),
                ..Default::default()
            };
            if is_vtt {
                let said = vtt_tags::plain(&e.text);
                finer += usize::from(vtt_tags::finer(&e.suffix));
                dropped += usize::from(said.dropped);
                let at = vtt_tags::place(&e.suffix).map(|n| format!("{{\\an{n}}}"));
                event.actor = said.speaker;
                event.text = at.unwrap_or_default() + &srt_to_ass_text(&said.text);
            } else {
                event.text = srt_to_ass_text(&e.text);
            }
            event
        })
        .collect();
    let lost = [("settings", finer), ("vtttags", dropped)]
        .into_iter()
        .filter(|(_, n)| *n > 0)
        .map(|(key, n)| Lost { key: key.into(), n })
        .collect();
    let ass = SubDoc {
        kind: "ass".into(),
        enc: Enc {
            charset: "UTF-8".into(),
            bom: true,
        },
        eol: eol.clone(),
        exact: true,
        bad: 0,
        renumber: true,
        skeleton: vec![
            l("[Script Info]"),
            l("ScriptType: v4.00+"),
            l("WrapStyle: 0"),
            l("ScaledBorderAndShadow: yes"),
            l("YCbCr Matrix: TV.709"),
            l(&format!("PlayResX: {w}")),
            l(&format!("PlayResY: {h}")),
            l(""),
            l("[V4+ Styles]"),
            l(&format!("Format: {}", STYLE_FORMAT.join(", "))),
            Item::Styles,
            l(""),
            l("[Events]"),
            l(&format!("Format: {}", EVENT_FORMAT.join(", "))),
            Item::Events,
        ],
        style_format: STYLE_FORMAT.iter().map(ToString::to_string).collect(),
        event_format: EVENT_FORMAT.iter().map(ToString::to_string).collect(),
        styles: vec![style],
        events,
        source: None,
        note: String::new(),
    };
    (ass, lost)
}
