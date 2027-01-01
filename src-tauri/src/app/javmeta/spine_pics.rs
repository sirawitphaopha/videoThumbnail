//! รูปสันขนาดเล็กของชั้นกล่องดีวีดี กับสีประจำเรื่อง (BUGS ข้อ 1382 · แผนชั้นกล่องดีวีดีสามมิติ ขั้น 3)
//! ปกเต็มกว้างราวสองพันจุด เปิดพร้อมกันเป็นร้อยใบกินหน่วยความจำมาก ชั้นจึงใช้สันที่ย่อแล้ว
//! ไฟล์หายแล้วสร้างใหม่ได้เอง แต่เป็นของในคลัง ปุ่มล้างแคชไม่ลบ (BUGS ข้อ 1520) · ปกต้นฉบับไม่ถูกแตะ
use std::collections::BTreeMap;
use std::fs;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::UNIX_EPOCH;

use image::codecs::jpeg::JpegEncoder;
use image::{RgbImage, imageops};
use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use super::cover_tone::tone_of;
use super::covers::{CoverRec, chosen_path, read_all};
use super::fetch::{cache_dir, safe_key};
use super::jsonfile;
use crate::app::actlog;
use crate::app::imgresize::{Q, rgb};
use crate::app::lock::LockExt;
use crate::media::imghash;

/// ขนาดรูปสัน เท่าหนึ่งช่องในรูปใหญ่ของหน้าจอ (dvdShelf.ts CELL)
pub const SIZE: (u32, u32) = (72, 940);
/// ใบย่อที่ชั้นบนจอใช้ ครึ่งหนึ่งของใบเต็ม (dvdSheet.ts ON_SCREEN) · ใบเต็มใช้ตอนบันทึกชั้นเป็นรูปใหญ่ (BUGS ข้อ 1428.2)
const SMALL: (u32, u32) = (SIZE.0 / 2, SIZE.1 / 2);
const QUALITY: u8 = 88;
/// วิธีทำรูปเปลี่ยน ขยับเลขนี้ รูปเก่าสร้างใหม่เอง
const RECIPE: u8 = 1;

/// สันของหนึ่งเรื่อง · file ว่างคือไม่มีสันจริง หน้าจอวาดสันปลอม · fill ว่างคือไม่มีสีเด่น ใช้สีของธีม
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpinePic {
    pub code: String,
    pub file: String,
    pub fill: String,
    /// ปกเต็มที่ใช้อยู่ ใส่กล่องตอนดึงออกจากชั้น · ว่างคือไม่มีปก
    pub cover: String,
    /// กรอบปกหน้ากับสันในรูปนั้น จุดเริ่มกับความกว้าง เป็นสัดส่วนของความกว้างรูป
    pub front: [f32; 2],
    pub spine: Option<[f32; 2]>,
}

/// แถวในสมุดของไฟล์พัก · key เปลี่ยนเมื่อปก กรอบ หรือวิธีทำเปลี่ยน
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct Kept {
    key: String,
    file: String,
    fill: String,
}
type Book = BTreeMap<String, Kept>;

static BOOK: Mutex<()> = Mutex::new(());

/// ส่วนของรูปตามสัดส่วนความกว้าง สูงเต็มภาพ · ค่าเพี้ยนหรือแคบเป็นศูนย์คืนว่าง
fn column(img: &RgbImage, x: f32, w: f32) -> Option<RgbImage> {
    if !x.is_finite() || !w.is_finite() || w <= 0.0 {
        return None;
    }
    let full = img.width() as f32;
    let left = (x.clamp(0.0, 1.0) * full).round() as u32;
    let right = ((x + w).clamp(0.0, 1.0) * full).round() as u32;
    (right > left && img.height() > 0)
        .then(|| imageops::crop_imm(img, left, 0, right - left, img.height()).to_image())
}

/// ลายนิ้วมือของสิ่งที่ใช้ทำรูป
fn key_of(rec: &CoverRec, path: &str) -> Option<String> {
    let meta = fs::metadata(path).ok()?;
    let at = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    let mut h = DefaultHasher::new();
    (RECIPE, path, meta.len(), at.as_nanos()).hash(&mut h);
    let spine = rec.spine.unwrap_or_default();
    [rec.x, rec.w, spine.x, spine.w]
        .map(f32::to_bits)
        .hash(&mut h);
    Some(format!("{:016x}", h.finish()))
}

