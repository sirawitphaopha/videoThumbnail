//! ปกจากทุกเว็บเป็นตัวเลือกในหน้าตรวจทานปก (BUGS ข้อ 476.1 476.3)
//! พี่กันสั่ง "รูปเดียวกันต้องเช็คด้วยว่าเดียวกันไหม บางทีเดียวกันแต่อีกอัน 128 kb อีกอัน 300 kb หรือคนละนามสกุลก็ได้ จริงๆแสดงหมดแหละ
//! ยกเว้นมันไฟล์เดียวกันเป๊ะก็แสดงอันเดียวแต่ก็บอกว่าเว็บไหนให้ภาพนี้"
//! จึงโหลดทุกรูปมาเทียบไบต์ด้วย sha256 · ไบต์เหมือนกันทุกตัวรวมเป็นตัวเลือกเดียว รวมชื่อเว็บ · ต่างกันแม้ไบต์เดียวแสดงแยก
//! ตัวชี้ตัวเลือกใช้ sha256 16 ตัวแรก ดึงซ้ำลำดับเปลี่ยนก็ยังชี้ถูก · ห้ามใช้ unsafe / unwrap / expect

use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::covers_img::watermark_of;
use super::jacket::{Look, look_at};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CoverCand {
    /// sha256 16 ตัวแรก ใช้เป็นตัวชี้ตอนเลือก (chosen = "cand:<id>")
    pub id: String,
    /// เว็บที่ให้ไฟล์นี้ ไฟล์เดียวกันเป๊ะจากหลายเว็บรวมไว้ที่นี่
    pub sites: Vec<String>,
    pub urls: Vec<String>,
    pub path: String,
    pub bytes: u64,
    pub w: u32,
    pub h: u32,
    /// นามสกุลจากลิงก์ jpg webp png
    pub ext: String,
    /// ลายน้ำของเว็บ เช่น javdb.com · ว่างคือไม่มี
    pub watermark: String,
    /// มีสันไหม ขอบอยู่ตรงไหน (jacket.rs · BUGS ข้อ 787.1) · ว่างคือยังไม่ได้ดู
    pub look: Option<Look>,
}

/// ให้เครตดูใบที่ยังไม่ได้ดู · คืน true เมื่อมีใบที่เพิ่งดู
pub fn fill_looks(cands: &mut [CoverCand]) -> bool {
    let mut any = false;
    for c in cands.iter_mut().filter(|c| c.look.is_none()) {
        c.look = look_at(&c.path);
        any |= c.look.is_some();
    }
    any
}

/// รูปที่จะโหลดเป็นตัวเลือก ชื่อเว็บ ลิงก์ และไฟล์ที่โหลดไว้แล้ว (ปกฉบับดาวน์โหลดกับปกกล่องดีวีดีโหลดไว้ก่อน ไม่โหลดซ้ำ)
pub struct CandInput {
    pub site: String,
    pub url: String,
    pub path: Option<String>,
}

/// นามสกุลจากลิงก์ ตัดคำถามท้ายลิงก์ · ไม่รู้จักถือเป็น jpg
pub fn ext_of(url: &str) -> String {
    let path = url.split(['?', '#']).next().unwrap_or("");
    let last = path.rsplit('/').next().unwrap_or("");
    match last.rsplit_once('.').map(|(_, e)| e.to_ascii_lowercase()) {
        Some(e) if matches!(e.as_str(), "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp") => {
            if e == "jpeg" { "jpg".into() } else { e }
        }
        _ => "jpg".into(),
    }
}

/// sha256 ของไบต์เป็นตัวอักษรฐานสิบหก
pub fn sha_hex(b: &[u8]) -> String {
    Sha256::digest(b)
        .iter()
        .map(|x| format!("{x:02x}"))
        .collect()
}

/// รวมตัวเลือกที่ไบต์เหมือนกันเป๊ะ (sha เดียวกัน) เป็นตัวเดียว รวมชื่อเว็บกับลิงก์ ตามลำดับที่เจอ · ต่างกันแสดงแยกทุกตัว
pub fn group(items: Vec<CoverCand>) -> Vec<CoverCand> {
    let mut out: Vec<CoverCand> = vec![];
    for it in items {
        match out.iter_mut().find(|o| o.id == it.id) {
            Some(o) => {
                // ไบต์เหมือนกันทุกตัวกับแหล่งที่ไม่มีลายน้ำ แปลว่ารูปนี้ไม่มีลายน้ำจริง (ลายน้ำเดาจากลิงก์ · Gemini ชี้ BUGS ข้อ 542)
                if it.watermark.is_empty() {
                    o.watermark.clear();
                }
                for s in it.sites {
                    if !o.sites.contains(&s) {
                        o.sites.push(s);
                    }
                }
                for u in it.urls {
                    if !o.urls.contains(&u) {
                        o.urls.push(u);
                    }
                }
            }
            None => out.push(it),
        }
    }
    out
}

