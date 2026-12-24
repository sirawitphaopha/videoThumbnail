//! แม่แบบชื่อไฟล์ออก แยกโฟลเดอร์ย่อยได้ (แผน encode ชั้น 5.4 · BUGS ข้อ 1171) เช่น {codec}\{name} [{res}]
//! 🔴 ออกนอกโฟลเดอร์ปลายทางไม่ได้ ตัวแบ่งโฟลเดอร์นับเฉพาะที่ผู้ใช้พิมพ์ในแม่แบบ ค่าที่เติมให้มีตัวแบ่งหรือจุดจุดก็กลายเป็นตัวหนังสือธรรมดา
use std::path::PathBuf;

/// ชื่อโฟลเดอร์ยาวไปที่อยู่รวมจะเกินที่ Windows รับ
const MOST_LETTERS: usize = 120;
const MOST_FOLDERS: usize = 5;

/// ค่าของแต่ละช่อง
#[derive(Clone, Debug, Default)]
pub struct Facts {
    pub name: String,
    pub title: String,
    pub preset: String,
    pub codec: String,
    pub res: String,
    pub date: String,
}

impl Facts {
    fn of(&self, slot: &str) -> Option<&str> {
        Some(match slot {
            "name" => &self.name,
            "title" => &self.title,
            "preset" => &self.preset,
            "codec" => &self.codec,
            "res" => &self.res,
            "date" => &self.date,
            _ => return None,
        })
    }
}

/// โฟลเดอร์ย่อยใต้ปลายทาง กับชื่อไฟล์ไม่รวมนามสกุล
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Place {
    pub folder: PathBuf,
    pub stem: String,
}

/// เติมแม่แบบ · แม่แบบผิดบอกเหตุผล ไม่เดาให้
pub fn fill(rule: &str, facts: &Facts) -> Result<Place, String> {
    let rule = rule.trim().replace('/', "\\");
    let mut parts = rule
        .split('\\')
        .map(|part| fill_part(part, facts))
        .collect::<Result<Vec<_>, _>>()?;
    if parts.len() > MOST_FOLDERS + 1 {
        return Err(format!("แยกโฟลเดอร์ซ้อนกันได้ไม่เกิน {MOST_FOLDERS} ชั้น"));
    }
    let stem = parts.pop().unwrap_or_default();
    Ok(Place {
        folder: parts.iter().collect(),
        stem,
    })
}

/// ตรวจตอนผู้ใช้พิมพ์ ยังไม่มีเรื่องให้เติม
pub fn check(rule: &str) -> Result<(), String> {
    let sample = |s: &str| s.to_string();
    let facts = Facts {
        name: sample("a"),
        title: sample("a"),
        preset: sample("a"),
        codec: sample("a"),
        res: sample("a"),
        date: sample("a"),
    };
    fill(rule, &facts).map(|_| ())
}

fn fill_part(part: &str, facts: &Facts) -> Result<String, String> {
    let mut out = String::new();
    let mut rest = part;
    while let Some((before, after)) = rest.split_once('{') {
        let Some((slot, after)) = after.split_once('}') else {
            return Err("วงเล็บปีกกาในแม่แบบปิดไม่ครบ".into());
        };
        let Some(value) = facts.of(slot.trim()) else {
            return Err(format!("แม่แบบไม่มีช่องชื่อ {{{slot}}}"));
        };
        out.push_str(&typed(before)?);
        out.push_str(&plain(value));
        rest = after;
    }
    out.push_str(&typed(rest)?);
    // Windows ตัดจุดกับช่องว่างท้ายชื่อทิ้งเอง ตัดก่อนจะได้รู้ชื่อจริง · ".." กลายเป็นว่างตรงนี้
    let name = out.trim().trim_end_matches(['.', ' ']);
    if name.is_empty() {
        return Err("แม่แบบมีชื่อโฟลเดอร์หรือชื่อไฟล์ที่ว่าง".into());
    }
    let name: String = name.chars().take(MOST_LETTERS).collect();
    let name = name.trim_end_matches(['.', ' ']);
    Ok(if reserved(name) {
        format!("{name}_")
    } else {
        name.to_string()
    })
}

const BAD: [char; 8] = ['<', '>', ':', '"', '|', '?', '*', '\\'];

/// ส่วนที่ผู้ใช้พิมพ์เอง ใช้ไม่ได้ต้องบอก
fn typed(text: &str) -> Result<String, String> {
    match text.chars().find(|c| BAD.contains(c) || c.is_control()) {
        Some(c) => Err(format!("ชื่อไฟล์ใช้ตัวอักษร {c} ไม่ได้")),
        None if text.contains('}') => Err("วงเล็บปีกกาในแม่แบบปิดไม่ครบ".into()),
        None => Ok(text.to_string()),
    }
}

/// ค่าที่เติมให้ ตัวที่ชื่อไฟล์ใช้ไม่ได้เปลี่ยนเป็นขีดล่าง
fn plain(value: &str) -> String {
    let swap = |c: char| {
        if BAD.contains(&c) || c == '/' || c.is_control() {
            '_'
        } else {
            c
        }
    };
    value.trim().chars().map(swap).collect()
}

/// ชื่อที่ Windows จองไว้ให้อุปกรณ์ มีนามสกุลต่อท้ายก็ยังใช้ไม่ได้
fn reserved(name: &str) -> bool {
    let head = name.split('.').next().unwrap_or_default().trim();
    let head = head.to_uppercase();
    let port = |kind: &str| {
        let rest = head.strip_prefix(kind);
        rest.is_some_and(|n| {
            matches!(n.chars().next(), Some('0'..='9' | '¹' | '²' | '³')) && n.chars().count() == 1
        })
    };
    ["CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$"].contains(&head.as_str())
        || port("COM")
        || port("LPT")
}

#[cfg(test)]
#[path = "names_tests.rs"]
mod tests;
