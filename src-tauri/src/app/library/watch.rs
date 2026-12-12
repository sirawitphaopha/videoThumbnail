//! เฝ้าโฟลเดอร์หนัง มีไฟล์หนังใหม่ ย้าย หรือลบ ชั้นวางอัปเดตเอง (BUGS ข้อ 312.1 · ROADMAP 61.2)
//! ใช้ crate notify (ห้องสมุด Rust) ฟังเหตุการณ์ไฟล์จาก Windows ไม่ต้องไล่อ่านโฟลเดอร์เป็นรอบ
//! เงื่อนไขที่พี่กันสั่ง *"ทำเลย เเละก็ทำตามเงื่อนไขเธอ"*
//! ① ไฟล์ที่กำลังคัดลอกเข้ามา รอจนขนาดนิ่งและไม่มีโปรแกรมอื่นเปิดเขียนอยู่ก่อน แล้วค่อยสั่งอ่าน
//!    ไม่งั้นตัวอ่านเห็นไฟล์ครึ่งเดียวแล้วขึ้นว่าไฟล์เสีย
//! ② ไฟล์ที่โปรแกรมเขียนเอง (ใส่ปก รวมแทร็ก) ไม่สั่งอ่านซ้ำ งานพวกนั้นถือตัวจับ own() ไว้ตลอดงาน
//!    งานเปลี่ยนชื่อจดคลังทันที ตัวเทียบกับคลัง (known_of) เห็นว่ารู้แล้วจึงข้าม
//! ตัวอ่านโฟลเดอร์ (scan_core) อ่านใหม่เฉพาะไฟล์ที่ขนาดหรือเวลาเปลี่ยน สั่งอ่านจึงไม่หนัก
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, UNIX_EPOCH};

use notify::event::{EventKind, ModifyKind};
use notify::{RecursiveMode, Watcher};
use tauri::{AppHandle, Manager};

use super::scan::{is_skipped_dir, unchanged};
use super::{LibraryStore, ACCEPTED};
use crate::app::actlog::note;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

/// ไม่มีเหตุการณ์ใหม่ของไฟล์นี้นานเท่านี้ ถึงเริ่มตัดสิน · ขนาดต้องเท่าเดิมอีกหนึ่งช่วงจึงนับว่านิ่ง
pub(crate) const QUIET: Duration = Duration::from_secs(3);
/// งานที่โปรแกรมเขียนเองจบแล้ว เหตุการณ์ที่ Windows ส่งตามมาช้ายังนับเป็นของงานนั้น
const OWN_TAIL: Duration = Duration::from_secs(15);
/// ไฟล์ที่ขนาดนิ่งแต่ยังมีโปรแกรมอื่นเปิดค้างนานเกินนี้ เลิกรอ เหตุการณ์ครั้งหน้าเริ่มนับใหม่
pub(crate) const GIVE_UP: Duration = Duration::from_secs(6 * 3600);
/// โฟลเดอร์ที่เฝ้าไม่ได้ (ไดรฟ์ถอดอยู่) ลองใหม่ทุกช่วงนี้
const RETRY: Duration = Duration::from_secs(60);

/// สถานะของไฟล์ที่รอตัดสิน
#[derive(Debug, Clone)]
pub(crate) struct Pending {
    pub last_event: Instant,
    pub last_size: Option<u64>,
    pub busy_since: Option<Instant>,
}

impl Pending {
    pub(crate) fn new(now: Instant) -> Self {
        Self { last_event: now, last_size: None, busy_since: None }
    }
}

/// ของจริงบนดิสก์ตอนตัดสิน
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) enum Probe {
    Missing,
    Dir,
    File { size: u64, mtime: i64, busy: bool },
}

/// คลังรู้จักที่อยู่นี้แค่ไหน
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) enum Known {
    /// มีในคลัง ขนาดกับเวลาตรงกับที่จด (โปรแกรมจดเองแล้ว หรือไม่มีอะไรเปลี่ยนจริง)
    Same,
    /// มีในคลัง หรือมีหนังในคลังอยู่ใต้โฟลเดอร์นี้
    Listed,
    No,
}

