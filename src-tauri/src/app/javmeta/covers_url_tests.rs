//! เทสลิงก์ปก ชื่อไฟล์แคช ขนาดรูป และการครอปรูปที่ผิดปกติ · แบ่งจาก audit_tests.rs ตามเรื่อง (BUGS ข้อ 748)

/// แคชปกตามรหัสกับลิงก์ เว็บเปลี่ยนปกได้ไฟล์ใหม่ (AUDIT-2026-12-12 ข้อ 32 · BUGS ข้อ 450.5)
#[test]
fn cover_cache_name_follows_url() {
    use super::fetch_files::cover_cache_name;
    let a = cover_cache_name(
        "SSIS-001",
        "https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001pl.jpg",
    );
    assert_eq!(
        a,
        cover_cache_name(
            "SSIS-001",
            "https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001pl.jpg"
        ),
        "ลิงก์เดิมชื่อเดิม"
    );
    assert_ne!(
        a,
        cover_cache_name(
            "SSIS-001",
            "https://pics.dmm.co.jp/mono/movie/adult/ssis001/ssis001pl.jpg"
        ),
        "ลิงก์ใหม่ไฟล์ใหม่"
    );
    assert!(a.starts_with("SSIS-001-") && a.ends_with(".jpg"), "{a}");
}

/// ข้อ 543 ครอปรูปขนาด 0 ไม่พัง · ค่า NaN Infinity ใช้ทั้งรูป · ลายน้ำดูเฉพาะชื่อเว็บ
#[test]
fn crop_geo_survives_zero_and_nan_and_watermark_by_host() {
    use super::covers_img::{crop_geo, watermark_of};
    use crate::cover::poster_image::Geometry;
    let empty = image::RgbImage::new(0, 0);
    let g = Geometry {
        mode: "crop".into(),
        x: 0.1,
        y: 0.1,
        w: 0.5,
        h: 0.5,
        ..Default::default()
    };
    assert_eq!(crop_geo(&empty, &g).dimensions(), (0, 0));
    let img = image::RgbImage::new(100, 80);
    let nan = Geometry {
        mode: "crop".into(),
        x: f64::NAN,
        y: f64::INFINITY,
        w: f64::NAN,
        h: f64::NEG_INFINITY,
        tilt: f64::NAN,
        ..Default::default()
    };
    assert_eq!(
        crop_geo(&img, &nan).dimensions(),
        (100, 80),
        "ค่าเพี้ยนใช้ทั้งรูป ไม่ใช่ 1×1"
    );
    assert_eq!(
        watermark_of("https://pics.dmm.co.jp/x.jpg?ref=javdb"),
        None,
        "javdb ในส่วนท้ายลิงก์ของเว็บอื่นไม่นับ"
    );
    assert_eq!(
        watermark_of("https://c0.jdbstatic.com/covers/ab.jpg"),
        Some("javdb.com")
    );
    assert_eq!(
        watermark_of("https://www.javbus.com/pics/cover/x.jpg"),
        Some("javbus.com")
    );
}

/// ข้อ 546 รหัสในลิงก์ปกตัดที่ ? # · ลิงก์ปกเล็ก · รหัสปกดีวีดีสร้างเฉพาะรหัสที่ถูกรูปแบบ
#[test]
fn cover_url_helpers_validate() {
    use super::covers_url::{cid_in_url, dvd_cids_with, ps_url};
    assert_eq!(
        cid_in_url("https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001pl.jpg").as_deref(),
        Some("ssis00001")
    );
    assert_eq!(
        cid_in_url("https://pics.dmm.co.jp/digital/video/ssis00001?x=1").as_deref(),
        Some("ssis00001")
    );
    assert_eq!(cid_in_url("https://example.com/a.jpg"), None);
    assert_eq!(
        ps_url("https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001pl.jpg").as_deref(),
        Some("https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001ps.jpg")
    );
    assert_eq!(ps_url("https://other.com/xpl.jpg"), None);
    assert_eq!(
        dvd_cids_with("", "SSIS-001", None),
        vec!["ssis001".to_string(), "ssis00001".to_string()]
    );
    assert_eq!(
        dvd_cids_with("1", "START-608", Some("1start00608")),
        vec!["1start608".to_string(), "1start00608".to_string()]
    );
    assert!(
        dvd_cids_with("", "FC2-PPV-123456", None).is_empty(),
        "ชื่อค่ายมีขีด FC2-PPV ไม่ใช่ตัวอักษรตัวเลขล้วน"
    );
    assert!(dvd_cids_with("", "SSIS-", None).is_empty(), "ไม่มีเลขเรื่อง");
    assert_eq!(
        dvd_cids_with("", "SSIS-001", Some("")),
        vec!["ssis001".to_string(), "ssis00001".to_string()],
        "รหัสดิจิทัลว่างไม่เพิ่ม"
    );
}

