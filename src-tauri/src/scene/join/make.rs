//! รวมฉากเป็นไฟล์เดียวแบบไม่เข้ารหัสใหม่จนตรวจผ่าน (BUGS ข้อ 1112 · แผน encode ชั้น 2.5) · ไม่รู้จัก Tauri เทสเรียกเองได้
//! ตัดทีละฉากลงโฟลเดอร์ชั่วคราว ตรวจกับหนัง แล้วต่อ · ฉากที่ใช้ซ้ำตัดครั้งเดียว
use std::collections::{HashMap, HashSet};
use std::path::Path;

use super::super::cut::check;
use super::super::cut::copy::{self, Dress, Film};
use super::super::cut::film::parts_of;
use super::super::cut::make::{Folder, gone, room, settle, share};
use super::super::cut::{Slice, source_of};
use super::super::shots::Miss;
use super::Joined;
use super::paste::{self, Piece, Trim};
use super::plan::{Shot, plan, slices};
use crate::vencode::Ctx;
use crate::vencode::scratch::Scratch;

/// ส่วนของงานที่แต่ละขั้นใช้ ตัด แล้วต่อ ที่เหลือคือตรวจ
const CUTTING: f64 = 0.55;
const PASTING: f64 = 0.3;

/// cover คือหน้าปกของฉากแรก · done ได้ 0 ถึง 1
pub fn make(
    shots: &[Shot],
    cover: Option<&Path>,
    (dir, name): (&Path, &str),
    cx: &Ctx,
    done: &dyn Fn(f64),
) -> Result<Joined, Miss> {
    let films = || shots.iter().map(Shot::path);
    let plan = plan(cx.tools, shots);
    if !plan.ok {
        let why: Vec<String> = plan.why.into_iter().map(|w| w.text).collect();
        return Err(gone(Miss::Broken(why.join(" ")), films()));
    }
    let made = (|| {
        let slices: Vec<Slice> = slices(cx.tools, shots)
            .into_iter()
            .collect::<Result<_, _>>()
            .map_err(Miss::Broken)?;
        let folder = Folder::open(dir)?;
        let scratch = Scratch::new(dir, name, cx.work).map_err(Miss::Broken)?;
        let pieces = cut_all(shots, &slices, (cx, &scratch), &|v| done(v * CUTTING))?;
        let trim = Trim {
            fonts: fonts_of(shots, cx.tools)?,
            cover: cover.filter(|file| file.is_file()),
        };
        let file = paste::run(&pieces, &trim, (cx, &scratch), &|v| {
            done(CUTTING + v * PASTING);
        })?;
        let frames = paste::check(cx.tools, &pieces, &file)?.len() as u64;
        if (cx.stop)() {
            return Err(Miss::Stopped);
        }
        let file = settle(&file, dir, name)?;
        folder.keep();
        Ok(Joined {
            bytes: file.metadata().map_or(0, |m| m.len()),
            path: copy::text(&file),
            frames,
            seconds: pieces.iter().map(|p| p.seconds).sum(),
        })
    })();
    made.map_err(|miss| gone(miss, films()))
        .inspect(|_| done(1.0))
}

/// ฟอนต์ของซับ ASS มาจากหนังทุกเรื่องในชุด ฟอนต์เดียวกันเอาครั้งเดียว · เรื่องที่ไม่มีอะไรเพิ่มไม่อยู่ในรายการ
/// เดิมเอาจากเรื่องแรกเรื่องเดียว ป้ายในฉากของเรื่องหลังได้ฟอนต์แทน (BUGS ข้อ 1532)
fn fonts_of<'a>(shots: &'a [Shot], tools: &Path) -> Result<Vec<(&'a Path, Vec<u64>)>, Miss> {
    let (mut films, mut have) = (HashSet::new(), HashSet::new());
    let mut all = vec![];
    for film in shots.iter().map(Shot::path).filter(|f| films.insert(*f)) {
        let parts = parts_of(tools, film).map_err(Miss::Broken)?;
        let new = parts.fonts.iter().filter(|f| have.insert(f.print.clone()));
        let streams: Vec<u64> = new.map(|f| f.stream).collect();
        if !streams.is_empty() {
            all.push((film, streams));
        }
    }
    Ok(all)
}

fn cut_all(
    shots: &[Shot],
    slices: &[Slice],
    (cx, scratch): (&Ctx, &Scratch),
    done: &dyn Fn(f64),
) -> Result<Vec<Piece>, Miss> {
    let whole: f64 = slices.iter().map(Slice::seconds).sum();
    let mut need = 0;
    for (shot, slice) in shots.iter().zip(slices) {
        let info = source_of(cx.tools, &shot.film).map_err(Miss::Broken)?;
        need += share(&info, slice);
    }
    // ชิ้นที่ตัดกับไฟล์รวมอยู่พร้อมกันตอนต่อ
    room(scratch.dir(), need * 2)?;
    let mut known: HashMap<&str, Piece> = HashMap::new();
    let mut pieces = vec![];
    let mut passed = 0.0;
    for (n, (shot, slice)) in shots.iter().zip(slices).enumerate() {
        if let Some(piece) = known.get(shot.id.as_str()) {
            pieces.push(piece.clone());
        } else {
            let info = shot.film(cx.tools, shots).map_err(Miss::Broken)?;
            let parts = parts_of(cx.tools, shot.path()).map_err(Miss::Broken)?;
            let film = Film {
                info: &info,
                parts: &parts,
            };
            let name = format!("partial-piece{n}.mkv");
            let file = copy::run(film, slice, Dress::Bare, (cx, scratch, &name), &|v| {
                done((passed + slice.seconds() * v) / whole);
            })?;
            check::check(cx.tools, shot.path(), slice, &file)?;
            let piece = Piece {
                file,
                seconds: slice.seconds(),
            };
            known.insert(&shot.id, piece.clone());
            pieces.push(piece);
        }
        if (cx.stop)() {
            return Err(Miss::Stopped);
        }
        passed += slice.seconds();
    }
    Ok(pieces)
}

#[cfg(test)]
#[path = "make_tests.rs"]
mod tests;
