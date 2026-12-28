//! ระบบเฟรม แตกภาพหนังทีละเฟรม บันทึกภาพ กดหัวใจเฟรมที่ชอบ (BUGS ข้อ 170 · ROADMAP ข้อ 28 · docs/PLAN-2026-11-29-เฟรม.md)
//! calc ชื่อไฟล์ เวลา ช่วง ที่เก็บ · thumbs ภาพเล็กของช่วงกับภาพตอนชี้เส้นเวลา · full แคชภาพเต็ม · save บันทึกและคัดลอก
//! หัวใจกับรายการที่บันทึกเก็บในคลังของโปรแกรม (Movie.likes Movie.frames_saved) ไม่แตะไฟล์หนัง
//! ไฟล์อื่นเรียกผ่าน crate::grab::<โมดูล> · คำสั่งลงทะเบียนในรายการคำสั่งของ lib.rs ด้วยที่อยู่เต็ม
use std::path::PathBuf;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::app::library::{LibraryStore, Movie};
use crate::app::store::SettingsStore;

pub mod calc;
pub mod full;
pub mod hdr;
pub mod moving;
pub mod names;
/// PNG 16 บิตกับก้อนสี cICP ของหนัง 10 บิตและ HDR (AUDIT-2026-12-12 ข้อ 84 · BUGS ข้อ 482.9)
pub mod png16;
#[cfg(test)]
#[path = "png16_tests.rs"]
mod png16_tests;
pub mod pngopt;
pub mod save;
/// ภาพสรุปทั้งเรื่อง (AUDIT-2026-12-12 ข้อ 85 · BUGS ข้อ 482.10)
pub mod sheet;
#[cfg(test)]
#[path = "sheet_tests.rs"]
mod sheet_tests;
pub mod space;
pub mod thumbs;
pub mod trick;

/// ค่าตั้งของภาพเฟรมที่บันทึก (หน้าตั้งค่าหัวข้อเฟรม · ROADMAP 28.15 28.17)
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct FrameImg {
    /// "png" (ตั้งต้น) | "jpg" | "webp" | "heic" | "tiff"
    pub format: String,
    /// คุณภาพ JPG กับ HEIC 1 ถึง 100
    pub quality: u8,
    /// "beside" โฟลเดอร์ย่อยข้างไฟล์หนัง (ตั้งต้น) | "folder" โฟลเดอร์ที่เลือก แยกโฟลเดอร์ละเรื่อง
    pub dir_mode: String,
    pub dir: String,
    /// โฟลเดอร์แคชภาพเต็ม ว่าง = ในข้อมูลโปรแกรมบนไดรฟ์ C (BUGS ข้อ 170.5 ③)
    pub cache_dir: String,
    /// คำตอบของหนัง HDR หรือ 10 บิตแต่ละเรื่อง "heic" เปลี่ยนเป็น HEIC เก็บ HDR · "sdr" ไม่เปลี่ยน บันทึกเป็นภาพธรรมดา · กุญแจคือเลขเรื่องบนชั้นวาง หรือที่อยู่ไฟล์ตัวเล็ก (BUGS ข้อ 170.5 ④)
    #[serde(skip_serializing_if = "std::collections::BTreeMap::is_empty")]
    pub hdr_pick: std::collections::BTreeMap<String, String>,
    /// บีบไฟล์ PNG ด้วย oxipng ภาพไม่เปลี่ยนสักจุด ไฟล์เล็กลง บันทึกช้าลง ตั้งต้นปิด (BUGS ข้อ 309 · ROADMAP 64.6)
    pub png_optimize: bool,
    /// หนัง 10 บิตหรือ HDR บันทึกเป็น PNG ได้ PNG 16 บิตไม่ตัดบิต หนัง HDR ใส่ข้อมูลสี cICP · ปิด = แปลงเป็นภาพธรรมดา 8 บิตแบบเดิม ตั้งต้นเปิด (BUGS ข้อ 482.9)
    pub png16: bool,
    /// ภาพสรุปทั้งเรื่อง จำนวนคอลัมน์กับแถวตั้งต้นของหน้าต่างปรับแต่ง 1 ถึง 10 ตั้งต้น 4 × 4 (BUGS ข้อ 482.10)
    pub sheet_cols: u32,
    pub sheet_rows: u32,
    /// ความกว้างตั้งต้นของภาพสรุป 1280 1920 2560 3840 ตั้งต้น 1920 (BUGS ข้อ 487.1)
    pub sheet_width: u32,
}

impl Default for FrameImg {
    fn default() -> Self {
        Self {
            format: "png".into(),
            quality: 92,
            dir_mode: "beside".into(),
            dir: String::new(),
            cache_dir: String::new(),
            hdr_pick: Default::default(),
            png_optimize: false,
            png16: true,
            sheet_cols: 4,
            sheet_rows: 4,
            sheet_width: 1920,
        }
    }
}

