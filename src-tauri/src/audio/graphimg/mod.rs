//! บันทึกรูปกราฟเสียงตามค่าที่ตั้งในหน้าตั้งค่า (พี่กันสั่ง 9 พ.ย. 2569 "bit dpi เลือกได้ เราขอละเอียดแบบเนิร์ดไปเลย")
//! หน้าจอวาดกราฟลงผ้าใบ ส่งมาเป็น PNG ไม่เสียคุณภาพ ที่นี่แปลงเป็นชนิด ความลึกสี และ DPI ที่ตั้งไว้
//! ผ้าใบของเบราว์เซอร์วาดได้ 8 bit ต่อช่องสี 16 bit จึงเป็นการเก็บในไฟล์ 16 bit รายละเอียดสีไม่ได้เพิ่ม หน้าตั้งค่าบอกเรื่องนี้แล้ว
//! DPI ไม่เปลี่ยนจำนวนพิกเซล เป็นแค่ค่าบอกขนาดตอนพิมพ์ · PNG ใส่ช่อง pHYs · JPG ใส่ใน JFIF · TIFF แก้ค่าที่ตัวเข้ารหัสเขียนไว้ · WebP กับ HEIC ไม่มีที่เก็บ

use std::io::Cursor;
use std::path::Path;

use image::{DynamicImage, ImageFormat};
use serde::{Deserialize, Serialize};

mod rows;
use rows::*;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct GraphImg {
    /// ความกว้างเป็นพิกเซล · 0 = ตามจอ
    pub width: u32,
    /// "png" | "jpg" | "webp" | "heic" | "tiff"
    pub format: String,
    /// 8 | 16 · ใช้ได้กับ PNG และ TIFF
    pub bits: u8,
    pub gray: bool,
    pub dpi: u32,
    /// คุณภาพ JPG 1 ถึง 100
    pub quality: u8,
    /// JPG "444" | "420"
    pub subsampling: String,
    /// PNG "fast" | "default" | "best"
    pub compress: String,
    /// แถบหัวรูป ชื่อไฟล์กับช่วงเวลา
    pub title: bool,
    /// ชื่อไฟล์ใส่ชื่อกราฟต่อท้าย
    pub name_graph: bool,
    /// ที่เก็บรูป "beside" ข้างไฟล์ที่ดูอยู่ | "folder" โฟลเดอร์ที่เลือก · ฝั่งหน้าจอเป็นคนต่อที่อยู่
    pub dir_mode: String,
    pub dir: String,
    /// เปิดกล่องเลือกที่เก็บทุกครั้ง
    pub ask: bool,
    /// พื้นหลังโปร่งใส · เก็บช่องโปร่งใสใน PNG WebP TIFF · JPG กับ HEIC ไม่มีที่เก็บ (พี่กันสั่ง 10 พ.ย. 2569)
    pub transparent: bool,
}