#[derive(Debug, PartialEq)]
pub(crate) enum Verdict {
    Wait,
    Drop,
    Scan,
    /// โฟลเดอร์ใหม่ เอาไฟล์หนังข้างในมารอตัดสินทีละไฟล์ (โฟลเดอร์ที่กำลังคัดลอกเข้ามา ไฟล์ข้างในยังไม่ครบ)
    Expand,
}

/// ตัดสินไฟล์หนึ่งไฟล์ · แยกจากของจริงให้เทสได้ (watch_tests.rs)
pub(crate) fn judge(st: &mut Pending, now: Instant, probe: Probe, own: bool, known: Known) -> Verdict {
    if own {
        return Verdict::Drop;
    }
    if now.duration_since(st.last_event) < QUIET {
        return Verdict::Wait;
    }
    match probe {
        Probe::Missing => if known == Known::No { Verdict::Drop } else { Verdict::Scan },
        Probe::Dir => Verdict::Expand,
        Probe::File { size, busy, .. } => {
            if known == Known::Same {
                return Verdict::Drop;
            }
            // ขนาดยังเปลี่ยน หรือเพิ่งเห็นครั้งแรก รออีกหนึ่งช่วง (ไฟล์ที่กำลังคัดลอกโตขึ้นเรื่อย ๆ)
            if st.last_size != Some(size) {
                st.last_size = Some(size);
                st.last_event = now;
                return Verdict::Wait;
            }
            if busy {
                // เริ่มนับช่วงเงียบใหม่ ไฟล์ที่โปรแกรมอื่นถืออยู่เช็กซ้ำทุก QUIET ไม่ใช่ทุกวินาที
                // เดิมไม่เลื่อน ตัวทำงานเช็กไฟล์กับคลังทุกวินาทีนานถึง 6 ชั่วโมง (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 6)
                st.last_event = now;
                let since = *st.busy_since.get_or_insert(now);
                return if now.duration_since(since) > GIVE_UP { Verdict::Drop } else { Verdict::Wait };
            }
            Verdict::Scan
        }
    }
}

pub(crate) fn is_video(p: &Path) -> bool {
    p.extension().is_some_and(|e| ACCEPTED.contains(&e.to_string_lossy().to_lowercase().as_str()))
}

/// เหตุการณ์ที่ควรสนใจ · ไฟล์หนังทุกแบบยกเว้นแค่เปิดอ่าน (ตัวอ่านโฟลเดอร์กับตัวเล่นหนังเปิดอ่านตลอด)
/// อย่างอื่นสนเฉพาะสร้าง ย้าย ลบ เผื่อเป็นโฟลเดอร์ทั้งก้อน · โฟลเดอร์ที่แค่ของข้างในเปลี่ยนไม่นับ
pub(crate) fn wanted(kind: &EventKind, p: &Path) -> bool {
    if is_video(p) {
        return !matches!(kind, EventKind::Access(_));
    }
    matches!(kind, EventKind::Create(_) | EventKind::Remove(_) | EventKind::Modify(ModifyKind::Name(_)))
}

fn key(p: &Path) -> String {
    p.to_string_lossy().to_lowercase()
}

// ---------------------------------------------------------------- งานที่โปรแกรมเขียนไฟล์เอง

static OWN: Mutex<Vec<(String, Option<Instant>)>> = Mutex::new(Vec::new());

/// ตัวจับไฟล์ที่โปรแกรมกำลังเขียนเอง หลุดขอบเขตแล้วยังข้ามเหตุการณ์ต่ออีก OWN_TAIL
pub struct Own(Vec<String>);

pub fn own(paths: &[&Path]) -> Own {
    let keys: Vec<String> = paths.iter().map(|p| key(p)).collect();
    OWN.lock_or_recover().extend(keys.iter().map(|k| (k.clone(), None)));
    Own(keys)
}

impl Drop for Own {
    fn drop(&mut self) {
        let now = Instant::now();
        let mut g = OWN.lock_or_recover();
        for k in &self.0 {
            if let Some(e) = g.iter_mut().find(|e| &e.0 == k && e.1.is_none()) {
                e.1 = Some(now);
            }
        }
    }
}

