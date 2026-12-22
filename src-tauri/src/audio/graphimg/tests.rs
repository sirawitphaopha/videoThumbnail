//! เทสของ graphimg · เดิมอยู่ graphimg_tests.rs ข้างไฟล์ ย้ายเข้าโฟลเดอร์ตอนแบ่ง graphimg เป็นโฟลเดอร์ (BUGS ข้อ 174.12)
use super::*;

/// รหัสของ libheif เป็นประโยคไทย ไม่ขึ้นแค่รหัส ข้อความของ libheif อยู่ท้ายในวงเล็บ (BUGS ข้อ 150)
#[test]
fn heif_errors_in_thai() {
    assert_eq!(
        heif::heif_fail("บันทึกรูป", 9, "Encoder plugin generated an error"),
        "บันทึกรูป ไม่สำเร็จ บีบภาพเป็น HEIC ไม่สำเร็จ (Encoder plugin generated an error)"
    );
    assert_eq!(
        heif::heif_fail("บันทึกรูป", 6, ""),
        "บันทึกรูป ไม่สำเร็จ หน่วยความจำของเครื่องไม่พอ"
    );
    for c in 1..=13 {
        assert!(!heif::heif_fail("x", c, "").contains("รหัส"), "{c}");
    }
}

fn sample_png() -> Vec<u8> {
    let img = image::RgbImage::from_fn(32, 16, |x, y| {
        image::Rgb([(x * 7) as u8, (y * 15) as u8, 90])
    });
    let mut b = Vec::new();
    DynamicImage::ImageRgb8(img)
        .write_with_encoder(image::codecs::png::PngEncoder::new(&mut b))
        .unwrap();
    b
}
fn opt(format: &str, bits: u8, gray: bool) -> GraphImg {
    GraphImg {
        format: format.into(),
        bits,
        gray,
        dpi: 300,
        ..GraphImg::default()
    }
}

#[test]
fn png_keeps_size_bits_and_dpi() {
    for (bits, gray, want) in [
        (8u8, false, image::ColorType::Rgb8),
        (16, false, image::ColorType::Rgb16),
        (8, true, image::ColorType::L8),
        (16, true, image::ColorType::L16),
    ] {
        let (d, w, h) = encode_image(&sample_png(), &opt("png", bits, gray)).unwrap();
        assert_eq!((w, h), (32, 16));
        let back = image::load_from_memory(&d).unwrap();
        assert_eq!(back.color(), want);
        assert_eq!(&d[37..41], b"pHYs");
        assert_eq!(u32::from_be_bytes([d[41], d[42], d[43], d[44]]), 11811); // 300 dpi
    }
}

/// พื้นโปร่งใส · PNG WebP TIFF เก็บช่องโปร่งใส จุดที่โปร่งใสยังโปร่งใส · ปิดไว้ได้รูปไม่มีช่องโปร่งใสเหมือนเดิม · JPG ไม่พัง
#[test]
fn transparent_keeps_alpha() {
    let img = image::RgbaImage::from_fn(8, 4, |x, _| {
        image::Rgba([200, 50, 90, if x < 4 { 0 } else { 255 }])
    });
    let mut png = Vec::new();
    DynamicImage::ImageRgba8(img)
        .write_with_encoder(image::codecs::png::PngEncoder::new(&mut png))
        .unwrap();
    for (f, bits, gray, want) in [
        ("png", 8u8, false, image::ColorType::Rgba8),
        ("png", 16, false, image::ColorType::Rgba16),
        ("png", 8, true, image::ColorType::La8),
        ("webp", 8, false, image::ColorType::Rgba8),
        ("tiff", 8, false, image::ColorType::Rgba8),
    ] {
        let o = GraphImg {
            transparent: true,
            ..opt(f, bits, gray)
        };
        let (d, ..) = encode_image(&png, &o).unwrap();
        let back = image::load_from_memory(&d).unwrap();
        assert_eq!(back.color(), want, "{f} {bits} {gray}");
        let px = back.to_rgba8();
        assert_eq!(
            (px.get_pixel(0, 0)[3], px.get_pixel(7, 0)[3]),
            (0, 255),
            "{f}"
        );
    }
    let (d, ..) = encode_image(&png, &opt("png", 8, false)).unwrap();
    assert_eq!(
        image::load_from_memory(&d).unwrap().color(),
        image::ColorType::Rgb8
    );
    assert!(
        encode_image(
            &png,
            &GraphImg {
                transparent: true,
                ..opt("jpg", 8, false)
            }
        )
        .is_ok()
    );
}

