//! เทสของ covers.rs ย้ายออกมาจากในไฟล์ (BUGS ข้อ 476.1)
use super::super::covers_img::watermark_of;
use super::super::covers_url::{cid_in_url, ps_url};
use super::*;

#[test]
fn urls_and_keys() {
    assert_eq!(
        cid_in_url("https://pics.dmm.co.jp/digital/video/snos00331/snos00331pl.jpg").as_deref(),
        Some("snos00331")
    );
    assert_eq!(
        cid_in_url("https://pics.dmm.co.jp/mono/movie/adult/snos331/snos331pl.jpg").as_deref(),
        Some("snos331")
    );
    assert_eq!(
        cid_in_url("https://c0.jdbstatic.com/covers/yw/Yw84NB.jpg"),
        None
    );
    assert_eq!(
        ps_url("https://pics.dmm.co.jp/digital/video/a/apl.jpg").as_deref(),
        Some("https://pics.dmm.co.jp/digital/video/a/aps.jpg")
    );
    assert_eq!(
        ps_url("https://c0.jdbstatic.com/covers/yw/Yw84NB.jpg"),
        None,
        "เว็บอื่นไม่มีปกเล็ก"
    );
    assert_eq!(file_key("SSIS-001"), "SSIS-001");
    assert_eq!(
        watermark_of("https://c0.jdbstatic.com/covers/yw/Yw84NB.jpg"),
        Some("javdb.com")
    );
    assert_eq!(
        watermark_of("https://pics.dmm.co.jp/digital/video/a/apl.jpg"),
        None
    );
    assert_eq!(file_key("FC2-PPV-1/2"), "FC2-PPV-1_2");
}

/// ข้อ 547 ปกหลักเข้ารายการตัวเลือกแม้เว็บอื่นมีปกคนละลิงก์ · ความกว้างกรอบไม่ทะลุขอบขวา
#[test]
fn cand_inputs_keeps_main_cover_and_fit_w() {
    let covers = vec![CoverSrc {
        site: "JavBus".into(),
        url: "https://javbus.example/a.jpg".into(),
    }];
    let v = cand_inputs(
        "https://pics.dmm.co.jp/x/xpl.jpg",
        &covers,
        Some("d.jpg"),
        "",
        None,
    );
    assert_eq!(v.len(), 2, "ปกหลักกับปกเว็บอื่น");
    assert!(
        v.iter()
            .any(|c| c.url == "https://pics.dmm.co.jp/x/xpl.jpg"
                && c.path.as_deref() == Some("d.jpg"))
    );
    let same = vec![CoverSrc {
        site: "FANZA".into(),
        url: "https://pics.dmm.co.jp/x/xpl.jpg".into(),
    }];
    assert_eq!(
        cand_inputs(
            "https://pics.dmm.co.jp/x/xpl.jpg",
            &same,
            Some("d.jpg"),
            "",
            None
        )
        .len(),
        1,
        "ลิงก์เดียวกันไม่ซ้ำ"
    );
    for (x, w) in [
        (0.9_f32, 0.47_f32),
        (0.5, 0.47),
        (0.0, 2.0),
        (0.95, f32::NAN),
    ] {
        let fw = fit_w(x, w);
        assert!(x + fw <= 1.0 + 1e-6 && fw >= 0.05, "x {x} w {w} ได้ {fw}");
    }
}