pub(crate) fn is_own(p: &Path) -> bool {
    let k = key(p);
    let mut g = OWN.lock_or_recover();
    g.retain(|e| e.1.is_none_or(|t| t.elapsed() < OWN_TAIL));
    g.iter().any(|e| e.0 == k)
}

// ---------------------------------------------------------------- ตัวเฝ้า

type Ev = notify::Result<notify::Event>;

struct Ctrl {
    watcher: Option<notify::RecommendedWatcher>,
    tx: Sender<Ev>,
    /// โฟลเดอร์ทั้งหมดที่ตั้งให้เฝ้า กับโฟลเดอร์ที่ยังเฝ้าไม่ได้ (ไดรฟ์ถอดอยู่) พร้อมเหตุผล
    total: usize,
    failed: Vec<(String, String)>,
    /// รายชื่อโฟลเดอร์ที่เฝ้าไม่ได้ตอนจดบันทึกครั้งล่าสุด · ผลเหมือนเดิมไม่จดซ้ำ
    noted: Option<Vec<String>>,
}

static CTRL: Mutex<Option<Ctrl>> = Mutex::new(None);
/// มีโฟลเดอร์ที่เฝ้าไม่ได้ ตัวทำงานลองเฉพาะโฟลเดอร์นั้นใหม่ทุก RETRY
static FAILED: AtomicBool = AtomicBool::new(false);
/// Windows แจ้งว่าตัวเฝ้ามีปัญหา (โฟลเดอร์ที่เฝ้าอยู่หายไป) ตั้งตัวเฝ้าใหม่ทั้งชุดรอบหน้า
static REBUILD: AtomicBool = AtomicBool::new(false);

/// ข้อความบันทึกของผลตั้งตัวเฝ้า
pub(crate) fn watch_note(total: usize, failed: &[(String, String)]) -> String {
    let bad: Vec<String> = failed.iter().map(|(f, e)| format!("{f} ({e})")).collect();
    format!("เฝ้า {} จาก {} โฟลเดอร์{}", total - failed.len().min(total), total, if bad.is_empty() { String::new() } else { format!(" · เฝ้าไม่ได้ {}", bad.join(", ")) })
}

/// ควรจดบันทึกไหม · จดเมื่อรายชื่อโฟลเดอร์ที่เฝ้าไม่ได้เปลี่ยนจากครั้งที่จดล่าสุด
/// เดิมจดทุกรอบที่ลองใหม่ ถอดไดรฟ์ไว้วันเดียวได้บันทึกราว 1,440 บรรทัด (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 5)
pub(crate) fn should_note(noted: &Option<Vec<String>>, failed: &[(String, String)]) -> bool {
    let now: Vec<String> = failed.iter().map(|(f, _)| f.clone()).collect();
    noted.as_ref() != Some(&now)
}

fn note_if_changed(c: &mut Ctrl) {
    if should_note(&c.noted, &c.failed) {
        note("เฝ้าโฟลเดอร์หนัง", &watch_note(c.total, &c.failed));
        c.noted = Some(c.failed.iter().map(|(f, _)| f.clone()).collect());
    }
}

/// เริ่มตัวทำงานเบื้องหลังหนึ่งตัว แล้วตั้งตัวเฝ้าตามการตั้งค่า (lib.rs เรียกตอนเปิดโปรแกรม)
pub fn start(app: &AppHandle) {
    let (tx, rx) = channel();
    *CTRL.lock_or_recover() = Some(Ctrl { watcher: None, tx, total: 0, failed: vec![], noted: None });
    let a = app.clone();
    if let Err(e) = std::thread::Builder::new().name("watch-folders".into()).spawn(move || worker(a, rx)) {
        note("เฝ้าโฟลเดอร์หนังไม่ได้", &e.to_string());
        return;
    }
    refresh(app);
}

