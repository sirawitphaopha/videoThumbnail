use super::*;
use crate::app::testkit::TempDir;

/// ส่งออกซ้ำของตัวเองไม่ทำสำเนาเพิ่ม · แก้ใน Jellyfin ระหว่างนั้นต้องมีสำเนาของฉบับที่แก้ ฉบับแรกไม่ถูกทับ
#[test]
fn what_others_edited_is_kept_every_time() {
    let dir = TempDir::new("nfo-backup");
    let nfo = dir.path().join("ABC-001.nfo");
    let export = |xml: &str, now: i64| {
        if let Ok(old) = std::fs::read(&nfo)
            && let Some(to) = place(&nfo, &old, now)
        {
            assert!(!to.exists(), "ทับสำเนาเดิม");
            std::fs::write(to, old).unwrap();
        }
        std::fs::write(&nfo, sealed(xml)).unwrap();
    };
    let copies = || {
        let files = std::fs::read_dir(dir.path()).unwrap().flatten();
        let mut all: Vec<(String, String)> = files
            .filter(|e| e.path() != nfo)
            .map(|e| {
                let name = e.file_name().to_string_lossy().to_string();
                (name, std::fs::read_to_string(e.path()).unwrap())
            })
            .collect();
        all.sort();
        all
    };
    std::fs::write(&nfo, "<movie>ก่อนมีโปรแกรม</movie>").unwrap();
    export("<movie>หนึ่ง</movie>\n", 1);
    export("<movie>สอง</movie>\n", 2);
    let first = (
        "ABC-001.nfo.bak".to_string(),
        "<movie>ก่อนมีโปรแกรม</movie>".to_string(),
    );
    assert_eq!(copies(), std::slice::from_ref(&first), "ของตัวเองไม่ต้องเก็บ");
    // Jellyfin แก้กลางไฟล์ รหัสท้ายไฟล์ยังอยู่ก็ต้องรู้
    let edited = sealed("<movie>สอง</movie>").replace("สอง", "แก้เอง");
    std::fs::write(&nfo, &edited).unwrap();
    export("<movie>สาม</movie>", 3);
    std::fs::write(&nfo, "<movie>Jellyfin เขียนใหม่ทั้งไฟล์</movie>").unwrap();
    export("<movie>สี่</movie>", 4);
    let all = copies();
    assert_eq!(all.len(), 3);
    assert!(all.contains(&first));
    assert!(all.contains(&("ABC-001.nfo.3.bak".into(), edited)));
    assert!(
        all.iter()
            .any(|(name, text)| name == "ABC-001.nfo.4.bak" && text.contains("Jellyfin"))
    );
    for (name, _) in all {
        let tail = name.strip_prefix("ABC-001").unwrap();
        assert!(
            crate::app::beside::is_sidecar_tail(tail),
            "{name} ต้องตามหนังตอนเปลี่ยนชื่อ"
        );
    }
}
