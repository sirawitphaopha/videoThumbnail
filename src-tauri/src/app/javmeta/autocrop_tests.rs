//! เทสตัวครอปปกตั้ง (autocrop.rs) · ย้ายออกจากท้ายไฟล์โค้ดตามกฎวางไฟล์ตอนเติมตัวหาใบหน้า (AUDIT-2026-12-12 ข้อ 74 · BUGS ข้อ 464.5)
use super::*;
use image::imageops::FilterType;
use image::{Rgb, RgbImage};

fn jacket(spine_at: u32) -> DynamicImage { jacket_spine(spine_at, 30) }

/// ปกหลังลายเฉียง สันกล่องสีเข้มกว้าง spine_w จุด ปกหน้าไล่สี
fn jacket_spine(spine_at: u32, spine_w: u32) -> DynamicImage {
    DynamicImage::ImageRgb8(RgbImage::from_fn(800, 538, |x, y| {
        if x < spine_at - spine_w { Rgb([((x * 3 + y) % 200) as u8, 90, 120]) }
        else if x < spine_at { Rgb([20, 20, 20]) }
        else { Rgb([230, (y / 3) as u8, ((x - spine_at) / 2) as u8]) }
    }))
}

#[test]
fn portrait_is_not_cropped() {
    let p = DynamicImage::ImageRgb8(RgbImage::new(400, 600));
    assert_eq!(guess(&p, None, None, &|| None).method, "portrait");
}

#[test]
fn spine_at_search_edge_is_not_confident() {
    // ขอบปกหน้าติดปลายล่างของช่วงค้นหา (408 จาก 800) ห้ามติดมั่นใจ (BUGS ข้อ 393 JUR-926)
    let g = guess(&jacket(408), None, None, &|| None);
    assert!(!g.confident, "{g:?}");
}

#[test]
fn spine_found_near_dvd_aspect() {
    // สันกล่องจริงของปกดีวีดีกว้าง 800 อยู่ 379 ถึง 420 (กว้าง 41 จุด ดู spine_guess) · ภาพทดสอบเดิมกว้าง 30 จุด ขอบซ้ายตกนอกช่วงค้นหา
    // ตัวหาสันกล่องจึงไม่ติดมั่นใจ เทสเขียนบนเครื่องคลาวด์รุ่น 0.13.2 ยังไม่เคยรัน เจอตอนเทสเต็มเครื่องบ้าน (BUGS ข้อ 500)
    let g = guess(&jacket_spine(420, 41), None, None, &|| None);
    assert_eq!(g.method, "spine");
    assert!((g.x - 0.525).abs() < 0.01, "{g:?}");
    assert!(g.confident);
}

#[test]
fn ps_beats_everything_and_memory_needs_two_hits() {
    let full = jacket(440);
    let ps = full.crop_imm(440, 0, 360, 538).resize_exact(147, 220, FilterType::Triangle);
    // ภาพทดสอบนี้มีสันกล่องชัด ตัวหาสันกล่องที่มั่นใจมาก่อนปกเล็ก
    let g = guess(&full, Some(&ps), None, &|| None);
    assert!(g.method == "spine" || g.method == "ps", "{g:?}");
    assert!((g.x - 0.55).abs() < 0.01, "{g:?}");
    let spine = guess(&full, None, None, &|| None);
    let far = LabelMemory { x: spine.x + 0.05, w: 0.4, hits: 3, misses: 0 };
    let g2 = guess(&full, None, Some(&far), &|| None);
    assert_eq!(g2.method, "spine", "ที่จำเป็นด่านตรวจ ไม่ใช่คำตอบ");
    assert!(!g2.confident, "สันกล่องไม่ตรงกับที่จำ ต้องให้คนตรวจ");
    let near = LabelMemory { x: spine.x + 0.003, w: 0.4, hits: 3, misses: 0 };
    assert!(guess(&full, None, Some(&near), &|| None).confident, "ตรงกับที่จำ มั่นใจ");
    let flat = DynamicImage::ImageRgb8(RgbImage::from_pixel(800, 538, Rgb([120, 120, 120])));
    let m = guess(&flat, None, Some(&near), &|| None);
    assert_eq!((m.method.as_str(), m.confident), ("memory", false), "ไม่เจอสัน ใช้ที่จำแบบไม่มั่นใจ");
}

#[test]
fn plain_wide_picture_falls_back_to_aspect_unsure() {
    let flat = DynamicImage::ImageRgb8(RgbImage::from_pixel(800, 538, Rgb([120, 120, 120])));
    let g = guess(&flat, None, None, &|| None);
    assert_eq!(g.method, "aspect");
    assert!(!g.confident);
}

