//! เทสของระบบเฟรม (BUGS ข้อ 170 ขั้น 1) · ส่วนที่ไม่ใช้ ffmpeg รันได้ทุกเครื่อง · ส่วนที่ถอดภาพจริงอยู่ท้ายไฟล์ ต้องมีเครื่องมือกับไฟล์ทดสอบบนคอม Windows
use super::*;
use std::path::{Path, PathBuf};

#[test]
fn time_label_pads_every_field() {
    assert_eq!(calc::time_label(0), "00-00-00.000");
    assert_eq!(calc::time_label(5_042), "00-00-05.042");
    assert_eq!(calc::time_label(303_042), "00-05-03.042");
    assert_eq!(calc::time_label(4_990_417), "01-23-10.417");
    assert_eq!(calc::time_label(-5), "00-00-00.000");
    // ชื่อยาวเท่ากันทุกเฟรม เรียงแบบตัวอักษรได้ลำดับเวลา (28.24.2)
    let mut names: Vec<String> = [9_000i64, 61_000, 10_000, 5_000, 3_600_000]
        .iter()
        .map(|&ms| calc::frame_name("หนัง", ms, ms as u32 / 40, "", "png"))
        .collect();
    let by_time = names.clone();
    names.sort();
    assert_eq!(names, {
        let mut v = by_time;
        v.sort_by_key(|n| calc::parse_frame(n));
        v
    });
}

#[test]
fn frame_name_and_parse_back() {
    let n = calc::frame_name("ดาวเหนือ (2023)", 4_990_417, 119_583, "", "png");
    assert_eq!(n, "ดาวเหนือ (2023) 01-23-10.417 frame 119583.png");
    assert_eq!(calc::parse_frame(&n), Some(119_583));
    assert_eq!(
        calc::parse_frame("ดาวเหนือ (2023) 01-23-10.417 frame 7.webp"),
        Some(7)
    );
    // ชื่อหนังที่มีคำว่า frame อยู่แล้วก็อ่านตัวท้ายถูก
    assert_eq!(
        calc::parse_frame(&calc::frame_name("Freeze frame 2", 0, 3, "", "jpg")),
        Some(3)
    );
    for bad in [
        "poster.jpg",
        "หนัง frame .png",
        "หนัง frame 12a.png",
        "หนัง frame12.png",
        "frame 5.png",
    ] {
        assert_eq!(calc::parse_frame(bad), None, "{bad}");
    }
}

#[test]
fn save_dir_is_per_movie_subfolder() {
    let m = Path::new("D:\\หนัง\\ดาวเหนือ (2023).mkv");
    assert_eq!(
        calc::save_dir(m, None),
        Path::new("D:\\หนัง").join("ดาวเหนือ (2023) frames")
    );
    assert_eq!(
        calc::save_dir(m, Some(Path::new("E:\\ภาพ"))),
        Path::new("E:\\ภาพ").join("ดาวเหนือ (2023) frames")
    );
    assert!(calc::is_frames_dir("ดาวเหนือ (2023) frames"));
    assert!(!calc::is_frames_dir(" frames"));
    assert!(!calc::is_frames_dir("frames"));
    assert!(!calc::is_frames_dir("ปก"));
}

#[test]
fn run_names_cannot_escape_cache() {
    assert!(calc::run_ok("a1b2-c3"));
    for bad in ["", "..", "a/b", "a\\b", "a b", "ก", &"x".repeat(41)] {
        assert!(!calc::run_ok(bad), "{bad}");
    }
}

