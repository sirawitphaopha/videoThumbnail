//! ระบบตั้งชื่อไฟล์หนังผู้ใหญ่ตามแพตเทิร์น (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 5)
//! ไม่เขียนทับไฟล์เดิม · ย้ายไฟล์ข้างเคียง (.srt .ass .nfo -poster.* -landscape.*) ตามชื่อใหม่ให้ด้วย · จดลง actlog

use std::collections::HashSet;
use std::path::Path;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::app::actlog;
use crate::app::beside::{self, Left};
use crate::app::javmeta::JavMetaStore;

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

/// ผลตั้งชื่อทั้งชุด · left ไฟล์ข้างเคียงที่ยังอยู่ชื่อเดิมพร้อมเหตุผล
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameDone {
    pub done: usize,
    pub left: Vec<Left>,
}

#[tauri::command]
pub fn jav_rename_preview(
    store: State<'_, Arc<JavMetaStore>>,
    lib: State<'_, Arc<crate::app::library::LibraryStore>>,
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
        let beside = beside::find(p);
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
        } else if new_stem.eq_ignore_ascii_case(&old_stem) {
            conflict = Some("ชื่อเหมือนเดิม".into());
        } else if let Some(dir) = p.parent() {
            let dst = dir.join(&new_name);
            let key = dst.to_string_lossy().to_lowercase();
            if dst.exists() {
                conflict = Some("มีไฟล์ชื่อนี้อยู่แล้ว".into());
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

/// เปลี่ยนชื่อเป็นชุด จดลงประวัติหลายชุดทันทีหลังเปลี่ยนแต่ละไฟล์สำเร็จ ไฟดับกลางชุดยังย้อนไฟล์ที่เปลี่ยนไปแล้วได้
/// (BUGS ข้อ 374.1 · AUDIT-2026-12-12 ข้อ 35 · ประวัติหลายชุดย้อนชุดไหนก็ได้ ข้อ 73 BUGS ข้อ 464.4 อยู่ rename_history.rs)
#[tauri::command]
pub fn jav_rename_apply(app: AppHandle, items: Vec<RenameApplyItem>) -> Result<RenameDone, String> {
    let id = super::rename_history::begin(&app)?;
    let mut log: Vec<(String, String)> = vec![];
    let mut saved = 0usize;
    let done = apply_all(items, &mut log, &mut |l| {
        super::rename_history::record(&app, &id, l.get(saved..).unwrap_or_default());
        saved = l.len();
    });
    // หยุดกลางชุด ไฟล์ที่เปลี่ยนไปแล้วต้องบอกด้วย
    crate::app::moved::files_moved(&app, &log);
    done
}

/// ย้อนทุกคู่จากท้ายมาหน้า · คืน (จำนวนที่คืนได้, คู่ที่ยังค้าง ตามลำดับเดิม)
pub(crate) fn undo_all(
    log: &[(String, String)],
    mv: &dyn Fn(&Path, &Path) -> Result<(), String>,
) -> (usize, Vec<(String, String)>) {
    let mut done = 0usize;
    let mut left = vec![];
    for (from, to) in log.iter().rev() {
        if Path::new(from).exists()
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

/// ตัวเขียนบันทึกเปลี่ยนชื่อ (ชื่อเดิม ชื่อใหม่) ลงไฟล์ · ตั้งชื่อชนิดให้ clippy type_complexity (BUGS ข้อ 500)
pub(crate) type SaveLog<'a> = &'a mut dyn FnMut(&[(String, String)]);

pub(crate) fn apply_all(
    items: Vec<RenameApplyItem>,
    log: &mut Vec<(String, String)>,
    save: SaveLog<'_>,
) -> Result<RenameDone, String> {
    let mut out = RenameDone::default();
    for it in items {
        let src = Path::new(&it.movie_path);
        if !src.is_file() {
            return Err(format!("หาไฟล์ไม่เจอ {}", it.movie_path));
        }
        let stem = clean_filename(&it.new_stem);
        if stem.is_empty() {
            return Err("ชื่อไฟล์ใหม่ว่าง".into());
        }
        let Some(dir) = src.parent() else {
            return Err("หาโฟลเดอร์ของไฟล์ไม่ได้".into());
        };
        let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("");
        let dst = dir.join(if ext.is_empty() {
            stem.clone()
        } else {
            format!("{stem}.{ext}")
        });
        if dst.exists() {
            return Err(format!("มีไฟล์ปลายทางอยู่แล้ว ไม่เขียนทับ: {}", dst.display()));
        }
        let files = beside::find(src);
        move_safe(src, &dst).map_err(|e| format!("เปลี่ยนชื่อ {} ไม่ได้ {e}", src.display()))?;
        log.push((
            src.to_string_lossy().to_string(),
            dst.to_string_lossy().to_string(),
        ));
        let followed = beside::follow(&files, &dst);
        log.extend(followed.moved);
        out.left.extend(followed.left);
        save(log);
        actlog::note(
            "ตั้งชื่อไฟล์ตามรหัส",
            &format!("{} → {}", src.display(), dst.display()),
        );
        out.done += 1;
    }
    Ok(out)
}