/// ปกไม่มีสันกล่อง (เช่น ปก VR) เจอหน้านักแสดง วางกรอบให้หน้าอยู่กลาง ไม่มั่นใจ (AUDIT-2026-12-12 ข้อ 74 · BUGS ข้อ 464.5)
#[test]
fn no_spine_uses_face_center() {
    let flat = DynamicImage::ImageRgb8(RgbImage::from_pixel(800, 538, Rgb([120, 120, 120])));
    let g = guess(&flat, None, None, &|| Some(0.30));
    assert_eq!((g.method.as_str(), g.confident), ("face", false), "{g:?}");
    assert!((g.x + g.w / 2.0 - 0.30).abs() < 0.001, "หน้าอยู่กลางกรอบ {g:?}");
    let edge = guess(&flat, None, None, &|| Some(0.02));
    assert!(edge.x.abs() < 1e-6, "หน้าชิดขอบซ้าย กรอบชนขอบแล้วหยุด {edge:?}");
    let right = guess(&flat, None, None, &|| Some(0.98));
    assert!((right.x + right.w - 1.0).abs() < 1e-6, "หน้าชิดขอบขวา กรอบไม่ล้นรูป {right:?}");
    assert_eq!(guess(&flat, None, None, &|| None).method, "aspect", "ไม่เจอหน้า ใช้สัดส่วนปกดีวีดีแบบเดิม");
}

/// สันกล่องไม่มั่นใจ หน้าอยู่ในกรอบของสันกล่อง เชื่อสันกล่อง · หน้าอยู่นอกกรอบ (ฝั่งปกหลัง) ใช้กรอบที่มีหน้าอยู่กลาง · ไม่เจอหน้า ใช้สันกล่อง
/// ไม่พึ่งตัวหาสันกล่อง ตัวนั้นพี่กันกำลังทำเป็น crate อีกแชท (BUGS ข้อ 467.4)
#[test]
fn unsure_spine_checked_against_face() {
    let sp = CropGuess { x: 0.52, w: 0.48, method: "spine".into(), confident: false, score: 0.4 };
    assert_eq!(spine_or_face(sp.clone(), Some(0.75), 0.42).method, "spine", "หน้าอยู่ในกรอบ");
    let f = spine_or_face(sp.clone(), Some(0.20), 0.42);
    assert_eq!((f.method.as_str(), f.confident), ("face", false), "หน้าอยู่ฝั่งปกหลัง {f:?}");
    assert!((f.x - (0.20 - 0.21)).abs() < 1e-6 || f.x.abs() < 1e-6, "กรอบมีหน้าอยู่กลาง ชนขอบแล้วหยุด {f:?}");
    assert_eq!(spine_or_face(sp, None, 0.42).method, "spine", "ไม่เจอหน้า");
}

/// ข้อ 568 สันกล่องตรงที่จำแต่ปกเล็กค้าน ใช้ปกเล็ก ไม่คืนสันกล่องที่ผิด · รูปจิ๋วไม่หาสัน · ที่จำเพี้ยนไม่ทะลุขอบ
#[test]
fn ps_overrules_spine_even_with_memory_and_tiny_image() {
    let full = jacket(440);
    let spine = guess(&full, None, None, &|| None);
    let near = LabelMemory { x: spine.x, w: 0.4, hits: 3, misses: 0 };
    let ps = full.crop_imm(360, 0, 360, 538).resize_exact(147, 220, FilterType::Triangle);
    let g = guess(&full, Some(&ps), Some(&near), &|| None);
    assert_eq!(g.method, "ps", "ปกเล็กค้านสันกล่อง ใช้ปกเล็ก {g:?}");
    assert!(!g.confident);
    let tiny = DynamicImage::ImageRgb8(RgbImage::new(16, 8));
    assert!(spine_guess(&tiny, 16.0, 8.0, 0.5).is_none());
    let _ = guess(&tiny, None, None, &|| None);
    let flat = DynamicImage::ImageRgb8(RgbImage::from_pixel(800, 538, Rgb([120, 120, 120])));
    let wild = LabelMemory { x: 0.9, w: 0.8, hits: 3, misses: 0 };
    let m = guess(&flat, None, Some(&wild), &|| None);
    assert!(m.x + m.w <= 1.0 + 1e-6, "{m:?}");
}

/// BUGS ข้อ 583.6 รูปจัตุรัสของ FC2 ไม่ใช่ปกตั้ง ครอปตามหน้านักแสดงเป็นสัดส่วนปกดีวีดี · ไม่เจอหน้าคงทั้งรูปแบบเดิม · ปกตั้งจริงยังไม่ครอป
#[test]
fn square_crops_by_face() {
    let sq = DynamicImage::new_rgb8(1280, 1280);
    let g = guess(&sq, None, None, &|| Some(0.5));
    assert_eq!(g.method, "face");
    assert!(!g.confident);
    assert!((g.w - FRONT_ASPECT).abs() < 0.01, "{}", g.w);
    assert!((g.x + g.w / 2.0 - 0.5).abs() < 0.02, "{}", g.x);
    assert_eq!(guess(&sq, None, None, &|| None).method, "portrait");
    let tall = DynamicImage::new_rgb8(800, 1200);
    assert_eq!(guess(&tall, None, None, &|| Some(0.5)).method, "portrait");
}
