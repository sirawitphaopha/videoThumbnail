//! เทสของ newdoc.rs (BUGS ข้อ 251 258.4)
use super::*;

#[test]
fn new_doc_files_parse_and_get_free_names() {
    let dir = std::env::temp_dir().join(format!("ms-newdoc-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let a = create_in(&dir, false).unwrap_or_default();
    let b = create_in(&dir, false).unwrap_or_default();
    let c = create_in(&dir, true).unwrap_or_default();
    let name = |p: &Path| {
        p.file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default()
    };
    assert_eq!(name(&a), "ซับใหม่ 1.ass");
    assert_eq!(name(&b), "ซับใหม่ 2.ass");
    assert_eq!(name(&c), "ซับภาพใหม่ 1.ass");
    // อ่านกลับด้วยตัวอ่านซับของโปรแกรมได้ ASS มีสไตล์ Default และบรรทัดเปล่าหนึ่งบรรทัด
    let bytes = std::fs::read(&a).unwrap_or_default();
    let d = crate::subtitle::subdoc::parse_doc(&bytes, "ass", None);
    assert_eq!(d.kind, "ass");
    assert_eq!(d.styles.len(), 1, "{:?}", d.styles);
    assert_eq!(d.events.len(), 1);
    assert_eq!(d.events[0].text, "");
    let _ = std::fs::remove_dir_all(&dir);
}
