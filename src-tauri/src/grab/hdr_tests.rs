//! เทสหนัง HDR กับ 10 บิตของหน้าเฟรม (BUGS ข้อ 170.5 ④) · ไม่ใช้ ffmpeg · สร้าง HEIC จริงกับเปิดบนจอ HDR อยู่รายการเทสบนคอม
use super::*;

fn info(transfer: &str, prim: &str, bits: u32) -> ColorInfo {
    ColorInfo {
        transfer: transfer.into(),
        primaries: prim.into(),
        matrix: if prim == "bt2020" {
            "bt2020nc".into()
        } else {
            "bt709".into()
        },
        range: "tv".into(),
        bits,
        hdr: matches!(transfer, "smpte2084" | "arib-std-b67"),
        deep: bits > 8,
        ..Default::default()
    }
}

#[test]
fn reads_ffprobe_color() {
    let v: serde_json::Value = serde_json::from_str(r#"{"streams":[{"pix_fmt":"yuv420p10le","color_transfer":"smpte2084","color_primaries":"bt2020","color_space":"bt2020nc","color_range":"tv"}]}"#).unwrap();
    let c = parse_color(&v);
    assert!(c.hdr && c.deep && c.rich());
    assert_eq!((c.bits, c.transfer.as_str()), (10, "smpte2084"));
    let v: serde_json::Value =
        serde_json::from_str(r#"{"streams":[{"pix_fmt":"yuv420p","color_transfer":"bt709"}]}"#)
            .unwrap();
    assert!(!parse_color(&v).rich(), "หนังธรรมดาไม่ต้องถาม");
    let v: serde_json::Value =
        serde_json::from_str(r#"{"streams":[{"pix_fmt":"yuv420p10le"}]}"#).unwrap();
    let c = parse_color(&v);
    assert!(!c.hdr && c.deep && c.rich(), "10 บิตธรรมดาก็ถาม");
    assert_eq!(bits_of_pix("yuv444p12le"), 12);
    assert_eq!(bits_of_pix("nv12"), 8);
    assert_eq!(parse_color(&serde_json::json!({})), ColorInfo::default());
}

#[test]
fn cicp_codes() {
    assert_eq!(cicp(&info("smpte2084", "bt2020", 10)), (9, 16, 9, true));
    assert_eq!(cicp(&info("arib-std-b67", "bt2020", 10)), (9, 18, 9, true));
    assert_eq!(cicp(&info("bt709", "bt709", 10)), (1, 1, 1, true));
    assert_eq!(cicp(&ColorInfo::default()), (1, 1, 1, true));
}

#[test]
fn tonemap_only_for_hdr() {
    assert!(sdr_pre(&info("smpte2084", "bt2020", 10)).contains("tonemap=hable"));
    assert!(
        sdr_pre(&info("smpte2084", "bt2020", 10)).ends_with(','),
        "ต่อหน้าตัวกรองอื่นได้"
    );
    assert_eq!(sdr_pre(&info("bt709", "bt709", 10)), "");
}

#[test]
fn pq_and_hlg_reference_points() {
    // ตาราง BT.2408 ขาวมาตรฐาน 203 nit เป็น PQ ราว 58% และ HLG 75%
    assert!((pq(203.0) - 0.5807).abs() < 0.001, "{}", pq(203.0));
    assert!((pq(10000.0) - 1.0).abs() < 1e-9);
    assert!(pq(0.0) < 1e-5);
    assert!((hlg(0.26496) - 0.75).abs() < 0.001, "{}", hlg(0.26496));
    assert!((hlg(1.0) - 1.0).abs() < 1e-6);
}

#[test]
fn subtitle_white_is_reference_white() {
    let pqc = info("smpte2084", "bt2020", 10);
    let w = sub_px([255, 255, 255], &pqc);
    assert!(
        w.iter()
            .all(|v| (*v as f64 / 65535.0 - 0.5807).abs() < 0.002),
        "ขาวของซับเป็นขาวมาตรฐาน 203 nit ไม่จ้าเท่าแสงสูงสุด {w:?}"
    );
    assert_eq!(sub_px([0, 0, 0], &pqc), [0, 0, 0]);
    let hl = sub_px([255, 255, 255], &info("arib-std-b67", "bt2020", 10));
    assert!(
        hl.iter()
            .all(|v| (*v as f64 / 65535.0 - 0.75).abs() < 0.002),
        "{hl:?}"
    );
    // แดงล้วนของ sRGB อยู่ในขอบเขตสี BT.2020 ทุกช่องเป็นบวก ไม่ล้น
    let r = sub_px([255, 0, 0], &pqc);
    assert!(r[0] > r[1] && r[1] > 0 && r[2] > 0);
    // หนัง 10 บิตธรรมดา ขยายค่าตรง ๆ
    assert_eq!(
        sub_px([255, 128, 0], &info("bt709", "bt709", 10)),
        [65535, 128 * 257, 0]
    );
}

#[test]
fn overlay16_blends_in_hdr_values() {
    let mut base = image::ImageBuffer::<image::Rgb<u16>, Vec<u16>>::from_pixel(
        4,
        4,
        image::Rgb([1000, 1000, 1000]),
    );
    let mut sub = image::RgbaImage::new(2, 2);
    sub.put_pixel(0, 0, image::Rgba([255, 255, 255, 255]));
    sub.put_pixel(1, 0, image::Rgba([255, 255, 255, 0]));
    let png = {
        let mut v = std::io::Cursor::new(Vec::new());
        sub.write_to(&mut v, image::ImageFormat::Png).unwrap();
        v.into_inner()
    };
    let c = info("smpte2084", "bt2020", 10);
    overlay16(
        &mut base,
        &png,
        crate::grab::save::OvGeo {
            x: 0,
            y: 0,
            cw: 4,
            ch: 4,
        },
        &c,
    )
    .unwrap();
    assert_eq!(base.get_pixel(0, 0).0, sub_px([255, 255, 255], &c));
    assert_eq!(
        base.get_pixel(1, 0).0,
        [1000, 1000, 1000],
        "ส่วนโปร่งใสไม่แตะภาพ"
    );
    assert_eq!(base.get_pixel(3, 3).0, [1000, 1000, 1000]);
}

/// ไฟล์ไม่ติดป้ายเมทริกซ์ เดาแบบ mpv · HD ใช้ BT.709 · DVD SD ใช้ BT.601 · ติดป้ายแล้วไม่ใส่อะไร (AUDIT-2026-12-12 ข้อ 19 · BUGS ข้อ 444.3)
#[test]
fn untagged_matrix_guessed_like_mpv() {
    let hd = ColorInfo {
        width: 1920,
        height: 1080,
        ..Default::default()
    };
    assert_eq!(
        sdr_pre(&hd),
        "scale=in_color_matrix=bt709:in_range=tv,format=rgb24,"
    );
    let dvd = ColorInfo {
        width: 720,
        height: 480,
        range: "pc".into(),
        ..Default::default()
    };
    assert_eq!(
        sdr_pre(&dvd),
        "scale=in_color_matrix=bt601:in_range=pc,format=rgb24,"
    );
    let tall = ColorInfo {
        width: 960,
        height: 720,
        matrix: "unknown".into(),
        ..Default::default()
    };
    assert_eq!(guess_matrix(&tall), "bt709", "สูงเกิน 576 นับเป็น HD");
    assert_eq!(
        sdr_pre(&ColorInfo {
            matrix: "bt470bg".into(),
            width: 1920,
            height: 1080,
            ..Default::default()
        }),
        "",
        "ติดป้ายแล้ว ffmpeg ใช้ป้ายเอง"
    );
    let v: serde_json::Value =
        serde_json::json!({"streams":[{"pix_fmt":"yuv420p","width":1280,"height":720}]});
    assert_eq!((parse_color(&v).width, parse_color(&v).height), (1280, 720));
}

/// AUDIT 2026-12-12 ข้อ 48 · อ่านชนิดสีจากสตรีมภาพแรกที่ไม่ใช่รูปปก
#[test]
fn color_probe_skips_cover_art() {
    assert_eq!(COLOR_STREAM, "V:0");
    assert!(include_str!("hdr.rs").contains("\"-select_streams\", COLOR_STREAM,"));
}
