//! เทสสำเนาคลังหลายชั้น (AUDIT-2026-12-12 ข้อ 80 · BUGS ข้อ 482.5)
use super::LibraryStore;
use super::snapshots::*;

const H: i64 = 3600;
const D: i64 = 86_400;

#[test]
fn name_round_trips_and_ignores_other_files() {
    assert_eq!(time_of(&name_at(1_765_500_000)), Some(1_765_500_000));
    assert_eq!(name_at(5), "library-0000000005.json");
    assert_eq!(time_of("library.broken-123.json"), None);
    assert_eq!(time_of("library-abc.json"), None);
}

#[test]
fn due_only_after_an_hour() {
    let now = 100 * D;
    assert!(due(&[], now));
    assert!(!due(&[now - 59 * 60], now));
    assert!(due(&[now - H], now));
    assert!(!due(&[now - 5 * H, now - 10], now));
}

#[test]
fn keep_window_follows_setting() {
    let now = 100 * D;
    let all: Vec<i64> = (0..20 * 24).map(|i| now - i * H).collect();
    // ค่าตั้ง 24 ชั่วโมงกับ 7 วัน (BUGS ข้อ 487.2)
    let gone = prune_with(&all, now, 24 * H, 7 * D);
    let kept: Vec<i64> = all.iter().copied().filter(|t| !gone.contains(t)).collect();
    assert!((0..24).all(|i| kept.contains(&(now - i * H))));
    assert!(kept.iter().all(|t| now - t < 7 * D), "เก่ากว่า 7 วันไม่เหลือ");
    // จำนวนวันน้อยกว่าชั่วโมง ใช้ช่วงชั่วโมงเป็นอย่างต่ำ ไม่ลบสำเนาในช่วงชั่วโมง
    assert!(
        prune_with(&all, now, 48 * H, D)
            .iter()
            .all(|t| now - t >= 48 * H)
    );
}

#[test]
fn prune_keeps_two_days_then_one_per_day_for_thirty_days() {
    let now = 100 * D + 12 * H;
    // ทุกชั่วโมงย้อนหลัง 40 วัน
    let all: Vec<i64> = (0..40 * 24).map(|i| now - i * H).collect();
    let gone = prune(&all, now);
    let kept: Vec<i64> = all.iter().copied().filter(|t| !gone.contains(t)).collect();
    // 48 ชั่วโมงล่าสุดอยู่ครบ
    assert!((0..48).all(|i| kept.contains(&(now - i * H))));
    // เก่ากว่า 30 วันไม่เหลือ
    assert!(kept.iter().all(|t| now - t < 30 * D));
    // ช่วงวันที่ 3 ถึง 30 เหลือวันละไฟล์เดียว
    let old: Vec<i64> = kept.iter().copied().filter(|t| now - t >= 48 * H).collect();
    let days: std::collections::HashSet<i64> = old.iter().map(|t| t.div_euclid(D)).collect();
    assert_eq!(days.len(), old.len());
    assert!(old.len() >= 27 && old.len() <= 29, "เหลือ {} ไฟล์", old.len());
    // ไฟล์ที่เหลือของแต่ละวันคือไฟล์ใหม่สุดของวันนั้น
    for t in &old {
        assert!(
            !all.iter()
                .any(|x| x.div_euclid(D) == t.div_euclid(D) && x > t && now - x >= 48 * H)
        );
    }
}

fn tmp_dir(tag: &str) -> std::path::PathBuf {
    let d = std::env::temp_dir().join(format!("ms-snap-{tag}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).ok();
    d
}

#[test]
fn after_save_copies_previous_good_file_once_an_hour() {
    let d = tmp_dir("save");
    let lib = d.join("library.json");
    std::fs::write(&lib, br#"{"version":1,"movies":[]}"#).ok();
    std::fs::write(
        lib.with_extension("json.bak"),
        br#"{"version":1,"movies":[]}"#,
    )
    .ok();
    after_save(&lib, true, 10 * D);
    after_save(&lib, true, 10 * D + 600);
    assert_eq!(newest_first(&lib).len(), 1, "ภายในชั่วโมงเดียวทำสำเนาเดียว");
    after_save(&lib, true, 10 * D + H);
    assert_eq!(newest_first(&lib).len(), 2);
    // ไฟล์ก่อนบันทึกเสีย ไม่ทำสำเนา (.bak ไม่ได้ถูกเขียนใหม่)
    after_save(&lib, false, 10 * D + 3 * H);
    assert_eq!(newest_first(&lib).len(), 2);
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn load_falls_back_to_newest_readable_snapshot() {
    let d = tmp_dir("load");
    let lib = d.join("library.json");
    std::fs::write(&lib, b"{broken").ok();
    std::fs::write(lib.with_extension("json.bak"), b"{also broken").ok();
    let snap = d.join(DIR);
    std::fs::create_dir_all(&snap).ok();
    std::fs::write(snap.join(name_at(1000)), br#"{"version":1,"movies":[]}"#).ok();
    std::fs::write(snap.join(name_at(2000)), b"{broken snapshot").ok();
    let store = LibraryStore::load(lib.clone());
    let warn = store
        .load_warning
        .lock()
        .ok()
        .and_then(|w| w.clone())
        .unwrap_or_default();
    assert!(
        warn.contains(&name_at(1000)),
        "ต้องใช้สำเนาที่อ่านได้ใหม่สุด ได้ {warn}"
    );
    let _ = std::fs::remove_dir_all(&d);
}

/// นาฬิกาเครื่องเพี้ยนหรือไม่ได้เปิดโปรแกรมนาน สำเนาที่ใช้กู้ต้องไม่หมด และยังทำสำเนาใหม่ต่อ (AUDIT รอบ 1 ข้อ 67 · BUGS ข้อ 1533)
#[test]
fn a_wrong_clock_does_not_empty_the_copies() {
    let now = 100 * D;
    let daily: Vec<i64> = (0..20).map(|i| now - i * D).collect();
    let newest: Vec<i64> = daily[..5].to_vec();
    // เปิดอีกทีหลังผ่านไปครึ่งปี หรือเวลาเครื่องวิ่งไปข้างหน้า
    let gone = prune_with(&daily, now + 180 * D, 48 * H, 30 * D);
    assert_eq!(gone.len(), 15);
    assert!(newest.iter().all(|t| !gone.contains(t)));
    // สำเนาเวลาอนาคตหนึ่งไฟล์ไม่ทำให้เลิกทำสำเนา
    assert!(due(&[now + 400 * D, now - 2 * H], now));
    assert!(!due(&[now + 400 * D, now - 60], now));
}

/// สำเนาที่ชื่อเป็นเวลาอนาคตไม่ถูกหยิบมากู้ก่อนสำเนาที่ใหม่จริง
#[test]
fn a_copy_from_the_future_is_tried_last() {
    let d = tmp_dir("future");
    let lib = d.join("library.json");
    std::fs::create_dir_all(d.join(DIR)).unwrap();
    for t in [1000, 2000, 9_000_000_000] {
        std::fs::write(d.join(DIR).join(name_at(t)), "{}").unwrap();
    }
    let names: Vec<String> = newest_first(&lib)
        .iter()
        .map(|p| p.file_name().unwrap().to_string_lossy().to_string())
        .collect();
    assert_eq!(names, [2000, 1000, 9_000_000_000].map(name_at));
    let _ = std::fs::remove_dir_all(&d);
}
