//! รายการทุกเรื่องของหน้าเทียบข้อมูลจากเว็บ อ่านจากไฟล์รวมไฟล์เดียว (BUGS ข้อ 1489)
//! เดิมเปิดไฟล์รายเรื่องทีละไฟล์ทุกครั้ง 1,782 ไฟล์ เปิดหน้าครั้งแรกรอเกือบห้าวินาที
//! ไฟล์รวมจำว่าแต่ละเรื่องอ่านจากไฟล์ขนาดเท่าไหร่ แก้เมื่อไหร่ เรื่องที่ไม่ตรงแล้วอ่านใหม่เฉพาะเรื่องนั้น
//! เป็นแคช ลบได้ หายหรือเสียสร้างใหม่จากไฟล์รายเรื่อง · ห้ามใช้ unsafe / unwrap / expect

use std::collections::HashMap;
use std::fmt::Write as _;
use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;

use super::jsonfile;
use super::site_store::{self, SiteBook};
use crate::app::actlog;
use crate::app::store::write_atomic;

/// บรรทัดแรกของไฟล์รวม รุ่นโปรแกรมไม่ตรงสร้างใหม่ ช่องข้อมูลอาจเปลี่ยนไปแล้ว
const HEAD: &str = concat!("jav_sites 1 ", env!("CARGO_PKG_VERSION"));
const FILE: &str = "list.cache";
/// อ่านพร้อมกันกี่ไฟล์ตอนสร้างไฟล์รวม เวลาส่วนใหญ่หมดไปกับการรอเปิดไฟล์
const READERS: usize = 8;

/// ขนาดกับเวลาที่แก้ไฟล์ล่าสุด นาโนวินาทีนับจาก 1970
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Stamp {
    size: u64,
    at: u128,
}

/// ไฟล์รายเรื่องทุกไฟล์ เรียงตามชื่อ · อ่านจากรายชื่อของโฟลเดอร์ ไม่ต้องเปิดไฟล์ · ไม่รู้เวลาแก้ได้ None อ่านใหม่เสมอ
fn files(dir: &Path) -> Vec<(String, Option<Stamp>)> {
    let mut out: Vec<_> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().into_string().ok()?;
            let stamp = e.metadata().ok().and_then(|m| {
                let at = m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
                Some(Stamp {
                    size: m.len(),
                    at: at.as_nanos(),
                })
            });
            Path::new(&name)
                .extension()
                .is_some_and(|x| x == "json")
                .then_some((name, stamp))
        })
        .collect();
    out.sort_by(|a, b| a.0.cmp(&b.0));
    out
}

/// ไฟล์รวม บรรทัดละเรื่อง ชื่อไฟล์ ขนาด เวลาแก้ แล้วเนื้อ คั่นด้วยแท็บ · บรรทัดที่แกะไม่ออกข้าม เรื่องนั้นอ่านใหม่
fn kept(text: &str) -> HashMap<&str, (Stamp, &str)> {
    let mut lines = text.lines();
    if lines.next() != Some(HEAD) {
        return HashMap::new();
    }
    lines
        .filter_map(|l| {
            let mut p = l.splitn(4, '\t');
            let (name, size, at, book) = (p.next()?, p.next()?, p.next()?, p.next()?);
            let stamp = Stamp {
                size: size.parse().ok()?,
                at: at.parse().ok()?,
            };
            Some((name, (stamp, book)))
        })
        .collect()
}

/// เนื้อของเรื่องที่ไฟล์เสีย จำไว้ว่าอ่านแล้ว ไม่ขึ้นตาราง
const TORN: &str = "";

/// เนื้อของเรื่องหนึ่ง เรื่องย่อตัดออก ตารางไม่ใช้ · เนื้อเสียได้ TORN · เปิดไฟล์ไม่ได้ตอนนี้ได้ None รอบหน้าลองใหม่
/// ไม่จำว่าเสีย ไฟล์เดียวทำให้ไฟล์รวมถูกเขียนใหม่ทุกครั้งที่เปิดหน้า (BUGS ข้อ 1534)
fn read(path: &Path) -> Option<String> {
    let Ok(got) = jsonfile::load::<SiteBook>(path) else {
        return fs::read(path).is_ok().then(|| TORN.into());
    };
    let mut book = got.data;
    if book.code.is_empty() {
        return Some(TORN.into());
    }
    for r in book.sites.values_mut() {
        r.meta.plot.clear();
    }
    serde_json::to_string(&book).ok()
}

/// อ่านหลายเรื่องพร้อมกัน คืนตามลำดับเดิม
fn read_many(dir: &Path, names: &[&str]) -> Vec<Option<String>> {
    let share = names.len().div_ceil(READERS).max(1);
    std::thread::scope(|sc| {
        let jobs: Vec<_> = names
            .chunks(share)
            .map(|part| {
                let job = sc.spawn(|| part.iter().map(|n| read(&dir.join(n))).collect::<Vec<_>>());
                (part.len(), job)
            })
            .collect();
        jobs.into_iter()
            .flat_map(|(n, job)| job.join().unwrap_or_else(|_| vec![None; n]))
            .collect()
    })
}

/// ทุกเรื่องที่เก็บแยกเว็บไว้ ไม่มีเรื่องย่อ · อ่านจากไฟล์รวม ไม่เปิดไฟล์รายเรื่อง
pub(super) fn books(dir: &Path) -> Vec<SiteBook> {
    serde_json::from_str(&json(dir)).unwrap_or_default()
}

/// ทุกเรื่องที่เก็บแยกเว็บไว้ เป็น JSON พร้อมส่งให้หน้าจอ
pub(super) fn json(dir: &Path) -> String {
    let path = dir.join(FILE);
    let text = fs::read_to_string(&path).unwrap_or_default();
    let old = kept(&text);
    let files = files(dir);
    let fresh = |name: &str, stamp: Option<Stamp>| {
        let (had, book) = old.get(name)?;
        (Some(*had) == stamp).then_some(*book)
    };
    let stale: Vec<&str> = files
        .iter()
        .filter(|(n, s)| fresh(n, *s).is_none())
        .map(|(n, _)| n.as_str())
        .collect();
    let mut read = read_many(dir, &stale).into_iter();
    let mut out = String::with_capacity(text.len() + 2);
    let mut cache = format!("{HEAD}\n");
    let mut count = 0;
    for (name, stamp) in &files {
        let again;
        let book = match fresh(name, *stamp) {
            Some(b) => b,
            None => match read.next().flatten() {
                Some(b) => {
                    again = b;
                    again.as_str()
                }
                None => continue,
            },
        };
        if book != TORN {
            out.push(if out.is_empty() { '[' } else { ',' });
            out.push_str(book);
        }
        if let Some(Stamp { size, at }) = stamp {
            count += 1;
            // เขียนลงข้อความในหน่วยความจำ ไม่มีทางไม่สำเร็จ
            writeln!(cache, "{name}\t{size}\t{at}\t{book}").ok();
        }
    }
    if out.is_empty() {
        out.push('[');
    }
    out.push(']');
    // มีเรื่องที่อ่านใหม่ หรือมีเรื่องหายไป
    if !files.is_empty() && (!stale.is_empty() || count != old.len()) {
        let _one = site_store::hold();
        if let Err(e) = write_atomic(&path, cache.as_bytes(), false) {
            actlog::note("เก็บรายการแยกเว็บไม่ได้", &e.to_string());
        }
    }
    out
}

#[cfg(test)]
#[path = "site_list_tests.rs"]
mod tests;
