//! แปลงซับข้อความชนิดที่ ffmpeg อ่านไม่ได้เป็น SRT ให้หน้าแก้ซับเปิดได้แล้วส่งออก PGS ต่อได้
//! พี่กันสั่ง 15 พ.ย. 2569 "เราอยากให้มันแปลงจาก text sub ตัวอื่นมา PGS ได้"
//! ชนิดที่ ffmpeg อ่านได้ (SAMI MicroDVD LRC RealText JACOsub และอื่น ๆ) แปลงด้วย ffmpeg เป็น ASS ใน subs.rs bytes_of
//! ไฟล์นี้ทำสองชนิดที่ ffmpeg ไม่มีตัวอ่าน คือ SBV ของ YouTube กับ TTML (DFXP) · อ่านอย่างเดียว ไม่เขียนกลับเป็นชนิดเดิม

use std::collections::HashMap;
use std::fmt::Write as _;

/// เวลา ms เป็นเวลาแบบ SRT
fn srt_time(ms: i64) -> String {
    let ms = ms.max(0);
    format!(
        "{:02}:{:02}:{:02},{:03}",
        ms / 3_600_000,
        ms / 60_000 % 60,
        ms / 1000 % 60,
        ms % 1000
    )
}

/// ผลที่แปลงแล้ว
#[derive(Debug, PartialEq)]
pub struct Srt {
    pub text: String,
    /// บรรทัดที่มีข้อความแต่เวลาอ่านไม่ออก หรือจบไม่หลังเริ่ม จึงไม่อยู่ใน text
    pub lost: usize,
}

impl Srt {
    /// บอกคนที่เปิดไฟล์ว่าขาดไปกี่บรรทัด ว่างคือครบ · เดิมหายโดยไม่บอก (BUGS ข้อ 1532)
    pub fn note(&self) -> String {
        if self.lost == 0 {
            return String::new();
        }
        format!(
            "มี {} บรรทัดที่เวลาในไฟล์ใช้ไม่ได้ จึงไม่ขึ้นในตาราง ดูได้จากไฟล์เดิม",
            self.lost
        )
    }
}

/// บรรทัดซับ (เริ่ม จบ ข้อความหลายบรรทัด) เป็นข้อความ SRT · lost บรรทัดที่ตัวอ่านทิ้งไปแล้วก่อนถึงตรงนี้
fn to_srt_text(items: &[(i64, i64, String)], lost: usize) -> Srt {
    let mut out = String::new();
    let wrong = items
        .iter()
        .filter(|x| x.1 <= x.0 && !x.2.trim().is_empty())
        .count();
    for (n, (s, e, t)) in items
        .iter()
        .filter(|x| x.1 > x.0 && !x.2.trim().is_empty())
        .enumerate()
    {
        let _ = write!(
            out,
            "{}\r\n{} --> {}\r\n{}\r\n\r\n",
            n + 1,
            srt_time(*s),
            srt_time(*e),
            t.trim().replace('\n', "\r\n")
        );
    }
    Srt {
        text: out,
        lost: lost + wrong,
    }
}

/// เวลาแบบ ชม:นาที:วินาที.มิลลิวินาที (ชั่วโมงไม่ต้องมีก็ได้) · อ่านไม่ออกได้ None
fn clock(t: &str) -> Option<i64> {
    let t = t.trim().replace(',', ".");
    let parts: Vec<&str> = t.split(':').collect();
    let (h, m, s) = match parts.as_slice() {
        [h, m, s] => (*h, *m, *s),
        [m, s] => ("0", *m, *s),
        _ => return None,
    };
    let sec: f64 = s.parse().ok()?;
    Some(
        h.parse::<i64>().ok()? * 3_600_000
            + m.parse::<i64>().ok()? * 60_000
            + (sec * 1000.0).round() as i64,
    )
}

