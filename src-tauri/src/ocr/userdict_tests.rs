//! เทสของ userdict.rs (BUGS ข้อ 242.2)
use super::*;

#[test]
fn add_list_edit_remove_round_trip() {
    let dir = std::env::temp_dir().join(format!("ชั้นหนัง-userdict-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    add_in(&dir, "th_TH_user.xml", "ซากุระจัง").unwrap();
    add_in(&dir, "th_TH_user.xml", "ซากุระจัง").unwrap();
    add_in(&dir, "th_TH_user.xml", "R&D").unwrap();
    add_in(&dir, "en_names_user.xml", "Godzilla").unwrap();
    let l = list_in(&dir);
    assert_eq!(l.len(), 2);
    let w = l.iter().find(|f| f.file == "th_TH_user.xml").unwrap();
    assert_eq!((w.kind.as_str(), w.lang.as_str()), ("words", "th_TH"));
    assert_eq!(w.entries, vec!["R&D".to_string(), "ซากุระจัง".to_string()], "ไม่ซ้ำ และอักษร & อ่านกลับถูก");
    let n = l.iter().find(|f| f.file == "en_names_user.xml").unwrap();
    assert_eq!((n.kind.as_str(), n.lang.as_str(), n.entries.len()), ("names", "en", 1));
    assert!(remove_in(&dir, "th_TH_user.xml", "R&D").unwrap());
    assert!(!remove_in(&dir, "th_TH_user.xml", "ไม่มีคำนี้").unwrap());
    assert_eq!(list_in(&dir).iter().find(|f| f.file == "th_TH_user.xml").unwrap().entries, vec!["ซากุระจัง".to_string()]);
    let _ = std::fs::remove_dir_all(&dir);
}

/// คำที่มี ' หรือ " ที่เขียนไว้ก่อนรุ่น 0.12.2 หรือมาจาก Subtitle Edit (ไม่แปลงสองตัวนี้) ลบและแก้ได้ (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 3)
#[test]
fn removes_old_unescaped_quotes() {
    let dir = std::env::temp_dir().join(format!("ชั้นหนัง-userdict-q-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("en_US_user.xml"), "<words><word>don't</word><word>say \"hi\"</word><word>keep</word></words>").unwrap();
    assert!(remove_in(&dir, "en_US_user.xml", "don't").unwrap(), "คำเก่าที่ไม่ได้แปลง ' ต้องลบได้");
    assert!(remove_in(&dir, "en_US_user.xml", "say \"hi\"").unwrap(), "คำเก่าที่ไม่ได้แปลง \" ต้องลบได้");
    assert_eq!(list_in(&dir)[0].entries, vec!["keep".to_string()]);
    // แบบที่เขียนตอนนี้ (แปลงแล้ว) ก็ยังลบได้
    add_in(&dir, "en_US_user.xml", "it's").unwrap();
    assert!(remove_in(&dir, "en_US_user.xml", "it's").unwrap());
    assert_eq!(list_in(&dir)[0].entries, vec!["keep".to_string()]);
    assert_eq!(entry_forms("abc"), vec!["abc".to_string()], "คำที่ไม่มีอักษรพิเศษเทียบแบบเดียว");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn only_user_files_in_folder() {
    for bad in ["..\\settings.json", "th_TH.dic", "a/b_user.xml", "C:\\x_user.xml", "_user.xml", "..user.xml"] { assert!(!valid_file(bad), "{bad}"); }
    for ok in ["th_TH_user.xml", "en_names_user.xml"] { assert!(valid_file(ok), "{ok}"); }
}