/// ข้อ 551 ชื่อแคชปกต่างกันเมื่อลิงก์ต่าง · นามสกุลรูปนักแสดงตัวเล็กเฉพาะที่รู้จัก
#[test]
fn cover_cache_name_and_photo_ext() {
    use super::fetch_files::{cover_cache_name, photo_ext};
    use std::path::Path;
    let a = cover_cache_name("ABC-001", "https://a.example/1.jpg");
    let b = cover_cache_name("ABC-001", "https://a.example/2.jpg");
    assert_ne!(a, b, "รหัสเดียวกันคนละลิงก์ได้ชื่อต่างกัน");
    assert_eq!(
        a,
        cover_cache_name("ABC-001", "https://a.example/1.jpg"),
        "ลิงก์เดิมได้ชื่อเดิม"
    );
    assert!(a.ends_with(".jpg"));
    assert_eq!(photo_ext(Path::new("x.PNG")), "png");
    assert_eq!(photo_ext(Path::new("x.exe")), "jpg");
    assert_eq!(photo_ext(Path::new("x")), "jpg");
}

/// ข้อ 571.8 ไฟล์ชั่วคราวตอนดาวน์โหลดปกคงนามสกุลรูปไว้ท้ายสุด ตัวอ่านขนาดรูปอ่านได้
#[test]
fn download_part_path_keeps_image_extension() {
    use super::fetch_files::part_path;
    use std::path::Path;
    assert_eq!(
        part_path(Path::new("D:/x/bus.jpg")),
        Path::new("D:/x/bus.part.jpg")
    );
    assert_eq!(
        part_path(Path::new("D:/x/a.b.png")),
        Path::new("D:/x/a.b.part.png")
    );
    let dir = std::env::temp_dir().join(format!("ms-part-{}", std::process::id()));
    let _ = std::fs::create_dir_all(&dir);
    let p = part_path(&dir.join("c.png"));
    image::RgbImage::new(3, 2).save(&p).ok();
    assert_eq!(
        image::image_dimensions(&p).ok(),
        Some((3, 2)),
        "อ่านขนาดรูปจากไฟล์ชั่วคราวได้"
    );
    let _ = std::fs::remove_dir_all(&dir);
}

/// BUGS ข้อ 583.6 เว็บส่งรูป PNG มาในลิงก์ .jpg โปรแกรมเก็บเป็น .jpg ตัวอ่านขนาดต้องดูเนื้อไฟล์ ไม่เชื่อนามสกุล
#[test]
fn image_dims_reads_png_saved_as_jpg() {
    let dir = std::env::temp_dir().join("mk_png_as_jpg");
    let _ = std::fs::create_dir_all(&dir);
    let p = dir.join("cover.jpg");
    let img = image::RgbImage::from_pixel(5, 7, image::Rgb([200, 100, 50]));
    let mut buf = std::io::Cursor::new(Vec::new());
    assert!(img.write_to(&mut buf, image::ImageFormat::Png).is_ok());
    assert!(std::fs::write(&p, buf.into_inner()).is_ok());
    // ตัวอ่านเดิมดูนามสกุลอ่านไม่ได้ (บั๊กที่เจอ) ตัวใหม่อ่านได้
    assert!(image::image_dimensions(&p).is_err());
    assert_eq!(super::covers_url::image_dims(&p).ok(), Some((5, 7)));
    let _ = std::fs::remove_dir_all(&dir);
}
