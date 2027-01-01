//! ไฟล์ข้างเคียงของหนัง ซับ .nfo และรูปแบบ Jellyfin ที่ชื่อขึ้นต้นเหมือนไฟล์หนัง · เปลี่ยนชื่อหนังทางไหนก็ใช้ตัวนี้พาตามไป (BUGS ข้อ 1526)
//! เดิมอยู่ใน javmeta/rename.rs ใช้เฉพาะตอนตั้งชื่อตามรหัส เปลี่ยนชื่อทีละเรื่องแล้วซับไม่ตามไป
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

use super::library::ACCEPTED;
use crate::cover::rename::move_no_replace;

/// คำท้ายชื่อไฟล์ข้างเคียงแบบ Jellyfin Kodi (ตามด้วยเลขได้ เช่น -fanart1 -poster-2)
const JELLYFIN_TAILS: [&str; 9] = [
    "poster",
    "fanart",
    "thumb",
    "landscape",
    "banner",
    "clearart",
    "clearlogo",
    "disc",
    "trailer",
];

const SUB_EXTS: [&str; 7] = ["srt", "ass", "ssa", "sup", "idx", "sub", "vtt"];

/// ไฟล์ข้างเคียงหนึ่งไฟล์ · tail ส่วนที่ต่อจากชื่อหนัง เช่น .th.srt
#[derive(Clone, Debug, PartialEq)]
pub struct Beside {
    pub path: PathBuf,
    pub tail: String,
    /// มีหนังชื่อเดียวกันอีกไฟล์ในโฟลเดอร์ ไฟล์นี้เป็นของทั้งสองไฟล์ ย้ายไปกับไฟล์เดียวไม่ได้
    pub shared: bool,
}

/// ไฟล์ข้างเคียงที่ไม่ได้ตามไป พร้อมเหตุผลให้ขึ้นจอ
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Left {
    pub name: String,
    pub why: String,
}

#[derive(Debug, Default, PartialEq)]
pub struct Followed {
    /// คู่ละ (ที่เดิม ที่ใหม่)
    pub moved: Vec<(String, String)>,
    pub left: Vec<Left>,
}

/// ส่วนท้ายชื่อไฟล์ (ต่อจากชื่อหนัง) ที่นับเป็นไฟล์ข้างเคียง
/// .nfo · ซับ .srt .ass ฯลฯ มีส่วนภาษาหรือป้ายคั่นจุดข้างหน้าได้ เช่น .th.srt .Text1.th.srt .forced.en.ass · -poster.* -landscape.*
/// (BUGS ข้อ 365.3 · เดิมรับแค่ .srt ตรง ๆ ซับ .th.srt ที่โปรแกรมนี้ส่งออกเองไม่ถูกย้ายตอนเปลี่ยนชื่อ)
pub fn is_sidecar_tail(tail: &str) -> bool {
    let low = tail.to_lowercase();
    // .nfo.bak มาจากปุ่มส่งออก .nfo ของโปรแกรมเอง
    if low == ".nfo" || low == ".nfo.bak" {
        return true;
    }
    // เดิมรับแค่ -poster -landscape ไฟล์อื่นไม่ย้ายตามตอนตั้งชื่อใหม่ (AUDIT-2026-12-12 ข้อ 30 · BUGS ข้อ 450.3)
    // ปุ่มบันทึก PNG ของโปรแกรมต่อเลขเป็น -poster-2
    if let Some(rest) = low.strip_prefix('-')
        && let Some((kind, ext)) = rest.split_once('.')
    {
        let base = kind
            .trim_end_matches(|c: char| c.is_ascii_digit())
            .trim_end_matches('-');
        return JELLYFIN_TAILS.contains(&base)
            && !ext.is_empty()
            && !ext.contains('.')
            && ext.chars().all(|c| c.is_ascii_alphanumeric());
    }
    let Some(rest) = low.strip_prefix('.') else {
        return false;
    };
    let parts: Vec<&str> = rest.split('.').collect();
    let Some((ext, mid)) = parts.split_last() else {
        return false;
    };
    if !SUB_EXTS.contains(ext) {
        return false;
    }
    // ป้ายข้างหน้าสั้น ไม่มีช่องว่าง ไม่เกิน 3 ช่วง กันไปจับไฟล์ของหนังเรื่องอื่นที่ชื่อขึ้นต้นเหมือนกัน
    mid.len() <= 3
        && mid.iter().all(|m| {
            !m.is_empty()
                && m.len() <= 12
                && m.chars()
                    .all(|c| c.is_alphanumeric() || c == '-' || c == '_')
        })
}

