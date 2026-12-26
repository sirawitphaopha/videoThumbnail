//! คำสั่งของการเปิดหนังจากแผ่น (BUGS ข้อ 1170) · ความคืบหน้าส่งทาง venc-progress หยุดด้วย venc_stop เหมือนงานแปลง
use std::path::{Path, PathBuf};

use serde::Deserialize;
use tauri::AppHandle;

use super::copy::{Copied, Pick, copy};
use super::mount::{Opened, is_iso};
use super::{Disc, Place, find, guard, titles};
use crate::app::finish::{ApplyProblem, fail};
use crate::app::tools::tools_dir;
use crate::vencode::lab::cmds::with_ctx;

const LOCKED: &str = "แผ่นนี้เข้ารหัสกันสำเนาไว้ โปรแกรมนี้ไม่ถอดให้ เปิดได้เฉพาะแผ่นที่ไม่ได้เข้ารหัสหรือที่ถอดมาแล้ว";

/// เปิดแผ่นแล้วเช็กว่าอ่านได้จริง
fn open(path: &Path) -> Result<(Opened, Place), String> {
    let opened = Opened::at(path)?;
    let place = find::find(&opened.root).ok_or("ไม่เจอหนังแบบ Blu-ray หรือ DVD ในที่นี้")?;
    if guard::locked(&place) {
        return Err(LOCKED.into());
    }
    Ok((opened, place))
}

/// ที่อยู่ไหนในรายการเป็นแผ่น หน้าจอถามก่อนใส่คิว · ISO ดูแค่นามสกุล ยังไม่เปิด
#[tauri::command]
pub async fn disc_find(paths: Vec<PathBuf>) -> Vec<PathBuf> {
    let ask = |p: &PathBuf| {
        if p.is_file() {
            is_iso(p)
        } else {
            find::find(p).is_some()
        }
    };
    paths.into_iter().filter(ask).collect()
}

#[tauri::command]
pub async fn disc_look(app: AppHandle, path: PathBuf) -> Result<Disc, String> {
    let tools = tools_dir(&app)?;
    let look = move || {
        let (_opened, place) = open(&path)?;
        let own = if is_iso(&path) { &path } else { &place.root };
        let name = own
            .file_stem()
            .map_or_else(String::new, |n| n.to_string_lossy().to_string());
        titles::look(&tools, &place, name)
    };
    tauri::async_runtime::spawn_blocking(look)
        .await
        .map_err(|e| e.to_string())?
}

#[derive(Clone, Debug, Deserialize)]
pub struct DiscPick {
    pub path: PathBuf,
    /// เลขของเรื่อง
    pub title: u32,
    pub seconds: f64,
    pub dir: PathBuf,
    pub name: String,
}

/// คัดลอกเรื่องที่เลือก คืนที่อยู่ของไฟล์ MKV กับเรื่องที่ควรรู้
#[tauri::command]
pub async fn disc_copy(app: AppHandle, id: String, pick: DiscPick) -> Result<Copied, ApplyProblem> {
    let other = |why: String| fail("other", "คัดลอกจากแผ่นไม่สำเร็จ", vec![why]);
    let work = move || {
        let (_opened, place) = open(&pick.path).map_err(other)?;
        let film = Pick {
            id: pick.title,
            seconds: pick.seconds,
            dir: &pick.dir,
            name: pick.name.trim(),
        };
        with_ctx(&app, &id, |cx| copy(cx, &place, &film))
    };
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| other(e.to_string()))?
}
