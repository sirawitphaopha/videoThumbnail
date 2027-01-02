//! คำสั่งที่เขียนของผู้ใช้ต้องจดเต็ม เดิมตกไปกว่าห้าสิบคำสั่ง ย้อนดูไม่รู้ว่าทำกับไฟล์ไหน (BUGS ข้อ 1534)
use super::*;

/// คำในชื่อคำสั่งที่แปลว่าเปลี่ยนของที่เก็บไว้
const VERBS: [&str; 27] = [
    "save", "remove", "delete", "apply", "undo", "clear", "trash", "move", "export", "set", "pick",
    "restore", "drop", "forget", "put", "link", "rename", "import", "optimize", "update", "add",
    "write", "retry", "teach", "learn", "fix", "reopen",
];

/// มีคำข้างบนแต่ไม่ได้เขียนอะไรลงไดรฟ์ หรือเป็นของในหน้าจอที่ยังไม่ได้บันทึก
const ONLY_LOOKS: [&str; 24] = [
    "check_rename",
    "poster_clear",
    "poster_restore",
    "licenses_link",
    "merge_add_file",
    "merge_cover_drop",
    "ocr_remove_items",
    "ocr_export_formats",
    "ocr_export_preview",
    "subdoc_set_dirty",
    "trick_drop",
    "mpv_watch_sub_add",
    "link_state",
    "link_titles",
    "link_is_dir",
    "link_images",
    "link_add_images",
    "link_remove_images",
    "link_auto",
    "link_cancel",
    "link_resolve",
    "link_open_row",
    "jav_rename_preview",
    "cmp_pick",
];

/// ชื่อคำสั่งทุกตัวในทะเบียน
fn registered() -> Vec<&'static str> {
    [
        include_str!("../commands.rs"),
        include_str!("../commands/studio.rs"),
    ]
    .iter()
    .flat_map(|text| text.lines())
    .filter_map(|l| l.trim().strip_suffix(','))
    .filter(|l| l.contains("::") && !l.contains(' '))
    .filter_map(|l| l.rsplit("::").next())
    .collect()
}

#[test]
fn every_command_that_writes_is_written_down() {
    let all = registered();
    assert!(all.len() > 400, "{}", all.len());
    let history = |c: &str| c.contains("history") || c.contains("open_log") || c.contains("count");
    let missing: Vec<&str> = all
        .iter()
        .copied()
        .filter(|c| c.split('_').any(|word| VERBS.contains(&word)))
        .filter(|c| !ONLY_LOOKS.contains(c) && !history(c))
        .filter(|c| !WATCH.iter().any(|(name, _)| name == c))
        .collect();
    assert!(missing.is_empty(), "เติมใน WATCH {missing:?}");
}

#[test]
fn the_list_has_no_command_that_is_gone() {
    // สองคำสั่งนี้มีเฉพาะโหมดพัฒนา ส่งมาจาก lib.rs
    let dev = ["tips_save", "ctx_labels_save"];
    let all = registered();
    for (name, _) in WATCH {
        assert!(all.contains(name) || dev.contains(name), "{name}");
    }
    let mut names: Vec<&str> = WATCH.iter().map(|(name, _)| *name).collect();
    names.sort_unstable();
    names.dedup();
    assert_eq!(names.len(), WATCH.len(), "ชื่อซ้ำ");
}
