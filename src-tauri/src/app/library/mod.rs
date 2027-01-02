//! คลังหนัง (รายชื่อหนังบนชั้น) กับตัวอ่านโฟลเดอร์ (แผนขั้น 2 · สเปกข้อ 1 3 4 5)
//! คลังเก็บใน library.json โฟลเดอร์ข้อมูลของโปรแกรม เขียนแบบปลอดภัยมีสำรองด้วยตัวเขียนตัวเดียวกับการตั้งค่า
//! อ่านโฟลเดอร์ย่อยทุกชั้น · ข้ามโฟลเดอร์ ไฟล์เดิม · โฟลเดอร์ที่ลงท้ายด้วย แยกไฟล์ · โฟลเดอร์เก็บไฟล์เดิมที่ตั้งไว้
//! อ่านข้อมูลใหม่เฉพาะไฟล์ใหม่หรือไฟล์ที่ขนาดหรือเวลาแก้ไขเปลี่ยน · จำไฟล์ด้วยเลขประจำไฟล์ของ Windows
//! เปลี่ยนชื่อใน Explorer แล้วยังเป็นเรื่องเดิม ประวัติไม่หาย (TECH-REVIEW ข้อ 12)
//! ไดรฟ์ที่ถอดออก หนังยังอยู่บนชั้นแบบจาง (missing) ไม่ลบทิ้ง

use crate::app::held::{self, Kept, Unseen};
use crate::app::lock::LockExt;
use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::app::store::{SettingsStore, write_atomic};
use crate::media::probe::{self, Track};

/// ไฟล์หนังที่ขึ้นชั้น 13 ชนิด (สเปกข้อ 10) · WMV เพิ่มทีหลัง เดิมหายไปจากคลังโดยไม่บอก (BUGS ข้อ 1424.3)
pub const ACCEPTED: [&str; 13] = [
    "mkv", "mp4", "m4v", "mov", "avi", "webm", "ts", "m2ts", "mpg", "mpeg", "vob", "flv", "wmv",
];
/// ไฟล์วิดีโอที่ยังเปิดไม่ได้ เจอในโฟลเดอร์แล้วนับไว้บอกในหน้าตั้งค่า
pub(crate) const UNREADABLE: [&str; 8] = ["iso", "rmvb", "rm", "asf", "divx", "3gp", "ogm", "mts"];