/// ตั้งตัวเฝ้าใหม่ตามรายชื่อโฟลเดอร์กับสวิตช์ในหน้าตั้งค่า (set_settings เรียกเมื่อสองค่านี้เปลี่ยน)
pub fn refresh(app: &AppHandle) {
    let (folders, on) = {
        let s = app.state::<SettingsStore>();
        let s = s.current.lock_or_recover();
        let mut all = s.folders.clone();
        for f in &s.adult_folders {
            if !all.iter().any(|x| x.eq_ignore_ascii_case(f)) {
                all.push(f.clone());
            }
        }
        (all, s.watch_folders)
    };
    let mut g = CTRL.lock_or_recover();
    let Some(c) = g.as_mut() else { return };
    c.watcher = None;
    c.failed.clear();
    c.total = 0;
    FAILED.store(false, Ordering::SeqCst);
    REBUILD.store(false, Ordering::SeqCst);
    if !on || folders.is_empty() {
        c.noted = None;
        return;
    }
    let mut w = match notify::recommended_watcher(c.tx.clone()) {
        Ok(w) => w,
        Err(e) => {
            note("เฝ้าโฟลเดอร์หนังไม่ได้", &e.to_string());
            return;
        }
    };
    for f in &folders {
        if let Err(e) = w.watch(Path::new(f), RecursiveMode::Recursive) {
            c.failed.push((f.clone(), e.to_string()));
        }
    }
    c.total = folders.len();
    FAILED.store(!c.failed.is_empty(), Ordering::SeqCst);
    note_if_changed(c);
    c.watcher = Some(w);
}

/// ลองเฝ้าเฉพาะโฟลเดอร์ที่ยังเฝ้าไม่ได้ เพิ่มเข้าตัวเฝ้าเดิม โฟลเดอร์ที่เฝ้าอยู่แล้วไม่ถูกถอดออก
/// เดิมทิ้งตัวเฝ้าทุกโฟลเดอร์แล้วตั้งใหม่ทุก 60 วินาที ช่วงนั้นโฟลเดอร์ปกติไม่มีใครเฝ้า (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 5)
fn retry_failed(app: &AppHandle) {
    let mut g = CTRL.lock_or_recover();
    let Some(c) = g.as_mut() else { return };
    let Some(w) = c.watcher.as_mut() else {
        drop(g);
        refresh(app);
        return;
    };
    let mut still = vec![];
    for (f, _) in std::mem::take(&mut c.failed) {
        if let Err(e) = w.watch(Path::new(&f), RecursiveMode::Recursive) {
            still.push((f, e.to_string()));
        }
    }
    c.failed = still;
    FAILED.store(!c.failed.is_empty(), Ordering::SeqCst);
    note_if_changed(c);
}

fn probe_of(p: &Path) -> Probe {
    let Ok(md) = std::fs::metadata(p) else { return Probe::Missing };
    if md.is_dir() {
        return Probe::Dir;
    }
    let mtime = md.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs() as i64);
    Probe::File { size: md.len(), mtime, busy: !crate::app::outfile::no_writer(p) }
}

fn known_of(lib: &LibraryStore, p: &Path, probe: Probe) -> Known {
    let k = key(p);
    // อ่านอย่างเดียว ไม่ล้างพิษของล็อกคลัง (AUDIT 2026-12-12 ข้อ 40)
    let movies = lib.movies.lock_peek();
    if let Some(m) = movies.iter().find(|m| m.path.to_lowercase() == k) {
        if matches!(probe, Probe::File { size, mtime, .. } if unchanged(m, size, mtime)) {
            return Known::Same;
        }
        return Known::Listed;
    }
    let dir = format!("{k}\\");
    if movies.iter().any(|m| m.path.to_lowercase().starts_with(&dir)) { Known::Listed } else { Known::No }
}

/// อยู่ในโฟลเดอร์ที่ตัวอ่านโฟลเดอร์ข้ามอยู่แล้ว (ถังขยะ โฟลเดอร์ระบบ โฟลเดอร์ไฟล์เดิม)
fn skipped(p: &Path, originals: &str) -> bool {
    if !originals.is_empty() && key(p).starts_with(&format!("{}\\", originals.trim_end_matches('\\').to_lowercase())) {
        return true;
    }
    p.components().any(|c| is_skipped_dir(&c.as_os_str().to_string_lossy()))
}

