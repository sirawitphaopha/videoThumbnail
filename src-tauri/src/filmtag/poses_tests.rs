use super::*;
use crate::app::testkit::TempDir;

const PNG: &[u8] = b"\x89PNG\r\n\x1a\n....";

fn poses(dir: &TempDir) -> Poses {
    Poses::new(dir.path())
}

fn name(pose: &str, name: &str) -> PoseEdit {
    PoseEdit::Name {
        pose: pose.into(),
        name: name.into(),
    }
}

fn add(name: &str) -> PoseEdit {
    PoseEdit::Add {
        name: name.into(),
        means: " ลองดู ".into(),
    }
}

fn art(pose: &str, file: Option<&Path>) -> PoseEdit {
    PoseEdit::Art {
        pose: pose.into(),
        file: file.map(|f| f.to_string_lossy().to_string()),
    }
}

fn kept(dir: &TempDir) -> usize {
    std::fs::read_dir(dir.path().join("pose-art")).map_or(0, Iterator::count)
}

#[test]
fn a_new_name_is_only_a_label_and_can_go_back() {
    let dir = TempDir::new("pose-name");
    let book = poses(&dir);
    assert_eq!(book.read().unwrap(), PoseBook::default());
    let now = book.edit(name("Lotus", "  ดอกบัว "), &[]).unwrap();
    assert_eq!(now.names["Lotus"], "ดอกบัว");
    assert_eq!(poses(&dir).read().unwrap(), now, "เปิดใหม่ยังอยู่");
    assert!(book.edit(name("Lotus", ""), &[]).unwrap().names.is_empty());
    assert!(book.edit(name("Lotus", &"ย".repeat(61)), &[]).is_err());
}

#[test]
fn an_added_pose_cannot_repeat_or_hold_a_slash() {
    let dir = TempDir::new("pose-add");
    let book = poses(&dir);
    let builtin = ["Lotus".to_string()];
    assert!(book.edit(add("lotus"), &builtin).is_err());
    assert!(book.edit(add("  "), &builtin).is_err());
    let now = book.edit(add("Wheel/Barrow"), &builtin).unwrap();
    assert_eq!(now.extra[0].name, "Wheel Barrow");
    assert_eq!(now.extra[0].means, "ลองดู");
    assert!(book.edit(add("wheel barrow"), &builtin).is_err());
    let gone = PoseEdit::Remove {
        name: "Wheel Barrow".into(),
    };
    assert!(book.edit(gone, &builtin).unwrap().extra.is_empty());
}

#[test]
fn a_picture_is_copied_in_and_swept_when_nobody_uses_it() {
    let dir = TempDir::new("pose-art");
    let book = poses(&dir);
    let from = dir.path().join("ภาพของฉัน.png");
    std::fs::write(&from, PNG).unwrap();
    let now = book.edit(art("Lotus", Some(&from)), &[]).unwrap();
    assert!(Path::new(&now.art["Lotus"]).is_file());
    book.edit(art("Spooning", Some(&from)), &[]).unwrap();
    assert_eq!(kept(&dir), 1, "ภาพเดียวกันเก็บไฟล์เดียว");
    book.edit(art("Lotus", None), &[]).unwrap();
    assert_eq!(kept(&dir), 1, "อีกท่ายังใช้อยู่");
    assert!(
        book.edit(art("Spooning", None), &[])
            .unwrap()
            .art
            .is_empty()
    );
    assert_eq!(kept(&dir), 0);
    assert!(from.is_file(), "ไฟล์ต้นทางของผู้ใช้ไม่ถูกแตะ");
}

#[test]
fn only_pictures_get_in() {
    let dir = TempDir::new("pose-kind");
    let from = dir.path().join("a.png");
    std::fs::write(&from, "ไม่ใช่ภาพ").unwrap();
    assert!(poses(&dir).edit(art("Lotus", Some(&from)), &[]).is_err());
    assert_eq!(kept(&dir), 0);
}

#[test]
fn a_book_edited_by_hand_cannot_delete_outside_its_folder() {
    let dir = TempDir::new("pose-hand");
    let precious = dir.path().join("สำคัญ.png");
    std::fs::write(&precious, PNG).unwrap();
    let hand = r#"{"art":{"Lotus":"../สำคัญ.png"}}"#;
    std::fs::write(dir.path().join("pose-book.json"), hand).unwrap();
    poses(&dir).edit(art("Lotus", None), &[]).unwrap();
    assert!(precious.is_file());
}

#[test]
fn a_broken_book_is_not_written_over() {
    let dir = TempDir::new("pose-broken");
    let file = dir.path().join("pose-book.json");
    std::fs::write(&file, "{").unwrap();
    std::fs::write(file.with_extension("json.bak"), "{").unwrap();
    let book = poses(&dir);
    assert!(book.read().is_err());
    assert!(book.edit(name("Lotus", "ดอกบัว"), &[]).is_err());
    assert_eq!(std::fs::read(&file).unwrap(), b"{");
}
