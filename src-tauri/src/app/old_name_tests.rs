//! เทสตัวย้ายข้อมูลจากชื่อเดิม ชั้นหนัง ไป Medikammer (BUGS ข้อ 297)

use super::*;
use std::fs;

fn root(tag: &str) -> Result<PathBuf, String> {
    let d = std::env::temp_dir().join(format!("medikammer-rename-{tag}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(d.join("roaming")).map_err(|e| e.to_string())?;
    fs::create_dir_all(d.join("local")).map_err(|e| e.to_string())?;
    Ok(d)
}

#[test]
fn moves_dirs_and_fixes_json_paths() -> Result<(), String> {
    let d = root("move")?;
    let (r, l) = (d.join("roaming"), d.join("local"));
    let old_r = r.join(OLD_ID);
    fs::create_dir_all(&old_r).map_err(|e| e.to_string())?;
    // ที่อยู่ปกแบบที่ library.json เขียนจริง ทับ \ เป็น \\
    let lib = format!(
        "{{\"thumb\":\"C:\\\\Users\\\\X\\\\AppData\\\\Local\\\\{OLD_ID}\\\\thumbs\\\\a.jpg\",\"enc\":\"C:\\\\L\\\\{OLD_NAME}\\\\{ENC_DIR}\\\\x.exe\"}}"
    );
    fs::write(old_r.join("library.json"), &lib).map_err(|e| e.to_string())?;
    fs::write(old_r.join("library.json.bak"), &lib).map_err(|e| e.to_string())?;
    fs::write(old_r.join("notes.txt"), OLD_ID).map_err(|e| e.to_string())?;
    let old_l = l.join(OLD_ID).join("EBWebView");
    fs::create_dir_all(&old_l).map_err(|e| e.to_string())?;
    let old_enc = l.join(OLD_NAME).join(ENC_DIR);
    fs::create_dir_all(&old_enc).map_err(|e| e.to_string())?;
    fs::write(old_enc.join("x.exe"), "x").map_err(|e| e.to_string())?;

    let res = migrate(&r, &l);
    assert_eq!(res.len(), 3);
    assert_eq!(res[0].1, Ok(Moved::Done(2)), "library.json กับ .bak ถูกแก้");
    assert_eq!(res[1].1, Ok(Moved::Done(0)));
    assert_eq!(res[2].1, Ok(Moved::Done(0)));
    assert!(!old_r.exists() && r.join(NEW_ID).join("library.json").exists());
    let got = fs::read_to_string(r.join(NEW_ID).join("library.json")).map_err(|e| e.to_string())?;
    assert!(got.contains(NEW_ID) && !got.contains(OLD_ID), "{got}");
    assert!(
        got.contains(&format!("{NEW_NAME}\\\\{ENC_DIR}")) && !got.contains(OLD_NAME),
        "{got}"
    );
    // ไฟล์ที่ไม่ใช่ json ไม่แตะ
    assert_eq!(
        fs::read_to_string(r.join(NEW_ID).join("notes.txt")).map_err(|e| e.to_string())?,
        OLD_ID
    );
    assert!(l.join(NEW_ID).join("EBWebView").is_dir() && !l.join(OLD_ID).exists());
    assert!(l.join(NEW_NAME).join(ENC_DIR).join("x.exe").exists() && !old_enc.exists());
    let _ = fs::remove_dir_all(&d);
    Ok(())
}

#[test]
fn skips_when_new_exists_or_old_missing() -> Result<(), String> {
    let d = root("skip")?;
    let (r, l) = (d.join("roaming"), d.join("local"));
    // ไม่มีของเดิมเลย
    assert!(migrate(&r, &l).iter().all(|(_, x)| *x == Ok(Moved::Skip)));
    // มีทั้งเดิมและใหม่ ห้ามแตะทั้งคู่
    fs::create_dir_all(r.join(OLD_ID)).map_err(|e| e.to_string())?;
    fs::create_dir_all(r.join(NEW_ID)).map_err(|e| e.to_string())?;
    fs::write(r.join(OLD_ID).join("settings.json"), "old").map_err(|e| e.to_string())?;
    assert_eq!(migrate(&r, &l)[0].1, Ok(Moved::Skip));
    assert!(
        r.join(OLD_ID).join("settings.json").exists()
            && !r.join(NEW_ID).join("settings.json").exists()
    );
    let _ = fs::remove_dir_all(&d);
    Ok(())
}

/// ล้มระหว่างแก้ที่อยู่ เปิดครั้งหน้าต้องทำต่อ และต้องไม่บอกว่าของเดิมยังอยู่ที่เดิม (BUGS ข้อ 1534)
#[test]
fn a_half_done_move_is_finished_next_time() -> Result<(), String> {
    let d = root("resume")?;
    let (r, l) = (d.join("roaming"), d.join("local"));
    let (old, new) = (r.join(OLD_ID), r.join(NEW_ID));
    fs::create_dir_all(&old).map_err(|e| e.to_string())?;
    fs::write(old.join("library.json"), OLD_ID).map_err(|e| e.to_string())?;
    // โฟลเดอร์ขวางชื่อไฟล์ชั่วคราว เขียนไม่ได้
    fs::create_dir_all(old.join("library.rename-tmp")).map_err(|e| e.to_string())?;
    let why = migrate(&r, &l).remove(0).1.unwrap_err();
    assert!(
        why.contains("ข้อมูลย้ายมาแล้ว") && !why.contains("ยังอยู่ที่เดิม"),
        "{why}"
    );
    assert!(new.join("library.json").exists() && !old.exists());
    fs::remove_dir(new.join("library.rename-tmp")).map_err(|e| e.to_string())?;
    assert_eq!(migrate(&r, &l)[0].1, Ok(Moved::Done(1)));
    let text = fs::read_to_string(new.join("library.json")).map_err(|e| e.to_string())?;
    assert_eq!(text, NEW_ID);
    assert_eq!(migrate(&r, &l)[0].1, Ok(Moved::Skip), "ครบแล้วไม่ทำซ้ำ");
    let _ = fs::remove_dir_all(&d);
    Ok(())
}
