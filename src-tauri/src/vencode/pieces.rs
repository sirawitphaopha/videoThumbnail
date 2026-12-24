//! คำสั่งที่รู้ว่าแต่ละตัวมาจากช่องไหนบนจอ (BUGS ข้อ 1075 · รายงานข้อ 7.3.4 15.2.2)
//! args.rs สร้างคำสั่งลงก้อนนี้ที่เดียว ตัวที่รันจริงเอาไปเป็นอาร์กิวเมนต์ หน้าจอเอาไปเป็นชิ้นที่กดได้ สองทางจึงไม่มีวันเป็นคนละคำสั่ง
use serde::Serialize;

use super::command_text;

/// ข้อความช่วงหนึ่งของคำสั่ง · field ชื่อช่องที่มา ว่างคือโปรแกรมใส่เอง
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Piece {
    pub text: String,
    pub field: String,
}

impl Piece {
    pub fn new(text: impl Into<String>, field: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            field: field.into(),
        }
    }
}

/// อาร์กิวเมนต์ของคำสั่งหนึ่งบรรทัด ตัวเดียวมาจากหลายช่องได้ เช่น -x265-params
#[derive(Default)]
pub struct Line(Vec<Vec<Piece>>);

impl Line {
    /// โปรแกรมใส่เอง
    pub fn own(&mut self, words: impl IntoIterator<Item = String>) {
        self.from("", words);
    }

    /// ทุกตัวมาจากช่องเดียวกัน
    pub fn from(&mut self, field: &str, words: impl IntoIterator<Item = String>) {
        self.0
            .extend(words.into_iter().map(|w| vec![Piece::new(w, field)]));
    }

    /// อาร์กิวเมนต์ตัวเดียวที่หลายช่องใช้ร่วมกัน
    pub fn shared(&mut self, spans: Vec<Piece>) {
        self.0.push(spans);
    }

    /// อาร์กิวเมนต์ที่ส่งให้เครื่องมือ
    pub fn words(&self) -> Vec<String> {
        self.0.iter().map(|spans| whole(spans)).collect()
    }

    /// ชิ้นของข้อความคำสั่ง ต่อกันตรง ๆ ได้ข้อความเดียวกับ command_text · ชิ้นที่มีช่องไม่มีเว้นวรรคหรือตัวคั่นเกินหัวท้าย
    pub fn pieces(&self, tool: &str) -> Vec<Piece> {
        self.after(Piece::new(tool, ""))
    }

    /// ชิ้นของคำสั่งที่ชื่อเครื่องมือมาจากช่องบนจอด้วย
    pub fn after(&self, tool: Piece) -> Vec<Piece> {
        let mut out = vec![tool];
        for spans in &self.0 {
            let raw = whole(spans);
            let shown = quoted(&raw);
            match spans.as_slice() {
                [one] => push(&mut out, " ", Piece::new(shown, one.field.as_str())),
                many => {
                    let marks = shown != raw;
                    push(&mut out, " ", Piece::new(if marks { "\"" } else { "" }, ""));
                    for span in many {
                        let text = if marks {
                            span.text.replace('"', "\\\"")
                        } else {
                            span.text.clone()
                        };
                        push(&mut out, "", Piece::new(text, span.field.as_str()));
                    }
                    if marks {
                        push(&mut out, "", Piece::new("\"", ""));
                    }
                }
            }
        }
        out
    }
}

fn whole(spans: &[Piece]) -> String {
    spans.iter().map(|s| s.text.as_str()).collect()
}

/// ข้อความของอาร์กิวเมนต์ตัวเดียวแบบเดียวกับในคำสั่งที่คัดลอกได้
pub(super) fn quoted(arg: &str) -> String {
    let text = command_text("", std::slice::from_ref(&arg.to_string()));
    text.strip_prefix(' ').unwrap_or(&text).to_string()
}

/// ช่องเดียวกันอยู่ติดกันรวมเป็นชิ้นเดียว ตัวคั่นระหว่างสองช่องเป็นของโปรแกรม
fn push(out: &mut Vec<Piece>, gap: &str, next: Piece) {
    if let Some(last) = out.last_mut() {
        if last.field == next.field {
            last.text += gap;
            last.text += &next.text;
            return;
        }
        if last.field.is_empty() {
            last.text += gap;
        } else if !gap.is_empty() && next.field.is_empty() {
            out.push(Piece::new(gap.to_string() + &next.text, ""));
            return;
        } else if !gap.is_empty() {
            out.push(Piece::new(gap, ""));
        }
    }
    out.push(next);
}

/// ตัดข้อความตรงช่วงที่มาจากช่องบนจอ · หาจากท้าย เพราะป้ายสีที่ผู้ใช้ตั้งอยู่หลังป้ายที่ตัวกรองใส่ระหว่างทาง
pub fn mark(text: &str, marks: &[Piece]) -> Vec<Piece> {
    let mut found: Vec<(usize, &Piece)> = marks
        .iter()
        .filter(|m| !m.text.is_empty() && !m.field.is_empty())
        .filter_map(|m| text.rfind(&m.text).map(|at| (at, m)))
        .collect();
    found.sort_by_key(|(at, _)| *at);
    let mut out = vec![];
    let mut done = 0;
    for (at, m) in found {
        let Some(before) = text.get(done..at) else {
            continue;
        };
        if !before.is_empty() {
            out.push(Piece::new(before, ""));
        }
        out.push(m.clone());
        done = at + m.text.len();
    }
    match text.get(done..) {
        Some(rest) if !rest.is_empty() || out.is_empty() => out.push(Piece::new(rest, "")),
        _ => {}
    }
    out
}

#[cfg(test)]
#[path = "pieces_tests.rs"]
mod tests;
