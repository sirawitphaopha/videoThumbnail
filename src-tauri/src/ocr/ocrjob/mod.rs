//! ตัวคุมงาน OCR (แผน OCR ขั้น 10 · BUGS ข้อ 143)
//! หน้าจอเดินทีละภาพแบบงานแปลงเสียง (convert.rs) Rust อ่านหนึ่งภาพต่อหนึ่งคำสั่ง จึงหยุดชั่วคราว อ่านต่อ และอ่านเฉพาะบรรทัดที่เลือก ได้จากฝั่งหน้าจอ
//! ตัวอ่านแบบเทียบภาพ (nOCR Binary OCR ตัวสอนเอง) ที่เปิดหยุดสอนไว้ เจอตัวที่ฐานไม่รู้จัก คืนคำขอสอนแทนผล หน้าจอเปิดหน้าต่างสอนแล้วส่งคำตอบกลับ
//!   จำตัวนี้ ใช้ครั้งเดียว ข้ามใส่ * หยุด แล้วหน้าจออ่านภาพเดิมซ้ำ · ตาม RunNOcrLoop กับ RunBinaryImageCompareOcrLoop ของ Subtitle Edit
//! ฐานที่สอนบันทึกทันทีลงโฟลเดอร์ของผู้ใช้ (app_local_data/ocr) ฐานที่แนบมาในตัวติดตั้งไม่ถูกแก้ ครั้งต่อไปเปิดฐานของผู้ใช้ก่อน
//! หลังอ่าน ตัวแก้คำ OCR (ocrfix.rs) แก้ข้อความ ตัวชี้จุดสงสัย (suspect.rs) ติดเหตุ และหาตำแหน่งแบบ ASS ทีละบรรทัด (ocrsrc.rs an_lines)
//! อ่านภาพจากโฟลเดอร์ทำงานของโปรแกรมอย่างเดียว ไม่แตะไฟล์หนังและไฟล์ซับ

use crate::ocr::binocr::{BinDb, BinOpts, BinReader};
use crate::ocr::nocr::{Bmp, NChar, NLine, NOcrDb, Piece};
use crate::ocr::nocr_lines::{Algo, Rng, generate};
use crate::ocr::nocr_text::{LineRead, NOcrReader, ReadOpts, ReadOut};
use crate::ocr::ocrfix::{Ctx, FixEngine, Hunspell, Mine, NoSpell, Spell};
use crate::ocr::ocrprep::Prep;
use crate::ocr::ocrsrc::OcrItem;
use crate::ocr::ownocr::{OwnOpts, OwnReader};
use crate::ocr::paddle::PaddleOpts;
use crate::ocr::suspect::Reason;
use crate::ocr::tesseract::TessOpts;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

// ---------------------------------------------------------------- ค่าตั้ง

