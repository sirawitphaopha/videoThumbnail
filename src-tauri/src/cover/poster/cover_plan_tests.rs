//! เทสแผนแก้ไฟล์แนบตอนเปลี่ยนปก (AUDIT-2026-12-12 ข้อ 77 ข้อ 81 · BUGS ข้อ 482.2 482.6)
use super::cover_plan::*;
use std::path::Path;

fn att(name: &str, land: bool, id: u64) -> OldAtt {
    OldAtt {
        name: name.into(),
        land,
        id,
    }
}

fn strs(v: &[std::ffi::OsString]) -> Vec<String> {
    v.iter().map(|s| s.to_string_lossy().to_string()).collect()
}

#[test]
fn no_old_cover_adds() {
    let p = plan_cover(&[], false);
    assert_eq!(p, CoverPlan::default());
    let a = strs(&propedit_args(
        Path::new("m.mkv"),
        &p,
        "cover.jpg",
        "image/jpeg",
        Path::new("C:\\t\\p.jpg"),
    ));
    assert_eq!(
        a,
        [
            "m.mkv",
            "--attachment-name",
            "cover.jpg",
            "--attachment-mime-type",
            "image/jpeg",
            "--add-attachment",
            "C:\\t\\p.jpg"
        ]
    );
}

#[test]
fn same_orientation_replaces_first_keeps_uid_and_deletes_extras_by_id() {
    // ปกตั้งชื่อซ้ำกันสองอัน เดิมลบด้วยชื่อ ลบหายทั้งคู่ ตอนนี้แทนที่อันแรก ลบอันที่สองด้วยเลข
    let p = plan_cover(
        &[
            att("cover.jpg", false, 1),
            att("cover.jpg", false, 3),
            att("cover_land.jpg", true, 2),
        ],
        false,
    );
    assert_eq!(p.replace, Some(1));
    assert_eq!(p.delete, vec![3]);
    assert!(p.keep_other);
    assert_eq!(p.lost(), vec![1, 3]);
    let a = strs(&propedit_args(
        Path::new("m.mkv"),
        &p,
        "cover.png",
        "image/png",
        Path::new("C:\\t\\p.png"),
    ));
    assert_eq!(
        a,
        [
            "m.mkv",
            "--delete-attachment",
            "3",
            "--attachment-name",
            "cover.png",
            "--attachment-mime-type",
            "image/png",
            "--replace-attachment",
            "1:C:\\t\\p.png"
        ]
    );
    assert!(!a.iter().any(|x| x.starts_with("name:")), "ห้ามชี้ด้วยชื่อ");
}

#[test]
fn landscape_named_cover_is_renamed_when_new_is_portrait() {
    let p = plan_cover(&[att("cover.JPG", true, 4)], false);
    assert_eq!(p.rename, Some((4, "cover_land.jpg".into())));
    assert_eq!(p.replace, None);
    assert!(p.lost().is_empty(), "เปลี่ยนชื่อไม่ทำให้ภาพหาย");
    let a = strs(&propedit_args(
        Path::new("m.mkv"),
        &p,
        "cover.jpg",
        "image/jpeg",
        Path::new("p.jpg"),
    ));
    assert!(a.windows(4).any(|w| w
        == [
            "--attachment-name",
            "cover_land.jpg",
            "--update-attachment",
            "4"
        ]));
}

#[test]
fn landscape_named_cover_duplicate_of_cover_land_is_deleted() {
    let p = plan_cover(
        &[att("cover.jpg", true, 1), att("cover_land.png", true, 2)],
        false,
    );
    assert_eq!(p.rename, None);
    assert_eq!(p.delete, vec![1]);
    assert_eq!(p.lost(), vec![1]);
}

#[test]
fn new_landscape_replaces_landscape_and_leaves_portrait() {
    let p = plan_cover(
        &[att("cover.jpg", false, 1), att("cover_land.jpg", true, 2)],
        true,
    );
    assert_eq!(p.replace, Some(2));
    assert!(p.delete.is_empty());
    assert!(p.keep_other);
}
