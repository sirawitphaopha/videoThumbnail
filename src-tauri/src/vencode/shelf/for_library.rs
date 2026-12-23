//! บอกตัวอ่านโฟลเดอร์ว่าไฟล์ไหนโปรแกรมแปลงเอง และไฟล์ไหนกดขึ้นชั้นไว้ (BUGS ข้อ 1105 · app/library/encoded.rs)
use std::path::PathBuf;
use std::sync::Arc;

use tauri::{AppHandle, Manager};

use super::super::history::Encoded;
use super::films::Films;
use super::{cmds, key, line};
use crate::app::actlog;
use crate::app::library::{EncodeTag, Encodes, LibraryStore, Movie, Shown};
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

/// ค่าตั้งที่ใช้เลือกโฟลเดอร์ของเรื่องที่หาต้นทางในคลังไม่เจอ
pub(super) struct Folders {
    /// โฟลเดอร์เก็บไฟล์ที่แปลง
    pub made: String,
    pub normal: Vec<String>,
    pub adult: Vec<String>,
}

/// อ่านรายการไม่ได้ ใช้ป้ายที่คลังจำไว้ เรื่องที่ขึ้นชั้นแล้วยังอยู่ ไม่ถือว่าไม่เคยแปลงอะไร
pub fn for_library(app: &AppHandle) -> Encodes {
    let folders = {
        let set = app.state::<SettingsStore>();
        let set = set.current.lock_or_recover();
        Folders {
            made: set.encode.dir.clone(),
            normal: set.folders.clone(),
            adult: set.adult_folders.clone(),
        }
    };
    let made = cmds::history_file(app).and_then(|file| super::super::history::all(&file));
    if let Err(why) = &made {
        actlog::note("อ่านรายการไฟล์ที่แปลงไม่ได้ ชั้นวางใช้ป้ายเดิม", why);
    }
    let library = app.state::<Arc<LibraryStore>>();
    let movies = library.movies.lock_peek();
    match made {
        Ok(all) => from_history(&all, &movies, folders),
        Err(_) => from_tags(&movies, folders),
    }
}

pub(super) fn from_history(all: &[Encoded], movies: &[Movie], folders: Folders) -> Encodes {
    let films = Films::of(movies);
    let shown = all.iter().filter(|e| e.on_shelf).map(|e| Shown {
        path: PathBuf::from(&e.path),
        root: films
            .source_of(e)
            .map_or_else(|| folders.home_of(e), |film| film.root.clone()),
        tag: EncodeTag {
            id: e.id.clone(),
            again: e.times,
            line: line::short(&e.spec),
            adult: e.adult,
        },
    });
    Encodes {
        shown: shown.collect(),
        made: all.iter().map(|e| e.path.clone()).collect(),
        dir: folders.made,
    }
}

pub(super) fn from_tags(movies: &[Movie], folders: Folders) -> Encodes {
    let tagged = movies.iter().filter_map(|m| Some((m, m.encode.clone()?)));
    let shown: Vec<Shown> = tagged
        .map(|(m, tag)| Shown {
            path: PathBuf::from(&m.path),
            root: m.root.clone(),
            tag,
        })
        .collect();
    let path = |s: &Shown| s.path.to_string_lossy().to_string();
    Encodes {
        made: shown.iter().map(path).collect(),
        shown,
        dir: folders.made,
    }
}

impl Folders {
    /// โฟลเดอร์ของชั้นที่ครอบต้นฉบับ ไม่มีใช้โฟลเดอร์แรกของคลังนั้น
    fn home_of(&self, e: &Encoded) -> String {
        let [own, other] = if e.adult {
            [&self.adult, &self.normal]
        } else {
            [&self.normal, &self.adult]
        };
        let src = key(&e.src);
        let covers = |folder: &&String| {
            let folder = key(folder);
            let inside = src.strip_prefix(folder.trim_end_matches('\\'));
            !folder.is_empty() && inside.is_some_and(|rest| rest.starts_with('\\'))
        };
        // โฟลเดอร์ย่อยที่ตั้งเป็นชั้นแยกไว้ ใกล้ไฟล์กว่าโฟลเดอร์แม่
        let closest = own
            .iter()
            .chain(other)
            .filter(covers)
            .max_by_key(|f| f.len());
        closest
            .or(own.first())
            .or(other.first())
            .cloned()
            .unwrap_or_default()
    }
}

#[cfg(test)]
#[path = "for_library_tests.rs"]
mod tests;