/// รูปที่ควรใช้แทนปกที่ระบบเลือก ลำดับ รูปใหญ่ รูปเล็ก ลายน้ำ (BUGS ข้อ 758 760 พี่กัน "เรียงลำดับงี้ รูปใหญ่ รูปเล็ก เเะลายน้ำ")
/// ปกปัจจุบันไม่มีลายน้ำ ต้องกว้างกว่าจึงแทน และไม่เอารูปแนวตั้งมาแทนปกกางแนวนอน ปกนอนจะหาย · ไม่มีปกปัจจุบันส่ง (0, 0)
/// ปกปัจจุบันมีลายน้ำ (marked) รูปไหนที่ไม่มีลายน้ำก็ดีกว่า แม้เล็กกว่า
pub fn bigger(cands: &[CoverCand], (cur_w, cur_h): (u32, u32), marked: bool) -> Option<&CoverCand> {
    let fits = |c: &CoverCand| c.w > cur_w && (cur_w <= cur_h || c.w > c.h);
    cands
        .iter()
        .filter(|c| c.watermark.is_empty() && (marked || fits(c)))
        // ปกกางแนวนอนก่อน · กว้างเท่ากันเลือกตัวที่สูงกว่า แล้วไฟล์ใหญ่กว่า (บีบอัดน้อยกว่า · Gemini ชี้ BUGS ข้อ 542)
        .max_by_key(|c| (c.w > c.h, c.w, c.h, c.bytes))
}

fn cand_of(site: &str, url: &str, path: &str) -> Option<CoverCand> {
    let b = fs::read(path).ok()?;
    let (w, h) = super::covers_url::image_dims(path).ok()?;
    let sha = sha_hex(&b);
    Some(CoverCand {
        id: sha.chars().take(16).collect(),
        sites: vec![site.to_string()],
        urls: vec![url.to_string()],
        path: path.to_string(),
        bytes: b.len() as u64,
        w,
        h,
        ext: ext_of(url),
        watermark: watermark_of(url).unwrap_or_default().to_string(),
        look: None,
    })
}

/// เอารูปจากลิงก์มาลงไฟล์ที่บอก · ไม่ใช่ปกจริงได้ None
pub(super) type Load<'a> = &'a dyn Fn(&str, &Path) -> Result<Option<(u32, u32)>, String>;

/// เก็บรูปของลิงก์หนึ่งเป็นไฟล์ที่ชื่อมาจากเนื้อรูป <key>-c-<sha 12 ตัว>.<นามสกุล> คืนที่อยู่ · ไม่ได้รูปคืน None
/// เดิมตั้งชื่อตามลำดับในรายการ ดึงซ้ำหรือรายการเปลี่ยน รูปของอีกเว็บลงไฟล์เดียวกัน ใบที่เลือกและจับคู่ไว้กลายเป็นคนละรูป (BUGS ข้อ 1526)
fn fetch_one(dir: &Path, key: &str, url: &str, load: Load) -> Option<String> {
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let tmp = dir.join(format!("{key}-c.{}-{n}.new", std::process::id()));
    let sha = load(url, &tmp)
        .ok()
        .flatten()
        .and_then(|_| fs::read(&tmp).ok())
        .map(|b| sha_hex(&b));
    let Some(sha) = sha else {
        let _ = fs::remove_file(&tmp);
        return None;
    };
    let to = dir.join(format!("{key}-c-{}.{}", &sha[..12], ext_of(url)));
    // ชื่อนี้มีแล้วคือรูปเดียวกันทุกไบต์ ไม่แตะของเดิม
    if to.is_file() || fs::rename(&tmp, &to).is_err() {
        let _ = fs::remove_file(&tmp);
    }
    to.is_file().then(|| to.to_string_lossy().to_string())
}

static NEXT: AtomicUsize = AtomicUsize::new(0);

/// เอารูปที่ยังไม่มีไฟล์มาให้ครบ แล้วรวมไฟล์ที่เหมือนกันเป๊ะ · โหลดไม่ได้ข้ามไป
/// ไฟล์ซ้ำกับปกหลักไม่ลบตรงนี้ covers_same.rs ลบให้หลังดูแล้วว่าไม่มีใครใช้
pub(super) fn build(dir: &Path, key: &str, inputs: &[CandInput], load: Load) -> Vec<CoverCand> {
    // ลิงก์ที่โหลดได้แล้ว ใช้ไฟล์เดิม ไม่โหลดซ้ำ (Gemini ชี้ BUGS ข้อ 542)
    let mut got: HashMap<&str, String> = HashMap::new();
    let mut items: Vec<CoverCand> = vec![];
    for inp in inputs {
        let path = match (&inp.path, got.get(inp.url.as_str())) {
            (Some(p), _) | (None, Some(p)) => p.clone(),
            (None, None) => match fetch_one(dir, key, &inp.url, load) {
                Some(p) => p,
                None => continue,
            },
        };
        got.insert(&inp.url, path.clone());
        items.extend(cand_of(&inp.site, &inp.url, &path));
    }
    let mut cands = group(items);
    fill_looks(&mut cands);
    cands
}

#[cfg(test)]
#[path = "covers_cands_tests.rs"]
mod covers_cands_tests;