/// SBV ของ YouTube · บล็อกละบรรทัดเวลา "0:00:01.000,0:00:03.500" ตามด้วยข้อความ คั่นบล็อกด้วยบรรทัดว่าง
pub fn sbv_to_srt(text: &str) -> Result<Srt, String> {
    let mut items = vec![];
    let mut cur: Option<(i64, i64, Vec<String>)> = None;
    for line in text
        .trim_start_matches('\u{FEFF}')
        .lines()
        .map(|l| l.trim_end_matches('\r'))
    {
        if let Some((a, b)) = line
            .split_once(',')
            .filter(|(a, b)| a.contains(':') && b.contains(':'))
            && let (Some(s), Some(e)) = (clock(a), clock(b))
        {
            if let Some((s0, e0, t)) = cur.take() {
                items.push((s0, e0, t.join("\n")));
            }
            cur = Some((s, e, vec![]));
            continue;
        }
        if line.trim().is_empty() {
            if let Some((s0, e0, t)) = cur.take() {
                items.push((s0, e0, t.join("\n")));
            }
        } else if let Some(c) = cur.as_mut() {
            c.2.push(line.replace("[br]", "\n"));
        }
    }
    if let Some((s0, e0, t)) = cur.take() {
        items.push((s0, e0, t.join("\n")));
    }
    if items.is_empty() {
        return Err("อ่านไฟล์ SBV ไม่ออก ไม่เจอบรรทัดเวลาแบบ 0:00:01.000,0:00:03.000".into());
    }
    Ok(to_srt_text(&items, 0))
}

/// ค่าของแอตทริบิวต์ในแท็ก เช่น begin="1s" · ไม่สนคำนำหน้าเนมสเปซ (ttp:frameRate frameRate)
fn attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let mut rest = tag;
    while let Some(i) = rest.find(name) {
        let before = rest[..i].chars().last();
        let after = &rest[i + name.len()..];
        let ok_before = before.is_none_or(|c| c.is_whitespace() || c == ':');
        if ok_before {
            let a = after.trim_start();
            if let Some(a) = a.strip_prefix('=') {
                let a = a.trim_start();
                let q = a.chars().next()?;
                if q == '"' || q == '\'' {
                    let body = &a[1..];
                    return body.find(q).map(|j| &body[..j]);
                }
            }
        }
        rest = &rest[i + name.len()..];
    }
    None
}

/// เวลาของ TTML · ชม:นาที:วินาที(.ส่วน) · ชม:นาที:วินาที:เฟรม · ตัวเลขตามด้วยหน่วย h m s ms f t
fn ttml_time(t: &str, fps: f64, tick: f64) -> Option<i64> {
    let t = t.trim();
    let parts: Vec<&str> = t.split(':').collect();
    if parts.len() == 4 {
        let f: f64 = parts[3].parse().ok()?;
        return Some(clock(&parts[..3].join(":"))? + (f / fps * 1000.0).round() as i64);
    }
    if parts.len() >= 2 {
        return clock(t);
    }
    let unit_at = t.find(|c: char| c.is_ascii_alphabetic())?;
    let (n, u) = t.split_at(unit_at);
    let n: f64 = n.parse().ok()?;
    let ms = match u {
        "h" => n * 3_600_000.0,
        "m" => n * 60_000.0,
        "s" => n * 1000.0,
        "ms" => n,
        "f" => n / fps * 1000.0,
        "t" => n / tick * 1000.0,
        _ => return None,
    };
    Some(ms.round() as i64)
}

fn unescape(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(i) = rest.find('&') {
        out.push_str(&rest[..i]);
        let tail = &rest[i..];
        let Some(j) = tail.find(';').filter(|&j| j <= 10) else {
            out.push('&');
            rest = &tail[1..];
            continue;
        };
        let ent = &tail[1..j];
        let ch = match ent {
            "amp" => Some('&'),
            "lt" => Some('<'),
            "gt" => Some('>'),
            "quot" => Some('"'),
            "apos" => Some('\''),
            "nbsp" => Some('\u{a0}'),
            _ if ent.starts_with("#x") || ent.starts_with("#X") => {
                u32::from_str_radix(&ent[2..], 16)
                    .ok()
                    .and_then(char::from_u32)
            }
            _ if ent.starts_with('#') => ent[1..].parse::<u32>().ok().and_then(char::from_u32),
            _ => None,
        };
        match ch {
            Some(c) => {
                out.push(c);
                rest = &tail[j + 1..];
            }
            None => {
                out.push('&');
                rest = &tail[1..];
            }
        }
    }
    out.push_str(rest);
    out
}

/// ตัวเอียงกับตัวหนา ที่แท็กหนึ่งสั่ง None คือไม่ได้พูดถึง ใช้ของแท็กที่ครอบอยู่
#[derive(Clone, Copy, Default)]
struct Look {
    italic: Option<bool>,
    bold: Option<bool>,
}

impl Look {
    /// ที่แท็กนี้ไม่ได้สั่ง เอาจาก under
    fn over(self, under: Self) -> Self {
        Self {
            italic: self.italic.or(under.italic),
            bold: self.bold.or(under.bold),
        }
    }

    fn shown(self) -> [bool; 2] {
        [self.italic, self.bold].map(|on| on.unwrap_or(false))
    }
}