/// เอาไฟล์นี้ไปใส่ปกหรือรวมเสียงกับซับได้ไหม · WMV ดูได้ แต่ mkvmerge อ่านไม่ได้ ต้องแปลงก่อน
pub(crate) fn can_mux(ext: &str) -> Result<(), String> {
    if ext.eq_ignore_ascii_case("wmv") {
        return Err("ไฟล์ .wmv ต้องแปลงเป็น MKV หรือ MP4 ก่อน".into());
    }
    Ok(())
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Movie {
    /// เลขประจำไฟล์ของ Windows · อ่านไม่ได้ใช้ที่อยู่ไฟล์แทน
    pub id: String,
    pub path: String,
    /// โฟลเดอร์หนังในการตั้งค่าที่ไฟล์นี้อยู่ข้างใน
    pub root: String,
    /// ชื่อไฟล์ไม่รวมนามสกุล
    pub name: String,
    /// นามสกุลตัวเล็ก ไม่มีจุด
    pub ext: String,
    pub size: u64,
    pub mtime: i64,
    /// เวลาที่ขึ้นชั้นครั้งแรก ใช้เรียง เพิ่มเข้าชั้นล่าสุด
    pub added: i64,
    pub year: Option<u32>,
    pub duration: Option<f64>,
    pub video: Option<String>,
    pub video_short: Option<String>,
    pub audio: Vec<Track>,
    pub subs: Vec<Track>,
    pub images: u32,
    pub has_cover: bool,
    pub cover_name: Option<String>,
    pub cover_sha256: Option<String>,
    /// ที่อยู่ภาพเล็กของปก ในโฟลเดอร์ thumbs ของโปรแกรม
    pub thumb: Option<String>,
    /// กว้างหารสูงของปก · ชั้นวางวางปกแนวนอน (ตั้งแต่ 1 ขึ้นไป) เป็นกรอบแนวนอน · คลังเก่าไม่มีค่านี้ อ่านโฟลเดอร์รอบหน้าได้ค่า
    pub cover_aspect: Option<f32>,
    /// ปกที่สอง เมื่อไฟล์มีทั้งปกตั้งและปกนอน (cover กับ cover_land) · ปกตั้งอยู่ thumb เสมอ ปกนอนอยู่ช่องนี้
    /// ชั้นวางสลับดูได้ เรื่องที่มีแบบเดียวไม่มีช่องนี้ (พี่กัน 7 พ.ย. 2569 *"ทำระบบที่ดูรูปแบบเเนวตั้ง หรือเเนวนอนได้ ยกเว้นเรื่องนั้นๆมีเเค่เเนวเดียวมันจะเเสดงเเค่เเนวนั้น"*)
    pub thumb2: Option<String>,
    pub cover2_name: Option<String>,
    pub cover2_aspect: Option<f32>,
    /// "unchecked" ยังไม่เคยตรวจ · "ok" สมบูรณ์ · "bad" เสียหาย · "changed" ไฟล์เปลี่ยนหลังตรวจครั้งก่อน
    pub status: String,
    /// ผลตรวจครั้งล่าสุด (ขั้น 6)
    pub check: Option<Value>,
    /// SHA-256 ทั้งไฟล์ที่จดไว้ (ขั้น 5 ขั้น 6)
    pub sha256: Option<String>,
    /// ไดรฟ์ถอดออกหรือหาไฟล์ไม่เจอ หนังยังอยู่บนชั้นแบบจาง
    pub missing: bool,
    /// อ่านข้อมูลไฟล์ไม่ได้ บอกสาเหตุ
    pub error: Option<String>,
    /// อ่านไฟล์ได้ แต่ทำภาพเล็กของปกในไฟล์ไม่ได้ (ปกเสีย หรือชนิดรูปที่ย่อไม่ได้) · แยกจาก error ไม่ซ่อนการ์ดสภาพไฟล์ (AUDIT ข้อ 47)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cover_error: Option<String>,
    /// เสียงกับซับที่จับคู่ไว้ ไม่รวมเข้าไฟล์ (แผนเสียงและซับ ขั้น 7) · คลังเก่าไม่มีช่องนี้ อ่านได้เป็นว่าง
    pub pairs: Vec<crate::cover::pairs::Pair>,
    /// ปกที่จับคู่ไว้ ไม่ได้อยู่ในไฟล์ (แผนจับคู่รูปปก) · ปกตั้งกับปกนอนอย่างละหนึ่ง · คลังเก่าไม่มีช่องนี้ อ่านได้เป็นว่าง
    pub linked: Vec<crate::cover::link::LinkedCover>,
    /// เรื่องที่มีทั้งปกในไฟล์และปกจับคู่ เลือกปกที่แสดง "file" ปกในไฟล์ · ว่าง = ปกจับคู่ (พี่กันตอบตอนทำแผน *"เลือกได้"*)
    pub cover_pick: String,
    /// คะแนนดาวที่พี่กันให้ 0 ถึง 5 · 0 = ยังไม่ให้ · เก็บในคลังของโปรแกรม ไม่แตะไฟล์หนัง
    pub rating: u8,
    /// เฟรมที่กดหัวใจ จดแค่เลขเฟรมกับเวลา (BUGS ข้อ 170 · ROADMAP 28.20 28.28.4) · คลังเก่าไม่มีช่องนี้ อ่านได้เป็นว่าง
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub likes: Vec<crate::grab::FrameLike>,
    /// ภาพเฟรมที่บันทึกจากโปรแกรม (28.28.2) · ไฟล์จริงดูจากโฟลเดอร์ย่อยของเรื่องด้วย
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub frames_saved: Vec<crate::grab::SavedFrame>,
    /// ไฟล์ที่โปรแกรมแปลงเองแล้วกดขึ้นชั้น (encoded.rs) · คลังเก่าไม่มีช่องนี้ อ่านได้เป็นหนังปกติ
    #[serde(skip_serializing_if = "Option::is_none")]
    pub encode: Option<EncodeTag>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FolderState {
    pub path: String,
    pub ok: bool,
    pub count: usize,
    pub error: Option<String>,
    /// ไฟล์วิดีโอที่ยังเปิดไม่ได้ นามสกุลกับจำนวน
    pub skipped: BTreeMap<String, usize>,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(default)]
struct LibraryFile {
    version: u32,
    movies: Vec<Movie>,
    /// โฟลเดอร์ไหนเป็นของคลังหนังผู้ใหญ่ ไว้คืนให้ถูกคลังเมื่อไฟล์ตั้งค่าเสีย · ไม่มีคือไฟล์จากรุ่นก่อน ไม่รู้ (BUGS ข้อ 1526)
    adult_roots: Option<Vec<String>>,
    /// เรื่องที่ออกจากชั้น เก็บของที่คนตั้งกับประวัติไว้คืน (same_film.rs) · ไฟล์จากรุ่นก่อนมีแค่ปก ดาว หัวใจ อ่านได้เหมือนเดิม
    parked: Vec<Movie>,
}

pub struct LibraryStore {
    path: PathBuf,
    pub movies: Mutex<Vec<Movie>>,
    pub parked: Mutex<Vec<Movie>>,
    /// ตามช่องเดียวกันใน LibraryFile
    pub adult_roots: Mutex<Option<Vec<String>>>,
    pub folders: Mutex<Vec<FolderState>>,
    scanning: AtomicBool,
    /// บันทึกทีละทาง · ตรวจทั้งชุด (ทุก 2 วินาที) อ่านโฟลเดอร์ hash เปลี่ยนชื่อ บันทึกพร้อมกันได้
    /// เดิมไม่ล็อก ไฟล์ชั่วคราวชื่อเดียวกันโดนสองทางเขียนทับกัน ขึ้นแถบแดงบันทึกไม่สำเร็จ หรือสำเนาเก่าเขียนทีหลังทับของใหม่ (ผู้ช่วยตรวจโค้ดเจอ)
    save_lock: Mutex<()>,
    /// มีคนสั่งอ่านโฟลเดอร์ระหว่างกำลังอ่าน (เพิ่มหรือเอาโฟลเดอร์ออก ห่อเป็น MKV เสร็จ) · อ่านจบแล้วอ่านอีกรอบเอง
    /// เดิมคำสั่งถูกทิ้งเงียบ ๆ โฟลเดอร์ที่เพิ่งเพิ่มขึ้น 0 เรื่อง ทั้งที่แถบบอกว่ากำลังอ่าน (ผู้ช่วยตรวจโค้ดเจอ)
    rescan: AtomicBool,
    /// อ่านคลังเดิมไม่ได้ตอนเปิด บอกหน้าจอ (AUDIT-2026-12-12 ข้อ 16) · ไม่มีปัญหาเป็น None
    pub load_warning: Mutex<Option<String>>,
    unseen: Unseen,
    /// เรื่องที่ออกจากชั้นฉบับที่รุ่นเก่าไม่แตะ
    beside: other_version::Beside,
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64)
}

/// คัดลอกไฟล์คลังที่อ่านไม่ได้ไว้ข้างกัน ชื่อ library.broken-<เวลา>.json หรือ .bak
fn copy_broken(src: &Path, tail: &str) -> Option<String> {
    let to = src.with_file_name(format!("library.broken-{}.{tail}", now()));
    fs::copy(src, &to).ok()?;
    Some(to.display().to_string())
}

/// เก็บไฟล์เสียทั้งคู่ไว้ก่อนเริ่มคลังว่าง · คืนข้อความบอกผู้ใช้
pub(crate) fn keep_broken(path: &Path, bak: &Path) -> String {
    let both = [(path, "json"), (bak, "json.bak")];
    let kept: Vec<String> = both
        .iter()
        .filter_map(|(src, tail)| copy_broken(src, tail))
        .collect();
    let at = if kept.is_empty() {
        "คัดลอกเก็บไม่สำเร็จ".to_string()
    } else {
        format!("เก็บไฟล์เดิมไว้ที่ {}", kept.join(" กับ "))
    };
    format!(
        "อ่านคลังหนังเดิมไม่ได้ทั้งไฟล์หลักและไฟล์สำรอง ชั้นวางจึงเริ่มใหม่ หนังจะกลับมาเมื่ออ่านโฟลเดอร์ แต่ประวัติตรวจ ดาว และปกจับคู่ยังไม่กลับ  {at}"
    )
}

fn read_library(path: &Path) -> Option<LibraryFile> {
    held::json(path).good()
}

/// ไฟล์หลักใช้ไม่ได้เพราะอะไร ใช้ในแถบแจ้ง
fn what_happened(main: &Kept<LibraryFile>) -> &'static str {
    match main {
        Kept::Gone => "ไฟล์คลังหนังหายไป",
        Kept::Unread(_) => "โปรแกรมอื่นจับไฟล์คลังหนังอยู่ตอนเปิดโปรแกรม",
        _ => "ไฟล์คลังหนังอ่านไม่ได้",
    }
}

