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

/// รูปจำลองของแต่ละเว็บ · ลิงก์ที่ไม่มีในรายการคือโหลดไม่ได้
fn web<'a>(
    pics: &'a [(&'a str, u8)],
) -> impl Fn(&str, &Path) -> Result<Option<(u32, u32)>, String> + 'a {
    |url, to| {
        let (_, tone) = pics.iter().find(|(u, _)| *u == url).ok_or("ล่ม")?;
        // ใบ C ใหญ่กว่าใบอื่น
        let w = if *tone == 3 { 1200 } else { 900 };
        image::RgbImage::from_pixel(w, 600, image::Rgb([*tone * 40, 9, 9]))
            .save_with_format(to, image::ImageFormat::Png)
            .map_err(|e| e.to_string())?;
        Ok(Some((w, 600)))
    }
}

fn tone(path: &str) -> u8 {
    let img = crate::media::imghash::open(path).unwrap().to_rgb8();
    img.get_pixel(0, 0).0[0] / 40
}

fn inputs(urls: &[&str]) -> Vec<CandInput> {
    let one = |u: &&str| CandInput {
        site: u.chars().take(1).collect(),
        url: (*u).to_string(),
        path: None,
    };
    urls.iter().map(one).collect()
}

/// ดึงซ้ำแล้วลำดับเว็บเปลี่ยน เว็บล่ม หรือเว็บส่งรูปใหม่ ใบที่เคยได้ต้องยังเป็นรูปเดิมทุกใบ (BUGS ข้อ 1526)
#[test]
fn a_cover_file_never_becomes_another_picture() {
    let dir = crate::app::testkit::TempDir::new("cands");
    let (a, b, c) = ("A/1.jpg", "B/1.jpg", "C/1.png");
    let get = |urls: &[&str], pics: &[(&str, u8)]| {
        build(dir.path(), "ABC-001", &inputs(urls), &web(pics))
    };
    let first = get(&[b, c], &[(b, 2), (c, 3)]);
    let seen: Vec<(String, u8)> = first
        .iter()
        .map(|x| (x.path.clone(), tone(&x.path)))
        .collect();
    assert_eq!(seen.iter().map(|x| x.1).collect::<Vec<_>>(), [2, 3]);
    // ปกหลัก A กลับมา ลำดับเลื่อนไปหนึ่ง · B เปลี่ยนรูป · C ล่ม
    let again = get(&[a, b, c], &[(a, 1), (b, 4)]);
    assert_eq!(
        again.iter().map(|x| tone(&x.path)).collect::<Vec<_>>(),
        [1, 4]
    );
    for (path, was) in &seen {
        assert_eq!(tone(path), *was, "{path}");
    }
    // ไม่ได้เลยสักใบ ของเดิมอยู่ครบ และไม่มีไฟล์ชั่วคราวค้าง
    assert!(get(&[a, b, c], &[]).is_empty());
    for (path, was) in &seen {
        assert_eq!(tone(path), *was);
    }
    let names = || {
        fs::read_dir(dir.path())
            .unwrap()
            .flatten()
            .map(|e| e.file_name())
    };
    assert!(names().all(|n| !n.to_string_lossy().ends_with(".new")));
    assert_eq!(names().count(), 4);
    // ดึงซ้ำได้รูปเดิม ไม่มีไฟล์เพิ่ม
    get(&[c, b], &[(b, 2), (c, 3)]);
    assert_eq!(names().count(), 4);
}

/// ลิงก์เดียวกันจากสองเว็บโหลดครั้งเดียว · ใบที่ผู้เรียกมีไฟล์แล้วไม่โหลด
#[test]
fn one_link_is_loaded_once() {
    let dir = crate::app::testkit::TempDir::new("cands-once");
    let loads = std::cell::Cell::new(0);
    let pics = [("X/1.jpg", 2)];
    let load = |url: &str, to: &Path| {
        loads.set(loads.get() + 1);
        web(&pics)(url, to)
    };
    let mut two = inputs(&["X/1.jpg", "X/1.jpg"]);
    two[1].site = "Y".into();
    let got = build(dir.path(), "K", &two, &load);
    assert_eq!(
        (got.len(), got[0].sites.clone()),
        (1, vec!["X".to_string(), "Y".into()])
    );
    two[0].path = Some(got[0].path.clone());
    build(dir.path(), "K", &two, &load);
    assert_eq!(loads.get(), 1);
}
