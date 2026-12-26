//! ขึ้นชั้น เอาลง เอารายการออก และส่งไฟล์ที่แปลงลงถังขยะ (BUGS ข้อ 1105 · รายงานข้อ 1.34 1.38)
//! 🔴 ที่เดียวของชั้นนี้ที่ลบไฟล์ ลบได้เฉพาะไฟล์ที่อยู่ในรายการและยังเป็นไฟล์เดิมที่แปลงออกมา ห้ามลบถาวร ห้ามแตะไฟล์ที่เป็นต้นฉบับของเรื่องไหนก็ตาม
use std::collections::HashSet;
use std::path::{Path, PathBuf};

use serde::Serialize;

use super::super::history::{self, Encoded};
use super::key;
use super::presence::{Ask, Away};
use crate::app::outfile::drive_is_fixed;
use crate::app::reading;
use crate::app::winutil::file_id;

/// เรื่องที่ไม่ได้ทำ พร้อมเหตุผล
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Refused {
    pub id: String,
    pub title: String,
    pub why: String,
}

impl Refused {
    fn new(e: &Encoded, why: impl Into<String>) -> Self {
        Self {
            id: e.id.clone(),
            title: e.title.clone(),
            why: why.into(),
        }
    }
}

const NOT_THERE: &str = "หาไฟล์ที่แปลงไม่เจอ อาจถูกย้าย เปลี่ยนชื่อ หรือลบไปแล้ว";

fn picked<'a>(all: &'a [Encoded], ids: &[String]) -> Vec<&'a Encoded> {
    all.iter().filter(|e| ids.contains(&e.id)).collect()
}

fn cannot_show(away: Away) -> Option<&'static str> {
    match away {
        Away::No => None,
        Away::Gone => Some(NOT_THERE),
        Away::Drive => Some("ไดรฟ์ที่เก็บไฟล์นี้ไม่ได้ต่ออยู่"),
        Away::Slow => Some("ไดรฟ์ที่เก็บไฟล์นี้ยังไม่ตอบ รอสักครู่แล้วลองใหม่"),
    }
}

/// ผลของคำสั่งหนึ่งครั้ง
#[derive(Debug, Default, PartialEq)]
pub struct Done {
    pub refused: Vec<Refused>,
    /// ชั้นหนังเปลี่ยน ต้องอ่านโฟลเดอร์ใหม่
    pub rescan: bool,
}

/// ขึ้นชั้นต้องมีไฟล์อยู่จริง กดแล้วจะได้ไม่งงว่าทำไมไม่ขึ้น · เอาลงทำได้เสมอ
pub fn put(file: &Path, ids: &[String], on: bool, ask: Ask) -> Result<Done, String> {
    let all = history::all(file)?;
    let mut films = picked(&all, ids);
    let mut refused = vec![];
    if on {
        let seen = ask(films.iter().map(|e| PathBuf::from(&e.path)).collect());
        films.retain(|e| {
            let away = seen.get(Path::new(&e.path)).copied();
            let why = cannot_show(away.unwrap_or(Away::Slow));
            refused.extend(why.map(|why| Refused::new(e, why)));
            why.is_none()
        });
    }
    let ready: HashSet<&str> = films.iter().map(|e| e.id.as_str()).collect();
    if !ready.is_empty() {
        history::change(file, |all| {
            for e in all.iter_mut().filter(|e| ready.contains(e.id.as_str())) {
                e.on_shelf = on;
            }
        })?;
    }
    Ok(Done {
        refused,
        rescan: !ready.is_empty(),
    })
}

/// เอารายการออก ไฟล์ยังอยู่ที่เดิม · เรื่องที่อยู่บนชั้นหลุดจากชั้นตอนอ่านโฟลเดอร์รอบถัดไป
pub fn forget(file: &Path, ids: &[String]) -> Result<Done, String> {
    let rescan = history::change(file, |all| {
        let shown = picked(all, ids).iter().any(|e| e.on_shelf);
        all.retain(|e| !ids.contains(&e.id));
        shown
    })?;
    Ok(Done {
        refused: vec![],
        rescan,
    })
}

const CHANGED: &str =
    "ไฟล์ขนาดไม่เท่าตอนแปลงเสร็จ อาจถูกแก้หรือเป็นคนละไฟล์กัน จึงไม่ลบให้ ตรวจดูแล้วลบเองใน Explorer ได้";

/// ของนอกรายการที่ต้องดูก่อนลบ
pub struct Bin<'a> {
    /// ไฟล์ที่คิวยังต้องใช้เป็นต้นฉบับ
    pub needed: &'a [String],
    pub trash: &'a dyn Fn(&Path) -> Result<(), String>,
}