fn newest_copy(path: &Path) -> Option<(LibraryFile, String)> {
    let named = |file: &PathBuf| {
        let name = file.file_name()?.to_string_lossy().to_string();
        Some((read_library(file)?, name))
    };
    snapshots::newest_first(path).iter().find_map(named)
}

/// คลังที่ใช้ได้ กับข้อความบอกเมื่อไม่ใช่ไฟล์หลัก
fn open_library(path: &Path, main: Kept<LibraryFile>) -> (LibraryFile, Option<String>) {
    const LOST: &str = "งานที่ทำหลังสำรองครั้งล่าสุดอาจหายบางส่วน";
    let bak = path.with_extension("json.bak");
    let why = what_happened(&main);
    let keep = match main {
        Kept::Good(lib) => return (lib, None),
        // ไฟล์ที่ถูกจับอยู่เก็บสำเนาก่อนเขียนทับครั้งแรก (held::Unseen) ตอนนี้ยังคัดลอกไม่ได้
        Kept::Unread(_) => "  ไฟล์เดิมยังอยู่ จะเก็บสำเนาไว้ในโฟลเดอร์ข้อมูล ชื่อขึ้นต้นด้วย library.unread",
        _ => "",
    };
    if let Some(lib) = read_library(&bak) {
        copy_broken(path, "json");
        return (lib, Some(format!("{why} จึงใช้ไฟล์สำรองล่าสุดแทน {LOST}{keep}")));
    }
    let had = path.exists() || bak.exists();
    let kept = had.then(|| keep_broken(path, &bak));
    // ไฟล์จริงกับ .bak อ่านไม่ได้ทั้งคู่ ลองสำเนารายชั่วโมงรายวันจากใหม่ไปเก่า (AUDIT-2026-12-12 ข้อ 80 · BUGS ข้อ 482.5)
    match newest_copy(path) {
        Some((lib, name)) => {
            let said = format!(
                "{why} และไฟล์สำรองล่าสุดก็ใช้ไม่ได้ จึงใช้สำเนา {name} แทน งานที่ทำหลังสำเนานั้นไม่กลับ{keep}"
            );
            (lib, Some(said))
        }
        None => (LibraryFile::default(), kept),
    }
}

