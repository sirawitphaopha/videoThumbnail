//! สำเนาคลังหนังหลายชั้น (AUDIT-2026-12-12 ข้อ 80 · BUGS ข้อ 482.5 พี่กันสั่ง "ทำต่อ")
//! เดิมมี library.json.bak ชั้นเดียวที่ช้ากว่าไฟล์จริงหนึ่งครั้งที่บันทึก คลังบันทึกถี่มาก (ทุกดาว ทุกเปลี่ยนชื่อ ทุกอ่านโฟลเดอร์)
//! ข้อมูลเพี้ยนจากโค้ดแล้วบันทึกสองครั้ง ทั้งไฟล์จริงกับ .bak เพี้ยนพร้อมกัน ไม่มีทางย้อน
//! ตอนนี้ทุกครั้งที่บันทึก ถ้าสำเนาล่าสุดเก่ากว่าหนึ่งชั่วโมง คัดลอก .bak (ของก่อนบันทึกครั้งนี้ ซึ่งอ่านได้ถูกแล้ว) ลงโฟลเดอร์ library-backups
//! เก็บสำเนารายชั่วโมงใน 48 ชั่วโมงล่าสุด กับวันละหนึ่งไฟล์ย้อนหลัง 30 วัน ที่เหลือลบ แบบ Jellyfin ที่สำรองฐานก่อนอัปเกรด
//! เปิดโปรแกรมแล้วไฟล์จริงกับ .bak อ่านไม่ได้ทั้งคู่ ใช้สำเนาล่าสุดที่อ่านได้แทน ไม่เริ่มคลังว่าง
use std::fs;
use std::path::{Path, PathBuf};

/// ชื่อโฟลเดอร์สำเนาข้างไฟล์คลัง
pub(crate) const DIR: &str = "library-backups";
const HOUR: i64 = 3600;
const DAY: i64 = 86_400;
/// ค่าตั้งต้น เก็บทุกสำเนาในช่วงนี้ (สำเนาห่างกันอย่างน้อยหนึ่งชั่วโมงอยู่แล้ว)
const KEEP_ALL: i64 = 48 * HOUR;
/// ค่าตั้งต้น เก็บวันละหนึ่งสำเนาย้อนหลังถึงช่วงนี้
const KEEP_DAILY: i64 = 30 * DAY;
/// สำเนาใหม่สุดเท่านี้ไฟล์เก็บไว้เสมอไม่ว่าเก่าแค่ไหน · เดิมไม่ได้เปิดโปรแกรมเกินเดือนหรือนาฬิกาเครื่องเพี้ยน บันทึกครั้งเดียวสำเนาหายเกือบหมด (BUGS ข้อ 1533)
const KEEP_LEAST: usize = 5;
/// ค่าที่ใช้จริง ตั้งจากหน้าตั้งค่า โฟลเดอร์หนัง (BUGS ข้อ 487.2) ตอนเปิดโปรแกรมกับทุกครั้งที่เปลี่ยนค่าตั้ง
static KEEP_HOURS: std::sync::atomic::AtomicI64 =
    std::sync::atomic::AtomicI64::new(KEEP_ALL / HOUR);
static KEEP_DAYS: std::sync::atomic::AtomicI64 =
    std::sync::atomic::AtomicI64::new(KEEP_DAILY / DAY);

/// ตั้งจำนวนชั่วโมงที่เก็บทุกสำเนา กับจำนวนวันที่เก็บวันละไฟล์
pub(crate) fn set_keep(hours: u32, days: u32) {
    KEEP_HOURS.store(hours.max(1) as i64, std::sync::atomic::Ordering::SeqCst);
    KEEP_DAYS.store(days.max(1) as i64, std::sync::atomic::Ordering::SeqCst);
}

/// ชื่อไฟล์สำเนา library-<วินาที unix>.json · เรียงตามชื่อก็เรียงตามเวลา (เลข 10 หลักจนปี 2286)
pub(crate) fn name_at(t: i64) -> String {
    format!("library-{t:010}.json")
}

/// เวลาจากชื่อไฟล์สำเนา · ชื่ออื่นคืน None ไม่แตะ
pub(crate) fn time_of(name: &str) -> Option<i64> {
    name.strip_prefix("library-")?
        .strip_suffix(".json")?
        .parse()
        .ok()
}

/// ควรทำสำเนาใหม่ไหม · ไม่มีสำเนาเลย หรือสำเนาล่าสุดเก่ากว่าหนึ่งชั่วโมง
/// สำเนาเวลาอนาคตมาจากตอนนาฬิกาเครื่องเพี้ยน ไม่นับ เดิมไม่ทำสำเนาใหม่จนถึงเวลานั้น
pub(crate) fn due(times: &[i64], now: i64) -> bool {
    let past = times.iter().filter(|t| **t <= now);
    past.max().is_none_or(|t| now - t >= HOUR)
}

