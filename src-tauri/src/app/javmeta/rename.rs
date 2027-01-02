//! ระบบตั้งชื่อไฟล์หนังผู้ใหญ่ตามแพตเทิร์น (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 5)
//! ไม่เขียนทับไฟล์เดิม · ย้ายไฟล์ข้างเคียง (.srt .ass .nfo -poster.* -landscape.*) ตามชื่อใหม่ให้ด้วย · จดลง actlog

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::app::actlog;
use crate::app::beside::{self, Followed, Left};
use crate::app::javmeta::JavMetaStore;
use crate::cover::link::same_file;

mod names;
pub use names::*;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameTarget {
    pub movie_id: String,
    pub movie_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenamePreview {
    pub movie_id: String,
    pub movie_path: String,
    pub old_name: String,
    pub new_stem: String,
    pub new_name: String,
    pub sidecars: Vec<String>,
    /// ไฟล์ข้างเคียงที่จะไม่ตามไป บอกก่อนกดยืนยัน
    pub stays: Vec<Left>,
    pub conflict: Option<String>,
    /// ตัดชื่อให้สั้นลงเพราะที่อยู่ไฟล์ทั้งเส้นยาวเกินขีดของ Windows
    pub trimmed: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameApplyItem {
    pub movie_path: String,
    pub new_stem: String,
}

/// ผลตั้งชื่อทั้งชุด · left ไฟล์ข้างเคียงที่ยังอยู่ชื่อเดิม · failed หนังที่เปลี่ยนชื่อไม่ได้ พร้อมเหตุผล
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameDone {
    pub done: usize,
    pub left: Vec<Left>,
    pub failed: Vec<Left>,
    /// คู่ที่ย้ายจริง (ที่เดิม ที่ใหม่) บอกระบบอื่นในโปรแกรม
    #[serde(skip)]
    pub moved: Vec<Pair>,
}

/// ที่เดิมกับที่ใหม่ของไฟล์หนึ่ง
pub(crate) type Pair = (String, String);

/// ดูชื่อใหม่ก่อนกดยืนยัน · ทำนอกเธรดหน้าจอ เดิมพิมพ์รูปแบบทีละตัวอักษรหน้าต่างค้างทั้งโปรแกรม (BUGS ข้อ 1526)
#[tauri::command]
pub async fn jav_rename_preview(
    app: AppHandle,
    items: Vec<RenameTarget>,
    pattern: String,
    name_mode: String,
) -> Result<Vec<RenamePreview>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = app.state::<Arc<JavMetaStore>>();
        let lib = app.state::<Arc<crate::app::library::LibraryStore>>();
        preview(&store, &lib, items, &pattern, &name_mode)
    })
    .await
    .map_err(|e| e.to_string())
}

