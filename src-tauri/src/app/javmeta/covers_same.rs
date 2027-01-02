//! ไฟล์ปกของเรื่องเดียวกันที่เหมือนกันทุกไบต์ เก็บใบเดียว ทะเบียนที่ชี้ใบที่ลบให้ชี้ใบที่เหลือ (BUGS ข้อ 1008)
//! พี่กันสั่ง "ถ้ามันเหมือนแบบ hash เหมือนกันให้ลบ 1 ใบออก เเล้วให้หน้าที่จะชี้มาที่ภาพนั้นชี้มาภาพที่เหลือ" · "ต้องเขียนให้ครอปคลุมทุกแบบ"
//! ทำตอนเตรียมปกเสร็จทุกครั้ง และไล่ของเดิมทั้งคลังเบื้องหลังรอบเดียวต่อการเปิดโปรแกรม
//! 🔴 ใบที่คลังหนังหรือคู่รอจับคู่ปกใช้อยู่ ไม่ลบเด็ดขาด เก็บใบนั้นไว้แล้วลบใบอื่นแทน · ทะเบียนลงดิสก์ก่อนแล้วค่อยลบไฟล์ ไฟดับกลางทางปกไม่หาย
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use tauri::{AppHandle, Manager};

use super::covers::{CoverRec, dir_of, edit_all, file_key};
use super::covers_cands::sha_hex;
use crate::app::actlog;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::cover::link::LinkStore;

/// ไฟล์ที่เพิ่งเขียนอาจเป็นของงานดึงที่ยังไม่จบ รอบไล่ทั้งคลังไม่แตะ
const FRESH: Duration = Duration::from_secs(600);

/// ชื่อไฟล์ที่ส่วนอื่นนอกทะเบียนปกใช้อยู่ ปกบนชั้น ปกของหนังที่พักไว้ คู่รอจับคู่
/// เก็บเป็นข้อความก้อนเดียว ข้อมูลช่องไหนชี้ไฟล์ก็เจอ เพิ่มช่องใหม่วันหลังไม่ตกหล่น
pub(super) struct Outside(String);

impl Outside {
    pub(super) fn read(app: &AppHandle) -> Self {
        let lib = app.state::<Arc<LibraryStore>>();
        let link = app.state::<Arc<LinkStore>>();
        let parts = [
            serde_json::to_string(&*lib.movies.lock_peek()),
            serde_json::to_string(&*lib.parked.lock_peek()),
            serde_json::to_string(&*link.data.lock_peek()),
        ];
        Self::of(&parts.map(Result::unwrap_or_default).concat())
    }

    fn of(json: &str) -> Self {
        Self(json.to_lowercase())
    }

    fn has(&self, p: &Path) -> bool {
        let name = p.file_name().unwrap_or_default().to_string_lossy();
        self.0.contains(&format!("\\{}\"", name.to_lowercase()))
    }
}

/// ลำดับที่ควรเก็บของไฟล์ในเรื่องนี้ ปกหลักก่อน กล่องดีวีดี ตัวเลือก ปกใบเล็ก · ไม่ใช่ไฟล์ของเรื่องนี้ได้ None
fn rank(name: &str, key: &str) -> Option<u8> {
    let (low, key) = (name.to_lowercase(), key.to_lowercase());
    let (tail, ext) = low.strip_prefix(&key)?.rsplit_once('.')?;
    if !matches!(ext, "jpg" | "png" | "webp" | "gif" | "bmp") {
        return None;
    }
    match tail {
        "" => Some(0),
        "-dvd" => Some(1),
        "-ps" | "-dvd-ps" => Some(3),
        t => t.strip_prefix("-c").filter(|n| is_cand(n)).map(|_| 2),
    }
}

/// ท้ายชื่อของไฟล์ตัวเลือก · ตามเนื้อรูป -c-<sha> กับแบบเก่าตามลำดับ -c2 ที่ยังมีในเครื่อง
fn is_cand(n: &str) -> bool {
    let of = |s: &str, ok: fn(&u8) -> bool| !s.is_empty() && s.as_bytes().iter().all(ok);
    of(n, u8::is_ascii_digit)
        || n.strip_prefix('-')
            .is_some_and(|sha| sha.len() == 12 && of(sha, u8::is_ascii_hexdigit))
}

/// ให้ทะเบียนชี้ใบที่เก็บ
fn point_to(rec: &mut CoverRec, gone: &Path, keep: &Path) {
    let (gone, keep) = (gone.to_string_lossy(), keep.to_string_lossy());
    let named = [&mut rec.digital, &mut rec.dvd, &mut rec.existing_path]
        .into_iter()
        .flatten();
    for p in named.chain(rec.cands.iter_mut().map(|c| &mut c.path)) {
        if p.eq_ignore_ascii_case(&gone) {
            *p = keep.to_string();
        }
    }
}

/// หาใบซ้ำของเรื่องเดียว แก้ทะเบียนในหน่วยความจำ คืนไฟล์ที่ลบได้ · ผู้เรียกบันทึกทะเบียนก่อนแล้วค่อยเรียก remove
pub(super) fn settle(dir: &Path, key: &str, rec: &mut CoverRec, used: &Outside) -> Vec<PathBuf> {
    let names = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.file_name().to_string_lossy().into_owned());
    let mine = names.filter_map(|n| rank(&n, key).map(|r| (r, dir.join(n))));
    settle_files(mine.collect(), rec, used)
}

