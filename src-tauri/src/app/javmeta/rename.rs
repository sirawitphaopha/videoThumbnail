//! ระบบตั้งชื่อไฟล์หนังผู้ใหญ่ตามแพตเทิร์น (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 5)
//! ไม่เขียนทับไฟล์เดิม · ย้ายไฟล์ข้างเคียง (.srt .ass .nfo -poster.* -landscape.*) ตามชื่อใหม่ให้ด้วย · จดลง actlog

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::app::actlog;
use crate::app::javmeta::{JavMeta, JavMetaStore};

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
    pub conflict: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameApplyItem {
    pub movie_path: String,
    pub new_stem: String,
}

/// ตัดอักขระต้องห้ามของ Windows และจำกัดความยาวชื่อไฟล์
pub fn sanitize_filename(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.chars() {
        if matches!(ch, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || ch.is_control() {
            out.push(' ');
        } else {
            out.push(ch);
        }
    }
    let collapsed = out.split_whitespace().collect::<Vec<_>>().join(" ");
    let trimmed = collapsed.trim_matches([' ', '.']);
    trimmed.chars().take(150).collect::<String>().trim_end_matches([' ', '.']).to_string()
}

/// สร้างชื่อไฟล์ใหม่ (ไม่รวมนามสกุล) จากแพตเทิร์น เช่น "{code} [{actress}] {title}"
pub fn format_pattern(pattern: &str, m: &JavMeta, name_mode: &str) -> String {
    let acts: Vec<String> = m
        .actresses
        .iter()
        .take(3)
        .map(|a| match name_mode {
            "kanji" => if !a.kanji.is_empty() { a.kanji.clone() } else { a.name.clone() },
            _ => if !a.romaji.is_empty() { a.romaji.clone() } else { a.name.clone() },
        })
        .filter(|s| !s.is_empty())
        .collect();
    let act_str = if acts.is_empty() {
        String::new()
    } else if m.actresses.len() > 3 {
        format!("{}, …", acts.join(", "))
    } else {
        acts.join(", ")
    };
    let title = if !m.title_en.is_empty() { &m.title_en } else { &m.title_orig };
    let year: String = m.release_date.chars().take(4).collect();
    let rendered = pattern
        .replace("{code}", &m.code)
        .replace("{actress}", &act_str)
        .replace("{studio}", &m.studio)
        .replace("{title}", title)
        .replace("{year}", &year)
        .replace("[]", "")
        .replace("()", "");
    sanitize_filename(&rendered)
}

/// หาไฟล์ข้างเคียงที่ชื่อขึ้นต้นตรงกับ stem ของไฟล์หนัง (เช่น .srt .ass .nfo -poster.jpg -landscape.jpg)
fn find_sidecars(movie_path: &Path) -> Vec<(PathBuf, String)> {
    let Some(dir) = movie_path.parent() else { return vec![] };
    let Some(stem) = movie_path.file_stem().and_then(|s| s.to_str()) else { return vec![] };
    let stem_low = stem.to_lowercase();
    let mut out = Vec::new();
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        let p = entry.path();
        if !p.is_file() || p == movie_path {
            continue;
        }
        let Some(fname) = p.file_name().and_then(|s| s.to_str()) else { continue };
        let low = fname.to_lowercase();
        if !low.starts_with(&stem_low) {
            continue;
        }
        let tail = &fname[stem.len()..];
        let tail_low = tail.to_lowercase();
        let is_sidecar = matches!(
            tail_low.as_str(),
            ".nfo" | ".srt" | ".ass" | ".ssa" | ".sup" | ".idx" | ".sub"
        ) || tail_low.starts_with("-poster.")
            || tail_low.starts_with("-landscape.");
        if is_sidecar {
            let tail_owned = tail.to_string();
            out.push((p, tail_owned));
        }
    }
    out
}

#[tauri::command]
pub fn jav_rename_preview(
    store: State<'_, Arc<JavMetaStore>>,
    items: Vec<RenameTarget>,
    pattern: String,
    name_mode: String,
) -> Vec<RenamePreview> {
    let mut seen_targets: HashSet<String> = HashSet::new();
    let mut out = Vec::with_capacity(items.len());
    for it in items {
        let p = Path::new(&it.movie_path);
        let old_name = p.file_name().and_then(|s| s.to_str()).unwrap_or("").to_string();
        let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("").to_string();
        let old_stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("").to_string();
        let Some(meta) = store.get(&it.movie_id) else {
            out.push(RenamePreview {
                movie_id: it.movie_id,
                movie_path: it.movie_path,
                old_name,
                new_stem: old_stem,
                new_name: String::new(),
                sidecars: vec![],
                conflict: Some("ยังไม่มีข้อมูลรหัสของเรื่องนี้".into()),
            });
            continue;
        };
        let new_stem = format_pattern(&pattern, &meta, &name_mode);
        let new_name = if ext.is_empty() { new_stem.clone() } else { format!("{new_stem}.{ext}") };
        let sidecars: Vec<String> = find_sidecars(p).into_iter().map(|(_, tail)| tail).collect();
        let mut conflict = None;
        if new_stem.is_empty() {
            conflict = Some("ชื่อใหม่ว่าง".into());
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
        out.push(RenamePreview {
            movie_id: it.movie_id,
            movie_path: it.movie_path,
            old_name,
            new_stem,
            new_name,
            sidecars,
            conflict,
        });
    }
    out
}

#[tauri::command]
pub fn jav_rename_apply(items: Vec<RenameApplyItem>) -> Result<usize, String> {
    let mut done = 0usize;
    for it in items {
        let src = Path::new(&it.movie_path);
        if !src.is_file() {
            return Err(format!("หาไฟล์ไม่เจอ {}", it.movie_path));
        }
        let stem = sanitize_filename(&it.new_stem);
        if stem.is_empty() {
            return Err("ชื่อไฟล์ใหม่ว่าง".into());
        }
        let Some(dir) = src.parent() else { return Err("หาโฟลเดอร์ของไฟล์ไม่ได้".into()) };
        let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("");
        let dst = dir.join(if ext.is_empty() { stem.clone() } else { format!("{stem}.{ext}") });
        if dst.exists() {
            return Err(format!("มีไฟล์ปลายทางอยู่แล้ว ไม่เขียนทับ: {}", dst.display()));
        }
        let sidecars = find_sidecars(src);
        fs::rename(src, &dst).map_err(|e| format!("เปลี่ยนชื่อ {} ไม่ได้ {e}", src.display()))?;
        for (sc_path, tail) in sidecars {
            let sc_dst = dir.join(format!("{stem}{tail}"));
            if !sc_dst.exists() {
                let _ = fs::rename(&sc_path, &sc_dst);
            }
        }
        actlog::note("ตั้งชื่อไฟล์ตามรหัส", &format!("{} → {}", src.display(), dst.display()));
        done += 1;
    }
    Ok(done)
}
