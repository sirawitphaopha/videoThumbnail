//! ประกอบรายการของชั้นไฟล์ที่แปลง ใหม่ไปเก่า (BUGS ข้อ 1105)
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use super::super::history::Encoded;
use super::covers::{Album, KeptCover, Picture};
use super::films::Films;
use super::presence::Away;
use super::{EncodedItem, line};

/// ของรอบตัวที่ใช้ประกอบรายการ
pub struct Around<'a> {
    pub films: &'a Films,
    pub covers: &'a Album<'a>,
    /// โฟลเดอร์ปกขนาดเต็ม
    pub covers_dir: &'a Path,
}

/// ทุกไฟล์ที่ต้องถามว่ายังอยู่ไหม
pub fn paths(all: &[&Encoded]) -> HashSet<PathBuf> {
    let both = all.iter().flat_map(|e| [&e.path, &e.src]);
    both.map(PathBuf::from).collect()
}

pub fn items(all: &[&Encoded], around: &Around, seen: &HashMap<PathBuf, Away>) -> Vec<EncodedItem> {
    let mut items: Vec<EncodedItem> = all.iter().map(|e| item(e, around, seen)).collect();
    // เวลาเท่ากันเอาตัวที่จดทีหลังขึ้นก่อน
    items.reverse();
    items.sort_by_key(|i| std::cmp::Reverse(i.at));
    items
}

fn item(e: &Encoded, around: &Around, seen: &HashMap<PathBuf, Away>) -> EncodedItem {
    let film = around.films.source_of(e);
    let away = |path: &str| seen.get(Path::new(path)).copied().unwrap_or(Away::Slow);
    let (src_away, away) = (away(&e.src), away(&e.path));
    // ไฟล์ที่รวมหลายฉากใช้ปกของตัวเอง ซึ่งคือหน้าปกของฉากแรก
    let own = around.covers.of_encoded(e).filter(|_| e.joined);
    let own = own.map(|kept| picture(kept, around));
    let cover = own.or_else(|| around.films.cover_for(e));
    let cover = cover.or_else(|| kept_cover(e, around));
    let took = e.result.took;
    EncodedItem {
        id: e.id.clone(),
        at: e.at,
        title: e.title.clone(),
        adult: e.adult,
        src: e.src.clone(),
        src_size: e.src_size,
        src_here: src_away == Away::No,
        src_away,
        movie: film.map(|f| f.id.clone()).or_else(|| e.movie.clone()),
        movie_here: film.is_some(),
        path: e.path.clone(),
        size: e.result.total(),
        here: away == Away::No,
        away,
        cover_aspect: cover.as_ref().and_then(|c| c.aspect),
        cover: cover.map(|c| c.path),
        times: e.times,
        on_shelf: e.on_shelf,
        preset: e.preset.clone(),
        preset_name: e.preset_name.clone(),
        line: line::short(&e.spec),
        duration: e.result.duration,
        took,
        fps: if took > 0.0 {
            e.result.frames as f64 / took
        } else {
            0.0
        },
        damaged: e.result.damaged,
        cut: e.cut.is_some() || e.joined,
        trashed: e.trashed,
    }
}

/// คลังไม่มีปกให้ · ปกเต็มของต้นทางก่อน แล้วปกที่ฝังในไฟล์ที่แปลง
fn kept_cover(e: &Encoded, around: &Around) -> Option<Picture> {
    let covers = around.covers;
    let kept = covers.of_source(e).or_else(|| covers.of_encoded(e))?;
    Some(picture(kept, around))
}

fn picture(kept: &KeptCover, around: &Around) -> Picture {
    let path = around.covers_dir.join(&kept.file);
    Picture {
        path: path.to_string_lossy().to_string(),
        aspect: Some(kept.aspect),
    }
}

#[cfg(test)]
#[path = "list_tests.rs"]
mod tests;