impl LibraryStore {
    /// อ่านคลัง · ไฟล์หลักใช้ไม่ได้ใช้สำรอง สำรองใช้ไม่ได้ใช้สำเนา ทุกครั้งต้องบอก · ไม่มีเลยเริ่มคลังว่าง (หนังกลับมาเมื่ออ่านโฟลเดอร์ใหม่ แต่ประวัติตรวจหาย)
    /// ไฟล์เสียคัดลอกเก็บไว้ก่อนมีอะไรเขียนทับ
    /// เดิมเปิดชั้นว่างเงียบ ๆ แล้วบันทึกทับ ประวัติตรวจ ค่า hash ดาว ปกจับคู่ หายถาวร (AUDIT-2026-12-12 ข้อ 16 · BUGS ข้อ 438.2 1526)
    pub fn load(path: PathBuf) -> Self {
        let main = held::json(&path);
        let unseen = Unseen::new(matches!(main, Kept::Unread(_)));
        let (mut lib, mut warn) = open_library(&path, main);
        let beside = other_version::Beside::of(&path);
        if lib.version > other_version::VERSION {
            warn = warn.or_else(|| Some(other_version::keep_newer(&path, lib.version)));
        } else if lib.version < other_version::VERSION {
            other_version::give_back(&mut lib.movies, &mut lib.parked, beside.read());
        }
        Self {
            path,
            movies: Mutex::new(lib.movies),
            parked: Mutex::new(lib.parked),
            adult_roots: Mutex::new(lib.adult_roots),
            folders: Mutex::new(vec![]),
            scanning: AtomicBool::new(false),
            save_lock: Mutex::new(()),
            rescan: AtomicBool::new(false),
            load_warning: Mutex::new(warn),
            unseen,
            beside,
        }
    }

