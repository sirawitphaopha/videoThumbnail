//! บันทึกเฟรมของหนัง 10 บิตหรือ HDR เป็น PNG 16 บิต ไม่ตัดบิต (AUDIT-2026-12-12 ข้อ 84 · BUGS ข้อ 482.9 พี่กันสั่ง "ทำอันนี้ เเละมีในตั้งค่าด้วย")
//! ต้นแบบ mpv screenshot-format=png กับ screenshot-high-bit-depth=yes บันทึก PNG 16 บิตจากหนัง 10 บิต
//! หนัง HDR ใส่ก้อน cICP (PNG ฉบับที่ 3) บอกสีกับการแปลงแสงของหนัง แบบ mpv screenshot-tag-colorspace Chrome กับ Windows Photos รุ่นใหม่เปิดสีถูก
//! เดิมทุกชนิดนอกจาก HEIC บังคับ rgb24 8 บิต PNG ที่เลือกเพราะอยากได้ต้นฉบับกลับถูกตัดบิต
//! หนัง 10 บิตธรรมดา (BT.709) ไม่ใส่ cICP ค่าสีเหมือนภาพทั่วไปแค่ละเอียดขึ้น เปิดได้ทุกโปรแกรม
use image::{ImageBuffer, Rgb};

/// ไบต์นำหน้าไฟล์ PNG
const SIG: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];

/// ภาพ RGB 16 bit เป็นไฟล์ PNG 16 บิต · cicp = (สี, การแปลงแสง) ของหนัง HDR ใส่ก้อน cICP · None ไม่ใส่
pub fn png16_bytes(
    img: &ImageBuffer<Rgb<u16>, Vec<u16>>,
    cicp: Option<(u8, u8)>,
) -> Result<Vec<u8>, String> {
    let mut buf = std::io::Cursor::new(Vec::new());
    image::DynamicImage::ImageRgb16(img.clone())
        .write_to(&mut buf, image::ImageFormat::Png)
        .map_err(|e| format!("เขียน PNG 16 บิตไม่ได้ {e}"))?;
    let png = buf.into_inner();
    match cicp {
        Some((p, t)) => insert_cicp(&png, p, t),
        None => Ok(png),
    }
}

/// ก้อน cICP หนึ่งก้อน ความยาว 4 ชนิด cICP ข้อมูล สี การแปลงแสง เมทริกซ์ 0 (ภาพ RGB ต้องเป็น 0) ช่วงเต็ม 1 แล้ว CRC-32 ของชนิดกับข้อมูล
pub fn cicp_chunk(prim: u8, transfer: u8) -> Vec<u8> {
    let mut body = b"cICP".to_vec();
    body.extend([prim, transfer, 0, 1]);
    let crc = crc32fast::hash(&body);
    let mut c = 4u32.to_be_bytes().to_vec();
    c.extend(&body);
    c.extend(crc.to_be_bytes());
    c
}

/// ใส่ก้อน cICP ต่อจาก IHDR (ต้องมาก่อน PLTE กับ IDAT ตามข้อกำหนด) · ไฟล์ที่ไม่ใช่ PNG หรือก้อนแรกไม่ใช่ IHDR ไม่แตะ คืนข้อผิดพลาด
pub fn insert_cicp(png: &[u8], prim: u8, transfer: u8) -> Result<Vec<u8>, String> {
    // ไบต์นำ 8 + ความยาว 4 + ชนิด 4 + ข้อมูล IHDR 13 + CRC 4 = 33
    if png.len() < 33
        || png[..8] != SIG
        || &png[12..16] != b"IHDR"
        || png[8..12] != 13u32.to_be_bytes()
    {
        return Err("ไฟล์ PNG ผิดรูป ใส่ข้อมูลสีไม่ได้".into());
    }
    let mut out = Vec::with_capacity(png.len() + 16);
    out.extend(&png[..33]);
    out.extend(cicp_chunk(prim, transfer));
    out.extend(&png[33..]);
    Ok(out)
}

/// อ่านค่า cICP ของไฟล์ PNG (สี การแปลงแสง เมทริกซ์ ช่วงเต็ม) · ไม่มีได้ None · ใช้ในเทสกับตัวตรวจ
#[cfg(test)]
pub fn read_cicp(png: &[u8]) -> Option<[u8; 4]> {
    let mut i = 8;
    while i + 12 <= png.len() {
        let len = u32::from_be_bytes(png[i..i + 4].try_into().ok()?) as usize;
        let kind = &png[i + 4..i + 8];
        if kind == b"cICP" && len == 4 && i + 12 <= png.len() {
            return png[i + 8..i + 12].try_into().ok();
        }
        if kind == b"IDAT" {
            return None;
        }
        i += 12 + len;
    }
    None
}