/// ค่าตั้งของงาน OCR ที่หน้าจอส่งมาทุกคำสั่ง · ค่าตั้งต้นตาม SeOcr ของ Subtitle Edit เว้นที่บอกว่าแคลร์ตั้ง
#[derive(Deserialize, Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct OcrCfg {
    /// ตัวหลัก paddle tesseract nocr binary own · ค่าตั้งต้น paddle (แม่นสุดในผลเทียบ ACCA)
    pub engine: String,
    pub paddle: PaddleOpts,
    pub tess: TessOpts,
    /// ชื่อฐาน nOCR ไม่มีนามสกุล
    pub nocr_db: String,
    /// จุดผิดที่ยอมของ nOCR และตัวสอนเอง
    pub max_wrong: i32,
    /// ลองบิดตัวเอียงตอนจับคู่ไม่ได้
    pub italic: bool,
    /// จุดที่นับเป็นเว้นวรรคของ nOCR · 0 ตัดสินเอง
    pub space_px: i32,
    /// ทางสุดท้ายเดาตัวที่ใกล้ที่สุด (หน้าจอของ Subtitle Edit ปิด)
    pub last_ditch: bool,
    pub bin_db: String,
    /// เปอร์เซ็นต์ผิดสูงสุดของ Binary OCR (0–1)
    pub bin_max_err: f64,
    pub bin_space_px: i32,
    /// ชื่อฐานของตัวสอนเอง
    pub own_db: String,
    /// ฐานสำรองข้ามตัวอ่าน nOCR กับ Binary OCR
    pub fallback: bool,
    /// เจอตัวที่ไม่รู้จักหยุดให้สอน · ปิดใส่ * แทน
    pub teach: bool,
    /// จำนวนเส้นที่วาดเองตอนสอน (NOcrNoOfLinesToAutoDraw) กับวิธีวาด
    pub lines: usize,
    pub algo: Algo,
    /// ตัวช่วยตรวจ paddle:tiny paddle:small paddle:medium tesseract nocr binary own · ชี้จุดอย่างเดียว ไม่แก้ข้อความ
    pub helpers: Vec<String>,
    pub prep: Prep,
    /// ใช้ตัวแก้คำ OCR
    pub fix: bool,
    /// ภาษาของรายการแก้คำ (รหัสสามตัว eng tha)
    pub lang3: String,
    /// พจนานุกรม Hunspell (en_US) · ว่างคือไม่ตรวจคำ
    pub dict: String,
    /// เดาคำที่ไม่รู้จัก
    pub guess: bool,
    /// เกณฑ์ค่าความมั่นใจของ PaddleOCR (suspect.rs CONF_MIN)
    pub conf_min: f32,
    /// ตัดบรรทัดเองเมื่ออ่านได้เกินสองบรรทัด (DoAutoBreak ของ Subtitle Edit ค่าตั้งต้นเปิด · ocrbreak.rs)
    pub auto_break: bool,
    /// ตัวตัดคำไทยของตัวแก้คำ kham nlpo3 · ว่างคือไม่ตรวจคำไทย (BUGS ข้อ 236.11 ค่าตั้งต้น kham แคลร์ตั้ง)
    pub thai_seg: String,
    /// ความยาวบรรทัดสูงสุดของตัวตัดบรรทัดเอง (BUGS ข้อ 242.2 ค่าตั้งต้น 43 แบบ Subtitle Edit)
    pub break_max: usize,
}

impl Default for OcrCfg {
    fn default() -> Self {
        OcrCfg {
            engine: "paddle".into(),
            paddle: PaddleOpts::default(),
            tess: TessOpts::default(),
            nocr_db: "Latin".into(),
            max_wrong: 25,
            italic: true,
            space_px: 0,
            last_ditch: false,
            bin_db: "Latin".into(),
            bin_max_err: 0.5,
            bin_space_px: 12,
            own_db: "Thai".into(),
            fallback: false,
            teach: true,
            lines: 60,
            algo: Algo::Random,
            helpers: vec![],
            prep: Prep::default(),
            fix: true,
            lang3: "eng".into(),
            dict: "en_US".into(),
            guess: true,
            conf_min: crate::ocr::suspect::CONF_MIN,
            auto_break: true,
            thai_seg: "kham".into(),
            break_max: 43,
        }
    }
}

/// โฟลเดอร์ที่ตัวคุมงานใช้ · ocr ของที่แนบมา (tools/ocr) · user ของผู้ใช้ (ฐานที่สอน ชุดภาษาที่โหลด พจนานุกรมของผู้ใช้) · work ภาพชั่วคราว
#[derive(Clone)]
pub struct Dirs {
    /// ffmpeg ที่ใช้วาดตัวอักษรตอนฝึกจากฟอนต์ (หน้าต่างฝึกจากฟอนต์ ขั้น 11)
    pub tools: PathBuf,
    pub ocr: PathBuf,
    pub user: PathBuf,
    pub work: PathBuf,
}