    pub fn save(&self) -> Result<(), String> {
        // ถ่ายสำเนาในล็อกเดียวกับที่เขียน · ทางที่เขียนทีหลังถือสำเนาที่ใหม่กว่าเสมอ
        let _one_at_a_time = self
            .save_lock
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let movies = self.movies.lock_strict()?.clone();
        let parked = self.parked.lock_strict()?.clone();
        let adult_roots = self.adult_roots.lock_or_recover().clone();
        self.unseen.set_aside(&self.path)?;
        // ก่อนไฟล์คลัง คลังเลขรุ่นนี้ต้องมีไฟล์นี้คู่กันเสมอ
        self.beside.write(&parked);
        let bytes = serde_json::to_vec(&LibraryFile {
            version: other_version::VERSION,
            movies,
            adult_roots,
            parked,
        })
        .map_err(|e| e.to_string())?;
        let current_ok = read_library(&self.path).is_some();
        write_atomic(&self.path, &bytes, current_ok)
            .map_err(|e| format!("บันทึกคลังหนังไม่สำเร็จ: {e}"))?;
        // สำเนาหลายชั้น รายชั่วโมงใน 48 ชั่วโมง วันละไฟล์ 30 วัน (AUDIT-2026-12-12 ข้อ 80 · BUGS ข้อ 482.5)
        snapshots::after_save(&self.path, current_ok, now());
        Ok(())
    }

    /// ที่อยู่ไฟล์คลัง (สำเนาคลัง snapshots.rs ใช้หาโฟลเดอร์ข้างกัน)
    pub fn store_path(&self) -> &Path {
        &self.path
    }

    pub fn is_scanning(&self) -> bool {
        self.scanning.load(Ordering::SeqCst)
    }

    /// จองคลังไว้ทำงานที่ห้ามชนกับการอ่านโฟลเดอร์ (เปลี่ยนชื่อ) · กำลังอ่านอยู่ได้ false
    /// ใช้ธงเดียวกับตัวอ่านโฟลเดอร์ ระหว่างนี้กดอ่านโฟลเดอร์ใหม่จะไม่เริ่ม
    pub fn try_begin_exclusive(&self) -> bool {
        !self.scanning.swap(true, Ordering::SeqCst)
    }

    pub fn end_exclusive(&self) {
        self.scanning.store(false, Ordering::SeqCst);
    }

    /// มีคำสั่งอ่านโฟลเดอร์มาตอนธงจองอยู่ จดไว้ให้คนที่ถือธงสั่งอ่านซ้ำตอนจบ
    pub(crate) fn mark_rescan(&self) {
        self.rescan.store(true, Ordering::SeqCst);
    }