/// ไฟล์หนังใต้โฟลเดอร์ ไม่เกิน limit ไฟล์ · ข้ามโฟลเดอร์แบบเดียวกับตัวอ่านโฟลเดอร์ (scan.rs)
/// ดูชนิดจาก file_type ที่ไม่ตามทางลัดโฟลเดอร์ (junction symlink) และข้ามโฟลเดอร์ไฟล์เดิม
/// เดิมใช้ is_dir ที่ตามทางลัด ทางลัดที่วนกลับหาตัวเองเรียกซ้ำไม่จบจนตัวเฝ้าตาย (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 17)
pub(crate) fn videos_in(dir: &Path, limit: usize, originals: &str, out: &mut Vec<PathBuf>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        if out.len() >= limit {
            return;
        }
        let Ok(ft) = e.file_type() else { continue };
        let p = e.path();
        if ft.is_dir() {
            if !is_skipped_dir(&e.file_name().to_string_lossy()) && !skipped(&p.join("x"), originals) {
                videos_in(&p, limit, originals, out);
            }
        } else if ft.is_file() && is_video(&p) {
            out.push(p);
        }
    }
}

fn worker(app: AppHandle, rx: Receiver<Ev>) {
    let mut pending: HashMap<PathBuf, Pending> = HashMap::new();
    let mut last_retry = Instant::now();
    loop {
        match rx.recv_timeout(Duration::from_secs(1)) {
            Ok(Ok(ev)) => {
                let now = Instant::now();
                let originals = app.state::<SettingsStore>().current.lock_or_recover().originals_folder.clone();
                for p in ev.paths {
                    if wanted(&ev.kind, &p) && !skipped(&p, &originals) {
                        pending.entry(p).and_modify(|x| x.last_event = now).or_insert_with(|| Pending::new(now));
                    }
                }
            }
            // ข้อผิดพลาดจาก Windows (ไดรฟ์ถอด โฟลเดอร์ที่เฝ้าถูกลบ) ไม่รู้ว่าโฟลเดอร์ไหน ตั้งตัวเฝ้าใหม่ทั้งชุดรอบหน้าครั้งเดียว
            Ok(Err(_)) => REBUILD.store(true, Ordering::SeqCst),
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }
        if (REBUILD.load(Ordering::SeqCst) || FAILED.load(Ordering::SeqCst)) && last_retry.elapsed() >= RETRY {
            last_retry = Instant::now();
            if REBUILD.swap(false, Ordering::SeqCst) { refresh(&app) } else { retry_failed(&app) }
        }
        if pending.is_empty() {
            continue;
        }
        let now = Instant::now();
        let lib = app.state::<Arc<LibraryStore>>();
        let (mut scan, mut expand) = (vec![], vec![]);
        pending.retain(|p, st| {
            if now.duration_since(st.last_event) < QUIET {
                return true;
            }
            let probe = probe_of(p);
            // ไฟล์ที่ไม่ใช่หนัง เช่น .partial ของงานที่กำลังเขียน รูป ซับ ไม่เกี่ยวกับชั้นวาง
            if matches!(probe, Probe::File { .. }) && !is_video(p) {
                return false;
            }
            match judge(st, now, probe, is_own(p), known_of(&lib, p, probe)) {
                Verdict::Wait => true,
                Verdict::Drop => false,
                Verdict::Scan => { scan.push(p.clone()); false }
                Verdict::Expand => { expand.push(p.clone()); false }
            }
        });
        let originals = if expand.is_empty() { String::new() } else { app.state::<SettingsStore>().current.lock_or_recover().originals_folder.clone() };
        for d in expand {
            let mut found = vec![];
            videos_in(&d, 2000, &originals, &mut found);
            for f in found {
                pending.entry(f).or_insert_with(|| Pending::new(now));
            }
        }
        if !scan.is_empty() {
            note("เฝ้าโฟลเดอร์หนัง เจอหนังเปลี่ยน สั่งอ่านโฟลเดอร์", &format!("{} ไฟล์ เช่น {}", scan.len(), scan[0].display()));
            let _ = super::scan_library(app.clone(), app.state::<Arc<LibraryStore>>());
        }
    }
}

#[cfg(test)]
#[path = "watch_tests.rs"]
mod tests;
