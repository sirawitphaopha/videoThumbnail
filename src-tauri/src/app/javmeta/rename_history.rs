//! ประวัติการตั้งชื่อไฟล์ตามรหัสหลายชุด ย้อนชุดไหนก็ได้ และไฟล์บันทึกที่เปิดอ่านได้
//! (AUDIT-2026-12-12 ข้อ 73 · BUGS ข้อ 464.4 พี่กันตอบ "ทำ")
//! เดิมจำได้ชุดเดียว (jav_rename_undo.json) เปลี่ยนชื่อชุดใหม่แล้วชุดก่อนย้อนไม่ได้อีก และไม่มีบันทึกให้ย้อนดูว่าไฟล์ไหนเคยชื่ออะไร
//! แบบ Javinizer ที่เก็บบันทึกการย้ายทุกครั้งไว้ย้อนดูได้
//! ทะเบียน AppData/jav_rename_history.json เก็บชุดที่ยังย้อนได้ ล่าสุดอยู่ท้าย ไม่เกิน KEEP ชุด
//! ไฟล์บันทึก AppData/jav_rename_log.csv จดทุกคู่ที่เปลี่ยนและที่ย้อน ไม่ลบ เปิดด้วย Excel ได้ (UTF-8 มี BOM)
//! ห้ามใช้ unsafe / unwrap / expect

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

use super::rename::Pair;
use crate::app::actlog;
use crate::app::lock::LockExt;

/// ชุดที่จำไว้มากสุด ชุดเก่าที่เกินหลุดจากทะเบียน แต่ยังอยู่ในไฟล์บันทึก
pub const KEEP: usize = 30;

static LOCK: Mutex<()> = Mutex::new(());

/// หนึ่งครั้งที่กดยืนยันเปลี่ยนชื่อ · pairs คือ (ชื่อเดิม, ชื่อใหม่) ทั้งไฟล์หนังและไฟล์ข้างเคียง เรียงตามลำดับที่เปลี่ยน
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Batch {
    pub id: String,
    pub at: String,
    pub pairs: Vec<(String, String)>,
}

/// ที่หน้าจอเห็นต่อชุด · files คือคู่ที่ยังย้อนได้ · first_from first_to คือคู่แรกของชุด (Gemini ชี้ BUGS ข้อ 535 ลบคำอธิบายช่อง movies ที่ไม่มีแล้ว)
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchInfo {
    pub id: String,
    pub at: String,
    pub files: usize,
    pub first_from: String,
    pub first_to: String,
}

fn data_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok()
}

pub(super) fn history_file(app: &AppHandle) -> Option<PathBuf> {
    data_dir(app).map(|d| d.join("jav_rename_history.json"))
}

pub(super) fn log_file(app: &AppHandle) -> Option<PathBuf> {
    data_dir(app).map(|d| d.join("jav_rename_log.csv"))
}

fn legacy_file(app: &AppHandle) -> Option<PathBuf> {
    data_dir(app).map(|d| d.join("jav_rename_undo.json"))
}

pub(crate) fn now_text() -> String {
    let t = actlog::now_local();
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
        t.y, t.mo, t.d, t.h, t.mi, t.s
    )
}

/// ชื่อชุดไม่ซ้ำกับที่มีอยู่ · เวลาเดียวกันเติม -2 -3
pub(crate) fn new_id(at: &str, hist: &[Batch]) -> String {
    let base: String = at.chars().filter(char::is_ascii_digit).collect();
    let mut id = base.clone();
    let mut n = 2;
    while hist.iter().any(|b| b.id == id) {
        id = format!("{base}-{n}");
        n += 1;
    }
    id
}

/// บันทึกชุดเดียวของรุ่นก่อน (jav_rename_undo.json) ย้ายเข้าทะเบียนเป็นชุดแรก ไม่ให้ย้อนไม่ได้หลังอัปเดตโปรแกรม
pub(crate) fn absorb_legacy(hist: &mut Vec<Batch>, legacy: Vec<(String, String)>) -> bool {
    if legacy.is_empty() || hist.iter().any(|b| b.id == "legacy") {
        return false;
    }
    hist.insert(
        0,
        Batch {
            id: "legacy".into(),
            at: "ก่อนมีประวัติหลายชุด".into(),
            pairs: legacy,
        },
    );
    true
}

/// เก็บไม่เกิน KEEP ชุด ชุดที่ย้อนหมดแล้วออกจากทะเบียน
pub(crate) fn tidy(hist: &mut Vec<Batch>) {
    hist.retain(|b| !b.pairs.is_empty());
    if hist.len() > KEEP {
        let cut = hist.len() - KEEP;
        hist.drain(..cut);
    }
}