#[test]
fn jpg_writes_density() {
    let (d, ..) = encode_image(&sample_png(), &opt("jpg", 8, false)).unwrap();
    assert_eq!(&d[6..10], b"JFIF");
    assert_eq!(d[13], 1); // หน่วยนิ้ว
    assert_eq!(u16::from_be_bytes([d[14], d[15]]), 300);
    assert!(image::load_from_memory(&d).is_ok());
}

#[test]
fn tiff_writes_dpi_and_depth() {
    let (d, ..) = encode_image(&sample_png(), &opt("tiff", 16, false)).unwrap();
    assert_eq!(
        image::load_from_memory(&d).unwrap().color(),
        image::ColorType::Rgb16
    );
    let ifd = u32::from_le_bytes([d[4], d[5], d[6], d[7]]) as usize;
    let n = u16::from_le_bytes([d[ifd], d[ifd + 1]]) as usize;
    let mut seen = 0;
    for k in 0..n {
        let e = ifd + 2 + k * 12;
        if u16::from_le_bytes([d[e], d[e + 1]]) == 282 {
            let at = u32::from_le_bytes([d[e + 8], d[e + 9], d[e + 10], d[e + 11]]) as usize;
            assert_eq!(
                u32::from_le_bytes([d[at], d[at + 1], d[at + 2], d[at + 3]]),
                300
            );
            seen += 1;
        }
    }
    assert_eq!(seen, 1);
}

/// ใช้ heif.dll ตัวจริง ต้องแตกเครื่องมือก่อน (scripts/fetch-tools.ps1) · ด้านคี่ต้องได้ขนาดเดิม
#[test]
fn heic_uses_real_libheif() {
    let tools = Path::new(env!("CARGO_MANIFEST_DIR")).join("tools");
    assert!(
        tools.join("heif.dll").exists(),
        "ไม่มี heif.dll รัน scripts/fetch-tools.ps1 ก่อน"
    );
    let img = image::RgbImage::from_fn(33, 17, |x, y| {
        image::Rgb([(x * 7) as u8, (y * 15) as u8, 90])
    });
    let mut png = Vec::new();
    DynamicImage::ImageRgb8(img)
        .write_with_encoder(image::codecs::png::PngEncoder::new(&mut png))
        .unwrap();
    for gray in [false, true] {
        let (d, w, h) = encode_heic(&tools, &png, &opt("heic", 8, gray)).unwrap();
        assert_eq!((w, h), (33, 17));
        assert_eq!(&d[4..12], b"ftypheic");
        assert!(d.windows(4).any(|w| w == b"hvcC"));
        assert!(d.windows(4).any(|w| w == b"mdat"));
    }
}

/// ค่าที่ควรได้ตอนตั้งพื้นโปร่งใส ผ่านสูตรพื้นโปร่งใสทั้งผืนก่อนแปลงสี (BUGS ข้อ 174.12 ย้ายจากหน้าจอมาฝั่ง Rust)
fn fixed(src: &DynamicImage) -> DynamicImage {
    let mut px = src.to_rgba8();
    let mut n = DarkCount::default();
    n.feed(px.as_raw(), 4);
    if !n.dark() {
        let w = px.width() as usize * 4;
        for row in px.chunks_exact_mut(w) {
            fix_row(row);
        }
    }
    DynamicImage::ImageRgba8(px)
}

