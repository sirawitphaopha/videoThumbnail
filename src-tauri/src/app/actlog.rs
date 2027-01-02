//! บันทึกการใช้งาน · จดงานที่เขียน ย้าย หรือลบไฟล์ ค่าตั้งที่เปลี่ยน และไฟล์ทุกไฟล์ที่ลงถังขยะ ลงไฟล์ข้อความรายวันในเครื่องนี้
//! ตั้งแต่ 7 ธ.ค. 2569 จดครบทุกอย่าง คำสั่งทุกตัว การกด การเปลี่ยนหน้า ข้อผิดพลาด ไว้ดูบั๊กย้อนหลัง (BUGS ข้อ 241.7 พี่กันสั่ง "เอาให้ครบ คือมันสามารถเอาไว้ดู bug ได้")
//! บรรทัดใหม่มีชนิดเป็นช่องที่สอง (KINDS) · ไฟล์รายเดือนของเดิม ปปปป-ดด.log ยังอ่านได้ บรรทัดเก่าไม่มีชนิดนับเป็น งาน
//! ไว้ย้อนดูว่ากดอะไรไปก่อนเจอปัญหา (พี่กันเสนอ 12 พ.ย. 2569 "ทำ log ของโปรแกรม ว่าเราทำอะไรในโปรแกรมมั่ง เอาไว้ตรวจทาน")
//! ไม่ส่งออกเน็ต · เก็บ 12 เดือนล่าสุด (แคลร์ตั้ง) · มีชื่อไฟล์หนังของผู้ใช้ จึงอยู่ในโฟลเดอร์ของโปรแกรมเท่านั้น
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Instant;

use serde::Serialize;
use serde_json::Value;
use tauri::AppHandle;

use super::actlog_words::{NOISY, WATCH};

/// โฟลเดอร์บันทึก · ตั้งตอนเปิดโปรแกรม ยังไม่ตั้ง (เช่นใน cargo test) ไม่จดอะไร · ถือล็อกตลอดตอนเขียน บรรทัดไม่ปนกัน
static DIR: Mutex<Option<PathBuf>> = Mutex::new(None);

/// เก็บไฟล์บันทึกย้อนหลังกี่เดือน (แคลร์ตั้ง)
const KEEP_MONTHS: u16 = 12;

/// ชนิดของบรรทัด ช่องที่สองของบรรทัดใหม่ · งาน คำสั่งที่เขียนหรือลบไฟล์ (WATCH) · คำสั่ง คำสั่งอื่นจากหน้าจอ · กด ปุ่มที่กด · หน้า เปลี่ยนหน้า
/// ผิดพลาด คำสั่งที่พังกับข้อผิดพลาดของหน้าจอ · ระบบ เหตุการณ์ที่โค้ดจดเอง (เปิดโปรแกรม เก็บกวาด ล็อกเป็นพิษ)
pub const KINDS: [&str; 6] = ["งาน", "คำสั่ง", "กด", "หน้า", "ผิดพลาด", "ระบบ"];

/// คำสั่งล่าสุดที่จด กับเวลา · กันคำสั่งตัวเดิมที่เรียกรัว ๆ จดซ้ำ
static LAST: Mutex<Option<(String, Instant)>> = Mutex::new(None);

/// วันเวลาตามนาฬิกาเครื่อง
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Stamp {
    pub y: u16,
    pub mo: u16,
    pub d: u16,
    pub h: u16,
    pub mi: u16,
    pub s: u16,
}

impl Stamp {
    fn text(&self) -> String {
        format!(
            "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
            self.y, self.mo, self.d, self.h, self.mi, self.s
        )
    }
    /// วันที่ ปปปป-ดด-วว
    pub fn ymd(&self) -> String {
        format!("{:04}-{:02}-{:02}", self.y, self.mo, self.d)
    }
    /// ไฟล์รายวัน ปปปป-ดด-วว.log (เดิมรายเดือน ปปปป-ดด.log BUGS ข้อ 241.7)
    pub fn file(&self) -> String {
        format!("{:04}-{:02}-{:02}.log", self.y, self.mo, self.d)
    }
}

pub(crate) fn now_local() -> Stamp {
    use windows_sys::Win32::System::SystemInformation::GetLocalTime;
    let mut t = unsafe { std::mem::zeroed() };
    unsafe { GetLocalTime(&mut t) };
    Stamp {
        y: t.wYear,
        mo: t.wMonth,
        d: t.wDay,
        h: t.wHour,
        mi: t.wMinute,
        s: t.wSecond,
    }
}

/// ตั้งโฟลเดอร์บันทึกตอนเปิดโปรแกรม แล้วลบไฟล์ที่เก่ากว่า 12 เดือน
pub fn init(dir: PathBuf) {
    let _ = fs::create_dir_all(&dir);
    prune(&dir, now_local(), KEEP_MONTHS);
    *DIR.lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner) = Some(dir);
}