pub(crate) fn info_of(hist: &[Batch]) -> Vec<BatchInfo> {
    // ตัดที่ทั้ง \ และ / ให้ได้ชื่อไฟล์เหมือนกันทุกระบบ
    let name = |p: &str| p.rsplit(['\\', '/']).next().unwrap_or(p).to_string();
    hist.iter()
        .rev()
        .filter(|b| !b.pairs.is_empty())
        .map(|b| {
            let (f, t) = b.pairs.first().cloned().unwrap_or_default();
            BatchInfo {
                id: b.id.clone(),
                at: b.at.clone(),
                files: b.pairs.len(),
                first_from: name(&f),
                first_to: name(&t),
            }
        })
        .collect()
}

/// ชุดที่จะย้อน · ไม่ระบุคือชุดล่าสุดที่ยังย้อนได้
pub(crate) fn pick_index(hist: &[Batch], id: Option<&str>) -> Option<usize> {
    match id {
        Some(id) => hist.iter().position(|b| b.id == id && !b.pairs.is_empty()),
        None => hist.iter().rposition(|b| !b.pairs.is_empty()),
    }
}

/// หนึ่งบรรทัดของไฟล์บันทึก ช่องที่มีจุลภาค อัญประกาศ หรือขึ้นบรรทัด ครอบด้วยอัญประกาศตามแบบ CSV
pub(crate) fn csv_line(cols: &[&str]) -> String {
    let cell = |c: &str| {
        if c.contains([',', '"', '\n', '\r']) {
            format!("\"{}\"", c.replace('"', "\"\""))
        } else {
            c.to_string()
        }
    };
    let mut s = cols.iter().map(|c| cell(c)).collect::<Vec<_>>().join(",");
    s.push_str("\r\n");
    s
}

pub(crate) const LOG_HEAD: [&str; 5] = ["เวลา", "ชุด", "การกระทำ", "ชื่อเดิม", "ชื่อใหม่"];

/// ต่อท้ายไฟล์บันทึก · เขียนไม่ได้ (เปิดค้างใน Excel) งานหลักไม่ล้ม แต่จดทุกคู่ลงบันทึกการใช้งานแทน เดิมรอบนั้นหายเงียบ (BUGS ข้อ 1534)
pub(crate) fn append_log(path: &Path, rows: &[[String; 5]]) {
    let Err(e) = write_rows(path, rows) else {
        return;
    };
    let pairs: Vec<String> = rows
        .iter()
        .map(|[_, _, done, from, to]| format!("{done} {from} → {to}"))
        .collect();
    crate::app::actlog::note(
        "จดลงตารางเปลี่ยนชื่อไม่ได้",
        &format!("{e} · {}", pairs.join(" | ")),
    );
}

/// ไฟล์ใหม่ใส่ BOM กับหัวตาราง
fn write_rows(path: &Path, rows: &[[String; 5]]) -> std::io::Result<()> {
    if rows.is_empty() {
        return Ok(());
    }
    // สร้างโฟลเดอร์แม่ให้ · ไฟล์ว่าง 0 ไบต์ก็ใส่ BOM กับหัวตาราง (เดิมดูแค่ว่ามีไฟล์ไหม · Gemini ชี้ BUGS ข้อ 535)
    if let Some(dir) = path.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let mut f = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)?;
    let fresh = f.metadata().is_ok_and(|m| m.len() == 0);
    let mut s = String::new();
    if fresh {
        s.push('\u{feff}');
        s.push_str(&csv_line(&LOG_HEAD));
    }
    for r in rows {
        s.push_str(&csv_line(&[&r[0], &r[1], &r[2], &r[3], &r[4]]));
    }
    f.write_all(s.as_bytes())
}

fn load_all(app: &AppHandle) -> Result<(PathBuf, Vec<Batch>), String> {
    let f = history_file(app).ok_or("หาไฟล์ประวัติการเปลี่ยนชื่อไม่เจอ")?;
    let mut hist: Vec<Batch> = super::jsonfile::load(&f)?.data;
    if let Some(old) = legacy_file(app).filter(|p| p.exists()) {
        // อ่านไฟล์เดิมได้ถึงจะย้ายแล้วลบ · อ่านไม่ได้ชั่วคราวเก็บไว้ลองรอบหน้า (เดิมอ่านไม่ได้ได้ลิสต์ว่างแล้วลบทิ้ง ประวัติรุ่นเก่าหาย · Gemini ชี้ BUGS ข้อ 535)
        if let Ok(legacy) = super::jsonfile::load::<Vec<(String, String)>>(&old) {
            if absorb_legacy(&mut hist, legacy.data) {
                save_all(&f, &mut hist)?;
            }
            let _ = fs::remove_file(&old);
        }
        // ย้ายเข้าทะเบียนสำเร็จแล้วค่อยลบไฟล์เดิม บันทึกไม่ได้ ไฟล์เดิมยังอยู่
    }
    Ok((f, hist))
}