/// BUGS ข้อ 174.12 · PNG ที่เข้ารหัสทีละแถว (png_rows) ถอดออกมาแล้วตรงกับการแปลงของ image แบบเดิมทุกจุด ทุกแบบสี ความลึก ช่องโปร่งใส และระดับบีบอัด
/// ต้นทางทั้งรูปมีช่องโปร่งใส (แบบที่ผ้าใบส่งมา) และรูปไม่มีช่องโปร่งใส · ค่าสีกระจายทั่วช่วงให้สูตรขาวดำปัดเศษได้ทุกแบบ
#[test]
fn png_rows_match_image_conversion() {
    let rgba = image::RgbaImage::from_fn(37, 11, |x, y| {
        image::Rgba([
            (x * 7 + y * 3) as u8,
            (y * 23 + x) as u8,
            (x * y * 5 + 13) as u8,
            ((x + y) * 11) as u8,
        ])
    });
    let rgb = DynamicImage::ImageRgba8(rgba.clone()).to_rgb8();
    for src in [DynamicImage::ImageRgba8(rgba), DynamicImage::ImageRgb8(rgb)] {
        let mut png = Vec::new();
        src.write_with_encoder(image::codecs::png::PngEncoder::new(&mut png))
            .unwrap();
        for (gray, bits, transparent) in [
            (false, 8u8, false),
            (false, 16, false),
            (true, 8, false),
            (true, 16, false),
            (false, 8, true),
            (false, 16, true),
            (true, 8, true),
            (true, 16, true),
        ] {
            let base = if transparent {
                fixed(&src)
            } else {
                src.clone()
            };
            let want = match (gray, bits == 16, transparent) {
                (true, true, true) => DynamicImage::ImageLumaA16(base.to_luma_alpha16()),
                (true, false, true) => DynamicImage::ImageLumaA8(base.to_luma_alpha8()),
                (false, true, true) => DynamicImage::ImageRgba16(base.to_rgba16()),
                (false, false, true) => DynamicImage::ImageRgba8(base.to_rgba8()),
                (true, true, false) => DynamicImage::ImageLuma16(base.to_luma16()),
                (true, false, false) => DynamicImage::ImageLuma8(base.to_luma8()),
                (false, true, false) => DynamicImage::ImageRgb16(base.to_rgb16()),
                (false, false, false) => DynamicImage::ImageRgb8(base.to_rgb8()),
            };
            for compress in ["fast", "default", "best"] {
                let o = GraphImg {
                    transparent,
                    compress: compress.into(),
                    ..opt("png", bits, gray)
                };
                let (d, w, h) = encode_image(&png, &o).unwrap();
                assert_eq!((w, h), (37, 11));
                let back = image::load_from_memory(&d).unwrap();
                let at = back
                    .as_bytes()
                    .iter()
                    .zip(want.as_bytes())
                    .position(|(a, b)| a != b);
                assert!(
                    back == want,
                    "ภาพไม่ตรง {:?} gray={gray} bits={bits} transparent={transparent} {compress} ชนิดที่ได้ {:?} ที่ควรได้ {:?} ไบต์แรกที่ต่าง {at:?} ได้ {:?} ควรได้ {:?}",
                    src.color(),
                    back.color(),
                    want.color(),
                    at.map(|i| back.as_bytes()[i]),
                    at.map(|i| want.as_bytes()[i])
                );
            }
        }
    }
}

/// BUGS ข้อ 174.12 · TIFF ที่เขียนทีละแถบ (tiff_rows) ถอดออกมาแล้วตรงกับการแปลงของ image ทุกแบบที่ TIFF รองรับ
/// รูปสูงพอให้มีหลายแถบ (แถบละราว 1 MB) · ขาวดำแบบมีช่องโปร่งใสบอกว่าทำไม่ได้เป็นภาษาไทย ไม่ล้มเงียบ
#[test]
fn tiff_rows_match_image_conversion() {
    let rgba = image::RgbaImage::from_fn(600, 300, |x, y| {
        image::Rgba([
            (x * 7 + y * 3) as u8,
            (y * 23 + x) as u8,
            (x * y * 5 + 13) as u8,
            ((x + y) * 11) as u8,
        ])
    });
    let src = DynamicImage::ImageRgba8(rgba);
    let mut png = Vec::new();
    src.write_with_encoder(image::codecs::png::PngEncoder::new(&mut png))
        .unwrap();
    for (gray, bits, transparent) in [
        (false, 8u8, false),
        (false, 16, false),
        (true, 8, false),
        (true, 16, false),
        (false, 8, true),
        (false, 16, true),
    ] {
        let base = if transparent {
            fixed(&src)
        } else {
            src.clone()
        };
        let want = match (gray, bits == 16, transparent) {
            (false, true, true) => DynamicImage::ImageRgba16(base.to_rgba16()),
            (false, false, true) => DynamicImage::ImageRgba8(base.to_rgba8()),
            (true, true, _) => DynamicImage::ImageLuma16(base.to_luma16()),
            (true, false, _) => DynamicImage::ImageLuma8(base.to_luma8()),
            (false, true, false) => DynamicImage::ImageRgb16(base.to_rgb16()),
            (false, false, false) => DynamicImage::ImageRgb8(base.to_rgb8()),
        };
        let (d, w, h) = encode_image(
            &png,
            &GraphImg {
                transparent,
                ..opt("tiff", bits, gray)
            },
        )
        .unwrap();
        assert_eq!((w, h), (600, 300));
        let back = image::load_from_memory(&d).unwrap();
        assert!(
            back == want,
            "TIFF ภาพไม่ตรง gray={gray} bits={bits} transparent={transparent} ชนิดที่ได้ {:?} ที่ควรได้ {:?}",
            back.color(),
            want.color()
        );
    }
    let e = encode_image(
        &png,
        &GraphImg {
            transparent: true,
            ..opt("tiff", 8, true)
        },
    )
    .unwrap_err();
    assert!(e.contains("ขาวดำแบบมีช่องโปร่งใส"), "{e}");
}

