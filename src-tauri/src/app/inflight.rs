//! ทะเบียนไฟล์ทำค้างที่โปรแกรมเขียนไว้ข้างไฟล์ของผู้ใช้ (BUGS ข้อ 162.4 · ROADMAP R14 ข้อ 2 กับข้อ 10 ข้อ 21 ของงานค้าง)
//! ไฟดับหรือโปรแกรมปิดกลางทาง ไฟล์ .partial กับ .old ค้างข้างเพลง ข้างซับ ข้างหนัง · ตัวกวาดตอนเปิดเดิมกวาดแค่โฟลเดอร์ tmp ของโปรแกรม
//! งานจดไฟล์ก่อนเขียนแล้วลบชื่อออกเมื่อจบ (ตัวจับ Tracked) ทะเบียนเขียนลงไฟล์ inflight.json ทุกครั้งที่เปลี่ยน
//! เปิดโปรแกรมครั้งหน้า (lib.rs เรียก init) ไล่ชื่อที่ค้าง
//! ① Temp ไฟล์ที่ยังเขียนไม่เสร็จ ลบทิ้ง
//! ② Ready ไฟล์ที่เขียนและตรวจครบแล้ว ปลายทางหายไป (ไฟล์เดิมลงถังขยะไปแล้ว) ย้ายเข้าชื่อจริงให้ ปลายทางยังอยู่ ลบไฟล์ทำค้าง
//!   โฟลเดอร์ชั่วคราวของงาน encode ก็จดแบบ Temp ลบเฉพาะไฟล์ข้างในที่ชื่อขึ้นต้นด้วย partial แล้วลบโฟลเดอร์เมื่อว่าง (BUGS ข้อ 1068)
//! ③ Old ไฟล์รุ่นก่อนที่ย้ายหลบ ปลายทางหาย ย้ายกลับที่เดิม ปลายทางมีแล้ว ส่งลงถังขยะ
//! ลบไม่ได้เพราะไดรฟ์ไม่ได้ต่อหรือไฟล์ถูกถือไว้ ชื่ออยู่ในทะเบียนต่อ ลองใหม่ทุกครั้งที่เปิดโปรแกรม (BUGS ข้อ 1217)
//! ทะเบียนเองเขียนลงดิสก์จริงก่อนเปลี่ยนชื่อและมีไฟล์สำรอง ไฟดับตอนจดแล้วยังรู้ว่ามีอะไรค้าง (BUGS ข้อ 1271 · AUDIT encode ข้อ 74)
//! กันลบไฟล์ของผู้ใช้ผิดตัว ชื่อที่ลบหรือย้ายต้องมีคำว่า partial หรือ .old เท่านั้น
use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::outfile::{drive_is_fixed, is_away};
use crate::app::store::write_atomic;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    #[default]
    Temp,
    Ready,
    Old,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Entry {
    pub path: String,
    #[serde(default)]
    pub target: Option<String>,
    #[serde(default)]
    pub kind: Kind,
}

struct State {
    file: Option<PathBuf>,
    items: Vec<Entry>,
    /// ของรอบก่อนบนไดรฟ์ถอดได้กับเครือข่าย รอ revisit
    far: Vec<Entry>,
    /// ไฟล์หลักบนดิสก์อ่านได้ คัดลอกเป็นไฟล์สำรองได้ ไม่เอาไฟล์เสียไปทับไฟล์สำรองที่ดี
    main_ok: bool,
}

static STATE: Mutex<State> = Mutex::new(State {
    file: None,
    items: vec![],
    far: vec![],
    main_ok: false,
});

