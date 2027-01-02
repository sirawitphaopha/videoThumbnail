//! คำสั่งวัดคะแนนทั้งไฟล์ของหน้าเทียบกับชั้นไฟล์ที่แปลง (แผน encode ชั้น 4.2) · หยุดด้วย lab_stop เลขงานเดียวกัน
//! วัดแล้วจดลงรายการไฟล์ที่แปลงเอง เมื่อสองไฟล์นี้เป็นต้นฉบับกับไฟล์ที่แปลงจากมัน
use crate::app::finish::Trouble;
use std::path::Path;

use tauri::{AppHandle, Manager};

use super::super::cmds::Fault;
use super::super::key;
use super::super::known::Origins;
use super::whole::{self, Whole};
use super::{Film, Miss, Score, ScoreKind, ScoreRun};
use crate::app::actlog;
use crate::app::finish::ApplyProblem;
use crate::vencode::history::{self, Encoded};
use crate::vencode::lab::cmds::with_ctx;
use crate::vencode::lab::stumbled;
use crate::vencode::{Ctx, shelf, source};

/// คำขอจากหน้าจอ
pub struct Ask {
    /// ไฟล์ต้นฉบับ
    pub a: String,
    pub b: String,
    pub kind: ScoreKind,
    pub id: Option<String>,
    pub offset: Option<f64>,
}

pub async fn score(app: AppHandle, ask: Ask) -> Result<ScoreRun, Fault> {
    tauri::async_runtime::spawn_blocking(move || {
        let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
        let encodes = data.join("encodes.json");
        // อ่านรายการไม่ได้ก็ยังวัดได้ แค่ไม่รู้ว่าแปลงมายังไง
        let all = history::all(&encodes).unwrap_or_default();
        let origins = Origins::read(&encodes, &data.join("scenes.json"));
        let id = ask.id.clone().unwrap_or_else(|| format!("score {}", ask.b));
        let work = |cx: &Ctx| run(&ask, &all, &origins, cx).map_err(stumbled);
        let (run, ours) = with_ctx(&app, &id, work).map_err(fault)?;
        if ours && !run.partial && !run.moved && note(&encodes, &ask.b, &run.score) {
            shelf::changed(&app);
        }
        Ok(run)
    })
    .await
    .map_err(|e| Fault::Why(e.to_string()))?
}

/// หยุดเองได้ก้อน cancelled ที่เหลือเป็นข้อความแบบคำสั่งอื่นของหน้าเทียบ
fn fault(problem: ApplyProblem) -> Fault {
    if problem.kind == Trouble::Cancelled {
        Fault::Replaced(problem)
    } else {
        Fault::Why(problem.detail.join(" "))
    }
}

fn open(tools: &Path, path: &str) -> Result<Film, String> {
    Ok(Film::new(source::read(tools, Path::new(path))?.into()))
}

/// คะแนน กับไฟล์นี้แปลงมาจากต้นฉบับตัวนี้ในโปรแกรมไหม
fn run(ask: &Ask, all: &[Encoded], origins: &Origins, cx: &Ctx) -> Result<(ScoreRun, bool), Miss> {
    let (base, film) = (open(cx.tools, &ask.a)?, open(cx.tools, &ask.b)?);
    let made = whole::made_from(all, &base, &film);
    let whole = Whole {
        base: &base,
        film: &film,
        offset: ask.offset.filter(|offset| offset.is_finite()),
        origins,
        made,
    };
    let phase = format!("กำลังวัด {}", ask.kind.title());
    let run = whole::score(ask.kind, &whole, cx, &phase)?;
    Ok((run, made.is_some()))
}

/// จดลงรายการของไฟล์นี้ บอกว่าจดแล้วไหม · จดไม่ได้คะแนนที่วัดแล้วยังขึ้นจอ
fn note(encodes: &Path, path: &str, score: &Score) -> bool {
    let Some(value) = score.mean else {
        return false;
    };
    let own = key(path);
    let noted = history::change(encodes, |all| {
        let entry = all.iter_mut().rev().find(|e| key(&e.path) == own);
        entry.map(|entry| {
            entry.score = Some(history::Score {
                kind: score.kind.id().into(),
                value,
                low1: score.low1,
                min: score.min,
                worst: score.worst.clone(),
                frames: score.frames,
            });
        })
    });
    match noted {
        Ok(found) => found.is_some(),
        Err(why) => {
            actlog::note("จดคะแนนของไฟล์ที่แปลงไม่ได้", &why);
            false
        }
    }
}

#[cfg(test)]
#[path = "cmds_tests.rs"]
mod tests;