fn preview(
    store: &JavMetaStore,
    lib: &crate::app::library::LibraryStore,
    items: Vec<RenameTarget>,
    pattern: &str,
    name_mode: &str,
) -> Vec<RenamePreview> {
    let mut seen_targets: HashSet<String> = HashSet::new();
    // ล็อกคลังครั้งเดียวก่อนเข้าลูป (Gemini ชี้ BUGS ข้อ 525)
    let sizes: std::collections::HashMap<String, Option<(u64, u64)>> = {
        use crate::app::lock::LockExt;
        lib.movies
            .lock_peek()
            .iter()
            .map(|m| (m.id.clone(), m.video.as_deref().and_then(size_of_video)))
            .collect()
    };
    let mut out = Vec::with_capacity(items.len());
    let mut folders: std::collections::HashMap<PathBuf, beside::Folder> = Default::default();
    for it in items {
        let p = Path::new(&it.movie_path);
        let old_name = p
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_string();
        let ext = p
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_string();
        let old_stem = p
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_string();
        let Some(meta) = store.get(&it.movie_id) else {
            out.push(RenamePreview {
                movie_id: it.movie_id,
                movie_path: it.movie_path,
                old_name,
                new_stem: old_stem,
                new_name: String::new(),
                sidecars: vec![],
                stays: vec![],
                conflict: Some("ยังไม่มีข้อมูลรหัสของเรื่องนี้".into()),
                trimmed: false,
            });
            continue;
        };
        let dir = p.parent().unwrap_or(Path::new("")).to_path_buf();
        let beside = folders
            .entry(dir)
            .or_insert_with_key(|d| beside::Folder::read(d))
            .beside(p);
        let sidecars: Vec<String> = beside.iter().map(|b| b.tail.clone()).collect();
        let longest = sidecars
            .iter()
            .map(|t| t.chars().count())
            .chain([ext.chars().count() + 1])
            .max()
            .unwrap_or(0);
        // ป้ายฉบับกับเลขแผ่นจากชื่อเดิม ต่อท้ายหลังตัดความยาว (AUDIT-2026-12-12 ข้อ 13)
        // ความละเอียดจริงจากที่คลังอ่านไว้ตอนสแกน (BUGS ข้อ 514.1)
        let real = sizes.get(&it.movie_id).copied().flatten();
        let (pat, tail) = split_tail(pattern, &old_name, real);
        let tail_n = tail.chars().count();
        let (mut new_stem, trimmed) = match p.parent() {
            Some(dir) => fit_stem(
                dir,
                &format_pattern(&pat, &meta, name_mode),
                longest + tail_n,
            ),
            None => (format_pattern(&pat, &meta, name_mode), false),
        };
        if !new_stem.is_empty() {
            new_stem.push_str(&tail);
        }
        let new_name = if ext.is_empty() {
            new_stem.clone()
        } else {
            format!("{new_stem}.{ext}")
        };
        let mut conflict = None;
        if new_stem.is_empty() {
            conflict = Some(if trimmed {
                "โฟลเดอร์ซ้อนลึกเกิน ชื่อไฟล์ไม่พอที่ ย้ายไฟล์ไปโฟลเดอร์ที่สั้นกว่าก่อน".into()
            } else {
                "ชื่อใหม่ว่าง".into()
            });
        } else if new_stem == old_stem {
            conflict = Some("ชื่อเหมือนเดิม".into());
        } else if let Some(dir) = p.parent() {
            let dst = dir.join(&new_name);
            let key = dst.to_string_lossy().to_lowercase();
            if dst.exists() && !same_file(p, &dst) {
                conflict = Some("มีไฟล์ชื่อนี้อยู่แล้ว".into());
            } else if let Err(bad) = crate::cover::rename::check_name(p, &new_stem) {
                conflict = Some(bad.title);
            } else if !seen_targets.insert(key) {
                conflict = Some("ชื่อใหม่ซ้ำกับเรื่องอื่นในรายการ".into());
            }
        }
        let stays = beside::would_stay(&beside, &p.with_file_name(&new_name));
        out.push(RenamePreview {
            movie_id: it.movie_id,
            movie_path: it.movie_path,
            old_name,
            stays,
            new_stem,
            new_name,
            sidecars,
            conflict,
            trimmed,
        });
    }
    out
}

/// เปลี่ยนชื่อเป็นชุด จดลงประวัติก่อนแตะแต่ละไฟล์ ไฟดับกลางชุดยังย้อนไฟล์ที่เปลี่ยนไปแล้วได้
/// (BUGS ข้อ 374.1 · AUDIT-2026-12-12 ข้อ 35 · ประวัติหลายชุดย้อนชุดไหนก็ได้ ข้อ 73 BUGS ข้อ 464.4 อยู่ rename_history.rs)
#[tauri::command]
pub async fn jav_rename_apply(
    app: AppHandle,
    items: Vec<RenameApplyItem>,
) -> Result<RenameDone, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut book = super::rename_history::begin(&app)?;
        let done = apply_all(&items, &mut book);
        crate::app::moved::files_moved(&app, &done.moved);
        Ok(done)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ย้อนทุกคู่จากท้ายมาหน้า · คืน (จำนวนที่คืนได้, คู่ที่ยังค้าง ตามลำดับเดิม)
pub(crate) fn undo_all(
    log: &[(String, String)],
    mv: &dyn Fn(&Path, &Path) -> Result<(), String>,
) -> (usize, Vec<(String, String)>) {
    let mut done = 0usize;
    let mut left = vec![];
    for (from, to) in log.iter().rev() {
        // จดไว้ก่อนย้าย แต่ไม่ได้ย้าย (ไฟดับพอดี) ชื่อเดิมอยู่แล้ว ไม่มีอะไรให้ย้อน
        if Path::new(from).exists() && !Path::new(to).exists() {
            continue;
        }
        let only_case = same_file(Path::new(from), Path::new(to));
        if Path::new(from).exists() && !only_case
            || !Path::new(to).exists()
            || mv(Path::new(to), Path::new(from)).is_err()
        {
            left.push((from.clone(), to.clone()));
            continue;
        }
        done += 1;
    }
    left.reverse();
    (done, left)
}

