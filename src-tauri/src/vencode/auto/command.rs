//! คำสั่งของผู้ใช้หลังแปลงเสร็จ (แผน encode ชั้น 5.4 · BUGS ข้อ 1171)
//! 🔴 ปิดเป็นค่าตั้งต้น เปิดได้เมื่อหน้าจอส่งคำสั่งเต็มที่ผู้ใช้เห็นตอนยืนยันกลับมาตรงกับที่จะรันจริง · อยู่ในไฟล์ของตัวเอง ชุดค่าที่นำเข้าจากคนอื่นแตะไม่ถึง
//! 🔴 ไม่ผ่านเชลล์ ชื่อไฟล์ไปเป็นอาร์กิวเมนต์แยกตัวเดียวเสมอ อักขระพิเศษในชื่อจึงไม่กลายเป็นคำสั่ง · .bat กับ .cmd ผ่าน cmd.exe จึงไม่รับ · โปรแกรมที่อ่านทุกช่องเป็นคำสั่งเองอยู่ shells.rs
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use super::shells;
use crate::app::tools::CREATE_NO_WINDOW;
use crate::vencode::exe::stamp;

/// โปรแกรมของผู้ใช้ที่ไม่จบเอง คิวจะค้างอยู่ที่เรื่องนี้ทั้งคืน
const LIMIT: Duration = Duration::from_secs(3600);
const LOOK: Duration = Duration::from_millis(150);
const MOST_SAID: usize = 300;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum When {
    /// ทุกเรื่องที่แปลงเสร็จ
    #[default]
    Each,
    /// ครั้งเดียวตอนหมดคิว
    All,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AfterCommand {
    pub on: bool,
    /// ที่อยู่เต็มของไฟล์ .exe
    pub tool: String,
    /// ช่องละหนึ่งอาร์กิวเมนต์
    pub args: Vec<String>,
    pub when: When,
    /// ขนาดกับเวลาแก้ของโปรแกรมตอนที่ผู้ใช้ยืนยัน · ไฟล์จากรุ่นก่อนไม่มี
    pub stamp: Option<(u64, u64)>,
}

/// ค่าที่เติมในอาร์กิวเมนต์ได้
#[derive(Clone, Debug, Default)]
pub struct Done {
    pub file: String,
    pub source: String,
    pub folder: String,
    pub title: String,
    pub done: u32,
    pub failed: u32,
}

/// ช่องที่ใช้ได้ของแต่ละแบบ
pub fn slots(when: When) -> &'static [&'static str] {
    match when {
        When::Each => &["file", "source", "folder", "title"],
        When::All => &["done", "failed"],
    }
}

impl Done {
    fn of(&self, slot: &str) -> String {
        match slot {
            "file" => self.file.clone(),
            "source" => self.source.clone(),
            "folder" => self.folder.clone(),
            "title" => self.title.clone(),
            "done" => self.done.to_string(),
            _ => self.failed.to_string(),
        }
    }
}

impl AfterCommand {
    /// ใช้ไม่ได้เพราะอะไร
    pub fn problem(&self) -> Option<String> {
        let tool = Path::new(self.tool.trim());
        if self.tool.trim().is_empty() {
            return Some("ยังไม่ได้เลือกโปรแกรม".into());
        }
        let ext = tool.extension().unwrap_or_default().to_string_lossy();
        if ["bat", "cmd"].iter().any(|e| ext.eq_ignore_ascii_case(e)) {
            return Some(
                "ไฟล์ .bat กับ .cmd อ่านอักขระพิเศษในชื่อหนังเป็นคำสั่งได้ จึงใช้ไม่ได้ ใช้ไฟล์ .exe แทน".into(),
            );
        }
        if !ext.eq_ignore_ascii_case("exe") {
            return Some("ต้องเป็นไฟล์ .exe".into());
        }
        if !tool.is_absolute() || !tool.is_file() {
            return Some(format!("ไม่เจอโปรแกรม {}", tool.display()));
        }
        let known = slots(self.when);
        let unknown = self.args.iter().find_map(|arg| {
            let slot = unknown_slot(arg, known)?;
            Some(format!("ใช้ช่อง {{{slot}}} กับแบบนี้ไม่ได้"))
        });
        // จำนวนเรื่องเป็นตัวเลขล้วน เติมให้โปรแกรมไหนก็ได้
        let named = |arg: &str| {
            let mut names = slots(When::Each).iter();
            self.when == When::Each && names.any(|s| arg.contains(&format!("{{{s}}}")))
        };
        unknown.or_else(|| shells::problem(tool, &self.args, named))
    }

    /// คำสั่งเต็มที่ผู้ใช้อ่านก่อนยืนยัน
    pub fn shown(&self) -> String {
        let parts = std::iter::once(self.tool.trim()).chain(self.args.iter().map(String::as_str));
        parts.map(quoted).collect::<Vec<_>>().join(" ")
    }

    /// ค่าที่จะบันทึก พร้อมจำว่าโปรแกรมที่ยืนยันคือไฟล์ตัวไหน · ไม่เปลี่ยนอะไรใช้ตัวที่ยืนยันไว้เดิม
    pub fn confirmed(mut self, seen: Option<&str>, old: &Self) -> Result<Self, String> {
        self.stamp = old.stamp;
        self.allowed(seen, old)?;
        if seen.is_some() || !old.on || *old != self {
            self.stamp = stamp(Path::new(self.tool.trim()));
        }
        Ok(self)
    }

