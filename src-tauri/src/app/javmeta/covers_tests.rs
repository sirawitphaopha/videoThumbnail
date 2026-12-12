//! เทสของ covers.rs ย้ายออกมาจากในไฟล์ (BUGS ข้อ 476.1)
use super::*;

#[test]
fn urls_and_keys() {
    assert_eq!(cid_in_url("https://pics.dmm.co.jp/digital/video/snos00331/snos00331pl.jpg").as_deref(), Some("snos00331"));
    assert_eq!(cid_in_url("https://pics.dmm.co.jp/mono/movie/adult/snos331/snos331pl.jpg").as_deref(), Some("snos331"));
    assert_eq!(cid_in_url("https://c0.jdbstatic.com/covers/yw/Yw84NB.jpg"), None);
    assert_eq!(ps_url("https://pics.dmm.co.jp/digital/video/a/apl.jpg").as_deref(), Some("https://pics.dmm.co.jp/digital/video/a/aps.jpg"));
    assert_eq!(ps_url("https://c0.jdbstatic.com/covers/yw/Yw84NB.jpg"), None, "เว็บอื่นไม่มีปกเล็ก");
    assert_eq!(file_key("SSIS-001"), "SSIS-001");
    assert_eq!(watermark_of("https://c0.jdbstatic.com/covers/yw/Yw84NB.jpg"), Some("javdb.com"));
    assert_eq!(watermark_of("https://pics.dmm.co.jp/digital/video/a/apl.jpg"), None);
    assert_eq!(file_key("FC2-PPV-1/2"), "FC2-PPV-1_2");
}