fn save_all(f: &Path, hist: &mut Vec<Batch>) -> Result<(), String> {
    tidy(hist);
    super::jsonfile::update::<Vec<Batch>>(f, |h| h.clone_from(hist))
}

/// ชุดที่กำลังเปลี่ยนชื่ออยู่
pub(super) struct Open<'a> {
    app: &'a AppHandle,
    file: PathBuf,
    id: String,
}

/// เปิดชุดใหม่ตอนกดยืนยันเปลี่ยนชื่อ · ทะเบียนอ่านไม่ได้ทั้งไฟล์หลักและสำรอง คืน Err ไม่เปลี่ยนชื่อ (ย้อนไม่ได้ห้ามทำ)
pub(super) fn begin(app: &AppHandle) -> Result<Open<'_>, String> {
    let _one = LOCK.lock_or_recover();
    // อ่านทะเบียนได้ก่อนถึงจะเปลี่ยนชื่อ · ชุดยังไม่ลงทะเบียน ลงตอนไฟล์แรก (plan)
    let (file, hist) = load_all(app)?;
    let id = new_id(&now_text(), &hist);
    Ok(Open { app, file, id })
}

/// จดคู่ที่กำลังจะย้ายลงชุด
pub(crate) fn add_pairs(file: &Path, id: &str, at: &str, pairs: &[Pair]) -> Result<(), String> {
    super::jsonfile::update::<Vec<Batch>>(file, |h| {
        match h.iter_mut().find(|b| b.id == id) {
            Some(b) => b.pairs.extend_from_slice(pairs),
            None => h.push(Batch {
                id: id.to_string(),
                at: at.to_string(),
                pairs: pairs.to_vec(),
            }),
        }
        tidy(h);
    })
}

/// คู่ที่จดไว้ท้ายชุดแต่ไม่ได้ย้ายจริง เอาออก · จดไม่ได้ไม่เป็นไร ตอนย้อนข้ามคู่ที่ชื่อเดิมยังอยู่เอง
pub(crate) fn trim_pairs(file: &Path, id: &str, planned: &[Pair], real: &[Pair]) {
    if planned == real {
        return;
    }
    let _ = super::jsonfile::update::<Vec<Batch>>(file, |h| {
        if let Some(b) = h.iter_mut().find(|b| b.id == id) {
            b.pairs.retain(|p| !planned.contains(p));
            b.pairs.extend_from_slice(real);
        }
        tidy(h);
    });
}

impl super::rename::Book for Open<'_> {
    fn plan(&mut self, pairs: &[Pair]) -> Result<(), String> {
        let _one = LOCK.lock_or_recover();
        add_pairs(&self.file, &self.id, &now_text(), pairs)
    }

    fn settle(&mut self, planned: &[Pair], real: &[Pair]) {
        let _one = LOCK.lock_or_recover();
        trim_pairs(&self.file, &self.id, planned, real);
        let Some(log) = log_file(self.app) else {
            return;
        };
        let at = now_text();
        let rows: Vec<[String; 5]> = real
            .iter()
            .map(|(a, b)| {
                [
                    at.clone(),
                    self.id.clone(),
                    "เปลี่ยนชื่อ".into(),
                    a.clone(),
                    b.clone(),
                ]
            })
            .collect();
        append_log(&log, &rows);
    }
}

/// ทุกชุดที่ยังย้อนได้ ล่าสุดก่อน
#[tauri::command]
pub fn jav_rename_history(app: AppHandle) -> Result<Vec<BatchInfo>, String> {
    let _one = LOCK.lock_or_recover();
    Ok(info_of(&load_all(&app)?.1))
}

/// ชุดล่าสุดย้อนได้กี่ไฟล์ (ปุ่มย้อนครั้งล่าสุด)
#[tauri::command]
pub fn jav_rename_undo_count(app: AppHandle) -> usize {
    let _one = LOCK.lock_or_recover();
    load_all(&app)
        .ok()
        .and_then(|(_, h)| {
            pick_index(&h, None)
                .and_then(|i| h.get(i))
                .map(|b| b.pairs.len())
        })
        .unwrap_or(0)
}

