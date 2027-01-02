//! จุดเดียวที่บอกทั้งโปรแกรมว่าไฟล์หนังเปลี่ยนชื่อ ย้าย ห่อใหม่ หรือถูกแก้จากในโปรแกรม (BUGS ข้อ 1212 · AUDIT encode ข้อ 108)
//! 🔴 ระบบใหม่ที่จำที่อยู่หรือเลขเรื่องของไฟล์ไว้เอง มาเติมที่นี่ งานที่ย้ายไฟล์เรียกแค่สองตัวนี้ ไม่ไล่บอกทีละระบบเอง
//! ไฟล์ที่ผู้ใช้ย้ายเองนอกโปรแกรม ตัวอ่านโฟลเดอร์จำได้ว่าเป็นเรื่องเดิมแล้วเรียก films_found_again (library/same_film.rs)
use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager};

use crate::app::actlog;
use crate::app::javmeta::follow;
use crate::app::library::{LibraryStore, Moved, Movie, id_of, relocate};
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::check::lookalike;
use crate::ocr::ocrwork;
use crate::vencode::{auto, queue, shelf};
use crate::{compare, filmtag, intro, scene};

/// ที่เดิมกับที่ใหม่ของไฟล์หนึ่งไฟล์ · เหมือนกันคือไฟล์ใหม่ทับชื่อเดิม
pub type Pair = (String, String);

/// ไฟล์พวกนี้ไปอยู่ที่ใหม่แล้ว เรียงตามลำดับที่ทำ · เรียกก่อนสั่งอ่านโฟลเดอร์ ระหว่างนั้นคลังยังรู้เลขเรื่องเดิม
pub fn files_moved(app: &AppHandle, pairs: &[Pair]) {
    if pairs.is_empty() {
        return;
    }
    let ends = settled(pairs);
    tell_places(app, pairs, &ends);
    tell_ids(app, &new_ids(app, &ends));
    relocate_films(app, &ends);
}

/// ตัวอ่านโฟลเดอร์เจอว่าเรื่องพวกนี้คือเรื่องเดิมที่ย้ายบ้านหรือได้เลขใหม่ เช่น คัดลอกทั้งคลังไปไดรฟ์ใหม่ · คลังตามไปแล้ว เหลือบอกระบบอื่น
pub fn films_found_again(app: &AppHandle, moved: &[Moved]) {
    let pairs: Vec<Pair> = moved
        .iter()
        .filter(|m| scene::key(&m.was_path) != scene::key(&m.path))
        .map(|m| (m.was_path.clone(), m.path.clone()))
        .collect();
    if !pairs.is_empty() {
        tell_places(app, &pairs, &pairs);
    }
    let ids = moved
        .iter()
        .filter(|m| m.was_id != m.id)
        .map(|m| (m.was_id.clone(), m.id.clone()));
    tell_ids(app, &ids.collect());
}

/// ระบบที่จำที่อยู่ไฟล์ · pairs ทุกต่อที่ย้าย ends ต้นทางกับปลายทางสุดท้าย
fn tell_places(app: &AppHandle, pairs: &[Pair], ends: &[Pair]) {
    shelf::followed(app, pairs);
    queue::followed(app, pairs);
    auto::followed(app, pairs);
    scene::followed(app, pairs);
    filmtag::followed(app, pairs);
    intro::followed(app, ends);
    ocrwork::followed(app, ends);
    compare::cmds::followed(app, ends);
    lookalike::followed(app, ends);
}

/// ระบบที่จำเลขเรื่อง
fn tell_ids(app: &AppHandle, new_ids: &HashMap<String, String>) {
    if new_ids.is_empty() {
        return;
    }
    lookalike::renumbered(app, new_ids);
    relabel(app, new_ids);
    follow::renumbered(app, new_ids);
    crate::cover::poster::oldcover::renumbered(app, new_ids);
}

/// เรื่องหนึ่งที่ย้ายแล้ว เลขเดิมกับเรื่องตอนนี้ · หน้าจอแทนใบเดิม ไม่ขึ้นเป็นสองใบระหว่างรออ่านโฟลเดอร์
#[derive(serde::Serialize, Clone)]
struct Replaced {
    was: String,
    movie: Movie,
}

