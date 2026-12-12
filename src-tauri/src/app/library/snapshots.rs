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
/// เก็บทุกสำเนาในช่วงนี้ (สำเนาห่างกันอย่างน้อยหนึ่งชั่วโมงอยู่แล้ว)
const KEEP_ALL: i64 = 48 * HOUR;
/// เก็บวันละหนึ่งสำเนาย้อนหลังถึงช่วงนี้
const KEEP_DAILY: i64 = 30 * DAY;

/// ชื่อไฟล์สำเนา library-<วินาที unix>.json · เรียงตามชื่อก็เรียงตามเวลา (เลข 10 หลักจนปี 2286)
pub(crate) fn name_at(t: i64) -> String {
    format!("library-{t:010}.json")
}

/// เวลาจากชื่อไฟล์สำเนา · ชื่ออื่นคืน None ไม่แตะ
pub(crate) fn time_of(name: &str) -> Option<i64> {
    name.strip_prefix("library-")?.strip_suffix(".json")?.parse().ok()
}

/// ควรทำสำเนาใหม่ไหม · ไม่มีสำเนาเลย หรือสำเนาล่าสุดเก่ากว่าหนึ่งชั่วโมง
pub(crate) fn due(times: &[i64], now: i64) -> bool {
    times.iter().max().is_none_or(|t| now - t >= HOUR)
}

/// สำเนาที่ต้องลบ · ใน 48 ชั่วโมงเก็บทั้งหมด · เก่ากว่านั้นถึง 30 วันเก็บไฟล์ใหม่สุดของแต่ละวัน · เก่ากว่า 30 วันลบ
pub(crate) fn prune(times: &[i64], now: i64) -> Vec<i64> {
    let mut sorted = times.to_vec();
    sorted.sort_unstable_by(|a, b| b.cmp(a));
    let mut seen_days = std::collections::HashSet::new();
    sorted.into_iter().filter(|&t| {
        let age = now - t;
        if age < KEEP_ALL { return false; }
        if age >= KEEP_DAILY { return true; }
        !seen_days.insert(t.div_euclid(DAY))
    }).collect()
}

fn dir_of(path: &Path) -> PathBuf {
    path.with_file_name(DIR)
}

fn times_in(dir: &Path) -> Vec<i64> {
    fs::read_dir(dir).map(|rd| rd.filter_map(|e| e.ok()?.file_name().to_str().and_then(time_of)).collect()).unwrap_or_default()
}

/// หลังบันทึกคลังสำเร็จ · `prev_ok` = ไฟล์ก่อนบันทึกอ่านได้ถูก (.bak ที่เพิ่งเขียนเป็นของดี) · พลาดไม่ทำให้การบันทึกล้ม
pub(crate) fn after_save(path: &Path, prev_ok: bool, now: i64) {
    if !prev_ok { return; }
    let bak = path.with_extension("json.bak");
    let dir = dir_of(path);
    let times = times_in(&dir);
    if !due(&times, now) || !bak.exists() { return; }
    if fs::create_dir_all(&dir).is_err() { return; }
    if fs::copy(&bak, dir.join(name_at(now))).is_err() { return; }
    for t in prune(&times, now) {
        let _ = fs::remove_file(dir.join(name_at(t)));
    }
}

/// สำเนาที่อ่านได้ใหม่สุด เรียงจากใหม่ไปเก่า ให้ตัวอ่านคลังลองทีละไฟล์
pub(crate) fn newest_first(path: &Path) -> Vec<PathBuf> {
    let dir = dir_of(path);
    let mut times = times_in(&dir);
    times.sort_unstable_by(|a, b| b.cmp(a));
    times.into_iter().map(|t| dir.join(name_at(t))).collect()
}
