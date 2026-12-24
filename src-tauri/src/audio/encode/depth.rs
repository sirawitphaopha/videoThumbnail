//! ความลึกบิตของเสียงดิบที่ ffmpeg ส่งให้ตัวแปลงแบบไม่เสียคุณภาพ (AUDIT 2026-12-12 ข้อ 51 52 · BUGS ข้อ 453.1 453.2)
//! ① ต้นทาง 16 บิตที่ไม่ได้แต่งเสียง ส่ง 16 บิต ตรงทุกตัวอย่าง · แต่งเสียง (Gain ความเร็ว ความดังมาตรฐาน อัตราสุ่ม ลดช่อง) แล้ว ส่ง 24 บิต ไม่ปัดทิ้งเงียบ ๆ
//! ② ต้นทาง 32 บิตแบบจำนวนเต็ม flac 1.4 ขึ้นไปกับ wavpack รับ 32 บิตได้ ส่ง 32 บิต · ตัวอื่นกับต้นทาง float ลดเป็น 24 บิต และบอกตรง ๆ

use super::EncodeSpec;

/// ผลตัดสินความลึกบิตของงานแปลงหนึ่งงาน
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Depth {
    /// ลดเป็น 16 บิตที่ ffmpeg พร้อม dither
    pub dither16: bool,
    /// ความลึกบิตของเสียงดิบที่ส่งทางท่อ 16 24 หรือ 32
    pub pipe: u32,
    /// ต้นทางเกิน 24 บิต แต่ตัวแปลงนี้เก็บได้ 24 บิต ถูกลดบิต
    pub cut24: bool,
    /// ตั้งให้แต่งเสียง ตัวอย่างเสียงไม่ใช่ของเดิมแล้ว
    pub altered: bool,
    /// ต้นทาง 16 บิต
    pub src16: bool,
}

/// ชนิดที่แปลงแบบไม่เสียคุณภาพ
pub fn lossless(codec: &str) -> bool {
    matches!(codec, "flac" | "alac" | "wv" | "ape" | "tak")
}

/// ใช้ตัวแปลงของผู้ทำ codec (ไม่ใช่ ffmpeg ล้วน)
pub fn native(spec: &EncodeSpec) -> bool {
    spec.encoder.is_empty() || spec.encoder == "native"
}

/// ค่าในการ์ดทำให้ตัวอย่างเสียงเปลี่ยนไหม · ติดป้ายช่อง 7.1(wide) ของ ALAC ไม่นับ เพราะไม่ผสมเสียง
/// channels ต้องเป็นค่าหลังตัดช่องที่ไม่ลดออกแล้ว (build ทำให้) · มีค่า = ผสมช่องลง
pub fn alters_samples(spec: &EncodeSpec) -> bool {
    let speed = spec
        .speed
        .is_some_and(|[a, b]| a > 0.0 && b > 0.0 && (a - b).abs() > 1e-6);
    let rate = spec.rate.is_some_and(|r| spec.src_rate != Some(r));
    let set = spec.gain.abs() > 1e-9 || spec.loudnorm || !spec.polish.is_off();
    speed || set || rate || spec.channels.is_some()
}

/// ตัดสินความลึกบิต · src_bits = ความลึกบิตของต้นทาง (ffprobe) · ต้นทาง float บอกด้วย spec.src_float
pub fn plan(spec: &EncodeSpec, src_bits: Option<u32>) -> Depth {
    let ll = lossless(&spec.codec);
    let nat = native(spec);
    let src16 = src_bits.is_some_and(|b| b > 0 && b <= 16);
    let wide = src_bits.is_some_and(|b| b > 24);
    let altered = alters_samples(spec);
    let keep16 = spec.bits.is_none() && src16 && !altered;
    let dither16 = ll && spec.bits == Some(16) && (!src16 || altered);
    let pcm16 = ll && (spec.bits == Some(16) || keep16);
    // flac 1.4 ขึ้นไป (ที่แนบมา 1.5.0) กับ wavpack 5 รับเสียงดิบ 32 บิตแบบจำนวนเต็ม · float แปลงเป็นจำนวนเต็มไม่ตรงทุกตัวอย่าง
    let pass32 = ll
        && wide
        && spec.bits.is_none()
        && !spec.src_float
        && nat
        && matches!(spec.codec.as_str(), "flac" | "wv");
    // WavPack ของ ffmpeg เลือกรูปแบบตัวอย่างตามต้นทางเอง เก็บ 32 บิตได้ทั้งจำนวนเต็มและ float
    let ff_wv = spec.codec == "wv" && !nat;
    let cut24 = ll && wide && spec.bits.is_none() && !pass32 && !ff_wv;
    Depth {
        dither16,
        pipe: if pcm16 {
            16
        } else if pass32 {
            32
        } else {
            24
        },
        cut24,
        altered,
        src16,
    }
}

/// คำอธิบายเรื่องความลึกบิตต่อท้ายคำอธิบายใต้คำสั่ง · ไม่มีเรื่องต้องบอก = None
pub fn note(d: &Depth, src_bits: Option<u32>, src_float: bool) -> Option<String> {
    let b = src_bits.unwrap_or(32);
    if d.cut24 {
        return Some(format!(
            "ต้นทาง {b} บิต{} ตัวแปลงนี้เก็บได้ 24 บิต ลดเป็น 24 บิต เสียงจึงไม่ครบทุกบิต",
            if src_float { " float" } else { "" }
        ));
    }
    if d.pipe == 32 {
        return Some("ต้นทาง 32 บิต ส่งเสียงดิบ 32 บิต ครบทุกบิต".into());
    }
    if d.src16 && d.altered {
        return Some(if d.dither16 {
            "ต้นทาง 16 บิต แต่งเสียงแล้วลดกลับเป็น 16 บิต ใส่ dither ให้".into()
        } else {
            "ต้นทาง 16 บิต แต่ตั้งให้แต่งเสียง ส่ง 24 บิตเก็บส่วนที่แต่งไว้ ไม่ปัดทิ้ง".into()
        });
    }
    None
}

/// ลดบิตจากเกิน 24 เป็น 24 ไหม · ตัวเทียบเสียงกับต้นฉบับใช้บอกเหตุที่ไม่ได้เทียบ
pub fn cuts_to_24(spec: &EncodeSpec, src_bits: Option<u32>) -> bool {
    plan(spec, src_bits).cut24
}

#[cfg(test)]
#[path = "depth_tests.rs"]
mod tests;