impl Dirs {
    pub fn of(app: &tauri::AppHandle) -> Result<Dirs, String> {
        use tauri::Manager;
        let tools = crate::app::tools::tools_dir(app)?;
        let user = app
            .path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
            .join("ocr");
        // โมเดลภาษาของ PaddleOCR ที่ผู้ใช้โหลดเอง (BUGS ข้อ 152)
        crate::ocr::paddle::set_user_dir(user.join("paddle"));
        Ok(Dirs {
            ocr: tools.join("ocr"),
            tools,
            user,
            work: crate::subtitle::subs::work_dir(app)?,
        })
    }
}

// ---------------------------------------------------------------- คำสั่งของหน้าจอ

fn with_session<T>(f: impl FnOnce(&mut Session) -> Result<T, String>) -> Result<T, String> {
    let mut g = session();
    let s = g.as_mut().ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?;
    f(s)
}

/// อ่านภาพลำดับ index (นับจาก 0) · ผลหรือคำขอสอน
#[tauri::command]
pub async fn ocr_read(
    app: tauri::AppHandle,
    index: usize,
    cfg: OcrCfg,
) -> Result<ReadResult, String> {
    let d = Dirs::of(&app)?;
    crate::ocr::tesseract::TESS_STOP.store(false, std::sync::atomic::Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || with_session(|s| read(s, &d, &cfg, index)))
        .await
        .map_err(|e| e.to_string())?
}

/// คำตอบของหน้าต่างสอน
#[tauri::command]
pub async fn ocr_teach(answer: TeachAnswer, cfg: OcrCfg) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || with_session(|s| teach(s, &cfg, answer)))
        .await
        .map_err(|e| e.to_string())?
}

/// ปุ่มของหน้าต่างคำที่ไม่รู้จัก
// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_word(action: &str, word: &str, to: Option<&str>) -> Result<(), String> {
    with_session(|s| self::word(s, action, word, to))
}

/// คำแนะนำของคำที่ไม่รู้จัก
// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_suggest(word: &str) -> Result<Vec<String>, String> {
    with_session(|s| {
        Ok(s.fix
            .as_ref()
            .map(|f| f.1.suggestions(word))
            .unwrap_or_default())
    })
}

/// ชื่อเดียวกันเขียนสองแบบ ดูทั้งไฟล์ · หน้าจอเรียกหลังอ่านครบหรือหลังแก้ข้อความ
#[tauri::command(async)]
pub fn ocr_names(lines: Vec<String>) -> Vec<Vec<Reason>> {
    crate::ocr::suspect::name_variants(&lines)
}

/// รายชื่อฐานที่มี
#[tauri::command(async)]
pub fn ocr_dbs(app: tauri::AppHandle) -> Result<DbList, String> {
    Ok(db_list(&Dirs::of(&app)?))
}

#[tauri::command]
pub async fn ocr_inspect(
    app: tauri::AppHandle,
    index: usize,
    cfg: OcrCfg,
) -> Result<InspView, String> {
    let d = Dirs::of(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut g = session();
        inspect(g.as_mut().ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?, &d, &cfg, index)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ocr_inspect_update(
    li: usize,
    text: String,
    italic: bool,
    lines: Option<DrawnLines>,
    cfg: OcrCfg,
) -> Result<InspView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut g = session();
        inspect_update(
            g.as_mut().ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?,
            &cfg,
            li,
            &text,
            italic,
            lines.as_ref(),
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ocr_inspect_delete(li: usize, cfg: OcrCfg) -> Result<InspView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut g = session();
        inspect_delete(g.as_mut().ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?, &cfg, li)
    })
    .await
    .map_err(|e| e.to_string())?
}

// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_inspect_draw(li: usize, lines: usize, cfg: OcrCfg) -> Result<DrawnLines, String> {
    let mut g = session();
    let (fg, bg) = inspect_draw(g.as_mut().ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?, &cfg, li, lines)?;
    Ok(DrawnLines { fg, bg })
}

// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_inspect_teach(li: usize, cfg: OcrCfg) -> Result<TeachReq, String> {
    let mut g = session();
    inspect_teach(g.as_mut().ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?, &cfg, li)
}