    /// เอาคำสั่งอ่านโฟลเดอร์ที่ค้างไว้ออก · true มีคำสั่งค้าง คนที่ถือธงต้องสั่งอ่านเอง
    /// (AUDIT ข้อ 51 · เดิมเฉพาะตัวอ่านโฟลเดอร์ที่ดูธงนี้ตอนจบ เปลี่ยนชื่อปลดธงเฉย ๆ คำสั่งอ่านที่มาระหว่างนั้นหายเงียบ)
    pub fn take_rescan(&self) -> bool {
        self.rescan.swap(false, Ordering::SeqCst)
    }

    /// แก้หนังหนึ่งเรื่องในคลัง (ในหน่วยความจำ) แล้วคืนของที่แก้แล้ว · บันทึกลงไฟล์ด้วย save
    pub fn update_movie(&self, id: &str, f: impl FnOnce(&mut Movie)) -> Option<Movie> {
        let mut list = self.movies.lock_strict().ok()?;
        let m = list.iter_mut().find(|m| m.id == id)?;
        f(m);
        Some(m.clone())
    }
}

/// ตั้งสถานะตรวจกับค่า hash ให้หนังหนึ่งเรื่อง ใช้ในเทสหน้าจอขั้น 4 (ยังไม่มีหน้าตรวจไฟล์) · ตัวติดตั้งจริงไม่มีคำสั่งนี้
#[cfg(debug_assertions)]
#[tauri::command]
pub fn dev_set_check(
    app: AppHandle,
    lib: State<'_, Arc<LibraryStore>>,
    path: &str,
    status: String,
    sha256: Option<String>,
    check_at: Option<i64>,
    spans: Option<serde_json::Value>,
) -> Result<(), String> {
    let id = lib
        .movies
        .lock_strict()?
        .iter()
        .find(|m| m.path.eq_ignore_ascii_case(path))
        .map(|m| m.id.clone())
        .ok_or("ไม่เจอเรื่องนี้ในคลัง")?;
    // check_at ใช้เทสเตือนตรวจซ้ำ (ขั้น 6) ตั้งเวลาตรวจครั้งล่าสุดย้อนหลังได้
    // spans ใช้เทสหน้ากราฟเสียง ผลตรวจละเอียดที่มีจุดเสียเป็นเสียง (ไฟล์ทดสอบที่ทำเสีย ตัวตรวจจับได้แค่ภาพแตก)
    let m = lib.update_movie(&id, |m| {
        if let Some(at) = check_at {
            m.check = Some(match spans {
                Some(sp) => serde_json::json!({ "at": at, "mode": "full", "result": status, "summary": "ตรวจละเอียด เจอจุดเสีย", "spans": sp }),
                None => serde_json::json!({ "at": at, "mode": "quick", "result": status, "summary": "ตรวจแบบเร็ว โครงไฟล์ครบ ค่า hash ตรงกับครั้งก่อน", "spans": [] }),
            });
        }
        m.status = status;
        m.sha256 = sha256;
    }).ok_or("ไม่เจอเรื่องนี้ในคลัง")?;
    let _ = app.emit("movie-updated", &m);
    lib.save()
}

/// เลขประจำไฟล์ที่ใช้เป็นชื่อไฟล์ได้
fn safe_id(id: &str) -> String {
    id.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' {
                c
            } else {
                '_'
            }
        })
        .take(80)
        .collect()
}