fn settle_files(files: Vec<(u8, PathBuf)>, rec: &mut CoverRec, used: &Outside) -> Vec<PathBuf> {
    let mut sizes: BTreeMap<u64, Vec<(bool, u8, PathBuf)>> = BTreeMap::new();
    for (r, p) in files {
        if let Ok(m) = fs::metadata(&p) {
            // ใบที่ส่วนอื่นใช้อยู่มาก่อน จะได้เป็นใบที่เก็บ
            sizes
                .entry(m.len())
                .or_default()
                .push((!used.has(&p), r, p));
        }
    }
    let mut extra = vec![];
    // ขนาดไม่เท่ากันไม่มีทางเหมือนกันทุกไบต์ อ่านเนื้อไฟล์เฉพาะขนาดที่ตรงกัน
    for mut same in sizes.into_values().filter(|v| v.len() > 1) {
        same.sort();
        let mut kept: Vec<(String, PathBuf)> = vec![];
        for (free, _, p) in same {
            let Ok(sha) = fs::read(&p).map(|b| sha_hex(&b)) else {
                continue;
            };
            match kept.iter().find(|(s, _)| *s == sha) {
                Some((_, keep)) if free => {
                    point_to(rec, &p, keep);
                    extra.push(p);
                }
                Some(_) => {}
                None => kept.push((sha, p)),
            }
        }
    }
    extra
}

/// ไฟล์ซ้ำที่แถวที่เก็บจริงไม่ได้ชี้ · ระหว่างเตรียมคนเลือกใบอื่น แถวที่เก็บอาจยังใช้ไฟล์นั้นอยู่ (BUGS ข้อ 1526)
pub(super) fn unused(extra: Vec<PathBuf>, kept: &CoverRec) -> Vec<PathBuf> {
    let used = Outside::of(&serde_json::to_string(kept).unwrap_or_default());
    extra.into_iter().filter(|p| !used.has(p)).collect()
}

/// ลบใบซ้ำ · ลบไม่ได้ (ถูกเปิดค้าง) ปล่อยไว้ รอบหน้าเจออีก
pub(super) fn remove(extra: &[PathBuf]) -> (usize, u64) {
    let (mut n, mut bytes) = (0, 0);
    for p in extra {
        let len = fs::metadata(p).map_or(0, |m| m.len());
        if fs::remove_file(p).is_ok() {
            n += 1;
            bytes += len;
        }
    }
    (n, bytes)
}

/// ไฟล์ในโฟลเดอร์ปก เรียงตามชื่อตัวเล็ก
fn by_name(dir: &Path) -> BTreeMap<String, PathBuf> {
    let files = fs::read_dir(dir).into_iter().flatten().flatten();
    files
        .map(|e| (e.file_name().to_string_lossy().to_lowercase(), e.path()))
        .collect()
}

/// ไฟล์ของเรื่องนี้ · ชื่อเรียงไว้แล้ว ดูเฉพาะช่วงที่ขึ้นต้นด้วยรหัส เดิมไล่ทั้งโฟลเดอร์ทุกเรื่องระหว่างถือทะเบียนปก (BUGS ข้อ 1534)
fn files_of(names: &BTreeMap<String, PathBuf>, key: &str) -> Vec<(u8, PathBuf)> {
    let low = key.to_lowercase();
    names
        .range(low.clone()..)
        .take_while(|(n, _)| n.starts_with(&low))
        .filter_map(|(n, p)| rank(n, &low).map(|r| (r, p.clone())))
        .collect()
}

/// ไล่ของเดิมทั้งคลัง · เรื่องที่มีไฟล์เพิ่งเขียนข้ามไปก่อน
pub(super) fn sweep(app: &AppHandle) {
    let Ok(dir) = dir_of(app) else { return };
    let used = Outside::read(app);
    let old = |p: &Path| {
        fs::metadata(p)
            .and_then(|m| m.modified())
            .is_ok_and(|t| t.elapsed().is_ok_and(|e| e > FRESH))
    };
    let names = by_name(&dir);
    let mut extra = vec![];
    let saved = edit_all(app, |all| {
        for rec in all.values_mut() {
            let key = file_key(&rec.code);
            let files = files_of(&names, &key);
            if files.iter().all(|(_, p)| old(p)) {
                extra.extend(settle_files(files, rec, &used));
            }
        }
        !extra.is_empty()
    });
    if extra.is_empty() {
        return;
    }
    match saved {
        Ok(()) => {
            let (n, bytes) = remove(&extra);
            actlog::note(
                "เก็บไฟล์ปกที่เหมือนกันใบเดียว",
                &format!("ลบใบซ้ำ {n} ไฟล์ {:.1} MB", bytes as f64 / 1_048_576.0),
            );
        }
        Err(e) => actlog::note("เก็บไฟล์ปกที่เหมือนกันใบเดียวไม่ได้", &e),
    }
}

#[cfg(test)]
#[path = "covers_same_tests.rs"]
mod tests;
