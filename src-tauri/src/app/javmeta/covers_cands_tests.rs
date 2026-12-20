//! เทสตัวเลือกปกจากทุกเว็บ (BUGS ข้อ 476.1 476.3)
use super::*;

fn c(id: &str, site: &str, url: &str, w: u32, wm: &str) -> CoverCand {
    CoverCand {
        id: id.into(),
        sites: vec![site.into()],
        urls: vec![url.into()],
        path: format!("/tmp/{id}"),
        bytes: 100,
        w,
        h: w * 2 / 3,
        ext: ext_of(url),
        watermark: wm.into(),
        look: None,
    }
}

#[test]
fn ext_from_url() {
    assert_eq!(ext_of("https://a/b/x.webp"), "webp");
    assert_eq!(ext_of("https://a/b/x.JPEG?w=1"), "jpg");
    assert_eq!(ext_of("https://a/b/x.png#f"), "png");
    assert_eq!(ext_of("https://a/b/noext"), "jpg");
    assert_eq!(ext_of("https://a.b/c.d/file"), "jpg");
}

#[test]
fn sha_is_hex_and_byte_exact() {
    let a = sha_hex(b"abc");
    assert_eq!(
        a,
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    // ไบต์ต่างกันตัวเดียว ค่าต่าง
    assert_ne!(sha_hex(b"abc"), sha_hex(b"abd"));
}

#[test]
fn group_merges_only_identical_bytes() {
    // ไฟล์เดียวกันเป๊ะจาก JavDB กับ JavBus รวมเป็นตัวเดียว บอกทั้งสองเว็บ · รูปเดียวกันแต่ไฟล์ต่าง (ขนาดไฟล์ต่าง นามสกุลต่าง) แยก
    let g = group(vec![
        c("aaa", "JavDB", "https://db/x.jpg", 800, ""),
        c("bbb", "AVEntertainment", "https://ave/x.webp", 800, ""),
        c("aaa", "JavBus", "https://bus/x.jpg", 800, ""),
        c("aaa", "JavDB", "https://db/x.jpg", 800, ""),
    ]);
    assert_eq!(g.len(), 2);
    assert_eq!(g[0].sites, vec!["JavDB", "JavBus"]);
    assert_eq!(g[0].urls, vec!["https://db/x.jpg", "https://bus/x.jpg"]);
    assert_eq!((g[1].id.as_str(), g[1].ext.as_str()), ("bbb", "webp"));
}

#[test]
fn biggest_without_watermark_wins() {
    let cs = vec![
        c("a", "FANZA", "https://f/a.jpg", 800, ""),
        c("b", "XCITY", "https://x/b.jpg", 1600, ""),
        c("w", "JavDB", "https://db/w.jpg", 2000, "javdb.com"),
        c("n", "AVE", "https://a/n.jpg", 900, ""),
    ];
    // ใหญ่สุดที่ไม่มีลายน้ำ
    assert_eq!(
        bigger(&cs, (800, 538), false).map(|x| x.id.as_str()),
        Some("b")
    );
    // เท่าเดิมไม่เปลี่ยน · ใหญ่กว่านิดเดียวก็ใช้ (BUGS ข้อ 758)
    assert_eq!(bigger(&cs[..1], (800, 538), false), None);
    assert_eq!(
        bigger(&cs[3..], (800, 538), false).map(|x| x.id.as_str()),
        Some("n")
    );
    // ปกกางแนวนอนไม่ถูกแทนด้วยรูปแนวตั้ง · ปกปัจจุบันเป็นแนวตั้งอยู่แล้วใช้ได้
    let tall = CoverCand {
        h: 2400,
        ..c("t", "XCITY", "https://x/t.jpg", 1600, "")
    };
    assert_eq!(bigger(std::slice::from_ref(&tall), (800, 538), false), None);
    assert!(bigger(&[tall], (400, 600), false).is_some());
    // มีลายน้ำอย่างเดียวไม่เปลี่ยน
    assert_eq!(
        bigger(
            &[c("w", "JavDB", "https://db/w.jpg", 2000, "javdb.com")],
            (800, 538),
            false
        ),
        None
    );
    // ปกปัจจุบันมีลายน้ำ รูปเล็กที่ไม่มีลายน้ำดีกว่า · ไม่มีรูปอื่นเลยจึงคงลายน้ำ (BUGS ข้อ 760)
    let clean = c("s", "FANZA", "https://f/s.jpg", 600, "");
    assert_eq!(
        bigger(&[cs[2].clone(), clean], (2000, 1333), true).map(|x| x.id.as_str()),
        Some("s")
    );
    assert_eq!(bigger(&cs[2..3], (2000, 1333), true), None);
    // ยังไม่มีปก (กว้าง 0) ใช้ตัวที่ใหญ่สุด
    assert_eq!(bigger(&cs, (0, 0), false).map(|x| x.id.as_str()), Some("b"));
}

/// ข้อ 542 กว้างเท่ากันเลือกไฟล์ใหญ่กว่า · ไบต์เดียวกันกับแหล่งไม่มีลายน้ำ ล้างลายน้ำ
#[test]
fn bigger_tiebreak_and_watermark_cleared_on_same_bytes() {
    use super::{CoverCand, bigger, group};
    let c = |id: &str, w: u32, h: u32, bytes: u64, wm: &str| CoverCand {
        id: id.into(),
        sites: vec![id.into()],
        urls: vec![format!("https://x/{id}")],
        path: String::new(),
        bytes,
        w,
        h,
        ext: "jpg".into(),
        watermark: wm.into(),
        look: None,
    };
    let list = vec![
        c("a", 1600, 1000, 300_000, ""),
        c("b", 1600, 1000, 128_000, ""),
    ];
    assert_eq!(
        bigger(&list, (800, 538), false).map(|x| x.id.as_str()),
        Some("a"),
        "กว้างเท่ากันเลือกไฟล์ใหญ่กว่า"
    );
    let list = vec![
        c("b", 1600, 1000, 128_000, ""),
        c("a", 1600, 1000, 300_000, ""),
    ];
    assert_eq!(
        bigger(&list, (800, 538), false).map(|x| x.id.as_str()),
        Some("a"),
        "ไม่ขึ้นกับลำดับ"
    );
    let mut wm = c("same", 1600, 1000, 1, "JavBus");
    wm.sites = vec!["JavBus".into()];
    let mut clean = c("same", 1600, 1000, 1, "");
    clean.sites = vec!["r18.dev".into()];
    let g = group(vec![wm, clean]);
    assert_eq!(g.len(), 1);
    assert!(
        g[0].watermark.is_empty(),
        "ไบต์เดียวกันกับแหล่งไม่มีลายน้ำ ล้างลายน้ำ"
    );
}
