//! จุดเดียวที่บอกทั้งโปรแกรมว่าไฟล์หนังเปลี่ยนชื่อ ย้าย ห่อใหม่ หรือถูกแก้จากในโปรแกรม (BUGS ข้อ 1212 · AUDIT encode ข้อ 108)
//! 🔴 ระบบใหม่ที่จำที่อยู่หรือเลขเรื่องของไฟล์ไว้เอง มาเติมที่นี่ งานที่ย้ายไฟล์เรียกแค่สองตัวนี้ ไม่ไล่บอกทีละระบบเอง
//! ไฟล์ที่ผู้ใช้ย้ายใน Explorer ไม่ผ่านที่นี่ แต่ละระบบหาเองตอนอ่านโฟลเดอร์
use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager};

use crate::app::actlog;
use crate::app::library::{LibraryStore, id_of};
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::check::lookalike;
use crate::vencode::{auto, queue, shelf};
use crate::{filmtag, intro, scene};

/// ที่เดิมกับที่ใหม่ของไฟล์หนึ่งไฟล์ · เหมือนกันคือไฟล์ใหม่ทับชื่อเดิม
pub type Pair = (String, String);

/// ไฟล์พวกนี้ไปอยู่ที่ใหม่แล้ว เรียงตามลำดับที่ทำ · เรียกก่อนสั่งอ่านโฟลเดอร์ ระหว่างนั้นคลังยังรู้เลขเรื่องเดิม
pub fn files_moved(app: &AppHandle, pairs: &[Pair]) {
    if pairs.is_empty() {
        return;
    }
    shelf::followed(app, pairs);
    queue::followed(app, pairs);
    auto::followed(app, pairs);
    scene::followed(app, pairs);
    filmtag::followed(app, pairs);
    let ends = settled(pairs);
    intro::followed(app, &ends);
    let new_ids = new_ids(app, &ends);
    if !new_ids.is_empty() {
        lookalike::renumbered(app, &new_ids);
        relabel(app, &new_ids);
    }
}

/// โปรแกรมแก้ไฟล์นี้เองโดยอยู่ที่เดิม เช่นใส่โปสเตอร์
pub fn file_edited(app: &AppHandle, path: &Path) {
    shelf::edited(app, path);
    queue::edited(app, path);
    auto::edited(app, path);
    let place = path.to_string_lossy().to_string();
    intro::followed(app, &[(place.clone(), place)]);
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
