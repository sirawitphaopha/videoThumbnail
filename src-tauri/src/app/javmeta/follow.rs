//! ข้อมูลหนังผู้ใหญ่กับทะเบียนปกตามเรื่องเดิมไป เมื่อเลขประจำไฟล์เปลี่ยน (BUGS ข้อ 1518)
//! ห่อเป็น MKV รวมซับ หรือคัดลอกไปไดรฟ์ใหม่ Windows ให้เลขใหม่ทุกครั้ง เดิมข้อมูลค้างอยู่ที่เลขเก่า จอเหมือนไม่เคยดึง
//! renumbered รู้ว่าเลขไหนไปเป็นเลขไหน (app/moved.rs บอก) · adopt เก็บตกแถวที่ค้างจากรุ่นก่อน จับด้วยรหัสในชื่อไฟล์

use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager};

use super::covers::CoverRec;
use super::{JavMeta, JavMetaStore, covers_store};
use crate::app::actlog;
use crate::app::library::Movie;
use crate::app::lock::LockExt;
use crate::media::javcode::parse_code;

type NewIds = HashMap<String, String>;

/// ย้ายแถวไปเลขใหม่ · เลขใหม่มีข้อมูลอยู่แล้วไม่ทับ · คืนจำนวนเรื่องที่ย้าย
/// ถอนทุกแถวที่ต้องย้ายก่อนแล้วค่อยใส่ เลขที่ต่อกันเป็นทอดหรือสลับกันจึงไม่ขวางกันเอง (BUGS ข้อ 1534)
fn carry_rows(map: &mut BTreeMap<String, JavMeta>, ids: &NewIds) -> usize {
    let mut aimed = HashSet::new();
    let moves = ids.iter().filter(|(old, new)| old != new);
    let mut taken: Vec<_> = moves
        .filter(|(old, new)| map.contains_key(*old) && aimed.insert(*new))
        .collect::<Vec<_>>()
        .into_iter()
        .filter_map(|(old, new)| Some((old, new, map.remove(old)?)))
        .collect();
    // ปลายทางมีแถวที่ไม่ได้ย้าย คืนที่เดิม ซึ่งอาจเป็นปลายทางของแถวอื่นอีกต่อหนึ่ง
    while let Some(at) = taken.iter().position(|(_, new, _)| map.contains_key(*new)) {
        let (old, _, row) = taken.swap_remove(at);
        map.insert(old.clone(), row);
    }
    let n = taken.len();
    for (_, new, mut row) in taken {
        row.movie_id.clone_from(new);
        map.insert(new.clone(), row);
    }
    n
}

/// เลขเรื่องในทะเบียนปก · คืนว่ามีอะไรเปลี่ยนไหม
fn carry_covers(all: &mut BTreeMap<String, CoverRec>, ids: &NewIds) -> bool {
    let mut any = false;
    for rec in all.values_mut() {
        for id in std::iter::once(&mut rec.movie_id).chain(rec.movie_ids.iter_mut()) {
            if let Some(new) = ids.get(id.as_str()).filter(|new| *new != id) {
                id.clone_from(new);
                any = true;
            }
        }
        let mut seen = HashSet::new();
        rec.movie_ids.retain(|id| seen.insert(id.clone()));
    }
    any
}

/// แถวที่ไม่มีหนังเรื่องไหนใช้ คู่กับหนังที่ยังไม่มีข้อมูลและรหัสในชื่อไฟล์ตรงกัน · ต้องหนึ่งต่อหนึ่ง กำกวมไม่เดา
fn orphans(map: &BTreeMap<String, JavMeta>, movies: &[Movie], parked: &[Movie]) -> NewIds {
    let known: HashSet<&str> = movies.iter().chain(parked).map(|m| m.id.as_str()).collect();
    let mut lost: HashMap<&str, Vec<&str>> = HashMap::new();
    for (id, m) in map {
        if !m.code.is_empty() && !known.contains(id.as_str()) {
            lost.entry(&m.code).or_default().push(id);
        }
    }
    if lost.is_empty() {
        return NewIds::new();
    }
    let mut bare: HashMap<String, Vec<&str>> = HashMap::new();
    for m in movies.iter().filter(|m| !map.contains_key(&m.id)) {
        let code = parse_code(&format!("{}.{}", m.name, m.ext)).code;
        if lost.contains_key(code.as_str()) {
            bare.entry(code).or_default().push(&m.id);
        }
    }
    bare.iter()
        .filter_map(
            |(code, films)| match (lost.get(code.as_str())?.as_slice(), films.as_slice()) {
                ([old], [new]) => Some(((*old).to_string(), (*new).to_string())),
                _ => None,
            },
        )
        .collect()
}

impl JavMetaStore {
    /// เขียนลงดิสก์ครั้งเดียว เขียนไม่สำเร็จคืนของเดิมทั้งคลัง
    fn carry(&self, ids: &NewIds) -> Result<usize, String> {
        let mut g = self.items.lock_or_recover();
        let before = g.map.clone();
        let n = carry_rows(&mut g.map, ids);
        if n > 0
            && let Err(e) = self.save(&mut g)
        {
            g.map = before;
            return Err(e);
        }
        Ok(n)
    }

    fn orphans(&self, movies: &[Movie], parked: &[Movie]) -> NewIds {
        orphans(&self.items.lock_or_recover().map, movies, parked)
    }
}

/// เลขเดิมคู่กับเลขใหม่ · หน้าจอได้ jav-meta-moved แล้วอ่านข้อมูลทั้งคลังใหม่
pub fn renumbered(app: &AppHandle, ids: &NewIds) {
    let Some(store) = app.try_state::<Arc<JavMetaStore>>() else {
        return;
    };
    match store.carry(ids) {
        Ok(0) => {}
        Ok(n) => {
            actlog::note("ข้อมูลหนังผู้ใหญ่ตามไฟล์ไป", &format!("{n} เรื่อง"));
            let _ = app.emit("jav-meta-moved", ());
        }
        Err(why) => actlog::note("ย้ายข้อมูลหนังผู้ใหญ่ตามไฟล์ไม่ได้", &why),
    }
    if let Err(why) = covers_store::edit_all(app, |all| carry_covers(all, ids)) {
        actlog::note("ย้ายทะเบียนปกตามไฟล์ไม่ได้", &why);
    }
}

/// หลังอ่านโฟลเดอร์จบ เก็บตกข้อมูลที่ค้างอยู่กับเลขที่ไม่มีหนังแล้ว
pub fn adopt(app: &AppHandle, movies: &[Movie], parked: &[Movie]) {
    let Some(store) = app.try_state::<Arc<JavMetaStore>>() else {
        return;
    };
    let ids = store.orphans(movies, parked);
    if !ids.is_empty() {
        renumbered(app, &ids);
    }
}

#[cfg(test)]
#[path = "follow_tests.rs"]
mod tests;