/// ตรวจบรรทัดใหม่หลังสอนคู่ที่ดีกว่า (ฐานเปลี่ยนแล้ว) · ตาม ReloadMatches
// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_inspect_reload(cfg: OcrCfg) -> Result<InspView, String> {
    let mut g = session();
    let s = g.as_mut().ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?;
    s.insp_match(&cfg)?;
    s.insp_view()
}

/// ภาพที่แต่งแล้วของภาพลำดับ index ให้หน้าต่างแต่งภาพก่อนอ่านดู (PNG data URL)
#[tauri::command]
pub async fn ocr_prep_preview(index: usize, prep: Prep) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let file = session()
            .as_ref()
            .and_then(|s| s.items.get(index))
            .map(|it| it.img.file.clone())
            .ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?;
        let img = image::open(&file)
            .map_err(|e| format!("เปิดภาพซับไม่ได้ {e}"))?
            .to_rgba8();
        Ok(png_url(&crate::ocr::ocrprep::preprocess(&img, &prep)))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// โมเดล PaddleOCR ที่แนบมา (ชื่อโฟลเดอร์ที่มี inference.onnx)
#[tauri::command(async)]
pub fn ocr_paddle_models(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    Ok(crate::ocr::paddle::models(&Dirs::of(&app)?.ocr))
}

/// ลบฐานของผู้ใช้ลงถังขยะ (หน้าต่างตั้งค่า nOCR ปุ่มลบ) · ฐานที่แนบมาลบไม่ได้ · ฐานที่โหลดอยู่ในงานนี้ปิดก่อน
// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_db_delete(app: tauri::AppHandle, kind: &str, name: &str) -> Result<(), String> {
    check_name(name)?;
    let d = Dirs::of(&app)?;
    let (_, user) = db_paths(&d, kind, name);
    if !user.is_file() {
        return Err(format!("ฐาน {name} เป็นฐานที่แนบมากับโปรแกรม ลบไม่ได้"));
    }
    crate::app::outfile::to_trash(&user)?;
    forget_db(kind, name);
    Ok(())
}

/// ฐานที่โหลดค้างในงานนี้ปิดทิ้ง ให้อ่านครั้งต่อไปโหลดจากไฟล์ใหม่ (หลังลบ เปลี่ยนชื่อ แก้ฐานจากหน้าต่างอื่น)
pub(crate) fn forget_db(kind: &str, name: &str) {
    if let Some(s) = session().as_mut() {
        s.forget(kind, name);
    }
}

impl Session {
    /// ทิ้งฐานที่โหลดอยู่ รอบหน้าโหลดจากไฟล์ใหม่
    fn forget(&mut self, kind: &str, name: &str) {
        let same = |loaded: Option<&String>| loaded.is_some_and(|n| n == name);
        match kind {
            "nocr" if same(self.nocr.as_ref().map(|x| &x.0)) => self.nocr = None,
            "binary" if same(self.bin.as_ref().map(|x| &x.0)) => self.bin = None,
            "own" if same(self.own.as_ref().map(|x| &x.0)) => self.own = None,
            _ => {}
        }
    }

    /// ผลบันทึกฐานที่เพิ่งแก้ในงาน · บันทึกไม่ได้ทิ้งฐานที่แก้แล้ว รอบหน้าโหลดของเดิมจากไฟล์
    /// เดิมจอบอกว่าไม่สำเร็จแต่งานใช้ค่าใหม่ไปแล้ว และรายการในประวัติหายเพราะหาตัวเดิมไม่เจอ (BUGS ข้อ 1534)
    fn kept(&mut self, kind: &str, name: &str, saved: Result<(), String>) -> Result<(), String> {
        if saved.is_err() {
            self.forget(kind, name);
        }
        saved
    }