/// ย้อนชุดที่เลือก (ไม่ส่งชื่อชุดคือชุดล่าสุด) ไล่จากท้ายมาหน้า · ไฟล์ที่มีชื่อเดิมอยู่แล้วไม่เขียนทับ ข้ามและบอก
/// คู่ที่ข้ามยังจดไว้ในชุดนั้น กดย้อนซ้ำได้ (AUDIT-2026-12-12 ข้อ 29) · ชุดเก่าที่ชุดหลังเปลี่ยนชื่อไฟล์เดิมอีกรอบ ไฟล์นั้นข้าม ย้อนชุดหลังก่อน
/// ทำงานเบื้องหลัง ย้อนชุดใหญ่หน้าจอไม่ค้าง (คำสั่งแบบธรรมดาของ Tauri ทำงานบนเธรดหลักของหน้าต่าง · Gemini ถาม BUGS ข้อ 535)
#[tauri::command]
pub async fn jav_rename_undo(app: AppHandle, id: Option<String>) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || undo_now(&app, id.as_deref()))
        .await
        .map_err(|e| e.to_string())?
}

fn undo_now(app: &AppHandle, id: Option<&str>) -> Result<usize, String> {
    let _one = LOCK.lock_or_recover();
    let (f, mut hist) = load_all(app)?;
    let i = pick_index(&hist, id).ok_or("ไม่มีการเปลี่ยนชื่อที่ย้อนกลับได้")?;
    let Some(batch) = hist.get_mut(i) else {
        return Err("ไม่มีการเปลี่ยนชื่อที่ย้อนกลับได้".into());
    };
    let (done, left) =
        super::rename::undo_all(&batch.pairs, &|a, b| super::rename::move_safe(a, b));
    let bid = batch.id.clone();
    let left_set: std::collections::HashSet<&(String, String)> = left.iter().collect();
    let back: Vec<(String, String)> = batch
        .pairs
        .iter()
        .filter(|p| !left_set.contains(p))
        .cloned()
        .collect();
    batch.pairs.clone_from(&left);
    // ย้อนไม่ได้สักไฟล์ ทะเบียนเหมือนเดิม ไม่ต้องเขียนซ้ำ
    let noted = if done > 0 {
        save_all(&f, &mut hist)
    } else {
        Ok(())
    };
    let turned: Vec<(String, String)> = back.iter().rev().cloned().map(|(a, b)| (b, a)).collect();
    // ไฟล์คืนชื่อไปแล้ว ระบบอื่นต้องรู้ก่อน แม้จดประวัติไม่ได้ (BUGS ข้อ 1526)
    crate::app::moved::files_moved(app, &turned);
    noted.map_err(|e| format!("คืนชื่อแล้ว {done} ไฟล์ แต่จดประวัติไม่ได้ {e}"))?;
    if let Some(log) = log_file(app) {
        let at = now_text();
        let rows: Vec<[String; 5]> = back
            .iter()
            .rev()
            .map(|(a, b)| {
                [
                    at.clone(),
                    bid.clone(),
                    "ย้อนกลับ".into(),
                    b.clone(),
                    a.clone(),
                ]
            })
            .collect();
        append_log(&log, &rows);
    }
    let skipped: Vec<String> = left.iter().map(|(_, to)| to.clone()).collect();
    actlog::note(
        "ย้อนการตั้งชื่อไฟล์ตามรหัส",
        &format!("ชุด {bid} คืนชื่อ {done} ไฟล์ ข้าม {}", skipped.len()),
    );
    if skipped.is_empty() {
        Ok(done)
    } else {
        Err(format!(
            "คืนชื่อได้ {done} ไฟล์ ข้าม {} ไฟล์ (มีชื่อเดิมอยู่แล้ว ไฟล์ถูกเปิดอยู่ ไฟล์หายไป หรือชุดหลังเปลี่ยนชื่อไฟล์นี้อีกรอบ ให้ย้อนชุดหลังก่อน) ปิดโปรแกรมที่เปิดไฟล์แล้วกดย้อนอีกครั้งได้ {}",
            skipped.len(),
            skipped.join(" · ")
        ))
    }
}

/// เปิดไฟล์บันทึกการเปลี่ยนชื่อด้วยโปรแกรมของเครื่อง (Excel หรือ Notepad)
#[tauri::command]
pub fn jav_rename_open_log(app: AppHandle) -> Result<(), String> {
    let p = log_file(&app).ok_or("หาไฟล์บันทึกไม่เจอ")?;
    if !p.exists() {
        return Err("ยังไม่มีบันทึกการเปลี่ยนชื่อ เปลี่ยนชื่อครั้งแรกแล้วจะมีไฟล์นี้".into());
    }
    app.opener()
        .open_path(p.to_string_lossy(), None::<&str>)
        .map_err(|e| format!("เปิดไฟล์บันทึกไม่ได้: {e}"))
}

#[cfg(test)]
#[path = "rename_history_tests.rs"]
mod tests;