impl FrameImg {
    /// ค่าที่อยู่นอกรายการกลับเป็นค่าตั้งต้น (store.rs sanitize)
    pub fn sanitized(mut self) -> Self {
        let d = Self::default();
        if !["png", "jpg", "webp", "heic", "tiff"].contains(&self.format.as_str()) {
            self.format = d.format;
        }
        if !(1..=100).contains(&self.quality) {
            self.quality = d.quality;
        }
        if !(1..=10).contains(&self.sheet_cols) {
            self.sheet_cols = d.sheet_cols;
        }
        if !(1..=10).contains(&self.sheet_rows) {
            self.sheet_rows = d.sheet_rows;
        }
        if ![1280, 1920, 2560, 3840].contains(&self.sheet_width) {
            self.sheet_width = d.sheet_width;
        }
        if !["beside", "folder"].contains(&self.dir_mode.as_str()) {
            self.dir_mode = d.dir_mode;
        }
        if self.dir.trim().is_empty() {
            self.dir = String::new();
            if self.dir_mode == "folder" {
                self.dir_mode = "beside".into();
            }
        }
        // โฟลเดอร์แคชต้องเป็นที่อยู่เต็มแบบมีไดรฟ์ (C:\... หรือ \\server\...) ที่อยู่แบบอื่นกลับเป็นค่าตั้งต้น
        let c = self.cache_dir.trim();
        let full = c.len() >= 3
            && c.as_bytes()[1] == b':'
            && (c.as_bytes()[2] == b'\\' || c.as_bytes()[2] == b'/')
            || c.starts_with("\\\\");
        self.cache_dir = if full && !c.contains("..") {
            c.to_string()
        } else {
            String::new()
        };
        // คำตอบ HDR รับแค่สองค่า ไม่เกิน 5,000 เรื่อง
        self.hdr_pick
            .retain(|k, v| !k.is_empty() && k.len() <= 1024 && (v == "heic" || v == "sdr"));
        while self.hdr_pick.len() > 5000 {
            let k = self.hdr_pick.keys().next().cloned().unwrap_or_default();
            self.hdr_pick.remove(&k);
        }
        self
    }
    /// โฟลเดอร์ที่เลือก · None = ข้างไฟล์หนัง
    pub fn folder(&self) -> Option<PathBuf> {
        (self.dir_mode == "folder" && !self.dir.trim().is_empty())
            .then(|| PathBuf::from(self.dir.trim()))
    }
    /// ค่าของตัวแปลงรูปกราฟ (encode_image) สำหรับชนิดที่ไม่ใช่ PNG
    pub fn graph_img(&self) -> crate::audio::graphimg::GraphImg {
        crate::audio::graphimg::GraphImg {
            format: self.format.clone(),
            quality: self.quality,
            bits: 8,
            gray: false,
            dpi: 72,
            subsampling: "444".into(),
            compress: "default".into(),
            transparent: false,
            ..Default::default()
        }
    }
}

/// เฟรมที่กดหัวใจ จดแค่เลขเฟรมกับเวลา ไม่เก็บภาพ (28.28.4)
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct FrameLike {
    pub n: u32,
    /// เวลาเริ่มของเฟรม มิลลิวินาที นับจากเฟรมแรก
    pub ms: i64,
    /// เวลาที่กดหัวใจ มิลลิวินาทีนับจาก 1970 · ไม่มี = กดก่อนโปรแกรมจดวันที่ (หน้าคลังภาพแบบตามวันที่เก็บ BUGS ข้อ 202.5)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at: Option<i64>,
}

/// ภาพเฟรมที่บันทึกจากโปรแกรม · tag ส่วนต่อท้ายของภาพพร้อมซับ (ว่าง = ไม่มีซับ) · track แทร็กซับที่ใช้ (f:<เลข> ซับในหนัง หรือ p:<ที่อยู่> ไฟล์ที่จับคู่) แยกซับภาษาเดียวกันคนละแทร็ก (BUGS ข้อ 170.5 ②)
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct SavedFrame {
    pub n: u32,
    pub path: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub tag: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub track: String,
    /// เวลาที่บันทึก มิลลิวินาทีนับจาก 1970 · ไม่มี = บันทึกก่อนโปรแกรมจดวันที่ (BUGS ข้อ 202.5)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at: Option<i64>,
    /// ภาพเคลื่อนไหวที่ทำจากช่วงของหนัง ไม่มี = ภาพนิ่ง (BUGS ข้อ 1113)
    #[serde(flatten, skip_serializing_if = "Option::is_none")]
    pub moving: Option<moving::Moving>,
}