fn video_stem(path: &Path) -> Option<String> {
    let ext = path.extension()?.to_str()?.to_lowercase();
    let stem = path.file_stem()?.to_str()?.to_lowercase();
    ACCEPTED.contains(&ext.as_str()).then_some(stem)
}

/// หาไฟล์ข้างเคียงที่ชื่อขึ้นต้นตรงกับไฟล์หนัง (เช่น .srt .th.srt .ass .nfo -poster.jpg -landscape.jpg)
/// เทียบหัวชื่อแบบไม่สนตัวพิมพ์ทีละตัวอักษร (เดิมตัดด้วยความยาวไบต์หลังแปลงตัวเล็ก ชื่อที่ตัวเล็กยาวไม่เท่าเดิมอาจตัดผิดหรือพัง รายงานข้อ 8)
/// ซับของหนังอีกเรื่องที่ชื่อต่อจากเรื่องนี้ (มีไฟล์วิดีโอชื่อ stem + ป้าย อยู่ในโฟลเดอร์) ไม่นับ
pub fn find(movie: &Path) -> Vec<Beside> {
    let (Some(dir), Some(stem)) = (movie.parent(), movie.file_stem().and_then(|s| s.to_str()))
    else {
        return vec![];
    };
    let low = stem.to_lowercase();
    let files: Vec<PathBuf> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p != movie && p.is_file())
        .collect();
    let videos: HashSet<String> = files.iter().filter_map(|p| video_stem(p)).collect();
    let shared = videos.contains(&low);
    let mut out = vec![];
    for path in files {
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let head: String = name.chars().take(stem.chars().count()).collect();
        let Some(tail) = name.get(head.len()..).filter(|t| !t.is_empty()) else {
            continue;
        };
        if head.to_lowercase() != low || !is_sidecar_tail(tail) {
            continue;
        }
        // ".5.srt" ของหนัง "<stem>.5.mkv" เป็นของเรื่องนั้น ไม่ใช่ของเรื่องนี้
        let label = tail.rsplit_once('.').map_or("", |(a, _)| a);
        let of_another = !label.is_empty()
            && !tail.starts_with('-')
            && videos.contains(&format!("{low}{}", label.to_lowercase()));
        if !of_another {
            out.push(Beside {
                tail: tail.to_string(),
                shared,
                path,
            });
        }
    }
    out
}

/// ชื่อใหม่ของไฟล์ข้างเคียงนี้ กับเหตุที่ไปไม่ได้
fn way(one: &Beside, movie: &Path) -> (PathBuf, Option<&'static str>) {
    let stem = movie.file_stem().unwrap_or_default().to_string_lossy();
    let to = movie.with_file_name(format!("{stem}{}", one.tail));
    let why = if one.shared {
        Some("มีหนังชื่อเดียวกันอีกไฟล์ใช้อยู่")
    } else if to.exists() && !crate::cover::link::same_file(&one.path, &to) {
        Some("มีไฟล์ชื่อนี้อยู่แล้ว")
    } else {
        None
    };
    (to, why)
}

fn name_of(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string()
}

/// ดูล่วงหน้าว่าไฟล์ไหนจะไม่ตามไป
pub fn would_stay(files: &[Beside], movie: &Path) -> Vec<Left> {
    let stays = files.iter().filter_map(|one| {
        Some(Left {
            name: name_of(&one.path),
            why: way(one, movie).1?.into(),
        })
    });
    stays.collect()
}

/// หนังเปลี่ยนชื่อเป็น movie แล้ว พาไฟล์ข้างเคียงตามไป · ไปไม่ได้อยู่ที่เดิมพร้อมบอกเหตุผล ไม่เขียนทับของใคร
pub fn follow(files: &[Beside], movie: &Path) -> Followed {
    let mut out = Followed::default();
    for one in files {
        let (to, blocked) = way(one, movie);
        if to == one.path {
            continue;
        }
        let moved = match blocked {
            Some(why) => Err(why.to_string()),
            None => move_no_replace(&one.path, &to).map_err(|p| p.title),
        };
        match moved {
            Ok(()) => out.moved.push((
                one.path.to_string_lossy().to_string(),
                to.to_string_lossy().to_string(),
            )),
            Err(why) => out.left.push(Left {
                name: name_of(&one.path),
                why,
            }),
        }
    }
    out
}

#[cfg(test)]
#[path = "beside_tests.rs"]
mod tests;