/// เขียนลงไฟล์ชั่วคราวก่อนแล้วเปลี่ยนชื่อ หน้าจอไม่มีทางเปิดเจอรูปครึ่งใบ
fn save(img: &RgbImage, to: &Path) -> Result<(), String> {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let fail = |e: &dyn std::fmt::Display| format!("เขียนรูปสัน {} ไม่ได้ {e}", to.display());
    let mut bytes = Vec::new();
    JpegEncoder::new_with_quality(&mut bytes, QUALITY)
        .encode_image(img)
        .map_err(|e| fail(&e))?;
    let tmp = to.with_extension(format!("{}.part", NEXT.fetch_add(1, Ordering::Relaxed)));
    fs::write(&tmp, &bytes)
        .and_then(|()| fs::rename(&tmp, to))
        .map_err(|e| {
            let _ = fs::remove_file(&tmp);
            fail(&e)
        })
}

/// ที่อยู่ใบย่อของใบเต็มนี้ อยู่ข้างกัน
fn small_of(full: &Path) -> PathBuf {
    full.with_extension("s.jpg")
}

/// ทำใบย่อจากใบเต็มที่เก็บไว้แล้ว มีอยู่แล้วไม่ทำซ้ำ · ใบเต็มไม่ถูกแตะ
fn shrink(full: &Path) -> Result<(), String> {
    let to = small_of(full);
    if to.is_file() {
        return Ok(());
    }
    let img = imghash::open(&full.to_string_lossy())?.into_rgb8();
    save(&rgb(&img, SMALL.0, SMALL.1, Q::Sharp), &to)
}

/// ทำรูปสันกับหาสีของเรื่องนี้ใหม่ ได้ใบเต็มกับใบย่อพร้อมกัน
fn build(rec: &CoverRec, path: &str, key: String, dir: &Path) -> Result<Kept, String> {
    let img = imghash::open(path)?.into_rgb8();
    let front = column(&img, rec.x, rec.w);
    let fill = tone_of(front.as_ref().unwrap_or(&img)).unwrap_or_default();
    let file = match rec.spine.and_then(|s| column(&img, s.x, s.w)) {
        None => String::new(),
        Some(cut) => {
            let name = format!("{}-{key}.jpg", safe_key(&rec.code));
            let full = dir.join(&name);
            save(&rgb(&cut, SMALL.0, SMALL.1, Q::Sharp), &small_of(&full))?;
            save(&rgb(&cut, SIZE.0, SIZE.1, Q::Sharp), &full)?;
            name
        }
    };
    Ok(Kept { key, file, fill })
}

/// ของเดิมยังใช้ได้ไหม ไฟล์พักถูกลบไปแล้วต้องทำใหม่
fn fresh(old: Option<&Kept>, key: &str, dir: &Path) -> bool {
    old.is_some_and(|k| k.key == key && (k.file.is_empty() || dir.join(&k.file).is_file()))
}

/// รูปสันของทุกเรื่องที่ขอ ทำเฉพาะที่ยังไม่มีหรือปกเปลี่ยน · เรื่องที่เปิดปกไม่ได้ได้แถวว่าง ชั้นยังวาดสันปลอมได้
fn pics(recs: &[CoverRec], dir: &Path) -> Result<Vec<SpinePic>, String> {
    fs::create_dir_all(dir).map_err(|e| format!("สร้างโฟลเดอร์รูปสันไม่ได้ {e}"))?;
    let list = dir.join("spines.json");
    // สมุดเสียก็แค่ทำรูปใหม่ ไม่มีของที่คนทำไว้ให้หาย
    let book: Book = jsonfile::read_or_default(&list);
    let next = AtomicUsize::new(0);
    let made = Mutex::new((Book::new(), Vec::new()));
    let cores = std::thread::available_parallelism().map_or(2, usize::from);
    std::thread::scope(|s| {
        // ครึ่งหนึ่งของเครื่อง หน้าจอยังเลื่อนลื่นตอนเปิดชั้นครั้งแรก
        for _ in 0..(cores / 2).clamp(1, recs.len().max(1)) {
            s.spawn(|| {
                while let Some(rec) = recs.get(next.fetch_add(1, Ordering::Relaxed)) {
                    let Some(path) = chosen_path(rec) else {
                        continue;
                    };
                    let Some(key) = key_of(rec, &path) else {
                        continue;
                    };
                    let old = book.get(&rec.code);
                    if fresh(old, &key, dir) {
                        // ใบเต็มที่ทำไว้ก่อนมีใบย่อ
                        if let Some(k) = old.filter(|k| !k.file.is_empty())
                            && let Err(e) = shrink(&dir.join(&k.file))
                        {
                            made.lock_or_recover().1.push(e);
                        }
                        continue;
                    }
                    let got = build(rec, &path, key, dir);
                    let mut m = made.lock_or_recover();
                    match got {
                        Ok(k) => drop(m.0.insert(rec.code.clone(), k)),
                        Err(e) => m.1.push(e),
                    }
                }
            });
        }
    });
    let (new, failed) = made.into_inner().unwrap_or_else(PoisonError::into_inner);
    if let Some(first) = failed.first() {
        actlog::note(
            "ทำรูปสันกล่องไม่ได้",
            &format!("{} เรื่อง เช่น {first}", failed.len()),
        );
    }
    let out = recs
        .iter()
        .map(|r| {
            let k = new.get(&r.code).or_else(|| book.get(&r.code));
            let k = k.cloned().unwrap_or_default();
            SpinePic {
                code: r.code.clone(),
                file: match k.file.as_str() {
                    "" => String::new(),
                    f => dir.join(f).to_string_lossy().into_owned(),
                },
                fill: k.fill,
                cover: chosen_path(r).unwrap_or_default(),
                front: [r.x, r.w],
                spine: r.spine.map(|s| [s.x, s.w]),
            }
        })
        .collect();
    if !new.is_empty() {
        keep(&list, dir, new)?;
    }
    Ok(out)
}