impl Default for GraphImg {
    // แคลร์ตั้ง · ใหญ่พอดูบนจอ 2K คมทั้งตัวหนังสือและเส้น พิมพ์ได้ที่ 300 dpi
    fn default() -> Self {
        Self {
            width: 2560,
            format: "png".into(),
            bits: 8,
            gray: false,
            dpi: 300,
            quality: 92,
            subsampling: "444".into(),
            compress: "default".into(),
            title: true,
            name_graph: true,
            dir_mode: "beside".into(),
            dir: String::new(),
            ask: true,
            transparent: false,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedImg {
    pub path: String,
    pub size: u64,
    pub width: u32,
    pub height: u32,
}

/// แปลง PNG จากหน้าจอเป็นไฟล์ตามค่าที่ตั้ง
/// ไม่ถือรูปหลายก้อนพร้อมกัน (BUGS ข้อ 174.12 · เดิมทำก้อนตามความลึกสีทุกชนิดไฟล์ไว้ก่อนแม้ JPG กับ WebP ไม่ได้ใช้ และถือก้อนรูปจากหน้าจอไว้ตลอดการเข้ารหัส
/// รูปกว้าง 8,192 จุดของไฟล์ 7.1 แบบ TIFF 16 bit แรมเพิ่ม 937 MB รูปคลื่น PNG 8 bit เพิ่ม 379 MB)
/// · PNG กับ TIFF อ่านทีละแถวแล้วเขียนทีละแถว (rows.rs) · JPG กับ WebP แปลงด้วย into_* ที่ปล่อยก้อนเดิมทันทีที่แปลงเสร็จ
pub fn encode_image(png: &[u8], o: &GraphImg) -> Result<(Vec<u8>, u32, u32), String> {
    encode_parts(&[png], o)
}

/// รูปที่ต่อจากหลายไฟล์บนลงล่าง (แถบหัวรูปแล้วตัวกราฟ · BUGS ข้อ 174.12) · ไฟล์เดียวก็ได้
pub fn encode_parts(srcs: &[&[u8]], o: &GraphImg) -> Result<(Vec<u8>, u32, u32), String> {
    let dpi = o.dpi.clamp(1, 9600);
    // พื้นโปร่งใส เก็บช่องโปร่งใส ไม่ทิ้ง · สีขาวกลายเป็นโปร่งใสคิดที่นี่ (fix_row) แทน alphaOf ของหน้าจอเดิม
    let alpha = o.transparent && matches!(o.format.as_str(), "png" | "webp" | "tiff");
    if !matches!(o.format.as_str(), "jpg" | "webp" | "tiff") {
        return png_rows(srcs, o, alpha);
    }
    if o.format == "tiff" {
        let mut out = Cursor::new(Vec::new());
        let (w, h) = tiff_rows(srcs, o, alpha, &mut out)?;
        return Ok((out.into_inner(), w, h));
    }
    let src = load_full(srcs, fix_of(srcs, o)?)?;
    let (w, h) = (src.width(), src.height());
    let mut buf = Vec::new();
    match o.format.as_str() {
        "jpg" => {
            if w > u16::MAX as u32 || h > u16::MAX as u32 {
                return Err(format!("รูปใหญ่เกินที่ JPG รับได้ ({w} × {h} px)"));
            }
            let mut enc = jpeg_encoder::Encoder::new(&mut buf, o.quality.clamp(1, 100));
            enc.set_density(jpeg_encoder::Density::Inch {
                x: dpi.min(65535) as u16,
                y: dpi.min(65535) as u16,
            });
            enc.set_sampling_factor(if o.subsampling == "420" {
                jpeg_encoder::SamplingFactor::R_4_2_0
            } else {
                jpeg_encoder::SamplingFactor::R_4_4_4
            });
            enc.set_optimized_huffman_tables(true);
            let res = if o.gray {
                enc.encode(
                    src.into_luma8().as_raw(),
                    w as u16,
                    h as u16,
                    jpeg_encoder::ColorType::Luma,
                )
            } else {
                enc.encode(
                    src.into_rgb8().as_raw(),
                    w as u16,
                    h as u16,
                    jpeg_encoder::ColorType::Rgb,
                )
            };
            res.map_err(|e| format!("เข้ารหัส JPG ไม่สำเร็จ: {e}"))?;
        }
        "webp" => {
            // WebP ในตัวเป็นแบบไม่เสียคุณภาพ 8 bit เท่านั้น
            let eight = match (o.gray, alpha) {
                (true, true) => DynamicImage::ImageLumaA8(src.into_luma_alpha8()),
                (false, true) => DynamicImage::ImageRgba8(src.into_rgba8()),
                (true, false) => DynamicImage::ImageLuma8(src.into_luma8()),
                (false, false) => DynamicImage::ImageRgb8(src.into_rgb8()),
            };
            eight
                .write_with_encoder(image::codecs::webp::WebPEncoder::new_lossless(&mut buf))
                .map_err(|e| format!("เข้ารหัส WebP ไม่สำเร็จ: {e}"))?;
        }
        _ => unreachable!("TIFF เขียนทีละแถบใน tiff_rows"),
    }
    Ok((buf, w, h))
}

/// เรียก heif.dll ของ libheif ตัวจริงที่แนบในโฟลเดอร์เครื่องมือ (พี่กันเลือก 9 พ.ย. 2569) · ที่มาของไฟล์ดู vendor/README.md
/// ชนิดฟังก์ชันตรงกับ libheif/heif.h รุ่น 1.23 · เขียนไฟล์ผ่านตัวรับข้อมูล ไม่ส่งที่อยู่ให้ DLL เพราะที่อยู่มีภาษาไทยได้
mod heif;

/// 8 bit 4:2:0 โปรแกรมดูรูปทั่วไปเปิดได้ · ขาวดำเก็บเป็นสีที่ทุกช่องเท่ากัน เพราะ HEVC แบบขาวดำล้วนหลายโปรแกรมเปิดไม่ได้
pub(crate) fn encode_heic(
    tools: &Path,
    png: &[u8],
    o: &GraphImg,
) -> Result<(Vec<u8>, u32, u32), String> {
    encode_heic_parts(tools, &[png], o)
}

/// HEIC ของรูปที่ต่อจากหลายไฟล์ (แถบหัวรูปแล้วตัวกราฟ · BUGS ข้อ 174.12) · HEIC ไม่มีช่องโปร่งใส
pub(crate) fn encode_heic_parts(
    tools: &Path,
    srcs: &[&[u8]],
    o: &GraphImg,
) -> Result<(Vec<u8>, u32, u32), String> {
    let src = load_full(srcs, false)?;
    let (w, h) = (src.width(), src.height());
    // into_rgb8 ปล่อยก้อนรูปจากหน้าจอทันทีที่แปลงเสร็จ ไม่ถือสองก้อนระหว่างเข้ารหัส (BUGS ข้อ 174.12)
    let rgb = if o.gray {
        src.grayscale().into_rgb8()
    } else {
        src.into_rgb8()
    };
    Ok((
        heif::encode(tools, rgb.as_raw(), w, h, o.quality.clamp(1, 100) as i32)?,
        w,
        h,
    ))
}

/// HEIC 10 bit พร้อมรหัสสี CICP ของภาพเฟรมจากหนัง HDR (grab/hdr.rs · BUGS ข้อ 170.5 ④)
pub fn encode_heic10(
    tools: &Path,
    rgb10: &[u16],
    w: u32,
    h: u32,
    quality: u8,
    cicp: (u8, u8, u8, bool),
) -> Result<Vec<u8>, String> {
    heif::encode10(tools, rgb10, w, h, quality.clamp(1, 100) as i32, cicp)
}

#[tauri::command]
pub async fn graph_save_image(
    app: tauri::AppHandle,
    path: String,
    b64: String,
    opt: GraphImg,
    head: Option<String>,
) -> Result<SavedImg, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let unb64 =
            |s: &str| crate::audio::audiograph::unb64(s.split(',').next_back().unwrap_or(""));
        let body = unb64(&b64)?;
        drop(b64); // ข้อความ base64 ใหญ่กว่าไฟล์ราวหนึ่งในสาม ถอดแล้วปล่อยก่อนเข้ารหัส (BUGS ข้อ 174.12)
        // แถบหัวรูปเป็นไฟล์เล็กแยก ต่อไว้บนสุด (BUGS ข้อ 174.12 · เดิมหน้าจอทำผ้าใบผืนใหม่เท่ารูปทั้งรูปเพื่อใส่หัว)
        let top = head.as_deref().map(unb64).transpose()?;
        let srcs: Vec<&[u8]> = top
            .as_deref()
            .into_iter()
            .chain(std::iter::once(&body[..]))
            .collect();
        let png = &srcs[..];
        // TIFF ไม่บีบอัด ไฟล์ใหญ่เท่ารูปทั้งรูป เขียนทีละแถบลงไฟล์ตรง ไม่กองทั้งไฟล์ในหน่วยความจำ (BUGS ข้อ 174.12)
        if opt.format == "tiff" {
            let alpha = opt.transparent;
            let mut wh = (0, 0);
            let saved = crate::audio::audiograph::write_out_with(Path::new(&path), opt.ask, |f| {
                let mut bw = std::io::BufWriter::new(f);
                wh = tiff_rows(png, &opt, alpha, &mut bw)?;
                std::io::Write::flush(&mut bw).map_err(|e| format!("บันทึกไม่ได้: {e}"))
            })?;
            let size = std::fs::metadata(&saved).map(|m| m.len()).unwrap_or(0);
            return Ok(SavedImg {
                path: saved,
                size,
                width: wh.0,
                height: wh.1,
            });
        }
        let (data, width, height) = if opt.format == "heic" {
            encode_heic_parts(&tools, png, &opt)?
        } else {
            encode_parts(png, &opt)?
        };
        // ถามที่บันทึกทุกครั้ง = ผ่านกล่องของ Windows ที่ถามเขียนทับแล้ว เขียนตามชื่อที่เลือก · ไม่ถาม ชื่อชนต่อท้าย (2) (AUDIT ข้อ 112)
        let saved = crate::audio::audiograph::write_out(Path::new(&path), &data, opt.ask)?;
        Ok(SavedImg {
            path: saved,
            size: data.len() as u64,
            width,
            height,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests;
