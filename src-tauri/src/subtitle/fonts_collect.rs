//! เก็บไฟล์ฟอนต์ที่ซับ ASS ใช้ไว้ในโฟลเดอร์ fonts ข้างไฟล์ซับ ส่งซับให้คนอื่นหรือเปิดเครื่องอื่นแล้วหน้าตาเหมือนเดิม
//! แบบ Fonts Collector ของ Aegisub (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 170) · หน้าเสียงและซับกับหน้าแก้ซับหาฟอนต์จากโฟลเดอร์นี้อยู่แล้ว
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::AppHandle;

use super::{FontWant, ass_font_wants, find_styled, font_faces};

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Collected {
    /// ไฟล์ฟอนต์ที่อยู่ในโฟลเดอร์แล้ว ทั้งที่เพิ่งคัดลอกและที่มีอยู่ก่อน
    pub files: usize,
    /// ฟอนต์ที่หาไฟล์ไม่เจอ
    pub lost: Vec<String>,
}

/// ฟอนต์ในโฟลเดอร์ที่ดึงจากไฟล์แนบของหนัง ใช้เมื่อเครื่องนี้ไม่ได้ลงไว้
fn from_film(dir: Option<&Path>, want: &FontWant) -> Option<PathBuf> {
    std::fs::read_dir(dir?)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .find(|p| font_faces(p).iter().any(|f| want.matches(f)))
}

fn collect(sub: &Path, text: &str, film: Option<&Path>) -> Result<Collected, String> {
    let folder = sub.parent().ok_or("หาโฟลเดอร์ของซับไม่เจอ")?.join("fonts");
    let mut lost = vec![];
    let mut found: Vec<PathBuf> = vec![];
    for want in ass_font_wants(text) {
        let here = find_styled(sub, std::slice::from_ref(&want))
            .into_iter()
            .find_map(|h| h.file.map(PathBuf::from));
        match here.or_else(|| from_film(film, &want)) {
            Some(f) if !found.contains(&f) => found.push(f),
            None => lost.push(want.label()),
            Some(_) => {}
        }
    }
    if !found.is_empty() {
        std::fs::create_dir_all(&folder).map_err(|e| format!("สร้างโฟลเดอร์ fonts ไม่ได้ {e}"))?;
    }
    for f in &found {
        copy_in(f, &folder)?;
    }
    Ok(Collected {
        files: found.len(),
        lost,
    })
}

/// คัดลอกเข้าโฟลเดอร์ ไม่ทับไฟล์ชื่อเดียวกันที่เนื้อไม่เหมือน
fn copy_in(font: &Path, folder: &Path) -> Result<(), String> {
    if font.parent() == Some(folder) {
        return Ok(());
    }
    let name = |n: usize| {
        let stem = font.file_stem().unwrap_or_default().to_string_lossy();
        let ext = font.extension().unwrap_or_default().to_string_lossy();
        folder.join(if n == 1 {
            format!("{stem}.{ext}")
        } else {
            format!("{stem} ({n}).{ext}")
        })
    };
    let why = |e: std::io::Error| format!("คัดลอกฟอนต์ {} ไม่ได้ {e}", font.display());
    let body = std::fs::read(font).map_err(why)?;
    for n in 1.. {
        let to = name(n);
        match std::fs::read(&to) {
            Ok(old) if old == body => return Ok(()),
            Ok(_) => {}
            Err(_) => return std::fs::write(&to, &body).map_err(why),
        }
    }
    Ok(())
}

/// path ไฟล์ซับที่บันทึกแล้ว · movie หนังของซับนี้ ใช้ฟอนต์ที่แนบในหนังเมื่อเครื่องไม่มี
#[tauri::command]
pub async fn sub_fonts_collect(
    app: AppHandle,
    path: String,
    movie: Option<String>,
) -> Result<Collected, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (tools, work) = crate::merge::inspect::tools_of(&app)?;
        let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
        let text = crate::subtitle::subs::decode_text(&bytes).0;
        let film = movie.as_deref().map(Path::new);
        let film = crate::subtitle::subshot::paint_fonts(&tools, &work, film, None)?;
        collect(Path::new(&path), &text, film.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "fonts_collect_tests.rs"]
mod tests;