/// สำเนาที่ต้องลบตามค่าตั้งตอนนี้
pub(crate) fn prune(times: &[i64], now: i64) -> Vec<i64> {
    let (h, d) = (
        KEEP_HOURS.load(std::sync::atomic::Ordering::SeqCst),
        KEEP_DAYS.load(std::sync::atomic::Ordering::SeqCst),
    );
    prune_with(times, now, h * HOUR, d * DAY)
}

/// สำเนาที่ต้องลบ · ในช่วง keep_all เก็บทั้งหมด (ตั้งต้น 48 ชั่วโมง) · เก่ากว่านั้นถึง keep_daily เก็บไฟล์ใหม่สุดของแต่ละวัน (ตั้งต้น 30 วัน) · เก่ากว่านั้นลบ · ใหม่สุด KEEP_LEAST ไฟล์ไม่ลบ
pub(crate) fn prune_with(times: &[i64], now: i64, keep_all: i64, keep_daily: i64) -> Vec<i64> {
    let keep_daily = keep_daily.max(keep_all);
    let mut sorted = times.to_vec();
    sorted.sort_unstable_by(|a, b| b.cmp(a));
    let mut seen_days = std::collections::HashSet::new();
    sorted
        .into_iter()
        .skip(KEEP_LEAST)
        .filter(|&t| {
            let age = now - t;
            if age < keep_all {
                return false;
            }
            if age >= keep_daily {
                return true;
            }
            !seen_days.insert(t.div_euclid(DAY))
        })
        .collect()
}

fn dir_of(path: &Path) -> PathBuf {
    path.with_file_name(DIR)
}

fn times_in(dir: &Path) -> Vec<i64> {
    fs::read_dir(dir)
        .map(|rd| {
            rd.filter_map(|e| e.ok()?.file_name().to_str().and_then(time_of))
                .collect()
        })
        .unwrap_or_default()
}

/// หลังบันทึกคลังสำเร็จ · `prev_ok` = ไฟล์ก่อนบันทึกอ่านได้ถูก (.bak ที่เพิ่งเขียนเป็นของดี) · พลาดไม่ทำให้การบันทึกล้ม
pub(crate) fn after_save(path: &Path, prev_ok: bool, now: i64) {
    if !prev_ok {
        return;
    }
    let bak = path.with_extension("json.bak");
    let dir = dir_of(path);
    let times = times_in(&dir);
    if !due(&times, now) || !bak.exists() {
        return;
    }
    let made = fs::create_dir_all(&dir).and_then(|()| fs::copy(&bak, dir.join(name_at(now))));
    if let Err(e) = made {
        return crate::app::actlog::note("ทำสำเนาคลังหนังไม่ได้", &e.to_string());
    }
    for t in prune(&times, now) {
        let _ = fs::remove_file(dir.join(name_at(t)));
    }
}

/// สำเนาเรียงจากใหม่ไปเก่า ให้ตัวอ่านคลังลองทีละไฟล์ · เวลาอนาคตเชื่อไม่ได้ว่าใหม่จริง ไว้ท้ายสุด
pub(crate) fn newest_first(path: &Path) -> Vec<PathBuf> {
    let dir = dir_of(path);
    let now = super::now();
    let mut times = times_in(&dir);
    times.sort_unstable_by_key(|t| (*t > now, std::cmp::Reverse(*t)));
    times.into_iter().map(|t| dir.join(name_at(t))).collect()
}

/// ภาพรวมสำเนาคลัง หน้าตั้งค่า โฟลเดอร์หนัง (BUGS ข้อ 485.4) · newest วินาที unix · file สำเนาใหม่สุด ใช้กับปุ่มเปิดโฟลเดอร์
#[derive(serde::Serialize, Clone, Debug, Default)]
pub struct SnapshotInfo {
    pub count: usize,
    pub newest: Option<i64>,
    pub oldest: Option<i64>,
    pub bytes: u64,
    pub file: Option<String>,
}

pub(crate) fn info(path: &Path) -> SnapshotInfo {
    let dir = dir_of(path);
    let times = times_in(&dir);
    let bytes = times
        .iter()
        .filter_map(|t| fs::metadata(dir.join(name_at(*t))).ok())
        .map(|m| m.len())
        .sum();
    let newest = times.iter().max().copied();
    SnapshotInfo {
        count: times.len(),
        newest,
        oldest: times.iter().min().copied(),
        bytes,
        file: newest.map(|t| dir.join(name_at(t)).to_string_lossy().to_string()),
    }
}

#[tauri::command]
pub fn library_snapshots(
    lib: tauri::State<'_, std::sync::Arc<super::LibraryStore>>,
) -> SnapshotInfo {
    info(lib.store_path())
}