/// ปกที่ระบบครอปให้เองคงสัดส่วนปกดีวีดีจริง คนเลือกตัดขอบ 2 : 3 เองใช้ตามนั้น (BUGS ข้อ 694)
#[test]
fn auto_crop_keeps_true_ratio() {
    use super::super::covers_link::{is_squeezed, link_geo};
    use crate::cover::poster_image::{Geometry, render};
    let dims = Some((800, 538));
    let auto = CoverRec {
        x: 0.526,
        w: 0.474,
        ..Default::default()
    };
    let g = link_geo(&auto, dims);
    assert_eq!((g.mode.as_str(), g.h), ("free", 1.0));
    let src = image::RgbImage::from_pixel(800, 538, image::Rgb([9, 9, 9]));
    let (w, h) = render(&src, &g, true).0.dimensions();
    assert!(
        (f64::from(w) / f64::from(h) - 0.474 * 800.0 / 538.0).abs() < 0.003,
        "{w} {h}"
    );
    // ครอปเองก่อนแก้ เก็บแบบตัดให้พอดีแต่กรอบไม่ใช่ 2 : 3 คงสัดส่วนกรอบ
    let old = Geometry {
        mode: "crop".into(),
        x: 0.5,
        w: 0.5,
        h: 1.0,
        ..Default::default()
    };
    assert_eq!(
        link_geo(
            &CoverRec {
                geo: Some(old.clone()),
                ..Default::default()
            },
            dims
        )
        .mode,
        "free"
    );
    // เลือกตัดขอบ 2 : 3 เอง กรอบเป็น 2 : 3 จริง ใช้ตามนั้น
    let cut = Geometry {
        mode: "crop".into(),
        x: 0.5,
        w: 538.0 * 2.0 / 3.0 / 800.0,
        h: 1.0,
        ..Default::default()
    };
    assert_eq!(
        link_geo(
            &CoverRec {
                geo: Some(cut.clone()),
                ..Default::default()
            },
            dims
        )
        .mode,
        "crop"
    );
    // เลือกเติมขอบหรือตามรูปเดิม ใช้ตามที่เลือกทั้งสีขอบ
    for mode in ["pad", "original"] {
        let g = Geometry {
            mode: mode.into(),
            pad: "#000000".into(),
            ..old.clone()
        };
        let got = link_geo(
            &CoverRec {
                geo: Some(g),
                ..Default::default()
            },
            dims,
        );
        assert_eq!((got.mode.as_str(), got.pad.as_str()), (mode, "#000000"));
    }
    // ปกที่จับคู่ไว้แล้วถูกบีบหรือไม่ อ่านจากขนาดรูปจริง
    let f = std::env::temp_dir().join(format!("medikammer-694-{}.jpg", std::process::id()));
    // เว็บส่ง PNG มาในชื่อ .jpg ต้องดูจากเนื้อไฟล์ ปก FC2 เคยหลุดเพราะเชื่อนามสกุล
    src.save_with_format(&f, image::ImageFormat::Png).unwrap();
    let linked = |geo: Geometry| crate::cover::link::LinkedCover {
        orient: "tall".into(),
        source: f.to_string_lossy().into(),
        geo: Some(geo),
        ..Default::default()
    };
    assert!(is_squeezed(&linked(old)));
    assert!(!is_squeezed(&linked(cut)));
    assert!(!is_squeezed(&linked(g)));
    let _ = std::fs::remove_file(&f);
}

/// ปกนอนใช้ปกกางเต็มใบ ไม่ตัดบนล่าง · ปกนอนที่คนครอปเองหรือมาจากรูปอื่นไม่แตะ (BUGS ข้อ 694.7)
#[test]
fn wide_cover_is_whole_jacket() {
    use super::super::covers_link::{full_wide, wide_cut};
    use crate::cover::link::LinkedCover;
    use crate::cover::poster_image::{Geometry, render};
    let src = image::RgbImage::from_pixel(800, 538, image::Rgb([9, 9, 9]));
    let (w, h) = render(&src, &full_wide(), true).0.dimensions();
    assert!(
        (f64::from(w) / f64::from(h) - 800.0 / 538.0).abs() < 0.003,
        "{w} {h}"
    );
    let cover = |orient: &str, source: &str, h: f64, cropped: bool| LinkedCover {
        orient: orient.into(),
        source: source.into(),
        geo: Some(Geometry {
            mode: "crop".into(),
            w: 1.0,
            h,
            ..Default::default()
        }),
        cropped,
        ..Default::default()
    };
    let tall = cover("tall", "a.jpg", 1.0, true);
    assert!(wide_cut(&[
        tall.clone(),
        cover("wide", "A.jpg", 0.836, false)
    ]));
    assert!(
        !wide_cut(&[tall.clone(), cover("wide", "a.jpg", 0.836, true)]),
        "คนครอปเอง"
    );
    assert!(
        !wide_cut(&[tall.clone(), cover("wide", "b.jpg", 0.836, false)]),
        "รูปอื่น"
    );
    assert!(
        !wide_cut(&[tall, cover("wide", "a.jpg", 1.0, false)]),
        "เต็มใบอยู่แล้ว"
    );
}

/// รหัสไทยหรือญี่ปุ่นยาวเท่ากันต้องได้คนละไฟล์ รหัสอังกฤษชื่อไฟล์เหมือนเดิม (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 114)
#[test]
fn typed_codes_in_any_language_get_their_own_file() {
    assert_eq!(file_key("ABC-001"), "ABC-001");
    assert_eq!(file_key("FC2 PPV/1"), "FC2_PPV_1");
    assert_ne!(file_key("試験一号"), file_key("試験二号"));
    assert!(file_key("งานแต่ง").is_ascii());
}
