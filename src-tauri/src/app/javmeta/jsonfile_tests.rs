//! เทสของ jsonfile.rs (AUDIT-2026-12-12 ข้อ 10 · BUGS ข้อ 441.1)
use super::*;
use std::collections::BTreeMap;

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
    fs::write(p.with_extension("json.bak"), b"{\"ABC-001\": 1, \"ABC-002\": 2}").ok();
    update::<BTreeMap<String, u32>>(&p, |m| { m.insert("ABC-003".into(), 3); }).unwrap();
    let now: BTreeMap<String, u32> = read_or_default(&p);
    assert_eq!(now.len(), 3, "ของเดิม 2 เรื่องจาก .bak อยู่ครบ บวกเรื่องใหม่ {now:?}");
    let bak: BTreeMap<String, u32> = serde_json::from_slice(&fs::read(p.with_extension("json.bak")).unwrap()).unwrap();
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
    let r = update::<BTreeMap<String, u32>>(&p, |m| { m.insert("X".into(), 1); });
    assert!(r.is_err(), "ต้องไม่บันทึก");
    assert_eq!(fs::read(&p).ok().as_deref(), Some(&b"{broken"[..]));
    let _ = fs::remove_dir_all(&d);
}

/// ยังไม่มีไฟล์ สร้างใหม่ได้ · บันทึกรอบสองเก็บรอบแรกเป็น .bak
#[test]
fn new_file_then_backup() {
    let d = dir("new");
    let p = d.join("memory.json");
    update::<BTreeMap<String, u32>>(&p, |m| { m.insert("A".into(), 1); }).unwrap();
    update::<BTreeMap<String, u32>>(&p, |m| { m.insert("B".into(), 2); }).unwrap();
    let main: BTreeMap<String, u32> = read_or_default(&p);
    let bak: BTreeMap<String, u32> = read_or_default(&p.with_extension("json.bak"));
    assert_eq!((main.len(), bak.len()), (2, 1));
    let _ = fs::remove_dir_all(&d);
}
