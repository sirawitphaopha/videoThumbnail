//! เทสตั้งชื่อหลักของนักแสดง (BUGS ข้อ 584.188)

use std::collections::BTreeMap;
use std::fs;

use super::{move_photos_in, move_profile, remove_profile};
use crate::app::javmeta::actress_profile::ActressProfile;

/// ย้ายรูปทุกรูปของคนเดิมไปชื่อใหม่ รูปของคนอื่นที่ชื่อขึ้นต้นคล้ายกันไม่โดน ปลายทางมีไฟล์อยู่ไม่ทับ
#[test]
fn photos_move_only_this_person() {
    let d = std::env::temp_dir().join(format!("mk-actress-rename-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).unwrap_or_default();
    for f in [
        "shino.jpg",
        "shino--web-1.jpg",
        "shino_megumi--web-2.jpg",
        "aoi--web-9.png",
    ] {
        fs::write(d.join(f), b"x").unwrap_or_default();
    }
    fs::write(d.join("aoi--web-1.jpg"), b"old").unwrap_or_default();
    let moved = move_photos_in(&d, "shino", "aoi");
    assert_eq!(
        moved.len(),
        1,
        "shino.jpg ย้ายได้ shino--web-1 ชนไฟล์ที่มีอยู่ไม่ทับ {moved:?}"
    );
    assert!(d.join("aoi.jpg").is_file());
    assert!(
        d.join("shino--web-1.jpg").is_file(),
        "ปลายทางมีอยู่แล้ว คงไฟล์เดิมไว้"
    );
    assert_eq!(
        fs::read(d.join("aoi--web-1.jpg")).unwrap_or_default(),
        b"old"
    );
    assert!(
        d.join("shino_megumi--web-2.jpg").is_file(),
        "คนอื่นที่ชื่อขึ้นต้นเหมือนกันไม่โดน"
    );
    assert!(move_photos_in(&d, "aoi", "aoi").is_empty());
    let _ = fs::remove_dir_all(&d);
}

/// ประวัติย้ายไปชื่อใหม่ ชื่อใหม่มีประวัติอยู่แล้วไม่ทับ
#[test]
fn profile_moves_without_overwrite() {
    let p = |k: &str| ActressProfile {
        kanji: k.into(),
        ..Default::default()
    };
    let mut m = BTreeMap::from([("Shino Megumi".to_string(), p("碧しの"))]);
    move_profile(&mut m, "Shino Megumi", "Aoi Shino");
    assert!(
        m.get("Aoi Shino").is_some_and(|x| x.kanji == "碧しの") && !m.contains_key("Shino Megumi")
    );
    m.insert("X".into(), p("อื่น"));
    move_profile(&mut m, "X", "Aoi Shino");
    assert_eq!(m.get("Aoi Shino").map(|x| x.kanji.as_str()), Some("碧しの"));
    assert!(m.contains_key("X"));
}

#[test]
fn profile_remove_only_this_person() {
    let mut m = BTreeMap::new();
    m.insert("Shino Megumi".to_string(), ActressProfile::default());
    m.insert("Aoi Shino".to_string(), ActressProfile::default());
    assert!(
        remove_profile(&mut m, " Shino Megumi "),
        "ชื่อมีช่องว่างหัวท้ายก็ลบได้"
    );
    assert!(!m.contains_key("Shino Megumi"));
    assert!(m.contains_key("Aoi Shino"), "คนอื่นไม่หาย");
    assert!(!remove_profile(&mut m, "Shino Megumi"), "ลบซ้ำได้ false");
}

/// ไฟล์ที่กำลังโหลด (.part.) ไม่ย้ายตามชื่อหลัก (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn partial_download_is_not_moved() {
    let d = std::env::temp_dir().join(format!("mk-actress-rename-part-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).unwrap_or_default();
    fs::write(d.join("shino--web-3.part.jpg"), b"x").unwrap_or_default();
    fs::write(d.join("shino--web-4.jpg"), b"x").unwrap_or_default();
    let moved = move_photos_in(&d, "shino", "aoi");
    assert_eq!(moved.len(), 1, "{moved:?}");
    assert!(moved[0].1.ends_with("aoi--web-4.jpg"), "{moved:?}");
    assert!(
        d.join("shino--web-3.part.jpg").is_file(),
        "ไฟล์ที่โหลดอยู่ยังอยู่ที่เดิม"
    );
    let _ = fs::remove_dir_all(&d);
}