/// เวลาตอนนี้ มิลลิวินาทีนับจาก 1970 (นาฬิกาเครื่องเพี้ยนก่อน 1970 ได้ 0)
pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
}

/// วันที่แก้ไฟล์ล่าสุด มิลลิวินาทีนับจาก 1970 · ใช้กับภาพที่เจอในโฟลเดอร์แต่โปรแกรมไม่ได้จดเวลาไว้
pub fn file_ms(path: &str) -> Option<i64> {
    let t = std::fs::metadata(path).ok()?.modified().ok()?;
    let d = t.duration_since(std::time::UNIX_EPOCH).ok()?;
    i64::try_from(d.as_millis()).ok()
}

/// จดภาพที่บันทึก เฟรมเดียวกันแบบเดียวกัน (tag) จดที่อยู่ล่าสุดแทนของเดิม เรียงตามเลขเฟรมแล้วตามแบบ · at เวลาที่บันทึก (บันทึกซ้ำได้เวลาใหม่)
pub fn record_saved(
    list: &mut Vec<SavedFrame>,
    n: u32,
    tag: &str,
    track: &str,
    path: &str,
    at: i64,
) {
    list.retain(|s| s.moving.is_some() || !(s.n == n && s.tag == tag));
    list.push(SavedFrame {
        n,
        path: path.to_string(),
        tag: tag.to_string(),
        track: track.to_string(),
        at: Some(at),
        moving: None,
    });
    list.sort_by(|a, b| a.n.cmp(&b.n).then(a.tag.cmp(&b.tag)));
}

/// เปิดหรือปิดหัวใจของเฟรม เรียงตามเลขเฟรม · at เวลาที่กด · เฟรมที่มีหัวใจอยู่แล้วกดเปิดซ้ำคงเวลาเดิม
pub fn toggle_like(list: &mut Vec<FrameLike>, n: u32, ms: i64, on: bool, at: i64) {
    let was = list.iter().find(|l| l.n == n).and_then(|l| l.at);
    list.retain(|l| l.n != n);
    if on {
        list.push(FrameLike {
            n,
            ms,
            at: Some(was.unwrap_or(at)),
        });
        list.sort_by_key(|l| l.n);
    }
}

/// กดหรือเลิกหัวใจเฟรม n ของหนังเรื่อง id (ไม่เกิน 5,000 เฟรมต่อเรื่อง)
#[tauri::command]
pub fn set_frame_like(
    app: AppHandle,
    lib: State<'_, Arc<LibraryStore>>,
    id: &str,
    n: u32,
    ms: i64,
    on: bool,
) -> Result<Movie, String> {
    let mut full = false;
    let m = lib
        .update_movie(id, |m| {
            if on && m.likes.len() >= 5000 && !m.likes.iter().any(|l| l.n == n) {
                full = true;
                return;
            }
            toggle_like(&mut m.likes, n, ms, on, now_ms());
        })
        .ok_or("หาหนังในคลังไม่เจอ")?;
    if full {
        return Err("กดหัวใจได้ไม่เกิน 5,000 เฟรมต่อเรื่อง".into());
    }
    lib.save()?;
    let _ = app.emit("movie-updated", &m);
    Ok(m)
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct SavedOut {
    pub n: u32,
    pub path: String,
    /// ส่วนต่อท้ายของภาพพร้อมซับ ว่าง = ไม่มีซับ
    pub tag: String,
    /// ไฟล์ยังอยู่
    pub exists: bool,
    /// โปรแกรมจดไว้ (ไม่ใช่ = เจอจากชื่อไฟล์ในโฟลเดอร์อย่างเดียว)
    pub recorded: bool,
    /// เวลาที่บันทึก มิลลิวินาทีนับจาก 1970 · เวลาที่จดไว้ก่อน ไม่มีใช้วันที่แก้ไฟล์ · ไม่มีทั้งสอง (ไฟล์หายและจดก่อนมีวันที่) = None (BUGS ข้อ 202.5)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at: Option<i64>,
    /// ไม่มี = ภาพนิ่ง (BUGS ข้อ 1113)
    #[serde(flatten, skip_serializing_if = "Option::is_none")]
    pub moving: Option<moving::Moving>,
}

/// รวมรายการที่จดไว้กับไฟล์ที่เจอในโฟลเดอร์ (ชื่อบอกเลขเฟรม 28.28.2) · นับภาพละแบบ (เลขเฟรมกับส่วนต่อท้าย) · แบบเดียวกันเอาไฟล์ที่ยังอยู่ก่อน
/// เรียงตามเลขเฟรม ภาพไม่มีซับขึ้นก่อนภาพพร้อมซับ · ภาพเคลื่อนไหวแยกนับ เริ่มเฟรมเดียวกับภาพนิ่งได้
pub fn merge_saved(recorded: &[SavedFrame], found: &[(u32, String, String)]) -> Vec<SavedOut> {
    let still = |r: &&SavedFrame| r.moving.is_none();
    let mut out: Vec<SavedOut> = found
        .iter()
        .map(|(n, tag, p)| {
            let mut stills = recorded.iter().filter(still);
            let rec = stills.find(|r| r.n == *n && r.tag == *tag);
            SavedOut {
                n: *n,
                path: p.clone(),
                tag: tag.clone(),
                exists: true,
                recorded: rec.is_some(),
                at: rec.and_then(|r| r.at).or_else(|| file_ms(p)),
                moving: None,
            }
        })
        .collect();
    for r in recorded.iter().filter(still) {
        if !out.iter().any(|o| o.n == r.n && o.tag == r.tag) {
            out.push(SavedOut {
                n: r.n,
                path: r.path.clone(),
                tag: r.tag.clone(),
                exists: std::path::Path::new(&r.path).is_file(),
                recorded: true,
                at: r.at.or_else(|| file_ms(&r.path)),
                moving: None,
            });
        }
    }
    out.sort_by(|a, b| {
        a.n.cmp(&b.n)
            .then(a.tag.cmp(&b.tag))
            .then(b.exists.cmp(&a.exists))
            .then(a.path.cmp(&b.path))
    });
    out.dedup_by(|b, a| a.n == b.n && a.tag == b.tag);
    out.extend(moving::moving_out(recorded));
    out.sort_by_key(|o| o.n);
    out
}

/// ไฟล์ภาพเฟรมของหนังเรื่องนี้ในโฟลเดอร์ (เลขเฟรม ส่วนต่อท้าย ที่อยู่)
pub fn found_in(dir: &std::path::Path, stem: &str) -> Vec<(u32, String, String)> {
    // ไฟล์ที่บันทึกก่อนมีการย่อชื่อยังขึ้นต้นด้วยชื่อเต็ม
    let short = calc::frame_stem(dir, stem);
    std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            calc::parse_frame_tag_of(stem, &name)
                .or_else(|| calc::parse_frame_tag_of(&short, &name))
                .map(|(n, t)| (n, t, e.path().to_string_lossy().to_string()))
        })
        .collect()
}