fn png_of(img: &DynamicImage) -> Vec<u8> {
    let mut b = Vec::new();
    img.write_with_encoder(image::codecs::png::PngEncoder::new(&mut b))
        .unwrap();
    b
}

/// BUGS ข้อ 174.12 · แถบหัวรูปส่งแยก ต่อไว้บนสุดแล้วภาพตรงกับรูปที่ต่อเป็นผืนเดียวกันก่อนทุกชนิดไฟล์ (เดิมหน้าจอทำผ้าใบผืนใหม่ใส่หัว)
/// ความสูงรวมเท่าหัวบวกตัว · หัวกับตัวกว้างไม่เท่ากันบอกเป็นภาษาไทย
#[test]
fn header_part_stacks_on_top() {
    let head = image::RgbaImage::from_fn(40, 7, |x, y| {
        image::Rgba([255, (x * 5) as u8, (y * 30) as u8, 255])
    });
    let body = image::RgbaImage::from_fn(40, 13, |x, y| {
        image::Rgba([(x * 6) as u8, 90, (y * 17) as u8, 255])
    });
    let mut both = image::RgbaImage::new(40, 20);
    image::imageops::replace(&mut both, &head, 0, 0);
    image::imageops::replace(&mut both, &body, 0, 7);
    let (hp, bp, whole) = (
        png_of(&DynamicImage::ImageRgba8(head)),
        png_of(&DynamicImage::ImageRgba8(body)),
        DynamicImage::ImageRgba8(both),
    );
    for (f, bits) in [
        ("png", 8u8),
        ("png", 16),
        ("tiff", 8),
        ("tiff", 16),
        ("webp", 8),
    ] {
        let o = opt(f, bits, false);
        let (d, w, h) = encode_parts(&[&hp, &bp], &o).unwrap();
        assert_eq!((w, h), (40, 20), "{f}");
        let back = image::load_from_memory(&d).unwrap();
        let want = if bits == 16 {
            DynamicImage::ImageRgb16(whole.to_rgb16())
        } else {
            DynamicImage::ImageRgb8(whole.to_rgb8())
        };
        assert!(back == want, "ต่อหัวรูปแล้วภาพไม่ตรง {f} {bits}");
    }
    // JPG ภาพมีเสียไปตามการบีบ ดูแค่ขนาดรวม
    let (_, w, h) = encode_parts(&[&hp, &bp], &opt("jpg", 8, false)).unwrap();
    assert_eq!((w, h), (40, 20));
    let narrow = png_of(&DynamicImage::ImageRgba8(image::RgbaImage::new(30, 5)));
    assert!(
        encode_parts(&[&narrow, &bp], &opt("png", 8, false))
            .unwrap_err()
            .contains("กว้างไม่เท่ากัน")
    );
}

/// BUGS ข้อ 174.12 · พื้นโปร่งใสย้ายจาก alphaOf ของหน้าจอมาคิดทีละแถว ค่าตรงกับสูตรเดิม (คิดมือจากสูตรใน draw.tsx เดิม)
/// ทุกช่องตั้งแต่ 245 โปร่งใสหมด · ต่ำสุด 200 ถึง 244 ถอดขาวออก a = มากสุดของ (255 − ช่อง) / 255 ช่องใหม่ = ปัด(255 − (255 − ช่อง) / a) ความทึบ = ปัด(a × 255)
/// ต่ำกว่า 200 ไม่แตะ · ปัดแบบ Math.round
#[test]
fn transparent_matches_old_alpha_formula() {
    let mut px = vec![
        250, 250, 250, 255, 220, 230, 250, 255, 100, 200, 220, 255, 200, 200, 200, 255,
    ];
    fix_row(&mut px);
    // (220,230,250) a = 35/255 ช่องแรก 255 − 35×255/35 = 0 · ช่องสอง 255 − 25×255/35 = 72.857 → 73 · ช่องสาม 255 − 5×255/35 = 218.571 → 219 · ความทึบ 35
    // (200,200,200) a = 55/255 ทุกช่อง 255 − 55×255/55 = 0 ความทึบ 55
    assert_eq!(
        px,
        vec![
            250, 250, 250, 0, 0, 73, 219, 35, 100, 200, 220, 255, 0, 0, 0, 55
        ]
    );
    // ทั้งทาง PNG ทีละแถวกับ WebP ทั้งรูปได้ค่าเดียวกัน
    let img = image::RgbaImage::from_fn(16, 4, |x, _| {
        if x < 8 {
            image::Rgba([250, 250, 250, 255])
        } else {
            image::Rgba([220, 230, 250, 255])
        }
    });
    let png = png_of(&DynamicImage::ImageRgba8(img));
    for f in ["png", "webp", "tiff"] {
        let (d, ..) = encode_parts(
            &[&png],
            &GraphImg {
                transparent: true,
                ..opt(f, 8, false)
            },
        )
        .unwrap();
        let back = image::load_from_memory(&d).unwrap().to_rgba8();
        assert_eq!(back.get_pixel(0, 0).0[3], 0, "{f} พื้นขาวโปร่งใส");
        assert_eq!(
            back.get_pixel(12, 2).0,
            [0, 73, 219, 35],
            "{f} สีอ่อนถอดขาวออก"
        );
    }
}