/// รอจนเนื้อไฟล์ลงดิสก์จริง · เครื่องมือจบแล้ว Windows ยังถือท้ายไฟล์ไว้ในแรมได้หลายวินาที ตัวตรวจก็อ่านจากแรมจึงผ่าน
/// ไฟดับตอนนั้นไฟล์ใหม่ขาดท้ายทั้งที่ไฟล์เดิมย้ายออกไปแล้ว (BUGS ข้อ 1532)
fn on_disk(file: &Path) -> Result<(), String> {
    match std::fs::OpenOptions::new().write(true).open(file) {
        Ok(f) => f
            .sync_all()
            .map_err(|e| format!("เขียนไฟล์ใหม่ลงดิสก์ไม่ครบ ไดรฟ์อาจเต็มหรือหลุด {e}")),
        // โปรแกรมกันไวรัสจับไฟล์อยู่ ไม่ใช่ไฟล์เสีย ตัวย้ายไฟล์บอกเหตุเองถ้ายังถูกจับ
        Err(e) => {
            actlog::note("รอไฟล์ลงดิสก์ไม่ได้", &format!("{} {e}", file.display()));
            Ok(())
        }
    }
}

/// จดไม่ได้ งานเดินต่อ เสียแค่ตัวกวาดครั้งหน้าไม่รู้จักไฟล์นี้
fn persist(s: &mut State) {
    let Some(f) = &s.file else { return };
    let made = serde_json::to_vec_pretty(&s.items)
        .map_err(std::io::Error::other)
        .and_then(|bytes| write_atomic(f, &bytes, s.main_ok));
    match made {
        Ok(()) => s.main_ok = true,
        Err(e) => actlog::note("จดทะเบียนไฟล์ทำค้างไม่ได้", &e.to_string()),
    }
}

/// ทะเบียนของรอบก่อน กับไฟล์หลักอ่านได้ไหม · ไฟล์หลักเสียใช้ไฟล์สำรอง ชื่อที่จบงานไปแล้วในไฟล์สำรองไม่มีไฟล์ให้กวาด
fn read(file: &Path) -> (Vec<Entry>, bool) {
    let load = |path: &Path| -> std::io::Result<Vec<Entry>> {
        Ok(serde_json::from_slice(&std::fs::read(path)?)?)
    };
    match load(file) {
        Ok(items) => (items, true),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => (vec![], false),
        Err(e) => {
            actlog::note("อ่านทะเบียนไฟล์ทำค้างไม่ได้ ใช้ไฟล์สำรอง", &e.to_string());
            (
                load(&file.with_extension("json.bak")).unwrap_or_default(),
                false,
            )
        }
    }
}

/// ตัวจับไฟล์ที่จดไว้ หลุดขอบเขตแล้วชื่อออกจากทะเบียน (ไม่ลบไฟล์ งานลบหรือย้ายเอง)
pub struct Tracked {
    path: String,
    /// ลบไฟล์นี้ไม่ได้ ชื่อค้างในทะเบียนไว้ให้ตัวกวาดตอนเปิดครั้งหน้า
    left: bool,
}

impl Tracked {
    /// ไฟล์เขียนและตรวจครบแล้ว ไฟดับหลังจากนี้ ถ้าปลายทางหาย ย้ายเข้าชื่อจริงให้ตอนเปิดครั้งหน้า
    /// เนื้อไฟล์ลงดิสก์ไม่ครบหรือทะเบียนเสียคืนข้อผิดพลาด งานหยุดก่อนแตะไฟล์เดิม
    pub fn ready(&self) -> Result<(), String> {
        on_disk(Path::new(&self.path))?;
        let mut s = STATE.lock_strict()?;
        if let Some(e) = s.items.iter_mut().find(|e| e.path == self.path) {
            e.kind = Kind::Ready;
        }
        persist(&mut s);
        Ok(())
    }

    /// งานจบแล้วแต่ลบไฟล์ไม่ได้ เช่น ไดรฟ์ถูกถอดไปกลางงาน
    pub fn leave(&mut self) {
        self.left = true;
    }
}

impl Drop for Tracked {
    fn drop(&mut self) {
        if self.left {
            return;
        }
        // ทะเบียนเสีย ไม่แตะ ชื่อที่ค้างไว้ตัวกวาดตอนเปิดครั้งหน้าจัดการเอง
        let Ok(mut s) = STATE.lock_strict() else {
            return;
        };
        let before = s.items.len();
        s.items.retain(|e| e.path != self.path);
        if s.items.len() != before {
            persist(&mut s);
        }
    }
}