/// สไตล์ที่ตั้งชื่อไว้ในหัวไฟล์ อ้างด้วย style="ชื่อ" ซับจากบริการสตรีมเขียนแบบนี้ · เดิมอ่านเฉพาะที่เขียนในแท็ก ตัวเอียงหายทั้งเรื่อง (BUGS ข้อ 1532)
struct Styles<'a>(HashMap<&'a str, &'a str>);

/// สไตล์อ้างสไตล์อื่นต่อได้ ไฟล์เพี้ยนที่อ้างวนกลับหยุดที่เท่านี้ชั้น
const STYLE_DEPTH: usize = 8;

impl<'a> Styles<'a> {
    fn of(text: &'a str) -> Self {
        let tags = text.split('<').filter_map(|t| t.split('>').next());
        let named = tags.filter(|t| tag_name(t) == "style" && !t.starts_with('/'));
        Self(named.filter_map(|t| Some((attr(t, "id")?, t))).collect())
    }

    /// ที่เขียนในแท็กเองชนะสไตล์ที่อ้าง · อ้างหลายชื่อ ชื่อหลังชนะ
    fn look(&self, tag: &str, depth: usize) -> Look {
        let told = |name: &str, on: [&str; 2]| {
            attr(tag, name).map(|v| on.iter().any(|on| v.eq_ignore_ascii_case(on)))
        };
        let own = Look {
            italic: told("fontStyle", ["italic", "oblique"]),
            bold: told("fontWeight", ["bold", "bold"]),
        };
        if depth == 0 {
            return own;
        }
        let names = attr(tag, "style").unwrap_or_default();
        names
            .split_whitespace()
            .rev()
            .filter_map(|name| self.0.get(name))
            .fold(own, |look, style| look.over(self.look(style, depth - 1)))
    }
}

/// ชื่อแท็กไม่รวมเนมสเปซ ตัวเล็ก
fn tag_name(tag: &str) -> String {
    let name = tag
        .trim_start_matches('/')
        .split(|c: char| c.is_whitespace() || c == '/')
        .next()
        .unwrap_or("");
    name.rsplit(':').next().unwrap_or("").to_ascii_lowercase()
}

/// เปิดปิดแท็ก <i> <b> ให้ตรงกับข้อความที่กำลังจะเขียน · ปิดตัวในก่อนเสมอ
fn turn(out: &mut String, now: &mut [bool; 2], want: [bool; 2]) {
    if *now == want {
        return;
    }
    if now[1] {
        out.push_str("</b>");
        now[1] = false;
    }
    if now[0] && !want[0] {
        out.push_str("</i>");
    }
    if want[0] && !now[0] {
        out.push_str("<i>");
    }
    if want[1] {
        out.push_str("<b>");
    }
    *now = want;
}

/// ข้อความใน <p> ของ TTML · <br/> เป็นขึ้นบรรทัด · ตัวเอียงกับตัวหนาเป็นแท็ก <i> <b> ของ SRT · แท็กอื่นทิ้ง
/// around หน้าตาที่ได้จาก <body> <div> <p> ที่ครอบอยู่
fn ttml_text(body: &str, around: Look, styles: &Styles) -> String {
    let mut out = String::new();
    let mut stack: Vec<Look> = vec![around];
    let mut now = [false; 2];
    let mut write = |out: &mut String, text: &str, stack: &[Look]| {
        if text.is_empty() {
            return;
        }
        turn(
            out,
            &mut now,
            stack.last().copied().unwrap_or(around).shown(),
        );
        out.push_str(&text.replace(['\r', '\n'], " "));
    };
    let mut rest = body;
    while let Some(i) = rest.find('<') {
        write(&mut out, &rest[..i], &stack);
        let Some(j) = rest[i..].find('>') else { break };
        let tag = &rest[i + 1..i + j];
        let name = tag_name(tag);
        if name == "br" {
            out.push('\n');
        } else if name == "span" {
            if tag.starts_with('/') {
                if stack.len() > 1 {
                    stack.pop();
                }
            } else if !tag.ends_with('/') {
                let under = stack.last().copied().unwrap_or(around);
                stack.push(styles.look(tag, STYLE_DEPTH).over(under));
            }
        }
        rest = &rest[i + j + 1..];
    }
    write(&mut out, rest, &stack);
    turn(&mut out, &mut now, [false; 2]);
    let text = unescape(&out);
    text.lines()
        .map(|l| l.split_whitespace().collect::<Vec<_>>().join(" "))
        .collect::<Vec<_>>()
        .join("\n")
}

