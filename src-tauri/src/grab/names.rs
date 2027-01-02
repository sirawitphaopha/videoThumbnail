//! ชื่อหนังซ้ำกับการเปลี่ยนชื่อภาพเฟรมตามชื่อหนัง (BUGS ข้อ 170.5 ① · ROADMAP 28.31.1)
//! หนังสองเรื่องที่ภาพเฟรมจะลงโฟลเดอร์เดียวกัน (Movie.mkv กับ Movie.mp4 ในโฟลเดอร์เดียวกัน หรือชื่อเดียวกันคนละโฟลเดอร์ตอนตั้งให้เก็บไว้ที่เดียว)
//! ภาพของสองเรื่องจะปนกันจนแยกไม่ออก พี่กันเคาะให้บันทึกไม่ได้จนกว่าจะเปลี่ยนชื่อหนัง
//! เปลี่ยนชื่อหนังแล้ว โฟลเดอร์ `<ชื่อเก่า> frames` กับภาพข้างในเปลี่ยนชื่อตาม ไม่เขียนทับไฟล์ใด ๆ
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Serialize;
use tauri::State;

use super::moving::is_moving_name;
use super::{SavedFrame, calc};
use crate::app::library::LibraryStore;
use crate::app::store::{Settings, SettingsStore};

/// เรื่องอื่นในคลังที่ภาพเฟรมลงโฟลเดอร์เดียวกับ movie (ที่อยู่ไฟล์หนังของเรื่องนั้น) · ตัวมันเองไม่นับ
pub fn clashes<'a>(
    movie: &Path,
    others: impl IntoIterator<Item = &'a str>,
    folder: Option<&Path>,
) -> Vec<String> {
    let dir = calc::save_dir(movie, folder);
    others
        .into_iter()
        .filter(|o| {
            !calc::same_path(Path::new(o), movie)
                && calc::same_path(&calc::save_dir(Path::new(o), folder), &dir)
        })
        .map(String::from)
        .collect()
}

/// เรื่องอื่นบนชั้นวางที่ชื่อชนกับหนังเรื่องนี้ ตามที่เก็บภาพในค่าตั้งตอนนี้
pub fn clashes_now(settings: &SettingsStore, lib: &LibraryStore, movie: &Path) -> Vec<String> {
    let folder = settings
        .current
        .lock()
        .ok()
        .and_then(|s| s.frame_img.folder());
    let paths: Vec<String> = lib
        .movies
        .lock()
        .map(|m| m.iter().map(|x| x.path.clone()).collect())
        .unwrap_or_default();
    clashes(movie, paths.iter().map(String::as_str), folder.as_deref())
}

/// เรื่องที่ชื่อชนกับหนังเรื่องนี้ (หน้าจอเรียกก่อนบันทึก ขึ้นหน้าต่างให้เปลี่ยนชื่อ)
#[tauri::command]
pub fn grab_clash(
    settings: State<'_, SettingsStore>,
    lib: State<'_, Arc<LibraryStore>>,
    movie: &str,
) -> Vec<String> {
    clashes_now(&settings, &lib, Path::new(&movie))
}

/// ผลเปลี่ยนชื่อภาพเฟรม · moved ไฟล์ที่ย้ายแล้ว (เดิม ใหม่) · kept ไฟล์ที่ปลายทางมีชื่อนี้อยู่แล้วจึงคงชื่อเดิม
#[derive(Serialize, Debug, Default, PartialEq)]
pub struct FramesRenamed {
    pub moved: Vec<(String, String)>,
    pub kept: Vec<String>,
}

/// ชื่อไฟล์ภาพเฟรมเมื่อหนังเปลี่ยนชื่อจาก old_stem เป็น new_stem · ไฟล์ที่ไม่ใช่ภาพเฟรมของหนังเรื่องนี้ได้ None
pub fn renamed_file(name: &str, old_stem: &str, new_stem: &str) -> Option<String> {
    calc::parse_frame_of(old_stem, name)?;
    Some(format!("{new_stem}{}", &name[old_stem.len()..]))
}

