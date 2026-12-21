//! เทส PNG 16 บิตกับก้อน cICP (AUDIT-2026-12-12 ข้อ 84 · BUGS ข้อ 482.9)
use super::png16::*;
use image::{ImageBuffer, Rgb};

fn ramp() -> ImageBuffer<Rgb<u16>, Vec<u16>> {
    // ค่าที่ 8 บิตเก็บไม่ได้ (ไม่ลงตัวที่ 257) ต้องอยู่ครบหลังเขียนแล้วอ่านกลับ
    ImageBuffer::from_fn(4, 2, |x, y| {
        Rgb([x as u16 * 1000 + 7, y as u16 * 30000 + 3, 65535 - x as u16])
    })
}

#[test]
fn keeps_all_16_bits() {
    let png = png16_bytes(&ramp(), None).unwrap_or_default();
    let back = image::load_from_memory(&png).map(|i| i.to_rgb16()).ok();
    assert_eq!(
        back.as_ref().map(|b| b.as_raw().clone()),
        Some(ramp().as_raw().clone())
    );
    assert_eq!(read_cicp(&png), None, "หนัง 10 บิตธรรมดาไม่ใส่ cICP");
    // บิตต่อช่องสีใน IHDR เป็น 16
    assert_eq!(png.get(24), Some(&16));
}

#[test]
fn hdr_gets_cicp_before_idat_and_still_decodes() {
    let png = png16_bytes(&ramp(), Some((9, 16))).unwrap_or_default();
    assert_eq!(
        read_cicp(&png),
        Some([9, 16, 0, 1]),
        "BT.2020 PQ เมทริกซ์ 0 ช่วงเต็ม"
    );
    let at = png
        .windows(4)
        .position(|w| w == b"cICP")
        .unwrap_or(usize::MAX);
    let idat = png.windows(4).position(|w| w == b"IDAT").unwrap_or(0);
    assert!(at < idat, "cICP ต้องมาก่อน IDAT");
    assert_eq!(
        image::load_from_memory(&png)
            .map(|i| i.to_rgb16().as_raw().clone())
            .ok(),
        Some(ramp().as_raw().clone()),
        "ก้อนใหม่ไม่ทำให้ไฟล์เสีย"
    );
}

#[test]
fn chunk_crc_is_correct_and_bad_input_is_refused() {
    let c = cicp_chunk(9, 18);
    assert_eq!(&c[..8], &[0, 0, 0, 4, b'c', b'I', b'C', b'P']);
    assert_eq!(&c[12..], &crc32fast::hash(&c[4..12]).to_be_bytes());
    assert!(insert_cicp(b"not a png at all, definitely not one", 9, 16).is_err());
}
