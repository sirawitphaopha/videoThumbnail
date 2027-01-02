//! โหลดไฟล์ของตัวอ่าน OCR จากเว็บด้วย curl ของ Windows ชุดภาษาของ Tesseract กับโมเดลของ PaddleOCR ใช้ตัวเดียวกัน
//! แยกจาก paddle_dl.rs กับ tesseract_download.rs ซึ่งเขียนซ้ำกัน (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 73)
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use crate::app::tools::tool_command;

/// โหลด url ลง part · what ชื่อของที่โหลด ใช้ในข้อความ · got บอกว่าได้กี่ไบต์แล้ว · ล้มหรือกดหยุดลบ part ให้
pub(super) fn fetch(
    (url, part): (&str, &Path),
    what: &str,
    got: &dyn Fn(u64),
    stop: &dyn Fn() -> bool,
) -> Result<(), String> {
    let done = run(url, part, what, got, stop);
    if done.is_err() {
        let _ = std::fs::remove_file(part);
    }
    done
}

fn run(
    url: &str,
    part: &Path,
    what: &str,
    got: &dyn Fn(u64),
    stop: &dyn Fn() -> bool,
) -> Result<(), String> {
    let sys = PathBuf::from(std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into()))
        .join("System32");
    let args = [
        OsString::from("-sSLf"),
        "--max-time".into(),
        "900".into(),
        "-o".into(),
        part.into(),
        url.into(),
    ];
    let mut child = tool_command(&sys, "curl", args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เรียก curl ไม่ได้ {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let status = loop {
        if stop() {
            let _ = child.kill();
            let _ = child.wait();
            return Err("หยุดโหลดแล้ว".into());
        }
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            break status;
        }
        got(std::fs::metadata(part).map_or(0, |m| m.len()));
        std::thread::sleep(Duration::from_millis(250));
    };
    if status.success() && part.is_file() {
        return Ok(());
    }
    let mut said = String::new();
    if let Some(mut log) = child.stderr.take() {
        let _ = std::io::Read::read_to_string(&mut log, &mut said);
    }
    Err(failed(status.code(), what, said.trim()))
}

/// เหตุที่โหลดไม่ได้จากรหัสของ curl
fn failed(code: Option<i32>, what: &str, said: &str) -> String {
    match code {
        Some(6 | 7 | 28) => "ต่อเน็ตไม่ได้ หรือเว็บไม่ตอบ ลองใหม่อีกครั้ง".into(),
        Some(22) => format!("เว็บไม่มี{what} ({said})"),
        Some(23) => format!("เขียนไฟล์{what}ไม่ได้ ไดรฟ์อาจเต็ม"),
        _ => format!("โหลด{what}ไม่สำเร็จ ({said})"),
    }
}

#[cfg(test)]
#[path = "fetch_file_tests.rs"]
mod tests;