/// ย้ายชื่อแบบไม่เขียนทับ · บน Windows ใช้ MoveFileExW ไม่ใส่ตัวเลือกทับ ปลายทางโผล่มาหลังเช็กก็ไม่ทับ
/// เดิมเช็กชื่อแล้วค่อย fs::rename มีจังหวะที่ Windows เขียนทับได้ (AUDIT-2026-12-12 ข้อ 36 · BUGS ข้อ 450.9)
pub(crate) fn move_safe(a: &Path, b: &Path) -> Result<(), String> {
    #[cfg(windows)]
    {
        crate::cover::rename::move_no_replace(a, b).map_err(|e| e.title)
    }
    #[cfg(not(windows))]
    {
        if b.exists() {
            return Err("มีไฟล์ปลายทางอยู่แล้ว".into());
        }
        fs::rename(a, b).map_err(|e| e.to_string())
    }
}

/// ที่จดการเปลี่ยนชื่อ · plan จดก่อนย้าย จดไม่ได้ห้ามย้าย · settle แก้ให้ตรงกับที่ย้ายได้จริง
pub(crate) trait Book {
    fn plan(&mut self, pairs: &[Pair]) -> Result<(), String>;
    fn settle(&mut self, planned: &[Pair], real: &[Pair]);
}

/// เรื่องที่เปลี่ยนไม่ได้ข้ามไปทำเรื่องถัดไป แล้วบอกทีเดียวตอนจบ · เดิมล้มเรื่องแรกแล้วหยุด จอไม่บอกว่าเปลี่ยนไปแล้วกี่เรื่อง (BUGS ข้อ 1526)
pub(crate) fn apply_all(items: &[RenameApplyItem], book: &mut dyn Book) -> RenameDone {
    let mut out = RenameDone::default();
    for it in items {
        match rename_one(it, book) {
            Ok((pair, followed)) => {
                actlog::note("ตั้งชื่อไฟล์ตามรหัส", &format!("{} → {}", pair.0, pair.1));
                out.done += 1;
                out.moved.push(pair);
                out.moved.extend(followed.moved);
                out.left.extend(followed.left);
            }
            Err(why) => out.failed.push(Left {
                name: Path::new(&it.movie_path)
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string(),
                why,
            }),
        }
    }
    out
}

fn rename_one(it: &RenameApplyItem, book: &mut dyn Book) -> Result<(Pair, Followed), String> {
    let src = Path::new(&it.movie_path);
    if !src.is_file() {
        return Err("หาไฟล์ไม่เจอ".into());
    }
    let stem = clean_filename(&it.new_stem);
    if stem.is_empty() {
        return Err("ชื่อไฟล์ใหม่ว่าง".into());
    }
    let dir = src.parent().ok_or("หาโฟลเดอร์ของไฟล์ไม่ได้")?;
    let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("");
    let dst = dir.join(if ext.is_empty() {
        stem
    } else {
        format!("{stem}.{ext}")
    });
    // แก้แค่ตัวพิมพ์ Windows เห็นเป็นไฟล์เดิม (AUDIT รอบ 1 ข้อ 113)
    if dst.exists() && !same_file(src, &dst) {
        return Err("มีไฟล์ชื่อใหม่อยู่แล้ว ไม่เขียนทับ".into());
    }
    let files = beside::find(src);
    let pair = (
        src.to_string_lossy().to_string(),
        dst.to_string_lossy().to_string(),
    );
    let mut planned = vec![pair.clone()];
    planned.extend(beside::would_move(&files, &dst));
    book.plan(&planned)
        .map_err(|e| format!("จดประวัติไว้ย้อนกลับไม่ได้ จึงไม่เปลี่ยนชื่อ {e}"))?;
    if let Err(e) = move_safe(src, &dst) {
        book.settle(&planned, &[]);
        return Err(e);
    }
    let followed = beside::follow(&files, &dst);
    let mut real = vec![pair.clone()];
    real.extend(followed.moved.iter().cloned());
    book.settle(&planned, &real);
    Ok((pair, followed))
}
