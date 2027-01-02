//! เทสของ jsonfile.rs (AUDIT-2026-12-12 ข้อ 10 · BUGS ข้อ 441.1)
use super::*;
use std::collections::BTreeMap;
use std::fs;

fn dir(tag: &str) -> std::path::PathBuf {
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-jsonfile-{tag}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    let _ = fs::create_dir_all(&d);
    d
}

/// ไฟล์หลักเสีย ใช้ .bak แล้วบันทึกได้ ของเดิมใน .bak ไม่หาย และ .bak ไม่ถูกไฟล์เสียทับ
#[test]
fn broken_main_uses_backup_and_keeps_it() {
    let d = dir("bak");
    let p = d.join("covers.json");
    fs::write(&p, b"{\"ABC-001\": 1, \"ABC-0").ok();
    fs::write(
        p.with_extension("json.bak"),
        b"{\"ABC-001\": 1, \"ABC-002\": 2}",
    )
    .ok();
    update::<BTreeMap<String, u32>>(&p, |m| {
        m.insert("ABC-003".into(), 3);
    })
    .unwrap();
    let now: BTreeMap<String, u32> = read_or_default(&p);
    assert_eq!(
        now.len(),
        3,
        "ของเดิม 2 เรื่องจาก .bak อยู่ครบ บวกเรื่องใหม่ {now:?}"
    );
    let bak: BTreeMap<String, u32> =
        serde_json::from_slice(&fs::read(p.with_extension("json.bak")).unwrap()).unwrap();
    assert_eq!(bak.len(), 2, ".bak ที่ดีไม่ถูกไฟล์เสียทับ");
    let _ = fs::remove_dir_all(&d);
}

/// เสียทั้งไฟล์หลักและ .bak ไม่บันทึกทับ ไฟล์เดิมเหมือนเดิมทุกไบต์
#[test]
fn both_broken_refuses_to_overwrite() {
    let d = dir("both");
    let p = d.join("covers.json");
    fs::write(&p, b"{broken").ok();
    fs::write(p.with_extension("json.bak"), b"{also broken").ok();
    let r = update::<BTreeMap<String, u32>>(&p, |m| {
        m.insert("X".into(), 1);
    });
    assert!(r.is_err(), "ต้องไม่บันทึก");
    assert_eq!(fs::read(&p).ok().as_deref(), Some(&b"{broken"[..]));
    let _ = fs::remove_dir_all(&d);
}

/// ยังไม่มีไฟล์ สร้างใหม่ได้ · บันทึกรอบสองเก็บรอบแรกเป็น .bak
#[test]
fn new_file_then_backup() {
    let d = dir("new");
    let p = d.join("memory.json");
    update::<BTreeMap<String, u32>>(&p, |m| {
        m.insert("A".into(), 1);
    })
    .unwrap();
    update::<BTreeMap<String, u32>>(&p, |m| {
        m.insert("B".into(), 2);
    })
    .unwrap();
    let main: BTreeMap<String, u32> = read_or_default(&p);
    let bak: BTreeMap<String, u32> = read_or_default(&p.with_extension("json.bak"));
    assert_eq!((main.len(), bak.len()), (2, 1));
    let _ = fs::remove_dir_all(&d);
}

/// ข้อ 560 ไฟล์หลักไม่มีแต่ไฟล์สำรองเสีย ไม่ถือว่าคลังใหม่ · load กับ update คืน Err ไม่เขียนทับ · ไม่มีทั้งสองไฟล์ได้ค่าว่าง
#[test]
fn missing_main_with_broken_backup_is_error() {
    let d = dir("nomain");
    let p = d.join("reg.json");
    fs::write(p.with_extension("json.bak"), b"{ broken").ok();
    assert!(
        load::<BTreeMap<String, u32>>(&p).is_err(),
        "ไฟล์สำรองเสีย ห้ามคืนค่าว่าง"
    );
    let r = update::<BTreeMap<String, u32>>(&p, |m| {
        m.insert("a".into(), 1);
    });
    assert!(r.is_err(), "ห้ามบันทึกทับ");
    assert!(!p.exists(), "ไม่สร้างไฟล์หลักใหม่ทับของเดิม");
    assert_eq!(
        fs::read(p.with_extension("json.bak")).unwrap_or_default(),
        b"{ broken",
        "ไฟล์สำรองไม่ถูกแตะ"
    );
    let q = d.join("fresh.json");
    assert!(
        load::<BTreeMap<String, u32>>(&q).is_ok_and(|l| l.ok && l.data.is_empty()),
        "ไม่มีทั้งสองไฟล์คือคลังใหม่"
    );
    let _ = fs::remove_dir_all(&d);
}

/// ไม่มีอะไรเปลี่ยน ไฟล์กับสำรองต้องไม่ถูกเขียน (BUGS ข้อ 1444)
#[test]
fn nothing_changed_writes_nothing() {
    let d = dir("same");
    let p = d.join("reg.json");
    assert!(update_if::<BTreeMap<String, u32>>(&p, |_| false).is_ok());
    assert!(!p.exists(), "ไม่เปลี่ยนแล้วห้ามสร้างไฟล์");
    let put = |m: &mut BTreeMap<String, u32>| {
        m.insert("a".into(), 1);
        true
    };
    assert!(update_if(&p, put).is_ok());
    assert!(load::<BTreeMap<String, u32>>(&p).is_ok_and(|l| l.data.get("a") == Some(&1)));
    let _ = fs::remove_dir_all(&d);
}

/// ไฟล์ดีแต่โปรแกรมอื่นจับอยู่ ไม่ใช้ฉบับสำรองที่เก่ากว่า และไม่บันทึกทับ (BUGS ข้อ 1526)
#[test]
fn a_held_file_is_not_replaced_by_its_old_copy() {
    let t = crate::app::testkit::TempDir::new("jsonfile-held");
    let p = t.path().join("covers.json");
    for n in [1, 2] {
        update::<BTreeMap<String, u32>>(&p, |m| {
            m.insert("A".into(), n);
        })
        .unwrap();
    }
    let grip = crate::app::testkit::hold_shut(&p);
    assert!(load::<BTreeMap<String, u32>>(&p).is_err());
    let set = |m: &mut BTreeMap<String, u32>| {
        m.insert("B".into(), 9);
    };
    assert!(update(&p, set).is_err());
    drop(grip);
    let now = load::<BTreeMap<String, u32>>(&p).unwrap();
    assert_eq!((now.ok, now.data["A"], now.data.len()), (true, 2, 1));
}

/// ทิ้งเฉพาะไฟล์ที่เนื้อเสีย ไฟล์ดีที่โปรแกรมอื่นจับอยู่ต้องรอด (BUGS ข้อ 1534)
#[test]
fn only_a_broken_scratch_file_is_dropped() {
    let d = dir("drop-broken");
    let (file, held) = (d.join("a.json"), d.join("b.json"));
    std::fs::write(&file, "{ พัง").unwrap();
    std::fs::write(file.with_extension("json.bak"), "[1]").unwrap();
    std::fs::write(&held, "[2]").unwrap();
    drop_broken::<Vec<u32>>(&file);
    assert!(!file.exists() && file.with_extension("json.bak").exists());
    let grip = crate::app::testkit::hold_shut(&held);
    drop_broken::<Vec<u32>>(&held);
    drop(grip);
    assert!(held.exists());
    let _ = std::fs::remove_dir_all(&d);
}
