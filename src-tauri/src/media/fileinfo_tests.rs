//! เทสของ fileinfo.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

#[test]
fn mediainfo_text_splits_into_sections() {
    let tools = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("หนัง")
        .join("ดาวเหนือ (2023).mkv");
    assert!(
        p.exists(),
        "ไม่มีไฟล์ทดสอบ รัน node scripts/make-test-media.mjs ก่อน"
    );
    let out = run_tool_timeout(
        &tools,
        "MediaInfo",
        [p.as_os_str()],
        Duration::from_secs(60),
    )
    .unwrap();
    let text = String::from_utf8_lossy(&out.stdout).to_string();
    let s = parse(&text);
    let titles: Vec<&str> = s.iter().map(|x| x.title.as_str()).collect();
    assert_eq!(
        titles,
        [
            "General", "Video", "Audio #1", "Audio #2", "Text #1", "Text #2", "Menu"
        ],
        "หัวข้อไม่ครบ"
    );
    let exts: Vec<Option<&str>> = s.iter().map(|x| x.ext.as_deref()).collect();
    assert_eq!(
        exts,
        [
            None,
            Some("mkv"),
            Some("aac"),
            Some("ac3"),
            Some("srt"),
            Some("ass"),
            Some("xml")
        ]
    );
    assert_eq!(s[2].lang.as_deref(), Some("th"));
    assert_eq!(s[3].lang.as_deref(), Some("en"));
    // ทุกบรรทัด ชื่อ : ค่า ของ MediaInfo อยู่ในหัวข้อครบ ไม่หายสักบรรทัด
    let rows_in_text = text.lines().filter(|l| l.contains(" : ")).count();
    assert_eq!(s.iter().map(|x| x.rows.len()).sum::<usize>(), rows_in_text);
}

/// AUDIT 2026-12-12 ข้อ 45 · หน้า MediaInfo บอกนามสกุลตรงเนื้อไฟล์ MP2 WavPack TTA ALAC ซับ DVB
#[test]
fn mediainfo_ext_matches_content() {
    assert_eq!(audio_ext("MPEG Audio", "Layer 2"), "mp2");
    assert_eq!(audio_ext("MPEG Audio", "Layer 3"), "mp3");
    assert_eq!(audio_ext("WavPack", ""), "wv");
    assert_eq!(audio_ext("TTA", ""), "tta");
    assert_eq!(audio_ext("ALAC", ""), "m4a");
    assert_eq!(text_ext("DVB Subtitle", ""), "mks");
    assert_eq!(text_ext("UTF-8", "S_TEXT/UTF8"), "srt");
}

/// อ่านรายการไฟล์แนบไม่ได้ต้องบอก ไม่เหมือนหนังที่ไม่มีไฟล์แนบ (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 76)
#[test]
fn unread_attachments_are_not_no_attachments() {
    let dir = crate::app::testkit::TempDir::new("attach-lost");
    let tools = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    let film = dir.path().join("a.mkv");
    let got = attachment_sections(&tools, &film, dir.path());
    assert_eq!(got.len(), 1);
    assert!(got[0].rows[0].1.contains("อ่านรายการไฟล์แนบไม่ได้"));
    crate::vencode::testkit::ffmpeg(
        "-f lavfi -i testsrc=s=64x48:r=5:d=1 -c:v libx264",
        &[],
        &film,
    );
    assert!(attachment_sections(&tools, &film, dir.path()).is_empty());
}

/// เขียนลงไดรฟ์ที่หลับต้องไม่อยู่บนเธรดหน้าจอ (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 80)
#[test]
fn saving_hashes_does_not_freeze_the_window() {
    let src = include_str!("fileinfo.rs").replace('\r', "");
    assert!(src.contains("#[tauri::command(async)]\npub fn hash_save("));
}