#[test]
fn clean_keeps_only_window() {
    let d = std::env::temp_dir().join(format!("grab-clean-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    for n in 90..=150 {
        std::fs::write(d.join(format!("{n}.png")), b"x").unwrap();
    }
    std::fs::write(d.join("note.txt"), b"x").unwrap();
    assert_eq!(full::clean_dir(&d, Some((116, 144))), 61 - 29);
    let mut left: Vec<u32> = std::fs::read_dir(&d)
        .unwrap()
        .flatten()
        .filter_map(|e| {
            e.file_name()
                .to_string_lossy()
                .strip_suffix(".png")
                .and_then(|s| s.parse().ok())
        })
        .collect();
    left.sort();
    assert_eq!(left, (116..=144).collect::<Vec<_>>());
    assert!(d.join("note.txt").exists(), "ไฟล์ที่ไม่ใช่เฟรมไม่ลบ");
    full::clean_dir(&d, None);
    assert!(!d.exists());
}

#[test]
fn likes_toggle_sorted_and_saved_merge() {
    let mut l = vec![];
    toggle_like(&mut l, 140, 5839, true, 1000);
    toggle_like(&mut l, 120, 5005, true, 2000);
    toggle_like(&mut l, 140, 5839, true, 3000);
    assert_eq!(l.iter().map(|x| x.n).collect::<Vec<_>>(), vec![120, 140]);
    // BUGS ข้อ 202.5 จดเวลาที่กดหัวใจ · กดเปิดซ้ำเฟรมเดิมคงเวลาครั้งแรก
    assert_eq!(
        l.iter().map(|x| x.at).collect::<Vec<_>>(),
        vec![Some(2000), Some(1000)]
    );
    toggle_like(&mut l, 120, 5005, false, 4000);
    assert_eq!(l.iter().map(|x| x.n).collect::<Vec<_>>(), vec![140]);
    // หัวใจที่กดก่อนโปรแกรมจดวันที่ (ไม่มี at) กดเปิดซ้ำได้เวลาตอนนั้น
    let mut old = vec![FrameLike {
        n: 5,
        ms: 200,
        at: None,
    }];
    toggle_like(&mut old, 5, 200, true, 7000);
    assert_eq!(old[0].at, Some(7000));
    let mut s = vec![];
    record_saved(&mut s, 9, "", "", "D:\\a 9.png", 10);
    record_saved(&mut s, 3, "", "", "D:\\a 3.png", 20);
    record_saved(&mut s, 9, "", "", "D:\\a 9.webp", 30);
    assert_eq!(
        s.iter().map(|x| (x.n, x.path.as_str())).collect::<Vec<_>>(),
        vec![(3, "D:\\a 3.png"), (9, "D:\\a 9.webp")]
    );
    // บันทึกซ้ำได้เวลาใหม่
    assert_eq!(
        s.iter().map(|x| x.at).collect::<Vec<_>>(),
        vec![Some(20), Some(30)]
    );
    // ไฟล์ในโฟลเดอร์มาก่อน · ที่จดไว้แต่ไม่มีไฟล์บอกว่าหาย · เจอจากชื่อไฟล์อย่างเดียวบอกว่าไม่ได้จด
    let found = vec![
        (9u32, String::new(), "D:\\x\\a 9.webp".to_string()),
        (12u32, String::new(), "D:\\x\\a 12.png".to_string()),
    ];
    let m = merge_saved(&s, &found);
    assert_eq!(
        m.iter()
            .map(|o| (o.n, o.exists, o.recorded))
            .collect::<Vec<_>>(),
        vec![(3, false, true), (9, true, true), (12, true, false)]
    );
    // เวลาที่จดไว้มาก่อน · เจอจากชื่ออย่างเดียวและไม่มีไฟล์จริงให้อ่านวันที่ = ไม่มีเวลา
    assert_eq!(
        m.iter().map(|o| o.at).collect::<Vec<_>>(),
        vec![Some(20), Some(30), None]
    );
}

/// BUGS ข้อ 202.5 ภาพที่เจอในโฟลเดอร์แต่โปรแกรมไม่ได้จด ใช้วันที่แก้ไฟล์ · ข้อมูลเก่าที่ไม่มี at อ่านได้ และเขียนออกไม่มีช่อง at
#[test]
fn saved_at_falls_back_to_file_time() {
    let d = std::env::temp_dir().join(format!("ms-grab-at-{}", std::process::id()));
    std::fs::create_dir_all(&d).unwrap();
    let f = d.join("a 12.png");
    std::fs::write(&f, b"x").unwrap();
    let before = now_ms() - 5_000;
    let m = merge_saved(
        &[],
        &[(12u32, String::new(), f.to_string_lossy().to_string())],
    );
    let at = m[0].at.unwrap();
    assert!(
        at >= before && at <= now_ms() + 5_000,
        "วันที่แก้ไฟล์ใกล้ตอนนี้ ได้ {at}"
    );
    // จดไว้แล้วแต่เวลาเก่าไม่มี ใช้วันที่แก้ไฟล์ด้วย
    let rec = vec![SavedFrame {
        n: 12,
        path: f.to_string_lossy().to_string(),
        ..Default::default()
    }];
    assert!(merge_saved(&rec, &[]).first().and_then(|o| o.at).is_some());
    std::fs::remove_dir_all(&d).unwrap();
    let old: FrameLike = serde_json::from_str(r#"{"n":3,"ms":120}"#).unwrap();
    assert_eq!(old.at, None);
    assert_eq!(serde_json::to_string(&old).unwrap(), r#"{"n":3,"ms":120}"#);
    assert!(
        serde_json::to_string(&FrameLike {
            n: 3,
            ms: 120,
            at: Some(9)
        })
        .unwrap()
        .contains(r#""at":9"#)
    );
}

#[test]
fn frame_img_sanitized() {
    let f = FrameImg {
        format: "bmp".into(),
        quality: 0,
        dir_mode: "folder".into(),
        dir: " ".into(),
        cache_dir: "x".into(),
        hdr_pick: [("m1".to_string(), "bad".to_string())].into(),
        png_optimize: false,
        png16: true,
        sheet_cols: 0,
        sheet_rows: 11,
        sheet_width: 1000,
    }
    .sanitized();
    assert_eq!(f, FrameImg::default());
    // ช่องบีบไฟล์ PNG (BUGS ข้อ 309) ค่าตั้งเก่าที่ไม่มีช่องนี้ได้ปิด · เปิดแล้วผ่านตัวคัดค่าไม่หาย
    let old: FrameImg = serde_json::from_str(
        r#"{"format":"png","quality":92,"dirMode":"beside","dir":"","cacheDir":""}"#,
    )
    .unwrap_or_default();
    assert!(!old.png_optimize);
    // ช่อง PNG 16 บิต (BUGS ข้อ 482.9) ค่าตั้งเก่าที่ไม่มีช่องนี้ได้เปิด · ปิดแล้วผ่านตัวคัดค่ายังปิด
    assert!(old.png16);
    let off: FrameImg =
        serde_json::from_str(r#"{"format":"png","png16":false}"#).unwrap_or_default();
    assert!(!off.sanitized().png16);
    let on: FrameImg = serde_json::from_str(r#"{"format":"png","quality":92,"dirMode":"beside","dir":"","cacheDir":"","pngOptimize":true}"#).unwrap_or_default();
    assert!(on.clone().sanitized().png_optimize);
    assert_eq!(FrameImg::default().format, "png");
    assert_eq!(FrameImg::default().folder(), None);
    let f = FrameImg {
        dir_mode: "folder".into(),
        dir: "E:\\ภาพ".into(),
        ..Default::default()
    };
    assert_eq!(f.folder(), Some(std::path::PathBuf::from("E:\\ภาพ")));
    let g = FrameImg {
        format: "jpg".into(),
        quality: 80,
        ..Default::default()
    }
    .graph_img();
    assert_eq!(
        (g.format.as_str(), g.quality, g.bits, g.gray, g.transparent),
        ("jpg", 80, 8, false, false)
    );
}

#[test]
fn thumbs_are_jpeg_quality_50() {
    let (w, h) = (64u32, 36u32);
    let rgb: Vec<u8> = (0..w * h)
        .flat_map(|i| [(i % 251) as u8, (i * 7 % 253) as u8, 128])
        .collect();
    let q50 = thumbs::jpeg_of(&rgb, w, h, thumbs::THUMB_QUALITY).unwrap();
    let q95 = thumbs::jpeg_of(&rgb, w, h, 95).unwrap();
    assert_eq!(&q50[..2], &[0xFF, 0xD8]);
    assert!(q50.len() < q95.len(), "คุณภาพ 50 ต้องเล็กกว่า 95");
    let back = image::load_from_memory(&q50).unwrap();
    assert_eq!((back.width(), back.height()), (w, h));
}

#[test]
fn ffmpeg_args_seek_and_size() {
    let m = Path::new("D:\\a.mkv");
    let a: Vec<String> = thumbs::thumb_args(&tools(), m, 12.5, 120, 480, 270, "")
        .iter()
        .map(|x| x.to_string_lossy().to_string())
        .collect();
    assert!(a.windows(2).any(|w| w == ["-frames:v", "120"]));
    assert!(a.iter().any(|x| x.starts_with("scale=480:270")));
    assert!(a.windows(2).any(|w| w == ["-f", "rawvideo"]));
    let p: Vec<String> = thumbs::peek_args(m, 61.0, 135, "")
        .iter()
        .map(|x| x.to_string_lossy().to_string())
        .collect();
    let (ns, i) = (
        p.iter().position(|x| x == "-noaccurate_seek").unwrap(),
        p.iter().position(|x| x == "-i").unwrap(),
    );
    assert!(ns < i, "-noaccurate_seek ต้องอยู่ก่อน -i");
    // ภาพตอนชี้อ่านหัวไฟล์สั้นและถอดแค่คีย์เฟรม ตัวเลือกของไฟล์ต้นทางอยู่ก่อน -i (BUGS ข้อ 175.49)
    let sk = p.iter().position(|x| x == "-skip_frame").unwrap();
    assert!(sk < i && p[sk + 1] == "nokey");
    assert!(p.iter().position(|x| x == "-analyzeduration").unwrap() < i);
    let d = Path::new("C:\\cache\\r1");
    let f: Vec<String> = full::full_args(&tools(), m, 3.0, 96, 49, d, "")
        .iter()
        .map(|x| x.to_string_lossy().to_string())
        .collect();
    assert!(f.windows(2).any(|w| w == ["-start_number", "96"]));
    assert!(f.windows(2).any(|w| w == ["-c:v", "png"]));
    // ถอดและบีบด้วย 4 เธรด PNG ระดับบีบ 1 ไม่กินทุกเธรดของเครื่อง (BUGS ข้อ 196.2)
    let fi = f.iter().position(|x| x == "-i").unwrap();
    assert!(
        f[..fi].windows(2).any(|w| w == ["-threads", "4"]),
        "ตัวถอดต้องจำกัด 4 เธรด ก่อน -i"
    );
    assert!(
        f[fi..].windows(2).any(|w| w == ["-threads", "4"]),
        "ตัวบีบ PNG ต้องจำกัด 4 เธรด"
    );
    assert!(f.windows(2).any(|w| w == ["-compression_level", "1"]));
    assert!(
        f.iter().any(|x| x.contains("setsar=1")),
        "ภาพเต็มแก้จุดภาพไม่จัตุรัส"
    );
    assert!(
        !f.iter()
            .any(|x| x.starts_with("scale=-2") || x.contains(":-2")),
        "ภาพเต็มห้ามย่อ"
    );
}

#[test]
fn overlay_sub_scales_to_frame() {
    // ภาพเฟรม 200 × 100 สีดำ ซับขาวทึบ 10 × 10 ที่ (50, 40) บนผืน 100 × 50 → ตำแหน่ง (100, 80) ขนาด 20 × 20
    let base = {
        let im = image::RgbImage::new(200, 100);
        let mut v = std::io::Cursor::new(Vec::new());
        im.write_to(&mut v, image::ImageFormat::Png).unwrap();
        v.into_inner()
    };
    let sub = {
        let im = image::RgbaImage::from_pixel(10, 10, image::Rgba([255, 255, 255, 255]));
        let mut v = std::io::Cursor::new(Vec::new());
        im.write_to(&mut v, image::ImageFormat::Png).unwrap();
        v.into_inner()
    };
    let out = save::overlay_sub(
        &base,
        &sub,
        save::OvGeo {
            x: 50,
            y: 40,
            cw: 100,
            ch: 50,
        },
    )
    .unwrap();
    let im = image::load_from_memory(&out).unwrap().to_rgb8();
    assert_eq!(im.get_pixel(110, 90).0, [255, 255, 255]);
    assert_eq!(im.get_pixel(95, 90).0, [0, 0, 0]);
    assert_eq!(im.get_pixel(110, 99).0, [255, 255, 255]);
}

#[test]
fn saved_pictures_are_found_by_film_and_frame() {
    let d = std::env::temp_dir().join(format!("grab-exist-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    std::fs::write(d.join(calc::frame_name("หนัง", 5005, 120, "", "webp")), b"x").unwrap();
    let has = |film: &str, frame: u32| {
        found_in(&d, film)
            .iter()
            .any(|(n, tag, _)| *n == frame && tag.is_empty())
    };
    assert!(has("หนัง", 120), "ภาพที่บันทึกไว้แล้ว");
    assert!(!has("หนัง", 121));
    // เฟรมเลขเดียวกันของหนังอีกเรื่องที่อยู่โฟลเดอร์เดียวกัน ไม่นับว่าบันทึกแล้ว (ผู้ช่วยตรวจทาน ข้อ 4)
    assert!(!has("หนังอื่น", 120));
    std::fs::write(d.join(calc::frame_name("หนัง 2", 0, 7, "", "png")), b"x").unwrap();
    assert!(!has("หนัง", 7), "หนัง 2 ไม่ใช่ หนัง");
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn link_matcher_skips_frames_folder() {
    // ระบบจับคู่ปกไม่เอาภาพเฟรมในโฟลเดอร์ <ชื่อหนัง> frames เป็นรูปปก (28.28.1)
    let d = std::env::temp_dir().join(format!("grab-link-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    let frames = d.join(calc::dir_name("ดาวเหนือ (2023)"));
    std::fs::create_dir_all(&frames).unwrap();
    let png = {
        let im = image::RgbImage::new(8, 8);
        let mut v = std::io::Cursor::new(Vec::new());
        im.write_to(&mut v, image::ImageFormat::Png).unwrap();
        v.into_inner()
    };
    std::fs::write(d.join("ดาวเหนือ (2023) poster.png"), &png).unwrap();
    std::fs::write(
        frames.join(calc::frame_name("ดาวเหนือ (2023)", 5005, 120, "", "png")),
        &png,
    )
    .unwrap();
    let imgs =
        crate::cover::link::list_images(&[d.to_string_lossy().to_string()], &[], &d.join("__ไม่มี"));
    assert_eq!(
        imgs.iter().map(|i| i.name.as_str()).collect::<Vec<_>>(),
        vec!["ดาวเหนือ (2023) poster.png"]
    );
    let _ = std::fs::remove_dir_all(&d);
}

// ---------------------------------------------------------------- ใช้ ffmpeg จริงกับหนังทดสอบ (คอม Windows)
// หนังทดสอบ ฉากตัด (2025).mkv 640 × 360 24 fps · กล่องกลางภาพสว่างเท่า เลขเฟรม × 8 หาร 256 เหลือเศษ (vidframes_tests.rs)

fn tools() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools")
}

fn media(name: &str) -> Option<PathBuf> {
    if std::env::var("MOVIE_SHELF_SKIP_MEDIA").is_ok() {
        return None;
    }
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("แก้ซับ")
        .join(name);
    assert!(
        p.exists(),
        "ไม่มีไฟล์ทดสอบ {} · รัน node scripts/make-test-media.mjs ก่อน (หรือตั้ง MOVIE_SHELF_SKIP_MEDIA=1)",
        p.display()
    );
    Some(p)
}

/// ความสว่างแบบช่วงสีทีวี (16 ถึง 235) ของจุดในภาพ
/// หนังทดสอบเข้ารหัสความสว่างเป็นช่วงสีทีวีและมีสีอมแต่ละฉาก ส่วน ffmpeg ถอดเป็น RGB ช่วงสีเต็มด้วยสูตร BT.601
/// จึงคิดกลับด้วยสูตรเดียวกันแล้วแปลงช่วงสีกลับ แบบ check-subvideo (30 พ.ย. 2569 ตัวช่วยเดิมใช้ to_luma8 ซึ่งเป็นสูตร BT.709 และไม่แปลงช่วงสี อ่านเฟรม 120 เป็น 121)
fn tv_luma(img: &image::DynamicImage, x: u32, y: u32) -> f64 {
    let p = img.to_rgb8().get_pixel(x, y).0;
    let y = 0.299 * p[0] as f64 + 0.587 * p[1] as f64 + 0.114 * p[2] as f64;
    y * 219.0 / 255.0 + 16.0
}

/// ภาพต้องเป็นเฟรม n · กล่องกลางภาพสว่างเท่า (n × 8) หาร 256 เหลือเศษ
/// กล่องที่มืดกว่า 16 หรือสว่างกว่า 235 ถูกตัดค่าสีตอนเข้ารหัส เทียบได้แค่ว่ามืดสุดหรือสว่างสุด
fn assert_frame(img: &image::DynamicImage, n: u32, what: &str) {
    let tv = tv_luma(img, img.width() / 2, img.height() / 2);
    let v = ((n * 8) % 256) as f64;
    if v <= 16.0 {
        assert!(
            tv <= 20.0,
            "{what} ต้องเป็นเฟรม {n} กล่องมืดสุด ได้ความสว่าง {tv:.1}"
        );
    } else if v >= 235.0 {
        assert!(
            tv >= 231.0,
            "{what} ต้องเป็นเฟรม {n} กล่องสว่างสุด ได้ความสว่าง {tv:.1}"
        );
    } else {
        assert!(
            (tv - v).abs() < 4.0,
            "{what} ต้องเป็นเฟรม {n} ความสว่าง {v} ได้ {tv:.1}"
        );
    }
}

/// พื้นมุมล่างซ้ายสว่าง 40 + 36 × ฉาก (ฉากละ 96 เฟรม) ใช้แยกเฟรมแรกของฉากจากเฟรมสุดท้ายของฉากก่อน
fn assert_scene(img: &image::DynamicImage, scene: u32, what: &str) {
    let tv = tv_luma(img, 2, img.height() - 3);
    let v = 40.0 + 36.0 * scene as f64;
    assert!(
        (tv - v).abs() < 6.0,
        "{what} ต้องอยู่ฉาก {scene} พื้นสว่าง {v} ได้ {tv:.1}"
    );
}

fn seek_of(t: &crate::video::vidframes::VidTable, n: usize) -> f64 {
    (t.times[n] as i64 + t.base) as f64 / 1000.0 - t.start - 0.0005
}

#[test]
fn full_frames_are_exact_and_full_size() {
    let Some(m) = media("ฉากตัด (2025).mkv") else {
        return;
    };
    let t = crate::video::vidframes::scan(&tools(), &m, &|| false, &mut |_, _| {})
        .unwrap()
        .unwrap();
    let d = std::env::temp_dir().join(format!("grab-full-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    // ก้อนกลางเรื่อง ±24 เฟรมรอบเฟรม 120 (28.21.1)
    let o = crate::app::tools::run_tool_timeout(
        &tools(),
        "ffmpeg",
        full::full_args(&tools(), &m, seek_of(&t, 96), 96, 49, &d, ""),
        std::time::Duration::from_secs(60),
    )
    .unwrap();
    assert!(crate::app::tools::tool_succeeded("ffmpeg", &o.status));
    for n in [96u32, 120, 144] {
        let img = image::open(d.join(format!("{n}.png"))).unwrap();
        assert_eq!(
            (img.width(), img.height()),
            (640, 360),
            "ภาพเต็มขนาดจริง ไม่ย่อ"
        );
        assert_frame(&img, n, &format!("ไฟล์ {n}.png"));
        // เฟรม 96 กล่องมืดจนค่าสีถูกตัด ดูพื้นว่าเป็นเฟรมแรกของฉาก 1 ไม่ใช่เฟรม 95 ของฉาก 0
        if n == 96 {
            assert_scene(&img, 1, "ไฟล์ 96.png");
        }
    }
    assert!(!d.join("145.png").exists() && !d.join("95.png").exists());
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn thumbs_are_small_and_in_order() {
    let Some(m) = media("ฉากตัด (2025).mkv") else {
        return;
    };
    let t = crate::video::vidframes::scan(&tools(), &m, &|| false, &mut |_, _| {})
        .unwrap()
        .unwrap();
    let o = crate::app::tools::run_tool_timeout(
        &tools(),
        "ffmpeg",
        thumbs::thumb_args(&tools(), &m, seek_of(&t, 37), 10, 320, 180, ""),
        std::time::Duration::from_secs(60),
    )
    .unwrap();
    let size = 320 * 180 * 3;
    assert_eq!(o.stdout.len(), size * 10, "ได้ 10 ภาพพอดี");
    for (i, c) in o.stdout.chunks(size).enumerate() {
        let jpg = thumbs::jpeg_of(c, 320, 180, thumbs::THUMB_QUALITY).unwrap();
        let img = image::load_from_memory(&jpg).unwrap();
        assert_frame(&img, 37 + i as u32, &format!("ภาพเล็กที่ {i}"));
    }
}

#[test]
fn frame_name_belongs_to_movie() {
    let n = calc::frame_name("Movie", 5005, 120, "", "png");
    assert_eq!(calc::parse_frame_of("Movie", &n), Some(120));
    assert_eq!(calc::parse_frame_of("Movie 2", &n), None);
    assert_eq!(calc::parse_frame_of("Movi", &n), None);
    assert_eq!(
        calc::parse_frame_of("Movie", &calc::frame_name("Movie 2", 0, 3, "", "png")),
        None
    );
}

#[test]
fn cache_path_must_stay_inside_cache() {
    let root = std::env::temp_dir().join(format!("grab-cache-{}", std::process::id()));
    let run = root.join("r1");
    std::fs::create_dir_all(&run).unwrap();
    std::fs::write(run.join("5.png"), b"x").unwrap();
    std::fs::write(
        root.parent()
            .unwrap()
            .join(format!("grab-out-{}.png", std::process::id())),
        b"x",
    )
    .unwrap();
    assert!(save::cache_ok(&root, &run.join("5.png")));
    assert!(
        !save::cache_ok(
            &root,
            &run.join("..")
                .join("..")
                .join(format!("grab-out-{}.png", std::process::id()))
        ),
        "ที่อยู่ที่มี .. ไม่ผ่าน"
    );
    assert!(!save::cache_ok(&root, &run.join("6.png")), "ไม่มีไฟล์ไม่ผ่าน");
    let _ = std::fs::remove_dir_all(&root);
    let _ = std::fs::remove_file(
        root.parent()
            .unwrap()
            .join(format!("grab-out-{}.png", std::process::id())),
    );
}

#[test]
fn full_filter_keeps_square_pixels_exact() {
    let f = calc::full_filter();
    assert!(
        !f.contains("trunc") && !f.contains("/2)*2"),
        "ภาพจุดจัตุรัสต้องได้ขนาดเดิม ไม่ปัดเป็นเลขคู่"
    );
    assert!(
        f.contains("if(gt(sar,1),iw*sar,iw)")
            && f.contains("if(lt(sar,1),ih/sar,ih)")
            && f.ends_with("setsar=1")
    );
}

/// โฟลเดอร์ที่มีเครื่องหมาย % ภาพต้องเขียนได้ และชื่อหนังยาวเต็มที่ต้องมีที่เก็บภาพที่โปรแกรมอื่นเปิดได้ (BUGS ข้อ 1526)
#[test]
fn odd_folders_still_take_pictures() {
    let t = crate::app::testkit::TempDir::new("งาน 100%");
    let out = calc::numbered_out(t.path(), "%d.png");
    let line = "-v error -f lavfi -i testsrc=s=64x64:r=5:d=1 -start_number 7";
    let args = crate::app::tools::words(line).into_iter().chain([out]);
    let made = crate::app::tools::run_tool(&crate::app::testkit::tools(), "ffmpeg", args).unwrap();
    assert!(
        made.status.success(),
        "{}",
        String::from_utf8_lossy(&made.stderr)
    );
    assert!(t.path().join("7.png").exists() && t.path().join("11.png").exists());

    let long = "ย".repeat(250);
    let movie = t.path().join(format!("{long}.mkv"));
    let dir = calc::save_dir(&movie, None);
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join(format!(
        "{}{}",
        calc::frame_stem(&dir, &long),
        "x".repeat(48)
    ));
    let length = file.to_string_lossy().encode_utf16().count();
    assert!(length < 260, "{length}");
    assert!(calc::is_frames_dir(
        &dir.file_name().unwrap().to_string_lossy()
    ));
    // โฟลเดอร์ชื่อเต็มที่มีภาพอยู่แล้วใช้ต่อ
    let old = "ชื่อยาวพอควร ".repeat(12);
    let old = old.trim();
    let whole = t.path().join(calc::dir_name(old));
    std::fs::create_dir_all(&whole).unwrap();
    assert_eq!(
        calc::save_dir(&t.path().join(format!("{old}.mkv")), None),
        whole
    );
}