/// ส่งไฟล์ที่แปลงลงถังขยะพร้อมเอารายการออก เรื่องที่ไม่ผ่านด่านข้ามไปพร้อมเหตุผล
pub fn trash(file: &Path, ids: &[String], bin: &Bin) -> Result<Done, String> {
    // รายการที่เขียนไม่ได้ต้องรู้ก่อนลบไฟล์ ไม่งั้นไฟล์หายแต่รายการยังอยู่
    let all = history::change(file, |all| all.clone())?;
    let mut refused = vec![];
    let mut gone = vec![];
    for e in picked(&all, ids) {
        let sent = check(e, &all, bin.needed)
            .map_err(String::from)
            .and_then(|()| {
                // ไฟล์แรกไปท้ายสุด ไฟล์อื่นลงถังไม่ได้ รายการยังชี้ไฟล์ที่มีอยู่ กดซ้ำได้
                let mut files: Vec<&Path> = e.result.files().skip(1).map(|(f, _)| f).collect();
                files.push(Path::new(&e.path));
                files
                    .into_iter()
                    .filter(|f| f.exists())
                    .try_for_each(bin.trash)
            });
        match sent {
            Ok(()) => gone.push(e.id.clone()),
            Err(why) => refused.push(Refused::new(e, why)),
        }
    }
    let rescan = !gone.is_empty() && forget(file, &gone)?.rescan;
    Ok(Done { refused, rescan })
}

fn check(e: &Encoded, all: &[Encoded], needed: &[String]) -> Result<(), &'static str> {
    let path = Path::new(&e.path);
    // เรื่องที่แบ่งไฟล์ ทุกไฟล์ต้องไม่ใช่ต้นฉบับของใคร
    let rest = e.result.rest.iter().map(|f| key(&f.path));
    let places: Vec<String> = std::iter::once(key(&e.path)).chain(rest).collect();
    if all.iter().any(|other| places.contains(&key(&other.src))) {
        return Err("ไฟล์นี้เป็นต้นฉบับของอีกเรื่องที่แปลงไว้ จึงไม่ลบให้");
    }
    if needed.iter().any(|src| places.contains(&key(src))) {
        return Err("ในคิวยังมีเรื่องที่ต้องใช้ไฟล์นี้เป็นต้นฉบับ");
    }
    let meta = std::fs::metadata(path)
        .ok()
        .filter(std::fs::Metadata::is_file);
    let size = meta.ok_or(NOT_THERE)?.len();
    if size != e.result.size {
        return Err(CHANGED);
    }
    // ไฟล์ที่เหลือของเรื่องที่แบ่งไฟล์ · ไฟล์ที่ไม่อยู่แล้วไม่ต้องลบ
    for (rest, was) in e.result.files().skip(1) {
        if std::fs::metadata(rest).is_ok_and(|m| m.len() != was) {
            return Err(CHANGED);
        }
        if rest.exists() {
            must_be_free(rest)?;
        }
    }
    // ชื่อต่างกันแต่เป็นไฟล์เดียวกันได้ (hard link ทางลัดของโฟลเดอร์) จึงดูเลขประจำไฟล์ · ไฟล์เดียวกันขนาดเท่ากันเสมอ ไม่ต้องเปิดทุกต้นฉบับ
    let me = file_id(path).ok_or("อ่านเลขประจำไฟล์ไม่ได้ จึงบอกไม่ได้ว่าเป็นไฟล์เดียวกับต้นฉบับไหม")?;
    let mut twins = all.iter().filter(|o| o.src_size == size);
    if twins.any(|o| file_id(Path::new(&o.src)).as_ref() == Some(&me)) {
        return Err("ไฟล์นี้เป็นไฟล์เดียวกับต้นฉบับ จึงไม่ลบให้");
    }
    if !drive_is_fixed(path) {
        return Err("ไดรฟ์นี้ไม่มีถังขยะ ลบแล้วกู้คืนไม่ได้ จึงไม่ลบให้");
    }
    must_be_free(path)
}

fn must_be_free(path: &Path) -> Result<(), &'static str> {
    if reading::is_free(path) {
        return Ok(());
    }
    let other = "ไฟล์เปิดอยู่ในโปรแกรมอื่น ปิดก่อนแล้วลองใหม่";
    Err(reading::by_us(path).map_or(other, |_| reading::BY_US))
}

#[cfg(test)]
#[path = "act_tests.rs"]
mod tests;