/// จดหนึ่งบรรทัดชนิด ระบบ · เขียนไม่ได้ก็ปล่อยผ่าน งานหลักต้องไม่ล้มเพราะบันทึก
pub fn note(what: &str, detail: &str) {
    note_kind("ระบบ", what, detail);
}

/// จดหนึ่งบรรทัดพร้อมชนิด (KINDS) · ชนิดที่ไม่อยู่ในรายการนับเป็น ระบบ
pub fn note_kind(kind: &str, what: &str, detail: &str) {
    let kind = if KINDS.contains(&kind) {
        kind
    } else {
        "ระบบ"
    };
    let dir = DIR
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    if let Some(d) = dir.as_ref() {
        let _ = append(d, now_local(), &format!("{kind}  {what}"), detail);
    }
}

/// ทางเข้ากลางของคำสั่งจากหน้าจอ (lib.rs invoke_handler) · คำสั่งใน WATCH จดเป็น งาน พร้อมค่าที่ส่งมาเต็ม
/// คำสั่งอื่นจดเป็น คำสั่ง ค่าที่ส่งมาตัดเหลือ 300 ตัว (BUGS ข้อ 241.7) · คำสั่งใน NOISY กับตัวเดิมที่ซ้ำภายใน 2 วินาทีไม่จด
pub fn invoke(cmd: &str, body: &tauri::ipc::InvokeBody) {
    let detail = || match body {
        tauri::ipc::InvokeBody::Json(v) => json_detail(v),
        tauri::ipc::InvokeBody::Raw(b) => format!("ข้อมูล {} ไบต์", b.len()),
    };
    if let Some((_, what)) = WATCH.iter().find(|(c, _)| *c == cmd) {
        note_kind("งาน", what, &detail());
        return;
    }
    if NOISY.iter().any(|n| cmd.contains(n)) || cmd.starts_with("plugin:") {
        return;
    }
    {
        let mut last = LAST
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        if last
            .as_ref()
            .is_some_and(|(c, t)| c == cmd && t.elapsed().as_secs_f32() < 2.0)
        {
            return;
        }
        *last = Some((cmd.to_string(), Instant::now()));
    }
    let d: String = detail().chars().take(300).collect();
    note_kind("คำสั่ง", cmd, &d);
}

/// ค่าที่ส่งมาของคำสั่ง · เอกสารซับ (doc) ยาวทั้งไฟล์ กับภาพวิดีโอจำลอง (bg ของ vid_snapshot) ตัดออกก่อนจด เหลือที่อยู่ไฟล์กับแบบบันทึก
/// เดิมเนื้อซับยาวจนบรรทัดถูกตัดก่อนถึงที่อยู่ไฟล์ บันทึกที่ล้มไม่มีที่อยู่ไฟล์เลย (ผู้ช่วยตรวจทาน R13)
fn json_detail(v: &serde_json::Value) -> String {
    let mut v = v.clone();
    if let Some(o) = v.as_object_mut() {
        o.remove("doc");
        o.remove("bg");
    }
    mask_secrets(&mut v);
    brief(&v)
}

/// ช่องที่ชื่อมี api aff proxy token password จดแค่ว่าเปลี่ยน ค่าเป็น ••• · ค่าว่างคงว่าง
/// (AUDIT 2026-12-12 ข้อ 43 · เดิมจดกุญแจ DMM API กับ proxy ที่อาจมีรหัสผ่านเต็ม ๆ ลงไฟล์ข้อความธรรมดา)
pub fn mask_secrets(v: &mut serde_json::Value) {
    match v {
        serde_json::Value::Object(o) => {
            for (k, x) in o.iter_mut() {
                let lk = k.to_lowercase();
                if ["api", "aff", "proxy", "token", "password"]
                    .iter()
                    .any(|w| lk.contains(w))
                    && !matches!(x, serde_json::Value::Null)
                    && x.as_str() != Some("")
                {
                    *x = serde_json::Value::String("•••".into());
                } else {
                    mask_secrets(x);
                }
            }
        }
        serde_json::Value::Array(a) => a.iter_mut().for_each(mask_secrets),
        _ => {}
    }
}

fn append(dir: &Path, t: Stamp, what: &str, detail: &str) -> std::io::Result<()> {
    let mut f = OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join(t.file()))?;
    writeln!(f, "{}", line(t, what, detail))
}

