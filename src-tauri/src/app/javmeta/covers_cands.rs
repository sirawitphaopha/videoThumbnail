//! ปกจากทุกเว็บเป็นตัวเลือกในหน้าตรวจทานปก (BUGS ข้อ 476.1 476.3)
//! พี่กันสั่ง "รูปเดียวกันต้องเช็คด้วยว่าเดียวกันไหม บางทีเดียวกันแต่อีกอัน 128 kb อีกอัน 300 kb หรือคนละนามสกุลก็ได้ จริงๆแสดงหมดแหละ
//! ยกเว้นมันไฟล์เดียวกันเป๊ะก็แสดงอันเดียวแต่ก็บอกว่าเว็บไหนให้ภาพนี้"
//! จึงโหลดทุกรูปมาเทียบไบต์ด้วย sha256 · ไบต์เหมือนกันทุกตัวรวมเป็นตัวเลือกเดียว รวมชื่อเว็บ · ต่างกันแม้ไบต์เดียวแสดงแยก
//! ตัวชี้ตัวเลือกใช้ sha256 16 ตัวแรก ดึงซ้ำลำดับเปลี่ยนก็ยังชี้ถูก · ห้ามใช้ unsafe / unwrap / expect

use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::covers_img::watermark_of;
use super::covers_url::fetch_image;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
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
        Some(e) if matches!(e.as_str(), "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp") => if e == "jpeg" { "jpg".into() } else { e },
        _ => "jpg".into(),
    }
}

/// sha256 ของไบต์เป็นตัวอักษรฐานสิบหก
pub fn sha_hex(b: &[u8]) -> String {
    Sha256::digest(b).iter().map(|x| format!("{x:02x}")).collect()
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

/// ตัวเลือกที่ควรใช้แทนปกที่ระบบเลือก · ไม่มีลายน้ำ และกว้างกว่าปกปัจจุบันตั้งแต่ 20% ขึ้นไป เลือกตัวที่กว้างที่สุด
/// (BUGS ข้อ 476 ข้อเสนอ 3 "ตั้งต้นให้โปรแกรมเลือกตัวที่ใหญ่ที่สุดไว้ก่อน" · ต่างกันนิดเดียวคงตามกติกาเดิม ปกกล่องดีวีดีก่อน ลายน้ำทีหลัง)
pub fn bigger(cands: &[CoverCand], cur_w: u32) -> Option<&CoverCand> {
    cands
        .iter()
        .filter(|c| c.watermark.is_empty() && u64::from(c.w) * 10 >= u64::from(cur_w) * 12 && c.w > cur_w)
        // กว้างเท่ากันเลือกตัวที่สูงกว่า แล้วไฟล์ใหญ่กว่า (บีบอัดน้อยกว่า · Gemini ชี้ BUGS ข้อ 542)
        .max_by_key(|c| (c.w, c.h, c.bytes))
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
    })
}

/// โหลดทุกรูปที่ยังไม่มีไฟล์ไว้ที่ <dir>/<key>-c<ลำดับ>.<นามสกุล> แล้วรวมไฟล์ที่เหมือนกันเป๊ะ · โหลดไม่ได้ข้ามไป
pub fn build(dir: &Path, key: &str, inputs: &[CandInput], proxy: &str) -> Vec<CoverCand> {
    let mut items: Vec<CoverCand> = vec![];
    // ลิงก์ที่โหลดได้แล้ว ใช้ไฟล์เดิม ไม่โหลดซ้ำ (Gemini ชี้ BUGS ข้อ 542)
    let mut got: std::collections::HashMap<String, String> = std::collections::HashMap::new();
    for (i, inp) in inputs.iter().enumerate() {
        let (path, fresh) = match &inp.path {
            Some(p) => (p.clone(), false),
            None => match got.get(&inp.url) {
                Some(p) => (p.clone(), false),
                None => {
                    let dest = dir.join(format!("{key}-c{i}.{}", ext_of(&inp.url)));
                    match fetch_image(&inp.url, &dest, proxy, true) {
                        Ok(Some(_)) => (dest.to_string_lossy().to_string(), true),
                        _ => continue,
                    }
                }
            },
        };
        if fresh { got.insert(inp.url.clone(), path.clone()); }
        if let Some(c) = cand_of(&inp.site, &inp.url, &path) {
            // ไฟล์ที่เพิ่งโหลดเองแล้วไบต์ซ้ำกับตัวที่มี ลบทิ้ง ไม่ค้างไฟล์ซ้ำ · ไฟล์ที่ผู้เรียกส่งมาไม่ลบ
            if fresh && items.iter().any(|x| x.id == c.id) {
                let _ = fs::remove_file(&path);
                got.remove(&inp.url);
            }
            items.push(c);
        }
    }
    group(items)
}

#[cfg(test)]
#[path = "covers_cands_tests.rs"]
mod covers_cands_tests;
