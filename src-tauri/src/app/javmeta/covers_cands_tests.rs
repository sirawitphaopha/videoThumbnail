//! เทสตัวเลือกปกจากทุกเว็บ (BUGS ข้อ 476.1 476.3)
use super::*;

fn c(id: &str, site: &str, url: &str, w: u32, wm: &str) -> CoverCand {
    CoverCand { id: id.into(), sites: vec![site.into()], urls: vec![url.into()], path: format!("/tmp/{id}"), bytes: 100, w, h: w * 2 / 3, ext: ext_of(url), watermark: wm.into() }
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
    assert_eq!(a, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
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
fn bigger_needs_20_percent_and_no_watermark() {
    let cs = vec![c("a", "FANZA", "https://f/a.jpg", 800, ""), c("b", "XCITY", "https://x/b.jpg", 1600, ""), c("w", "JavDB", "https://db/w.jpg", 2000, "javdb.com"), c("n", "AVE", "https://a/n.jpg", 900, "")];
    // ใหญ่สุดที่ไม่มีลายน้ำ
    assert_eq!(bigger(&cs, 800).map(|x| x.id.as_str()), Some("b"));
    // ใหญ่กว่าไม่ถึง 20% ไม่เปลี่ยน
    assert_eq!(bigger(&cs[..1], 800), None);
    assert_eq!(bigger(&[c("n", "AVE", "https://a/n.jpg", 900, "")], 800), None);
    assert_eq!(bigger(&[c("n", "AVE", "https://a/n.jpg", 960, "")], 800).map(|x| x.id.as_str()), Some("n"));
    // มีลายน้ำอย่างเดียวไม่เปลี่ยน
    assert_eq!(bigger(&[c("w", "JavDB", "https://db/w.jpg", 2000, "javdb.com")], 800), None);
    // ยังไม่มีปก (กว้าง 0) ใช้ตัวที่ใหญ่สุด
    assert_eq!(bigger(&cs, 0).map(|x| x.id.as_str()), Some("b"));
}