/// TTML หรือ DFXP · อ่านทุก <p> ที่มีเวลา begin กับ end หรือ dur · อัตราเฟรมกับ tickRate อ่านจากแท็กราก
pub fn ttml_to_srt(text: &str) -> Result<Srt, String> {
    let root = text
        .find("<tt")
        .map_or("", |i| &text[i..i + text[i..].find('>').unwrap_or(0)]);
    let fps = attr(root, "frameRate")
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or(30.0)
        * attr(root, "frameRateMultiplier")
            .and_then(|v| {
                let (a, b) = v.split_once(' ')?;
                Some(a.parse::<f64>().ok()? / b.parse::<f64>().ok()?)
            })
            .unwrap_or(1.0);
    let tick = attr(root, "tickRate")
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or(10_000_000.0);
    // ไล่แท็กตามลำดับ จำเวลาเริ่มของ <body> <div> ที่ครอบอยู่เป็นกองซ้อน · เวลาของ <p> นับต่อจากพ่อ (แบบ TimedText10 ของ Subtitle Edit)
    // (AUDIT 2026-12-12 ข้อ 64 · เดิมไม่อ่านเวลาของพ่อ ไฟล์ที่แบ่ง <div> ตามฉาก ซับฉากที่สองขึ้นตั้งแต่ต้นเรื่อง) · <p/> เปล่าข้ามไป
    let styles = Styles::of(text);
    let mut items = vec![];
    let mut lost = 0;
    let mut stack: Vec<(i64, Look)> = vec![];
    let mut pos = 0;
    while let Some(rel) = text[pos..].find('<') {
        let at = pos + rel;
        let Some(gt) = text[at..].find('>') else {
            break;
        };
        let tag = &text[at + 1..at + gt];
        // แท็กที่มี < ข้างใน คือแท็กไม่มีตัวปิด เช่น <p </p> ข้ามไปอ่านแท็กถัดไป
        if tag.contains('<') {
            pos = at + 1;
            continue;
        }
        pos = at + gt + 1;
        let closing = tag.starts_with('/');
        let self_close = tag.ends_with('/');
        let name = tag
            .trim_start_matches('/')
            .split(|c: char| c.is_whitespace() || c == '/')
            .next()
            .unwrap_or("");
        match (name.rsplit(':').next().unwrap_or(name), closing) {
            ("body" | "div", false) if !self_close => {
                let begin = attr(tag, "begin").and_then(|v| ttml_time(v, fps, tick));
                let under = stack.last().map_or_else(Look::default, |s| s.1);
                let look = styles.look(tag, STYLE_DEPTH).over(under);
                stack.push((begin.unwrap_or(0), look));
            }
            ("body" | "div", true) => {
                stack.pop();
            }
            ("p", false) if !self_close => {
                // ปิดด้วยชื่อเดียวกับที่เปิด (</p> หรือ </tt:p>) · ไม่มีตัวปิด (ไฟล์ผิดรูป) หยุด ไม่ล้ม (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 9)
                let Some(close) = text[pos..].find(&format!("</{name}>")) else {
                    break;
                };
                let body = &text[pos..pos + close];
                pos += close + name.len() + 3;
                let base: i64 = stack.iter().map(|s| s.0).sum();
                let under = stack.last().map_or_else(Look::default, |s| s.1);
                let look = styles.look(tag, STYLE_DEPTH).over(under);
                let words = ttml_text(body, look, &styles);
                let b = attr(tag, "begin").and_then(|v| ttml_time(v, fps, tick));
                let e = attr(tag, "end")
                    .and_then(|v| ttml_time(v, fps, tick))
                    .or_else(|| Some(b? + attr(tag, "dur").and_then(|v| ttml_time(v, fps, tick))?));
                if let (Some(b), Some(e)) = (b, e) {
                    items.push((base + b, base + e, words));
                } else if !words.trim().is_empty() {
                    lost += 1;
                }
            }
            _ => {}
        }
    }
    if items.is_empty() {
        return Err("อ่านไฟล์ TTML ไม่ออก ไม่เจอบรรทัด <p> ที่มีเวลา begin กับ end".into());
    }
    items.sort_by_key(|x| x.0);
    Ok(to_srt_text(&items, lost))
}

/// แปลงตามนามสกุล sbv ttml dfxp เป็น SRT
pub fn to_srt(ext: &str, text: &str) -> Result<Srt, String> {
    match ext {
        "sbv" => sbv_to_srt(text),
        "ttml" | "dfxp" => ttml_to_srt(text),
        _ => Err(format!("ไฟล์ .{ext} ยังแปลงไม่ได้")),
    }
}

#[cfg(test)]
#[path = "subconv_tests.rs"]
mod tests;