/// ภาพที่บันทึกแล้วของหนัง (แท็บเฟรมของเรื่อง 28.24.8) · id ว่าง = ไฟล์ที่ไม่อยู่บนชั้นวาง ดูจากโฟลเดอร์อย่างเดียว
/// โฟลเดอร์ภาพอยู่นอกที่ที่หน้าจอเปิดได้ อนุญาตทีละไฟล์ที่ยังอยู่ ไม่งั้นภาพเคลื่อนไหวเล่นไม่ได้ (BUGS ข้อ 1113)
#[tauri::command]
pub fn grab_saved(
    app: AppHandle,
    settings: State<'_, SettingsStore>,
    lib: State<'_, Arc<LibraryStore>>,
    movie: &str,
    id: Option<String>,
) -> Result<Vec<SavedOut>, String> {
    let fi = settings
        .current
        .lock()
        .map_err(|_| "อ่านค่าตั้งไม่ได้")?
        .frame_img
        .clone();
    let mp = std::path::Path::new(&movie);
    let dir = calc::save_dir(mp, fi.folder().as_deref());
    let stem = mp
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let found = found_in(&dir, &stem);
    let recorded = id
        .and_then(|id| {
            lib.movies
                .lock()
                .ok()?
                .iter()
                .find(|m| m.id == id)
                .map(|m| m.frames_saved.clone())
        })
        .unwrap_or_default();
    let saved = merge_saved(&recorded, &found);
    let scope = app.asset_protocol_scope();
    for one in saved.iter().filter(|s| s.exists) {
        let _ = scope.allow_file(&one.path);
    }
    Ok(saved)
}

/// โฟลเดอร์ที่เก็บภาพของหนังเรื่องนี้ตามค่าตั้งตอนนี้ (หน้าจอบอกในคำอธิบายปุ่ม)
#[tauri::command]
pub fn grab_dir(settings: State<'_, SettingsStore>, movie: &str) -> Result<String, String> {
    let fi = settings
        .current
        .lock()
        .map_err(|_| "อ่านค่าตั้งไม่ได้")?
        .frame_img
        .clone();
    Ok(
        calc::save_dir(std::path::Path::new(&movie), fi.folder().as_deref())
            .to_string_lossy()
            .to_string(),
    )
}

#[cfg(test)]
mod tests;
