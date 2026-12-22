//! บทของหนัง ดูและแก้ในหน้าเสียงและซับ (BUGS ข้อ 99 พี่กันถาม 13 พ.ย. 2569 "เราจะ edit ยังไง เปิดดูยังไง")
//! อ่านบทจากไฟล์ด้วย ffprobe · บทที่แก้เขียนเป็นไฟล์บทแบบง่าย (OGM) ให้ mkvmerge หรือไฟล์ข้อมูลของ ffmpeg (FFMETADATA) ให้ MP4
//! ไม่แตะไฟล์หนังเดิม บทที่แก้ลงเฉพาะไฟล์ใหม่ตอนรวม

use std::ffi::OsStr;
use std::fmt::Write as _;
use std::path::Path;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::app::tools::run_tool_timeout;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Chapter {
    /// เวลาเริ่มเป็นวินาที
    pub start: f64,
    pub title: String,
}

/// แปลงผล ffprobe -show_chapters เป็นรายการบท เรียงตามเวลา
pub fn parse_ffprobe(v: &Value) -> Vec<Chapter> {
    let mut out: Vec<Chapter> = v["chapters"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|c| {
                    let start = c["start_time"]
                        .as_str()
                        .and_then(|s| s.parse::<f64>().ok())
                        .or_else(|| c["start_time"].as_f64())?;
                    let title = c["tags"]["title"].as_str().unwrap_or("").to_string();
                    Some(Chapter {
                        start: start.max(0.0),
                        title,
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    out.sort_by(|a, b| {
        a.start
            .partial_cmp(&b.start)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    out
}

pub fn read(tools: &Path, file: &Path) -> Result<Vec<Chapter>, String> {
    let out = run_tool_timeout(
        tools,
        "ffprobe",
        [
            OsStr::new("-v"),
            OsStr::new("error"),
            OsStr::new("-print_format"),
            OsStr::new("json"),
            OsStr::new("-show_chapters"),
            file.as_os_str(),
        ],
        Duration::from_secs(60),
    )?;
    if !out.status.success() {
        return Err(format!(
            "อ่านบทของหนังไม่ได้ {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    let v: Value =
        serde_json::from_slice(&out.stdout).map_err(|e| format!("อ่านบทของหนังไม่ได้ {e}"))?;
    Ok(parse_ffprobe(&v))
}

/// เวลาแบบ ชั่วโมง:นาที:วินาที.มิลลิวินาที
pub fn hms(sec: f64) -> String {
    let ms = (sec.max(0.0) * 1000.0).round() as u64;
    format!(
        "{:02}:{:02}:{:02}.{:03}",
        ms / 3_600_000,
        ms / 60_000 % 60,
        ms / 1000 % 60,
        ms % 1000
    )
}

/// ไฟล์บทแบบง่ายที่ mkvmerge อ่านได้ (--chapters) · ชื่อบทขึ้นบรรทัดใหม่ไม่ได้ จึงแทนด้วยเว้นวรรค
pub fn ogm_text(chs: &[Chapter]) -> String {
    let mut s = String::new();
    for (i, c) in sorted(chs).iter().enumerate() {
        let n = i + 1;
        let _ = writeln!(
            s,
            "CHAPTER{n:02}={}\nCHAPTER{n:02}NAME={}",
            hms(c.start),
            one_line(&c.title)
        );
    }
    s
}

/// ไฟล์ข้อมูลของ ffmpeg มีบทพร้อมเวลาจบ (บทสุดท้ายจบที่ความยาวหนัง) · อักขระ = ; # \ ในชื่อต้องใส่ \ นำหน้า
pub fn ffmetadata_text(chs: &[Chapter], duration: Option<f64>) -> String {
    let list = sorted(chs);
    let mut s = String::from(";FFMETADATA1\n");
    for (i, c) in list.iter().enumerate() {
        let start = (c.start * 1000.0).round() as u64;
        let end = list
            .get(i + 1)
            .map(|n| (n.start * 1000.0).round() as u64)
            .or_else(|| duration.map(|d| (d * 1000.0).round() as u64))
            .unwrap_or(start + 1000)
            .max(start + 1);
        let title: String = one_line(&c.title)
            .chars()
            .flat_map(|ch| {
                if matches!(ch, '=' | ';' | '#' | '\\') {
                    vec!['\\', ch]
                } else {
                    vec![ch]
                }
            })
            .collect();
        let _ = writeln!(
            s,
            "[CHAPTER]\nTIMEBASE=1/1000\nSTART={start}\nEND={end}\ntitle={title}"
        );
    }
    s
}

/// ไฟล์บทแบบ Matroska XML รูปเดียวกับที่ mkvextract chapters เขียน ให้ MKVToolNix และโปรแกรมอื่นอ่านได้
/// ใช้แยกบทของไฟล์ที่ไม่ใช่ MKV (MP4) · เดิมทางนี้ดึงซับแทร็กแรกมาตั้งชื่อเป็น .chapters.xml (AUDIT 12 พ.ย. 2569 ข้อ 17)
pub fn xml_text(chs: &[Chapter], duration: Option<f64>) -> String {
    let list = sorted(chs);
    let esc = |s: &str| {
        s.replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;")
            .replace('"', "&quot;")
    };
    let t = |sec: f64| {
        let ns = (sec.max(0.0) * 1e9).round() as u64;
        format!(
            "{:02}:{:02}:{:02}.{:09}",
            ns / 3_600_000_000_000,
            ns / 60_000_000_000 % 60,
            ns / 1_000_000_000 % 60,
            ns % 1_000_000_000
        )
    };
    let mut s = String::from(
        "<?xml version=\"1.0\"?>\n<!-- <!DOCTYPE Chapters SYSTEM \"matroskachapters.dtd\"> -->\n<Chapters>\n  <EditionEntry>\n",
    );
    for (i, c) in list.iter().enumerate() {
        s.push_str("    <ChapterAtom>\n");
        let _ = writeln!(
            s,
            "      <ChapterTimeStart>{}</ChapterTimeStart>",
            t(c.start)
        );
        if let Some(end) = list
            .get(i + 1)
            .map(|n| n.start)
            .or(duration)
            .filter(|e| *e > c.start)
        {
            let _ = writeln!(s, "      <ChapterTimeEnd>{}</ChapterTimeEnd>", t(end));
        }
        let _ = writeln!(
            s,
            "      <ChapterDisplay>\n        <ChapterString>{}</ChapterString>\n        <ChapterLanguage>und</ChapterLanguage>\n      </ChapterDisplay>",
            esc(&one_line(&c.title))
        );
        s.push_str("    </ChapterAtom>\n");
    }
    s.push_str("  </EditionEntry>\n</Chapters>\n");
    s
}

fn sorted(chs: &[Chapter]) -> Vec<Chapter> {
    let mut v = chs.to_vec();
    v.sort_by(|a, b| {
        a.start
            .partial_cmp(&b.start)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    v
}

fn one_line(s: &str) -> String {
    s.replace(['\r', '\n'], " ").trim().to_string()
}

#[tauri::command]
pub async fn chapters_read(app: tauri::AppHandle, path: String) -> Result<Vec<Chapter>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let tools = crate::app::tools::tools_dir(&app)?;
        read(&tools, Path::new(&path))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "chapters_tests.rs"]
mod tests;