/// จดไฟล์ทำค้างก่อนเขียน · ทะเบียนเสียคืนข้อผิดพลาด งานหยุดก่อนเขียนไฟล์ · target ชื่อจริงที่ไฟล์นี้จะไปแทน
pub fn track(path: &Path, target: Option<&Path>, kind: Kind) -> Result<Tracked, String> {
    let p = path.display().to_string();
    let mut s = STATE.lock_strict()?;
    s.items.retain(|e| e.path != p);
    s.items.push(Entry {
        path: p.clone(),
        target: target.map(|t| t.display().to_string()),
        kind,
    });
    persist(&mut s);
    Ok(Tracked {
        path: p,
        left: false,
    })
}

/// ชื่อแบบที่โปรแกรมตั้งให้ไฟล์ทำค้างเท่านั้น
fn ours(p: &Path, kind: Kind) -> bool {
    let n = p
        .file_name()
        .map(|n| n.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    match kind {
        Kind::Old => n.contains(".old"),
        _ => n.contains("partial"),
    }
}

/// โฟลเดอร์ทำงานของตัวแปลงซับภาพ ชื่อมีเลขไม่ซ้ำ โปรแกรมสร้างและทิ้งเองทั้งโฟลเดอร์ ไฟล์ข้างในชื่อตามซับของผู้ใช้
pub const WORKSHOP: &str = ".imgconv-";

fn is_workshop(dir: &Path) -> bool {
    dir.file_name().is_some_and(|n| {
        let n = n.to_string_lossy();
        n.starts_with(WORKSHOP) && n.ends_with(".partial")
    })
}

/// โฟลเดอร์ชั่วคราวที่ค้าง · มีไฟล์ที่ไม่ใช่ของโปรแกรมอยู่ข้างใน โฟลเดอร์กับไฟล์นั้นอยู่ต่อ
fn remove_folder(dir: &Path) -> bool {
    if is_workshop(dir) {
        return std::fs::remove_dir_all(dir).is_ok();
    }
    for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = e.file_name().to_string_lossy().to_lowercase();
        if name.starts_with("partial") && e.path().is_file() {
            let _ = std::fs::remove_file(e.path());
        }
    }
    std::fs::remove_dir(dir).is_ok()
}

/// ไล่ชื่อที่ค้างจากรอบก่อน คืนประโยคบอกว่าทำอะไรไปบ้าง · Ready ก่อน Old ไฟล์ใหม่ที่เขียนครบได้เข้าที่ก่อนไฟล์รุ่นก่อน
pub fn sweep(items: &[Entry]) -> Vec<String> {
    let mut out = vec![];
    let mut order: Vec<&Entry> = items.iter().collect();
    order.sort_by_key(|e| match e.kind {
        Kind::Ready => 0,
        Kind::Temp => 1,
        Kind::Old => 2,
    });
    for e in order {
        let p = Path::new(&e.path);
        if p.is_dir() && e.kind == Kind::Temp && ours(p, e.kind) {
            if remove_folder(p) {
                out.push(format!("ลบโฟลเดอร์ทำค้าง {}", p.display()));
            }
            continue;
        }
        if !p.is_file() || !ours(p, e.kind) {
            continue;
        }
        let target = e.target.as_deref().map(Path::new);
        let gone = target.is_some_and(|t| !t.exists());
        match (e.kind, target) {
            (Kind::Ready | Kind::Old, Some(t)) if gone => {
                match crate::cover::rename::move_no_replace(p, t) {
                    Ok(()) => out.push(format!("ย้ายไฟล์ที่ค้างกลับเข้าชื่อจริง {}", t.display())),
                    Err(x) => out.push(format!(
                        "ย้ายไฟล์ที่ค้างกลับเข้าชื่อจริงไม่สำเร็จ {} ไฟล์ยังอยู่ที่ {}",
                        x.title,
                        p.display()
                    )),
                }
            }
            (Kind::Old, _) => {
                // ลงถังขยะไม่ได้ต้องไม่ลบถาวร ไฟล์อยู่ที่เดิมและยังจดไว้ลองครั้งหน้า (BUGS ข้อ 1416 1526)
                out.push(match crate::app::outfile::to_trash(p) {
                    Ok(()) => format!("ส่งไฟล์รุ่นก่อนที่ค้างลงถังขยะ {}", p.display()),
                    Err(why) => format!("{why} ไฟล์รุ่นก่อนอยู่ที่ {}", p.display()),
                });
            }
            _ => {
                if std::fs::remove_file(p).is_ok() {
                    out.push(format!("ลบไฟล์ทำค้าง {}", p.display()));
                }
            }
        }
    }
    out
}