/// หนึ่งบรรทัด วันเวลา ชื่องาน รายละเอียด คั่นด้วยเว้นวรรคสองช่อง · รายละเอียดยาวเกิน 1,500 ตัวอักษรตัดท้าย
pub fn line(t: Stamp, what: &str, detail: &str) -> String {
    let flat: String = detail
        .split(['\r', '\n'])
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    let cut: String = flat.chars().take(1500).collect();
    let more = if cut.chars().count() < flat.chars().count() {
        "…"
    } else {
        ""
    };
    if cut.is_empty() {
        format!("{}  {what}", t.text())
    } else {
        format!("{}  {what}  {cut}{more}", t.text())
    }
}

/// ค่าที่ส่งมาแบบอ่านง่าย · ข้อความไม่มีเครื่องหมายคำพูด ที่อยู่ไฟล์ไม่มีแบ็กสแลชซ้อน
pub fn brief(v: &Value) -> String {
    match v {
        Value::Null => "ว่าง".into(),
        Value::String(s) => s.clone(),
        Value::Array(a) => format!("[{}]", a.iter().map(brief).collect::<Vec<_>>().join(", ")),
        Value::Object(o) => o
            .iter()
            .map(|(k, x)| match x {
                Value::Object(_) => format!("{k} {{{}}}", brief(x)),
                _ => format!("{k}: {}", brief(x)),
            })
            .collect::<Vec<_>>()
            .join(", "),
        other => other.to_string(),
    }
}

/// ลบไฟล์บันทึกที่เก่ากว่าจำนวนเดือนที่เก็บ นับจากเดือนของวันนี้ · แตะเฉพาะไฟล์ชื่อแบบ ปปปป-ดด.log กับ ปปปป-ดด-วว.log
pub(crate) fn prune(dir: &Path, today: Stamp, keep_months: u16) {
    let now = u32::from(today.y) * 12 + u32::from(today.mo) - 1;
    for p in fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
    {
        let Some(n) = p.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !is_log_name(n) {
            continue;
        }
        let (Ok(y), Ok(m)) = (n[..4].parse::<u32>(), n[5..7].parse::<u32>()) else {
            continue;
        };
        if (y * 12 + m.saturating_sub(1)) + u32::from(keep_months) <= now {
            let _ = fs::remove_file(&p);
        }
    }
}

/// ชื่อไฟล์บันทึก รายเดือน ปปปป-ดด.log (ของเดิม) หรือรายวัน ปปปป-ดด-วว.log
pub(crate) fn is_log_name(n: &str) -> bool {
    let b = n.as_bytes();
    let digits =
        |r: std::ops::Range<usize>| b.get(r).is_some_and(|x| x.iter().all(u8::is_ascii_digit));
    let month = n.ends_with(".log") && b.get(4) == Some(&b'-') && digits(0..4) && digits(5..7);
    month && (n.len() == 11 || (n.len() == 14 && b.get(7) == Some(&b'-') && digits(8..10)))
}

pub(crate) fn dir() -> Option<PathBuf> {
    DIR.lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .clone()
}

/// เนื้อไฟล์บันทึก · ไดรฟ์เต็มหรือไฟดับระหว่างจด ตัวไทยขาดกลางตัวได้ ตัวนั้นขึ้นเป็น � บรรทัดอื่นยังอ่านได้
/// เดิมไบต์เสียจุดเดียวเปิดดูทั้งวันไม่ได้ ซึ่งเป็นวันที่มีปัญหาพอดี (BUGS ข้อ 1534)
pub(crate) fn text_of(file: &Path) -> std::io::Result<String> {
    Ok(String::from_utf8_lossy(&fs::read(file)?).into_owned())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogInfo {
    pub dir: String,
    /// จำนวนรายการที่จดในวันนี้ (ชื่อช่องเดิม หน้าจอเก่าอ่านช่องนี้)
    pub month_lines: usize,
}

/// ที่อยู่โฟลเดอร์บันทึกกับจำนวนรายการวันนี้ ให้การ์ดในหน้าตั้งค่า
#[tauri::command]
pub fn actlog_info() -> Result<LogInfo, String> {
    let dir = DIR
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .clone()
        .ok_or("ยังไม่ได้ตั้งโฟลเดอร์บันทึก")?;
    let month_lines = text_of(&dir.join(now_local().file())).map_or(0, |s| s.lines().count());
    Ok(LogInfo {
        dir: dir.to_string_lossy().to_string(),
        month_lines,
    })
}

/// เปิดโฟลเดอร์บันทึกใน Explorer
#[tauri::command]
pub fn actlog_open_dir(app: AppHandle) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    let dir = DIR
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .clone()
        .ok_or("ยังไม่ได้ตั้งโฟลเดอร์บันทึก")?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| e.to_string())?;
    Ok(dir.to_string_lossy().to_string())
}

#[cfg(test)]
#[path = "actlog_tests.rs"]
mod tests;
