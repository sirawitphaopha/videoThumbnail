//! เปิดไฟล์ที่จะเทียบ อ่านข้อมูล เดาว่าไฟล์ไหนเป็นต้นฉบับ และบอกระยะที่รู้อยู่แล้ว (แผน encode ชั้น 4.1 · รายงานข้อ 14.10.3)
//! ไฟล์ที่เปิดไม่ได้ไม่ทำให้ไฟล์อื่นเปิดไม่ได้ เหตุผลอยู่ใน notes
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::thread::ScopedJoinHandle;

use serde::Serialize;

use super::film::Film;
use super::glow::hdr_name;
use super::known::{Origin, Origins};
use super::store::{Store, print_of};
use super::{CompareFile, Facts, Kind, Sure, key};
use crate::vencode::spec::EncodeSpec;

#[derive(Debug, Default, Serialize)]
pub struct Opened {
    pub files: Vec<CompareFile>,
    /// ที่อยู่ของต้นฉบับ
    pub base: String,
    pub notes: Vec<String>,
}

pub type ReadFilm<'a> = &'a (dyn Fn(&str) -> Result<Film, String> + Sync);
/// ค่าที่ใช้เข้ารหัสแบบย่อ จากที่จดไว้ตอนแปลง หรือที่ตัวเข้ารหัสฝังไว้ในไฟล์
pub type LineOf<'a> = &'a (dyn Fn(&Path, Option<&EncodeSpec>) -> String + Sync);

/// ของรอบตัวที่ใช้ตอบ
pub struct Around<'a> {
    pub tools: &'a Path,
    pub read: ReadFilm<'a>,
    pub line: LineOf<'a>,
    /// เลขเรื่องบนชั้นตามที่อยู่
    pub ids: &'a HashMap<String, String>,
    pub origins: &'a Origins,
    pub links: &'a Store,
}

struct Read {
    film: Film,
    line: String,
}

impl Read {
    fn new(path: &str, around: &Around) -> Result<Self, String> {
        let film = (around.read)(path)?;
        let spec = around.origins.of_film(&film).and_then(|o| o.spec.as_ref());
        let line = (around.line)(&film.path, spec);
        Ok(Self { film, line })
    }
}

pub fn open(paths: &[String], around: &Around) -> Opened {
    let mut seen = HashSet::new();
    let paths: Vec<&String> = paths.iter().filter(|p| seen.insert(key(p))).collect();
    let read: Vec<Result<Read, String>> = std::thread::scope(|s| {
        let one = |path: &&String| {
            let path = (*path).clone();
            s.spawn(move || Read::new(&path, around))
        };
        let all: Vec<_> = paths.iter().map(one).collect();
        let done = all.into_iter().map(ScopedJoinHandle::join);
        done.map(|r| r.unwrap_or_else(|_| Err("อ่านไฟล์นี้ไม่ได้".into())))
            .collect()
    });
    let mut notes = vec![];
    let mut films = vec![];
    for (path, read) in paths.iter().zip(read) {
        match read {
            Ok(read) => films.push(read),
            Err(why) => {
                let name = Path::new(path).file_name().unwrap_or_default();
                notes.push(format!("เปิด {} ไม่ได้ {why}", name.to_string_lossy()));
            }
        }
    }
    let Some(base) = original(&films, around.origins) else {
        return Opened {
            notes,
            ..Opened::default()
        };
    };
    Opened {
        files: films.iter().map(|r| file(r, base, around)).collect(),
        base: base.info.path.clone(),
        notes,
    }
}

/// ไฟล์ที่ไฟล์อื่นในชุดแปลงมาจากมัน แล้วความละเอียดสูงสุด แล้วบิตเรตสูงสุด · ไฟล์ที่ตัดมาแค่ช่วงเดียวเป็นได้เมื่อไม่มีไฟล์อื่น
fn original<'a>(films: &'a [Read], origins: &Origins) -> Option<&'a Film> {
    let kind = |f: &Film| origins.of_film(f).map(|o| o.kind);
    let rank = |f: &Film| {
        let size = f.size();
        (
            origins.is_source(f) && kind(f).is_none(),
            kind(f) != Some(Kind::Cut),
            u64::from(size.width) * u64::from(size.height),
            kbps(f),
        )
    };
    let films = films.iter().map(|r| &r.film);
    // เท่ากันหมดเอาไฟล์ที่มาก่อน
    films.rev().max_by_key(|f| rank(f))
}

fn file(read: &Read, base: &Film, around: &Around) -> CompareFile {
    let film = &read.film;
    let path = &film.info.path;
    let is_base = *path == base.info.path;
    let (offset, sure) = if is_base {
        (0.0, Sure::Known)
    } else {
        distance(film, base, around).unwrap_or_default()
    };
    let made: Option<&Origin> = around.origins.of_film(film);
    let name = Path::new(path).file_stem().unwrap_or_default();
    let source = is_base || around.origins.is_source(film);
    CompareFile {
        id: around.ids.get(&key(path)).cloned(),
        label: made
            .and_then(|o| o.label.clone())
            .unwrap_or_else(|| name.to_string_lossy().to_string()),
        kind: made.map_or(if source { Kind::Original } else { Kind::Other }, |o| {
            o.kind
        }),
        offset,
        sure,
        facts: facts(read),
        path: path.clone(),
    }
}

/// ที่ผู้ใช้หรือโปรแกรมเคยจับไว้มาก่อน แล้วค่อยที่รู้จากการแปลง
fn distance(film: &Film, base: &Film, around: &Around) -> Option<(f64, Sure)> {
    let kept = print_of(&base.path)
        .zip(print_of(&film.path))
        .and_then(|(base, film)| around.links.linked(&base, &film));
    kept.or_else(|| {
        let known = around.origins.between(around.tools, base, film)?;
        Some((known, Sure::Known))
    })
}

fn facts(read: &Read) -> Facts {
    let film = &read.film;
    let (video, size) = (&film.info.video, film.size());
    Facts {
        codec: video.codec.clone(),
        width: size.width,
        height: size.height,
        fps: video.fps,
        bits: video.bits,
        hdr: hdr_name(&video.hdr).into(),
        kbps: kbps(film),
        size: film.info.size,
        line: read.line.clone(),
    }
}

/// บิตเรตของภาพ · ไฟล์ไม่ได้จดไว้ คิดจากขนาดไฟล์แล้วลบเสียงที่รู้ออก เสียง FLAC หลายแทร็กจะได้ไม่ทำให้ดูเหมือนภาพดีกว่า
fn kbps(film: &Film) -> u64 {
    if let Some(bits) = film.info.video.bitrate {
        return bits / 1000;
    }
    if film.duration() <= 0.0 {
        return 0;
    }
    let sound: u64 = film.info.audio.iter().filter_map(|a| a.bitrate).sum();
    let all = film.info.size as f64 * 8.0 / film.duration();
    ((all - sound as f64).max(0.0) / 1000.0).round() as u64
}

#[cfg(test)]
#[path = "open_tests.rs"]
mod tests;