/// กวาดแล้วยังเหลืออยู่ หรือไดรฟ์ไม่ได้ต่อจึงยังไม่รู้ จำไว้ลองครั้งหน้า · โฟลเดอร์ที่เหลือแต่ไฟล์ของผู้ใช้ไม่ใช่ของเราแล้ว
fn remains(e: &Entry) -> bool {
    let p = Path::new(&e.path);
    if !ours(p, e.kind) {
        return false;
    }
    if !p.is_dir() || is_workshop(p) {
        return p.exists() || is_away(p);
    }
    let names = std::fs::read_dir(p).into_iter().flatten().flatten();
    let names: Vec<_> = names.map(|f| f.file_name()).collect();
    let made_here =
        |n: &std::ffi::OsString| n.to_string_lossy().to_lowercase().starts_with("partial");
    names.is_empty() || names.iter().any(made_here)
}

/// กวาดชุดนี้ คืนที่ยังเหลือกับประโยคบอกว่าทำอะไรไปบ้าง
fn clean(mut items: Vec<Entry>) -> (Vec<Entry>, Vec<String>) {
    let notes = sweep(&items);
    items.retain(remains);
    (items, notes)
}

/// ของรอบก่อนบนไดรฟ์ถอดได้กับเครือข่าย · เครื่องที่แชร์ปิดอยู่ตอบช้าได้เป็นนาที ห้ามเรียกจากทางที่เปิดโปรแกรมรออยู่
pub fn revisit() -> Vec<String> {
    let far = match STATE.lock_strict() {
        Ok(mut s) => std::mem::take(&mut s.far),
        Err(_) => return vec![],
    };
    if far.is_empty() {
        return vec![];
    }
    let (left, notes) = clean(far.clone());
    if let Ok(mut s) = STATE.lock_strict() {
        s.items.retain(|e| !far.contains(e) || left.contains(e));
        persist(&mut s);
    }
    notes
}

/// ตอนเปิดโปรแกรม · อ่านทะเบียนของรอบก่อน กวาด แล้วเริ่มทะเบียนใหม่จากที่ยังลบไม่ได้ (โปรแกรมเปิดได้ทีละตัว ตอนนี้ยังไม่มีงานไหนเขียนไฟล์)
pub fn init(file: PathBuf) -> Vec<String> {
    let (old, main_ok) = read(&file);
    let near = |e: &Entry| drive_is_fixed(Path::new(&e.path));
    let (here, far): (Vec<Entry>, Vec<Entry>) = old.iter().cloned().partition(near);
    let (left, notes) = clean(here);
    let Ok(mut s) = STATE.lock_strict() else {
        return notes;
    };
    (s.file, s.main_ok) = (Some(file), main_ok);
    s.items.retain(|e| !old.contains(e));
    s.items.extend(left.into_iter().chain(far.iter().cloned()));
    s.far = far;
    persist(&mut s);
    notes
}

/// ชื่อที่ยังจดอยู่ (เทส)
#[cfg(test)]
pub fn pending() -> Vec<Entry> {
    STATE.lock_peek().items.clone()
}

#[cfg(test)]
#[path = "inflight_tests.rs"]
mod tests;