    /// แบบเดียวกับ kept ของฐานเส้นที่โหลดอยู่ตอนนี้ (nOCR หรือตัวสอนเอง)
    fn kept_loaded(&mut self, kind: &str, saved: Result<(), String>) -> Result<(), String> {
        let loaded = if kind == "own" { &self.own } else { &self.nocr };
        let name = loaded.as_ref().map(|x| x.0.clone()).unwrap_or_default();
        self.kept(kind, &name, saved)
    }
}

/// เขียนฐานลงไฟล์ของผู้ใช้
fn store_nocr(db: &NOcrDb) -> Result<(), String> {
    ensure_parent(&db.file)?;
    db.save()
}

fn store_bin(db: &BinDb) -> Result<(), String> {
    ensure_parent(&db.file)?;
    db.save()
}

/// คัดลอกภาพซับลงคลิปบอร์ด (dest copy) หรือบันทึกเป็น PNG ที่ path (dest save) · ปุ่มคัดลอกภาพ บันทึกภาพ ของ Subtitle Edit
/// บันทึกไม่เขียนทับ ชื่อชนต่อท้ายเลข คืนที่อยู่ไฟล์ที่ได้ · dry ไม่แตะคลิปบอร์ด (ตัวตรวจ ห้ามแตะคลิปบอร์ดของคนที่ใช้คอม)
#[tauri::command]
pub async fn ocr_image_out(
    app: tauri::AppHandle,
    index: usize,
    dest: String,
    path: Option<String>,
    dry: bool,
) -> Result<String, String> {
    use tauri::Manager;
    let hwnd = app
        .get_webview_window("main")
        .and_then(|w| w.hwnd().ok())
        .map_or(0, |h| h.0 as isize);
    tauri::async_runtime::spawn_blocking(move || {
        let file = session()
            .as_ref()
            .and_then(|s| s.items.get(index))
            .map(|it| it.img.file.clone())
            .ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?;
        let png = std::fs::read(&file).map_err(|e| format!("อ่านภาพซับไม่ได้ {e}"))?;
        if dest == "copy" {
            let img = image::load_from_memory(&png)
                .map_err(|e| format!("อ่านภาพซับไม่ได้ {e}"))?
                .to_rgba8();
            if !dry {
                crate::app::winutil::clipboard_image(hwnd, &png, &img)?;
            }
            return Ok(String::new());
        }
        let want = PathBuf::from(path.ok_or("ยังไม่ได้เลือกที่เก็บ")?);
        let dir = want
            .parent()
            .filter(|d| d.is_dir())
            .ok_or("หาโฟลเดอร์ที่เก็บไม่เจอ")?
            .to_path_buf();
        let out = crate::app::outfile::free_name(&dir, &want);
        // เขียนไฟล์ชั่วคราวแล้วย้ายแบบไม่ทับ ตามกฎไฟล์ของโปรแกรม (ผู้ช่วยตรวจทาน R14 · เดิมเขียนตรงที่ชื่อว่าง)
        crate::cover::link::write_new(&out, &png).map_err(|e| format!("บันทึกภาพไม่ได้ {e}"))?;
        Ok(out.display().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// หยุดงาน · ล้างตัวที่รอสอนกับคำตอบที่ผูกกับภาพ
// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_stop() {
    // บอก Tesseract ก่อนรอล็อก ภาพที่อ่านอยู่ไม่ลองซ้ำต่อ (AUDIT 2026-12-12 ข้อ 69)
    crate::ocr::tesseract::TESS_STOP.store(true, std::sync::atomic::Ordering::SeqCst);
    if let Some(s) = session().as_mut() {
        s.pending = None;
        s.skip.clear();
        s.once.clear();
    }
}

mod history;
pub use history::*;

mod inspect;
pub use inspect::*;

mod teach;
pub use teach::*;

mod results;
pub use results::*;

mod session;
pub use session::*;

/// ฐานกับพจนานุกรม (แยกไฟล์ BUGS ข้อ 977.3)
mod dbs;
pub use dbs::*;

#[cfg(test)]
mod tests;
