//! ดูบันทึกการใช้งานในโปรแกรม กับรับบันทึกจากหน้าจอ (BUGS ข้อ 241.7 พี่กันสั่ง "แบ่งตามวันได้ เเละดูในโปรแกรมได้")
//! actlog_days รายการไฟล์บันทึกใหม่สุดก่อน · actlog_read แยกบรรทัดเป็นช่อง เวลา ชนิด งาน รายละเอียด · actlog_open_file เปิดไฟล์ของวันนั้น
//! actlog_ui หน้าจอส่งการกด การเปลี่ยนหน้า และข้อผิดพลาดมาเป็นชุด จดด้วยชนิดของมันเอง
//! อ่านได้เฉพาะไฟล์ชื่อแบบบันทึก (is_log_name) ในโฟลเดอร์บันทึก หน้าจอส่งที่อยู่อื่นมาอ่านไม่ได้

use std::fs;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use super::actlog::{KINDS, dir, is_log_name, note_kind};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DayLog {
    pub name: String,
    pub lines: usize,
    pub bytes: u64,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct LogRow {
    pub time: String,
    pub kind: String,
    pub what: String,
    pub detail: String,
}

/// แยกหนึ่งบรรทัด · บรรทัดใหม่ เวลา ชนิด งาน รายละเอียด คั่นด้วยเว้นวรรคสองช่อง · บรรทัดเก่าไม่มีชนิด นับเป็น งาน
pub fn parse_line(l: &str) -> Option<LogRow> {
    let mut p = l.splitn(2, "  ");
    let time = p.next()?.trim().to_string();
    if time.len() < 19 {
        return None;
    }
    let rest = p.next().unwrap_or("");
    let mut q = rest.splitn(3, "  ");
    let first = q.next().unwrap_or("").to_string();
    let (kind, what, detail) = if KINDS.contains(&first.as_str()) {
        (
            first,
            q.next().unwrap_or("").to_string(),
            q.next().unwrap_or("").to_string(),
        )
    } else {
        let tail: Vec<&str> = q.collect();
        ("งาน".to_string(), first, tail.join("  "))
    };
    Some(LogRow {
        time,
        kind,
        what,
        detail,
    })
}

/// กุญแจเรียงตามวันที่ · ไฟล์รายเดือนของเดิม ปปปป-ดด.log นับเป็นวันที่ 00 ของเดือน อยู่หลังไฟล์รายวันของเดือนนั้น
/// เดิมเรียงตามชื่อ 2026-12.log ขึ้นก่อน 2026-12-07.log เพราะจุดมาหลังขีด ดรอปดาวน์เลือกไฟล์เดือนแทนวันนี้ (เจอตอนลองในโปรแกรม)
pub fn day_key(name: &str) -> String {
    let base = name.trim_end_matches(".log");
    if base.len() == 7 {
        format!("{base}-00")
    } else {
        base.to_string()
    }
}

fn path_of(name: &str) -> Result<std::path::PathBuf, String> {
    if !is_log_name(name) {
        return Err("ชื่อไฟล์บันทึกไม่ถูกต้อง".into());
    }
    let p = dir().ok_or("ยังไม่ได้ตั้งโฟลเดอร์บันทึก")?.join(name);
    if !p.is_file() {
        return Err("หาไฟล์บันทึกของวันนั้นไม่เจอ".into());
    }
    Ok(p)
}

/// ไฟล์บันทึกทุกไฟล์ ใหม่สุดก่อน พร้อมจำนวนบรรทัด
#[tauri::command]
pub fn actlog_days() -> Result<Vec<DayLog>, String> {
    let d = dir().ok_or("ยังไม่ได้ตั้งโฟลเดอร์บันทึก")?;
    let mut out: Vec<DayLog> = fs::read_dir(&d)
        .map_err(|e| e.to_string())?
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            if !is_log_name(&name) {
                return None;
            }
            let bytes = e.metadata().map(|m| m.len()).unwrap_or(0);
            let lines = fs::read_to_string(e.path())
                .map(|s| s.lines().count())
                .unwrap_or(0);
            Some(DayLog { name, lines, bytes })
        })
        .collect();
    out.sort_by_key(|d| std::cmp::Reverse(day_key(&d.name)));
    Ok(out)
}

/// บรรทัดของวันนั้นแยกเป็นช่อง ใหม่สุดก่อน · เกิน 20,000 บรรทัดเอาเฉพาะท้ายไฟล์
/// skip จำนวนบรรทัดที่หน้าจอมีแล้ว คืนเฉพาะบรรทัดที่เพิ่มหลังจากนั้น ไฟล์ของวันนี้ยาวขึ้นทุกครั้งที่กด (BUGS ข้อ 693.2)
#[tauri::command]
pub fn actlog_read(name: String, skip: Option<usize>) -> Result<Vec<LogRow>, String> {
    let text = fs::read_to_string(path_of(&name)?).map_err(|e| format!("อ่านไฟล์บันทึกไม่ได้: {e}"))?;
    Ok(rows_after(&text, skip.unwrap_or(0)))
}

/// แถวหลังจาก skip แถวแรก ใหม่สุดก่อน ไม่เกิน 20,000 แถว
pub(crate) fn rows_after(text: &str, skip: usize) -> Vec<LogRow> {
    let mut rows: Vec<LogRow> = text.lines().filter_map(parse_line).skip(skip).collect();
    if rows.len() > 20_000 {
        rows.drain(..rows.len() - 20_000);
    }
    rows.reverse();
    rows
}

/// เปิดไฟล์บันทึกของวันนั้นด้วยโปรแกรมที่ Windows ผูกกับ .log
#[tauri::command]
pub fn actlog_open_file(app: AppHandle, name: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let p = path_of(&name)?;
    app.opener()
        .open_path(p.to_string_lossy(), None::<&str>)
        .map_err(|e| format!("เปิดไฟล์บันทึกไม่ได้: {e}"))
}

#[derive(Deserialize)]
pub struct UiRow {
    pub kind: String,
    pub what: String,
    pub detail: String,
}

/// บันทึกจากหน้าจอเป็นชุด · รับเฉพาะชนิด กด หน้า ผิดพลาด ไม่เกิน 200 แถวต่อครั้ง
#[tauri::command]
pub fn actlog_ui(rows: Vec<UiRow>) {
    for r in rows
        .iter()
        .take(200)
        .filter(|r| matches!(r.kind.as_str(), "กด" | "หน้า" | "ผิดพลาด"))
    {
        let what: String = r.what.chars().take(120).collect();
        note_kind(&r.kind, &what, &r.detail);
    }
}

#[cfg(test)]
#[path = "actlog_view_tests.rs"]
mod tests;
