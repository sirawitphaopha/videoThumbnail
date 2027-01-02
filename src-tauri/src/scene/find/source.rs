//! หนังเรื่องหนึ่งมีซับที่ไหนบ้าง และไฟล์พวกนั้นเปลี่ยนไปหรือยัง (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
//! ไฟล์ซับข้างหนังจำเป็นส่วนท้ายของชื่อที่ต่อจากชื่อหนัง หนังกับซับถูกเปลี่ยนชื่อหรือย้ายไปด้วยกัน ดัชนีเดิมยังใช้ได้
//! ถามทั้งโฟลเดอร์ครั้งเดียวได้ขนาดกับเวลาแก้ของทุกไฟล์ โฟลเดอร์ที่มีหนังเป็นพันเรื่องไม่ต้องถามทีละไฟล์
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::app::beside::is_sidecar_tail;
use crate::app::library::ACCEPTED;
use crate::media::lang;
use crate::merge::lang_from_name;
use crate::subtitle::subs::{FF_TEXT, OWN_TEXT};

/// ไม่มีใครเขียนไฟล์นานเท่านี้ถือว่าเขียนจบแล้ว
const SETTLED: Duration = Duration::from_secs(10);

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Stamp {
    pub size: u64,
    /// เวลาแก้ นาโนวินาทีนับจาก 1970 · ละเอียดกว่าวินาที แก้ซับซ้ำในวินาทีเดียวกันยังรู้
    pub changed: u64,
}

impl Stamp {
    /// เพิ่งถูกเขียน อาจยังเขียนไม่จบ
    pub fn is_new(self) -> bool {
        let changed = UNIX_EPOCH + Duration::from_nanos(self.changed);
        changed.elapsed().is_ok_and(|age| age < SETTLED)
    }
}

/// ไฟล์ซับข้างหนัง
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Beside {
    /// ต่อจากชื่อหนัง เช่น .th.srt หรือ [Thai].srt ที่มีช่องว่างนำ
    pub tail: String,
    pub stamp: Stamp,
}

/// ลายนิ้วมือของหนังกับซับข้างหนัง ต่างจากเดิมคือต้องอ่านใหม่
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Print {
    pub film: Stamp,
    pub beside: Vec<Beside>,
}

/// เนื้อของไฟล์ซับข้างหนัง ดูจากนามสกุล
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Sort {
    Text,
    Image,
}

impl Beside {
    /// .sub เป็นซับภาพเมื่อมี .idx คู่กัน นอกนั้นเป็นข้อความแบบเก่า
    pub fn sort(&self, all: &[Self]) -> Sort {
        let low = self.tail.to_lowercase();
        let (label, ext) = low.rsplit_once('.').unwrap_or_default();
        let pair = || format!("{label}.idx");
        match ext {
            "sup" | "idx" => Sort::Image,
            "sub" if all.iter().any(|b| b.tail.to_lowercase() == pair()) => Sort::Image,
            _ => Sort::Text,
        }
    }

    /// ป้ายระหว่างชื่อหนังกับนามสกุล เช่น .th ของ .th.srt
    pub fn label(&self) -> &str {
        self.tail.rsplit_once('.').map_or("", |(label, _)| label)
    }
}

/// ที่อยู่ของไฟล์ซับข้างหนังที่ชื่อลงท้ายแบบนี้
pub fn beside_path(film: &Path, tail: &str) -> PathBuf {
    let mut name = film.file_stem().unwrap_or_default().to_os_string();
    name.push(tail);
    film.with_file_name(name)
}

/// ไฟล์ทั้งโฟลเดอร์ เรียงตามชื่อตัวเล็ก
pub struct Folder(BTreeMap<String, (String, Stamp)>);

impl Folder {
    /// ไดรฟ์ถอดอยู่หรือไม่มีโฟลเดอร์ได้ None
    pub fn open(dir: &Path) -> Option<Self> {
        let file = |entry: std::fs::DirEntry| {
            let facts = entry.metadata().ok().filter(std::fs::Metadata::is_file)?;
            // ไฟล์ที่เวลาเพี้ยนเป็นปี 1601 ยังค้นได้ ขนาดยังใช้เทียบได้ (BUGS ข้อ 1534)
            let changed = facts.modified().ok()?.duration_since(UNIX_EPOCH);
            let changed = changed.unwrap_or_default();
            let stamp = Stamp {
                size: facts.len(),
                changed: u64::try_from(changed.as_nanos()).unwrap_or_default(),
            };
            let name = entry.file_name().to_string_lossy().to_string();
            Some((name.to_lowercase(), (name, stamp)))
        };
        let all = std::fs::read_dir(dir).ok()?.flatten();
        Some(Self(all.filter_map(file).collect()))
    }

