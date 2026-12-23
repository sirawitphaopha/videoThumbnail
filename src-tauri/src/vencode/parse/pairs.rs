//! ค่าล้วนแบบ a=b:c=d ที่อยู่ใน -x265-params และที่คนแชร์กัน (BUGS ข้อ 1075)
//! แบ็กสแลชกันตัวถัดไปแบบที่ ffmpeg อ่าน · คนส่วนใหญ่ลืมกัน : ในค่าอย่าง deblock=-1:-1 จึงต่อเลขที่ลอยอยู่กลับเข้าค่าก่อนหน้า
use super::super::fields::Kind;
use super::fill::Fill;
use super::names;

/// แยกที่ : ที่ไม่ได้กันไว้
fn split(text: &str) -> Vec<String> {
    let mut all = vec![];
    let mut one = String::new();
    let mut chars = text.chars();
    let mut quoted = false;
    while let Some(c) = chars.next() {
        match c {
            '\'' => quoted = !quoted,
            '\\' if !quoted => one.push(chars.next().unwrap_or('\\')),
            ':' | '\n' | '\r' if !quoted => all.push(std::mem::take(&mut one)),
            _ => one.push(c),
        }
    }
    all.push(one);
    all.retain(|w| !w.trim().is_empty());
    all
}

/// ค่าของช่องนี้มี : อยู่ข้างในได้
fn holds_colon(fill: &Fill, name: &str) -> bool {
    let hit = fill
        .fields
        .and_then(|f| names::resolve(fill.codec, f, name, Some("0")));
    hit.is_some_and(|h| matches!(h.field.kind, Kind::Parts | Kind::Text | Kind::File))
}

/// ชื่อกับค่าตามที่เขียน
pub fn items(text: &str) -> Vec<(String, Option<String>)> {
    let pieces = split(text);
    let each = pieces
        .iter()
        .map(|piece| match piece.trim().split_once('=') {
            Some((name, value)) => (name.trim().into(), Some(value.trim().into())),
            None => (piece.trim().into(), None),
        });
    each.collect()
}

pub fn read(text: &str, fill: &mut Fill) {
    let mut found: Vec<(String, Option<String>)> = vec![];
    for (name, value) in items(text) {
        let loose = value.is_none() && name.parse::<f64>().is_ok();
        match found.last_mut() {
            Some((before, Some(held))) if loose && holds_colon(fill, before) => {
                held.push(':');
                held.push_str(&name);
            }
            _ => found.push((name, value)),
        }
    }
    for (name, value) in found {
        let shown = match &value {
            Some(v) => format!("{name}={v}"),
            None => name.clone(),
        };
        let name = name.trim_start_matches('-');
        if name.is_empty() || name.contains(char::is_whitespace) {
            fill.leave(&shown, "อ่านเป็นชื่อกับค่าไม่ได้");
        } else {
            fill.set(name, value.as_deref(), &shown);
        }
    }
}
