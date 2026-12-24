//! สั่งจากบรรทัดคำสั่ง medikammer --encode <ไฟล์...> --preset <ชุด> --out <โฟลเดอร์> --start (แผน encode ชั้น 5.4 · BUGS ข้อ 1171)
//! โปรแกรมเปิดอยู่แล้ว ตัวกันเปิดซ้อนส่งคำสั่งต่อมาให้ (lib.rs) · ไม่ใส่ --start คือใส่คิวรอไว้เฉย ๆ
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Ask {
    pub files: Vec<PathBuf>,
    /// ชื่อหรือรหัสของชุด ว่างคือชุดที่แนะนำ
    pub preset: String,
    pub out: Option<PathBuf>,
    pub start: bool,
}

/// ไม่มี --encode คือเปิดโปรแกรมตามปกติ · args[0] คือที่อยู่ของโปรแกรม
pub fn read(args: &[String], cwd: &Path) -> Option<Result<Ask, String>> {
    let args = args.get(1..)?;
    args.iter()
        .any(|a| a == "--encode")
        .then(|| read_all(args, cwd))
}

fn read_all(args: &[String], cwd: &Path) -> Result<Ask, String> {
    let mut ask = Ask::default();
    let mut args = args.iter().peekable();
    while let Some(arg) = args.next() {
        let mut value = |what: &str| {
            args.next_if(|v| !v.starts_with("--"))
                .cloned()
                .ok_or_else(|| format!("หลัง {arg} ต้องมี{what}"))
        };
        match arg.as_str() {
            "--encode" => {
                ask.files.push(cwd.join(value("ไฟล์หนังหรือโฟลเดอร์")?));
                while let Some(file) = args.next_if(|v| !v.starts_with("--")) {
                    ask.files.push(cwd.join(file));
                }
            }
            "--preset" => ask.preset = value("ชื่อชุด")?,
            "--out" => ask.out = Some(cwd.join(value("โฟลเดอร์เก็บไฟล์")?)),
            "--start" => ask.start = true,
            other => return Err(format!("ไม่รู้จักคำสั่ง {other}")),
        }
    }
    let gone = ask.files.iter().find(|f| !f.exists());
    match gone {
        Some(f) => Err(format!("ไม่เจอ {}", f.display())),
        None => Ok(ask),
    }
}

#[cfg(test)]
#[path = "line_tests.rs"]
mod tests;