/// คลังหนัง · ทำหลังบอกระบบอื่น เพราะระหว่างนั้นยังต้องหาเลขเดิมจากที่อยู่เดิม
fn relocate_films(app: &AppHandle, ends: &[Pair]) {
    let lib = app.state::<Arc<LibraryStore>>();
    let moves: Vec<Moved> = ends
        .iter()
        .map(|(from, to)| Moved {
            was_id: String::new(),
            was_path: from.clone(),
            id: id_of(Path::new(to)),
            path: to.clone(),
        })
        .collect();
    let gone = match lib.movies.lock_strict() {
        Ok(mut movies) => relocate(&mut movies, &moves),
        Err(why) => return actlog::note("จดที่อยู่ใหม่ของหนังในคลังไม่ได้", &why),
    };
    if gone.is_empty() {
        return;
    }
    let shown: Vec<Replaced> = gone
        .into_iter()
        .map(|(was, movie)| Replaced { was, movie })
        .collect();
    let _ = app.emit("movies-moved", &shown);
    if let Err(why) = lib.save() {
        let _ = app.emit("library-error", why);
    }
}

/// โปรแกรมแก้ไฟล์นี้เองโดยอยู่ที่เดิม เช่นใส่โปสเตอร์
pub fn file_edited(app: &AppHandle, path: &Path) {
    shelf::edited(app, path);
    queue::edited(app, path);
    auto::edited(app, path);
    let place = path.to_string_lossy().to_string();
    scene::edited(app, &place);
    let here = [(place.clone(), place)];
    intro::followed(app, &here);
    compare::cmds::followed(app, &here);
}

/// ย้ายหลายต่อเหลือต้นทางกับปลายทางสุดท้าย ใช้พร้อมกันได้ทุกคู่ แม้สองไฟล์สลับชื่อกันผ่านชื่อชั่วคราว
fn settled(pairs: &[Pair]) -> Vec<Pair> {
    let same = |a: &str, b: &str| scene::key(a) == scene::key(b);
    let mut ends: Vec<Pair> = vec![];
    for (from, to) in pairs {
        match ends.iter_mut().find(|(_, end)| same(end, from)) {
            Some((_, end)) => end.clone_from(to),
            None => ends.push((from.clone(), to.clone())),
        }
    }
    ends
}

/// เรื่องที่ห่อใหม่เป็นไฟล์ใหม่ของเรื่องเดิม เลขเดิมคู่กับเลขใหม่ · เปลี่ยนชื่อเฉย ๆ เลขไม่เปลี่ยน ไม่อยู่ในนี้
fn new_ids(app: &AppHandle, ends: &[Pair]) -> HashMap<String, String> {
    let library = app.state::<Arc<LibraryStore>>();
    let movies = library.movies.lock_peek();
    let ids: HashMap<String, &str> = movies
        .iter()
        .map(|m| (scene::key(&m.path), m.id.as_str()))
        .collect();
    let changed = ends.iter().filter_map(|(from, to)| {
        let (old, new) = (*ids.get(&scene::key(from))?, id_of(Path::new(to)));
        (old != new).then(|| (old.to_string(), new))
    });
    changed.collect()
}

/// ป้ายว่าเรื่องนี้อยู่คลังไหนที่ผู้ใช้ติดเองจากเมนูคลิกขวา จำด้วยเลขเรื่อง ไม่ตามไปแล้วเรื่องย้ายคลังเอง (BUGS ข้อ 1215)
/// หน้าจอได้ settings-moved แล้วอ่านค่าตั้งใหม่ ไม่งั้นติดป้ายครั้งหน้าส่งรายการเก่ามาทับ
fn relabel(app: &AppHandle, new_ids: &HashMap<String, String>) {
    let store = app.state::<SettingsStore>();
    let mut now = store.current.lock_or_recover();
    let mut next = now.clone();
    if !carry(&mut next.jav_scope_override, new_ids) {
        return;
    }
    if let Err(why) = store.save(&next) {
        actlog::note("ย้ายป้ายคลังตามไฟล์ที่ห่อใหม่ไม่ได้", &why);
        return;
    }
    *now = next;
    drop(now);
    let _ = app.emit("settings-moved", ());
}

/// คืนว่ามีป้ายไหนย้ายไหม
fn carry(labels: &mut BTreeMap<String, String>, new_ids: &HashMap<String, String>) -> bool {
    let moved: Vec<(String, String)> = new_ids
        .iter()
        .filter_map(|(old, new)| Some((new.clone(), labels.remove(old)?)))
        .collect();
    let any = !moved.is_empty();
    labels.extend(moved);
    any
}

#[cfg(test)]
#[path = "moved_tests.rs"]
mod tests;