/// BUGS ข้อ 174.12 · กราฟพื้นมืด (จุดมืดเกินสี่ในสิบ นับทุก 16 จุด) เก็บพื้นทึบ ไม่เจาะตัวหนังสือสีขาวเป็นรูใส แบบ alphaOf เดิม (AUDIT ข้อ 111)
/// นับรวมแถบหัวรูปที่ต่อไว้บนด้วย ตามลำดับจุดของทั้งรูป
#[test]
fn dark_graph_keeps_solid_background() {
    let dark = image::RgbaImage::from_fn(32, 10, |x, _| {
        if x == 0 {
            image::Rgba([255, 255, 255, 255])
        } else {
            image::Rgba([10, 10, 30, 255])
        }
    });
    let png = png_of(&DynamicImage::ImageRgba8(dark));
    let (d, ..) = encode_parts(
        &[&png],
        &GraphImg {
            transparent: true,
            ..opt("png", 8, false)
        },
    )
    .unwrap();
    let back = image::load_from_memory(&d).unwrap().to_rgba8();
    assert_eq!(
        back.get_pixel(0, 0).0,
        [255, 255, 255, 255],
        "ตัวหนังสือสีขาวบนพื้นมืดยังทึบ"
    );
    // หัวรูปสีขาวสูงพอให้จุดมืดเหลือไม่ถึงสี่ในสิบ กลับมาทำพื้นโปร่งใส
    let head = png_of(&DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(
        32,
        20,
        image::Rgba([255, 255, 255, 255]),
    )));
    let (d, ..) = encode_parts(
        &[&head, &png],
        &GraphImg {
            transparent: true,
            ..opt("png", 8, false)
        },
    )
    .unwrap();
    assert_eq!(
        image::load_from_memory(&d)
            .unwrap()
            .to_rgba8()
            .get_pixel(0, 0)
            .0[3],
        0
    );
}

/// BUGS ข้อ 174.12 · เขียนไฟล์ด้วยตัวเขียนที่ส่งมา ล้มกลางทางแล้วไม่มีไฟล์ค้างครึ่งไฟล์ ทั้งแบบชื่อใหม่และแบบเขียนทับ ไฟล์เดิมไม่ถูกแตะ
#[test]
fn write_out_with_cleans_up_on_failure() {
    let dir = std::env::temp_dir().join(format!("ชั้นหนัง-เขียนทีละแถบ-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let f = dir.join("กราฟ.tif");
    let ok = crate::audio::audiograph::write_out_with(&f, false, |w| {
        std::io::Write::write_all(w, b"one").map_err(|e| e.to_string())
    })
    .unwrap();
    assert_eq!(std::fs::read(&ok).unwrap(), b"one");
    let fail = |w: &mut std::fs::File| {
        std::io::Write::write_all(w, b"half").unwrap();
        Err("ล้มกลางทาง".to_string())
    };
    assert!(crate::audio::audiograph::write_out_with(&f, false, fail).is_err());
    assert!(crate::audio::audiograph::write_out_with(&f, true, fail).is_err());
    let left: Vec<String> = std::fs::read_dir(&dir)
        .unwrap()
        .filter_map(Result::ok)
        .map(|e| e.file_name().to_string_lossy().to_string())
        .collect();
    assert_eq!(left, vec!["กราฟ.tif".to_string()], "ไม่มีไฟล์ค้างครึ่งไฟล์");
    assert_eq!(
        std::fs::read(&f).unwrap(),
        b"one",
        "เขียนทับล้มแล้วไฟล์เดิมไม่ถูกแตะ"
    );
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn webp_opens() {
    let (d, ..) = encode_image(&sample_png(), &opt("webp", 16, false)).unwrap();
    assert!(image::load_from_memory(&d).is_ok());
}
