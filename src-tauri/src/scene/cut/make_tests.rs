use super::*;
use crate::app::testkit::TempDir;

#[test]
fn a_file_name_is_made_from_the_words_and_fits_windows() {
    let dir = Path::new("D:\\ภาพ");
    assert_eq!(
        file_stem(dir, " ดาวเหนือ: ภาค 2 / จบ?  "),
        "ดาวเหนือ ภาค 2 จบ"
    );
    assert_eq!(file_stem(dir, "a.b. ."), "a.b");
    assert_eq!(file_stem(dir, "???"), "ฉาก");
    let long = file_stem(dir, &"ฉาก".repeat(300));
    assert_eq!(long.encode_utf16().count(), 245 - 6);
    // โฟลเดอร์ยาวจนไม่เหลือที่ ยังได้ชื่อที่อ่านออก
    let deep = PathBuf::from("D:\\".to_string() + &"x".repeat(300));
    assert_eq!(file_stem(&deep, &"ฉ".repeat(90)).chars().count(), 40);
    // อิโมจิกินสองหน่วย ตัดครึ่งตัวไม่ได้
    let faces = file_stem(&deep, &"😀".repeat(90));
    assert_eq!(faces.chars().count(), 20);
}

#[test]
fn a_typed_name_is_refused_with_a_reason_not_changed() {
    let dir = Path::new("D:\\ภาพ");
    assert_eq!(typed_name(dir, " รวมฉาก ").unwrap(), "รวมฉาก");
    assert!(typed_name(dir, "  ").unwrap_err().contains("ตั้งชื่อ"));
    assert!(typed_name(dir, "a/b").unwrap_err().contains('/'));
}

#[test]
fn a_taken_name_gets_a_number_and_nothing_is_overwritten() {
    let room = TempDir::new("scene-settle");
    let dir = room.path();
    std::fs::write(dir.join("ฉาก.mkv"), "ของเดิม").unwrap();
    for wanted in ["ฉาก (2).mkv", "ฉาก (3).mkv"] {
        let made = dir.join("partial-scene.mkv");
        std::fs::write(&made, "ของใหม่").unwrap();
        assert_eq!(settle(&made, dir, "ฉาก").unwrap(), dir.join(wanted));
        assert!(!made.exists());
    }
    assert_eq!(
        std::fs::read_to_string(dir.join("ฉาก.mkv")).unwrap(),
        "ของเดิม"
    );
}

#[test]
fn a_new_folder_goes_away_when_nothing_was_made() {
    let room = TempDir::new("scene-folder");
    let dir = room.path().join("หนัง frames");
    drop(Folder::open(&dir).unwrap());
    assert!(!dir.exists());
    Folder::open(&dir).unwrap().keep();
    assert!(dir.exists());
    // โฟลเดอร์ที่มีอยู่ก่อนไม่ใช่ของเรา แม้ว่างอยู่
    drop(Folder::open(&dir).unwrap());
    assert!(dir.exists());
}