/// โปรแกรมแก้ไฟล์เอง (เปลี่ยนรูปแนบ ขั้น 4) · อ่านข้อมูลไฟล์ใหม่ จดขนาดกับเวลาใหม่ ปกใหม่ ภาพเล็กใหม่
/// ประวัติตรวจคงเดิม ไม่ขึ้นว่าไฟล์ถูกเปลี่ยน (แผนขั้น 4 หลังโปรแกรมแก้ไฟล์เอง จดค่า hash ใหม่)
/// ค่า hash ทั้งไฟล์ที่จดไว้คิดใหม่จากไฟล์จริง ไม่งั้นตรวจแบบเร็วครั้งหน้าจะบอกว่าไฟล์ถูกแก้
/// suspect = ตรวจหลังแก้ไม่ผ่าน (แทร็กหายหรือปกไม่ตรง) ดู own_edit_status
pub fn refresh_own_edit(app: &AppHandle, path: &Path, suspect: bool, on_hash: &dyn Fn(f64)) {
    // ไฟล์ที่แปลงแล้วแต่ยังไม่ขึ้นชั้น ไม่อยู่ในคลัง ต้องบอกก่อนหาในคลัง
    crate::app::moved::file_edited(app, path);
    let lib = app.state::<Arc<LibraryStore>>();
    let key = path.to_string_lossy().to_lowercase();
    let Some(old) = lib
        .movies
        .lock_peek()
        .iter()
        .find(|m| m.path.to_lowercase() == key)
        .cloned()
    else {
        return;
    };
    let (Ok(tools), Ok(local), Ok(md)) = (
        crate::app::tools::tools_dir(app),
        app.path().app_local_data_dir(),
        fs::metadata(path),
    ) else {
        return;
    };
    let (folders, originals) = {
        let s = app.state::<SettingsStore>();
        let s = s.current.lock_or_recover();
        (s.all_folders(), s.originals_to_skip())
    };
    let env = ScanEnv {
        tools: &tools,
        thumbs: &local.join("thumbs"),
        work: &local.join("tmp"),
        folders: &folders,
        originals: &originals,
        workers: 1,
        encodes: &crate::vencode::shelf::for_library(app),
    };
    let f = Found {
        path: path.to_path_buf(),
        root: old.root.clone(),
        size: md.len(),
        mtime: scan::mtime_of(&md),
        tag: old.encode.clone(),
    };
    let mut m = read_one(&env, &f, &old.id, Some(old.clone()));
    let (status, rehash) = own_edit_status(&old, suspect);
    m.status = status;
    m.check = crate::media::check::carried(old.check.as_ref(), (old.size, old.mtime), path);
    m.sha256 = if rehash && old.sha256.is_some() {
        crate::app::outfile::sha256_file(path, on_hash).ok()
    } else {
        old.sha256.clone()
    };
    let Some(m) = lib.update_movie(&old.id, |x| *x = with_edits_since(m, x, &old)) else {
        return;
    };
    let _ = app.emit("movie-updated", &m);
    if let Err(e) = lib.save() {
        let _ = app.emit("library-error", e);
    }
}

/// คำสั่งที่หน้าจอเรียก (แยกไฟล์ BUGS ข้อ 977.1)
pub mod cmds;
pub use cmds::*;

// เปิดเล่นหนังกับเปิดโฟลเดอร์ แยกไป open.rs ตอนเพิ่มตัวเตือนคลังอ่านไม่ได้ (AUDIT-2026-12-12 ข้อ 16 ไฟล์นี้เกิน 450 บรรทัด)
pub mod open;

#[cfg(test)]
mod park_tests;

mod scan;
pub use scan::*;

/// ไฟล์ที่แปลงเองกับชั้นหนัง (แผน encode ชั้น 1.5)
mod encoded;
pub use encoded::*;

/// ของจากคลังเดิมที่ตามมากับผลอ่านรอบใหม่ (แยกไฟล์ BUGS ข้อ 977.1)
mod carry_over;
pub use carry_over::*;

/// เรื่องเดิมไหม แล้วพาของตามไป (BUGS ข้อ 1518)
mod same_film;
pub use same_film::*;

/// สำเนาคลังหลายชั้น (AUDIT-2026-12-12 ข้อ 80 · BUGS ข้อ 482.5)
pub(crate) mod snapshots;
#[cfg(test)]
#[path = "snapshots_tests.rs"]
mod snapshots_tests;

mod other_version;

/// เฝ้าโฟลเดอร์หนัง (BUGS ข้อ 312.1)
pub mod watch;

#[cfg(test)]
mod tests;