/// เปลี่ยนชื่อโฟลเดอร์และภาพเฟรมตามชื่อหนังใหม่ · mv ย้ายแบบไม่ทับ (บนเครื่องจริงคือ move_no_replace ของ rename.rs)
/// ปลายทางยังไม่มี ย้ายทั้งโฟลเดอร์ก่อน · มีอยู่แล้ว (หรือเป็นโฟลเดอร์เดียวกัน เช่นเปลี่ยนแค่ตัวพิมพ์) ย้ายทีละไฟล์ ไฟล์ที่ชนคงไว้ที่เดิม
pub fn rename_frames(
    old_movie: &Path,
    new_movie: &Path,
    folder: Option<&Path>,
    mv: &dyn Fn(&Path, &Path) -> Result<(), String>,
) -> Result<FramesRenamed, String> {
    let stem = |p: &Path| {
        p.file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default()
    };
    let (old_stem, new_stem) = (stem(old_movie), stem(new_movie));
    let (old_dir, new_dir) = (
        calc::save_dir(old_movie, folder),
        calc::save_dir(new_movie, folder),
    );
    // ชื่อยาวถูกย่อตอนบันทึก หาได้ทั้งแบบเต็มและแบบย่อ (BUGS ข้อ 1377)
    let (old_short, new_name) = (
        calc::frame_stem(&old_dir, &old_stem),
        calc::frame_stem(&new_dir, &new_stem),
    );
    let mut out = FramesRenamed::default();
    if !old_dir.is_dir() || old_stem == new_stem && old_dir == new_dir {
        return Ok(out);
    }
    let same = calc::same_path(&old_dir, &new_dir);
    // ภาพอยู่ที่ไหนหลังย้ายโฟลเดอร์ (ย้ายทั้งโฟลเดอร์ได้ = ทุกไฟล์อยู่ใน new_dir ชื่อเดิม)
    let mut at = old_dir.clone();
    if !same && !new_dir.exists() {
        if let Some(p) = new_dir.parent() {
            std::fs::create_dir_all(p).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
        }
        if mv(&old_dir, &new_dir).is_ok() {
            at.clone_from(&new_dir);
        }
    }
    let names: Vec<String> = std::fs::read_dir(&at)
        .map_err(|e| format!("อ่านโฟลเดอร์ภาพเฟรมไม่ได้ {e}"))?
        .flatten()
        .map(|e| e.file_name().to_string_lossy().to_string())
        .collect();
    if !same && at == old_dir {
        std::fs::create_dir_all(&new_dir).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
    }
    for name in names {
        let orig = old_dir.join(&name).to_string_lossy().to_string();
        let named = renamed_file(&name, &old_stem, &new_name)
            .or_else(|| renamed_file(&name, &old_short, &new_name));
        let Some(nn) = named else {
            // ภาพเคลื่อนไหวคงชื่อที่ผู้ใช้ตั้ง แต่ย้ายไปกับโฟลเดอร์แล้ว ที่อยู่ที่จดไว้ต้องตามไป (BUGS ข้อ 1113)
            if at != old_dir && is_moving_name(&name) {
                let now = at.join(&name).to_string_lossy().to_string();
                out.moved.push((orig, now));
            }
            continue;
        };
        let (src, dst) = (at.join(&name), new_dir.join(&nn));
        if src == dst {
            continue;
        }
        match mv(&src, &dst) {
            Ok(()) => out.moved.push((orig, dst.to_string_lossy().to_string())),
            Err(_) => {
                // ย้ายโฟลเดอร์ไปแล้วแต่เปลี่ยนชื่อไฟล์ไม่ได้ ไฟล์ยังอยู่ในโฟลเดอร์ใหม่ชื่อเดิม
                if at != old_dir {
                    out.moved.push((orig, src.to_string_lossy().to_string()));
                }
                out.kept.push(src.to_string_lossy().to_string());
            }
        }
    }
    // ย้ายทีละไฟล์แล้วโฟลเดอร์เดิมว่าง ลบโฟลเดอร์ว่างทิ้ง (remove_dir ลบได้เฉพาะโฟลเดอร์ว่าง)
    if !same && at == old_dir {
        let _ = std::fs::remove_dir(&old_dir);
    }
    Ok(out)
}

/// แก้ที่อยู่ในรายการที่บันทึกตามไฟล์ที่ย้าย
pub fn remap_saved(list: &mut [SavedFrame], moved: &[(String, String)]) {
    for s in list.iter_mut() {
        if let Some((_, to)) = moved
            .iter()
            .find(|(from, _)| calc::same_path(Path::new(from), Path::new(&s.path)))
        {
            s.path = to.clone();
        }
    }
}

/// ที่เก็บของจากหนังตามค่าตั้ง ภาพเฟรมก่อน แล้วภาพเคลื่อนไหวถ้าตั้งไว้คนละที่ (rename.rs ใช้)
/// เดิมมีแต่ที่เก็บภาพเฟรม เปลี่ยนชื่อหนังแล้ว GIF ค้างอยู่ในโฟลเดอร์ชื่อเก่า (BUGS ข้อ 1534)
pub fn folders_of(set: &Settings) -> Vec<Option<PathBuf>> {
    let (frames, own) = (set.frame_img.folder(), set.anim.dir.trim());
    let clips = (!own.is_empty()).then(|| PathBuf::from(own));
    let apart = clips.filter(|dir| frames.as_deref().is_none_or(|f| !calc::same_path(f, dir)));
    std::iter::once(frames).chain(apart.map(Some)).collect()
}

#[cfg(test)]
#[path = "names_tests.rs"]
mod tests;