    /// บันทึกได้ไหม · เปิดสวิตช์ต้องมีข้อความที่ผู้ใช้เพิ่งยืนยัน และต้องตรงกันทุกตัวอักษร
    pub fn allowed(&self, seen: Option<&str>, old: &Self) -> Result<(), String> {
        if !self.on {
            return Ok(());
        }
        if let Some(why) = self.problem() {
            return Err(why);
        }
        let same = old.on
            && Self {
                on: true,
                ..old.clone()
            } == *self;
        if same || seen == Some(self.shown().as_str()) {
            return Ok(());
        }
        Err("ยังไม่ได้ยืนยันคำสั่งนี้".into())
    }

    fn filled(&self, done: &Done) -> Vec<String> {
        let known = slots(self.when);
        let fill = |arg: &String| {
            // เติมรอบเดียวจากซ้ายไปขวา ชื่อหนังที่มีคำว่า {file} อยู่ข้างในไม่ถูกเติมซ้ำ
            let mut out = String::new();
            let mut rest = arg.as_str();
            while let Some(at) = rest.find('{') {
                out.push_str(&rest[..at]);
                rest = &rest[at..];
                let hit = known.iter().find(|s| {
                    rest[1..]
                        .strip_prefix(**s)
                        .is_some_and(|r| r.starts_with('}'))
                });
                match hit {
                    Some(slot) => {
                        out.push_str(&done.of(slot));
                        rest = &rest[slot.len() + 2..];
                    }
                    None => {
                        out.push('{');
                        rest = &rest[1..];
                    }
                }
            }
            out + rest
        };
        self.args.iter().map(fill).collect()
    }

    /// รันจนจบ · ผิดพลาดคืนข้อความ ไฟล์ที่แปลงแล้วไม่ถูกแตะ
    pub fn run(&self, done: &Done, stop: &dyn Fn() -> bool) -> Result<(), String> {
        if let Some(why) = self.problem() {
            return Err(why);
        }
        // ไฟล์ถูกเปลี่ยนหลังยืนยัน ไม่ใช่โปรแกรมที่ผู้ใช้ตกลงให้รัน (AUDIT encode ข้อ 88)
        if self.stamp.is_some() && stamp(Path::new(self.tool.trim())) != self.stamp {
            return Err("ไฟล์โปรแกรมเปลี่ยนไปจากตอนที่ยืนยัน จึงไม่รัน ปิดแล้วเปิดคำสั่งนี้ใหม่เพื่อยืนยันอีกครั้ง".into());
        }
        let mut child = Command::new(self.tool.trim())
            .args(self.filled(done))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("เปิดโปรแกรมไม่ได้ {e}"))?;
        let said = listen(&mut child);
        let end = wait(&mut child, stop);
        // โปรแกรมที่เปิดโปรแกรมลูกทิ้งไว้ ช่องข้อความยังไม่ปิด รอไม่ได้
        let said = said
            .recv_timeout(Duration::from_secs(2))
            .unwrap_or_default();
        match end? {
            Some(0) => Ok(()),
            code => {
                let code = code.map_or_else(|| "ไม่มีรหัส".into(), |c| format!("รหัส {c}"));
                Err(format!("จบด้วย{code} {said}").trim_end().to_string())
            }
        }
    }
}

/// อ่านข้อความผิดพลาดทิ้งไปเรื่อย ๆ จำเฉพาะช่วงท้าย ไม่อ่านแล้วโปรแกรมที่พิมพ์เยอะจะค้าง
fn listen(child: &mut Child) -> std::sync::mpsc::Receiver<String> {
    let (tx, rx) = std::sync::mpsc::channel();
    if let Some(mut pipe) = child.stderr.take() {
        std::thread::spawn(move || {
            let (mut kept, mut buf) = (vec![], [0u8; 4096]);
            while let Ok(n @ 1..) = pipe.read(&mut buf) {
                kept.extend_from_slice(buf.get(..n).unwrap_or_default());
                let extra = kept.len().saturating_sub(4096);
                kept.drain(..extra);
            }
            let text = String::from_utf8_lossy(&kept);
            let last = text.lines().rev().map(str::trim).find(|l| !l.is_empty());
            let _ = tx.send(last.unwrap_or_default().chars().take(MOST_SAID).collect());
        });
    }
    rx
}

/// รหัสจบ · ผู้ใช้กดหยุดหรือนานเกินไป ปิดโปรแกรมนั้น
fn wait(child: &mut Child, stop: &dyn Fn() -> bool) -> Result<Option<i32>, String> {
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(end)) => return Ok(end.code()),
            Ok(None) if stop() || start.elapsed() > LIMIT => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(if start.elapsed() > LIMIT {
                    "ไม่จบภายในหนึ่งชั่วโมง ปิดให้แล้ว".into()
                } else {
                    "หยุดตามที่สั่ง".into()
                });
            }
            Ok(None) => std::thread::sleep(LOOK),
            Err(e) => return Err(e.to_string()),
        }
    }
}

fn unknown_slot<'a>(arg: &'a str, known: &[&str]) -> Option<&'a str> {
    let every = ["file", "source", "folder", "title", "done", "failed"];
    arg.split('{').skip(1).find_map(|part| {
        let (slot, _) = part.split_once('}')?;
        // {อื่น ๆ} เป็นตัวหนังสือของโปรแกรมนั้นเอง เตือนเฉพาะช่องที่เรารู้จักแต่แบบนี้ไม่มีให้
        (every.contains(&slot) && !known.contains(&slot)).then_some(slot)
    })
}

fn quoted(part: &str) -> String {
    if part.is_empty() || part.contains([' ', '\t', '"']) {
        format!("\"{}\"", part.replace('"', "\\\""))
    } else {
        part.to_string()
    }
}

#[cfg(test)]
#[path = "command_tests.rs"]
mod tests;