/// จดของที่เพิ่งทำลงสมุด แล้วลบรูปรุ่นก่อนของเรื่องเดียวกัน
fn keep(list: &Path, dir: &Path, new: Book) -> Result<(), String> {
    let _one = BOOK.lock_or_recover();
    let mut old: Vec<PathBuf> = Vec::new();
    let done = jsonfile::update::<Book>(list, |all| {
        for (code, k) in new {
            let file = k.file.clone();
            if let Some(was) = all.insert(code, k)
                && !was.file.is_empty()
                && was.file != file
            {
                old.push(dir.join(was.file));
            }
        }
    });
    if done.is_err() {
        // สมุดเสียทั้งสองไฟล์ เป็นแค่ของพัก ทิ้งแล้วรอบหน้าทำใหม่
        let _ = fs::remove_file(list);
        let _ = fs::remove_file(list.with_extension("json.bak"));
        return Ok(());
    }
    for f in old {
        let _ = fs::remove_file(small_of(&f));
        let _ = fs::remove_file(f);
    }
    Ok(())
}

/// ทำรูปสันของเรื่องพวกนี้ไว้ก่อน ชั้นเปิดมาแล้วไม่ต้องรอ · ทำไม่ได้ไม่ขวางงานหลัก ชั้นทำเองตอนเปิดได้
pub(super) fn ahead(app: &AppHandle, recs: &[CoverRec]) {
    if let Err(e) = cache_dir(app).and_then(|d| pics(recs, &d.join("spines"))) {
        actlog::note("ทำรูปสันกล่องล่วงหน้าไม่ได้", &e);
    }
}

/// รูปสันของเรื่องที่ชั้นกำลังจะแสดง เรียงตามที่ขอ · รหัสที่ไม่มีในทะเบียนปกไม่อยู่ในคำตอบ
#[tauri::command]
pub async fn jav_spine_pics(app: AppHandle, codes: Vec<String>) -> Result<Vec<SpinePic>, String> {
    let dir = cache_dir(&app)?.join("spines");
    tauri::async_runtime::spawn_blocking(move || {
        let mut all = read_all(&app);
        let recs: Vec<CoverRec> = codes.iter().filter_map(|c| all.remove(c)).collect();
        pics(&recs, &dir)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// รูปสันหลายไฟล์ต่อกันเป็นก้อนเดียว แต่ละไฟล์นำด้วยความยาว 4 ไบต์แบบ little endian · อ่านไม่ได้ยาว 0
/// รับเฉพาะชื่อไฟล์ในโฟลเดอร์รูปสัน ที่อยู่ที่ส่งมาพาไปโฟลเดอร์อื่นไม่ได้ · small เอาใบย่อ ไม่มีใช้ใบเต็ม
fn pack(files: &[String], dir: &Path, small: bool) -> Vec<u8> {
    let mut out = Vec::new();
    for f in files {
        let bytes = Path::new(f)
            .file_name()
            .map(|n| dir.join(n))
            .and_then(|full| {
                let less = small.then(|| fs::read(small_of(&full)).ok()).flatten();
                less.or_else(|| fs::read(&full).ok())
            })
            .unwrap_or_default();
        let (len, bytes) =
            u32::try_from(bytes.len()).map_or((0, &[][..]), |len| (len, bytes.as_slice()));
        out.extend_from_slice(&len.to_le_bytes());
        out.extend_from_slice(bytes);
    }
    out
}

/// เนื้อไฟล์รูปสันเป็นชุด · หน้าจอขอทีละไฟล์เก้าร้อยครั้งช้ากว่าหลายเท่า (BUGS ข้อ 1401)
#[tauri::command]
pub async fn jav_spine_pack(
    app: AppHandle,
    files: Vec<String>,
    small: bool,
) -> Result<tauri::ipc::Response, String> {
    let dir = cache_dir(&app)?.join("spines");
    tauri::async_runtime::spawn_blocking(move || {
        tauri::ipc::Response::new(pack(&files, &dir, small))
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg(test)]
#[path = "spine_pics_tests.rs"]
mod tests;
