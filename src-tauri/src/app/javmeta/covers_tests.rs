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

/// ข้อ 547 ปกหลักเข้ารายการตัวเลือกแม้เว็บอื่นมีปกคนละลิงก์ · ความกว้างกรอบไม่ทะลุขอบขวา
#[test]
fn cand_inputs_keeps_main_cover_and_fit_w() {
    let covers = vec![CoverSrc { site: "JavBus".into(), url: "https://javbus.example/a.jpg".into() }];
    let v = cand_inputs("https://pics.dmm.co.jp/x/xpl.jpg", &covers, Some("d.jpg"), "", None);
    assert_eq!(v.len(), 2, "ปกหลักกับปกเว็บอื่น");
    assert!(v.iter().any(|c| c.url == "https://pics.dmm.co.jp/x/xpl.jpg" && c.path.as_deref() == Some("d.jpg")));
    let same = vec![CoverSrc { site: "FANZA".into(), url: "https://pics.dmm.co.jp/x/xpl.jpg".into() }];
    assert_eq!(cand_inputs("https://pics.dmm.co.jp/x/xpl.jpg", &same, Some("d.jpg"), "", None).len(), 1, "ลิงก์เดียวกันไม่ซ้ำ");
    for (x, w) in [(0.9_f32, 0.47_f32), (0.5, 0.47), (0.0, 2.0), (0.95, f32::NAN)] {
        let fw = fit_w(x, w);
        assert!(x + fw <= 1.0 + 1e-6 && fw >= 0.05, "x {x} w {w} ได้ {fw}");
    }
}