    /// ไม่มีไฟล์หนังแล้วได้ None
    pub fn print(&self, film: &Path) -> Option<Print> {
        let name = film.file_name()?.to_string_lossy().to_lowercase();
        let (_, stamp) = self.0.get(&name)?;
        let stem = film.file_stem()?.to_string_lossy();
        let long = stem.chars().count();
        let stem = stem.to_lowercase();
        let beside = self.starting(&stem).filter_map(|(_, file)| {
            let (name, stamp) = file;
            let tail: String = name.chars().skip(long).collect();
            let found = Beside {
                tail,
                stamp: *stamp,
            };
            let theirs = format!("{stem}{}", found.label().to_lowercase());
            let mine = is_subtitle(&found.tail) && (theirs == stem || !self.has_film(&theirs));
            mine.then_some(found)
        });
        Some(Print {
            film: *stamp,
            beside: beside.collect(),
        })
    }

    fn starting<'a>(
        &'a self,
        head: &'a str,
    ) -> impl Iterator<Item = (&'a String, &'a (String, Stamp))> {
        let from = self.0.range(head.to_string()..);
        from.take_while(move |(name, _)| name.starts_with(head))
    }

    /// มีหนังชื่อนี้อยู่ด้วย ซับที่ต่อท้ายชื่อนั้นเป็นของเรื่องนั้น
    fn has_film(&self, stem: &str) -> bool {
        let head = format!("{stem}.");
        let mut all = self.starting(&head);
        all.any(|(name, _)| ACCEPTED.contains(&&name[head.len()..]))
    }
}

/// กฎเดียวกับไฟล์ข้างหนังตอนเปลี่ยนชื่อ แต่รับซับข้อความทุกนามสกุลที่หน้าซับเปิดได้
fn is_subtitle(tail: &str) -> bool {
    let low = tail.to_lowercase();
    let Some((label, ext)) = low.rsplit_once('.') else {
        return false;
    };
    holds_subtitle(ext) && (is_sidecar_tail(&format!("{label}.srt")) || names_a_language(label))
}

/// ป้ายที่ไม่ได้คั่นด้วยจุด เช่น ชื่อหนัง [Thai].srt หรือ ชื่อหนัง_th.srt หน้าดูหนังโหลดให้อยู่แล้ว
/// ทุกคำต้องเป็นชื่อภาษาหรือชนิดของซับ ไม่งั้นเป็นซับของอีกเรื่องที่ชื่อขึ้นต้นเหมือนกัน เช่น ชื่อหนัง ภาคพิเศษ.srt
fn names_a_language(label: &str) -> bool {
    const APART: [char; 7] = [' ', '[', ']', '(', ')', '_', '-'];
    const SORTS: [&str; 6] = ["sub", "subs", "forced", "sdh", "cc", "full"];
    if !label.starts_with(APART) {
        return false;
    }
    let words = label.split(APART).filter(|word| !word.is_empty());
    let (sorts, tongues): (Vec<_>, Vec<_>) = words.partition(|word| SORTS.contains(word));
    let known = |word: &&str| {
        let code = lang_from_name(word);
        // คำไทยต้องเป็นชื่อภาษาทั้งคำ มวยไทย ไม่ใช่ป้ายภาษา
        let whole = |code| lang::thai(code).as_deref() == Some(word.trim_start_matches("ซับ"));
        code.is_some_and(|code| word.is_ascii() || whole(code))
    };
    sorts.len() <= 2 && !tongues.is_empty() && tongues.iter().all(known)
}

/// นามสกุลตัวเล็กของไฟล์ซับทุกแบบ
fn holds_subtitle(ext: &str) -> bool {
    ["srt", "ass", "ssa", "vtt", "sup", "idx"].contains(&ext)
        || FF_TEXT.contains(&ext)
        || OWN_TEXT.contains(&ext)
}

/// ไฟล์นี้เปลี่ยนแล้วบทพูดของหนังเปลี่ยนได้ไหม
pub fn matters(file: &Path) -> bool {
    let ext = file.extension().unwrap_or_default();
    let ext = ext.to_string_lossy().to_lowercase();
    holds_subtitle(&ext) || ACCEPTED.contains(&ext.as_str())
}

#[cfg(test)]
#[path = "source_tests.rs"]
mod tests;
