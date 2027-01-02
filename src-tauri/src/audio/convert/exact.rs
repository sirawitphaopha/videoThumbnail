//! ตรวจว่าเสียงหลังแปลงตรงกับต้นฉบับทุกตัวอย่าง ด้วย MD5 ของเสียงล้วนที่ถอดแล้ว
//! แยกจาก audio/convert/run.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R7 (BUGS ข้อ 977.7) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;
use crate::app::outfile::{Run, run_live};

/// MD5 ของเสียงล้วนที่ถอดแล้ว · ถอดเป็นเสียงดิบความลึกบิตเดียวกันทั้งสองไฟล์ (16 หรือ 32 บิต) ไม่นับแท็กกับปก
/// as_pcm รูปแบบที่ถอดลงมาเทียบ ต้องเก็บตัวอย่างของต้นฉบับได้ครบ ไม่งั้นสองไฟล์ที่ต่างกันเท่ากันได้
pub(super) fn pcm_md5(
    tools: &Path,
    file: &Path,
    (map, as_pcm): (&str, &str),
    stop: &dyn Fn() -> bool,
) -> Result<String, String> {
    let mut a: Vec<std::ffi::OsString> = ["-v", "error", "-nostdin", "-i"]
        .iter()
        .map(std::ffi::OsString::from)
        .collect();
    a.push(file.as_os_str().to_owned());
    a.extend(
        [
            "-map", map, "-vn", "-sn", "-dn", "-c:a", as_pcm, "-f", "md5", "-",
        ]
        .iter()
        .map(std::ffi::OsString::from),
    );
    let mut md5 = None;
    let mut hear = |l: &str| {
        if let Some(sum) = l.trim().strip_prefix("MD5=") {
            md5 = Some(sum.to_lowercase());
        }
    };
    match run_live(tools, "ffmpeg", &a, stop, &mut hear)? {
        Run::Cancelled => Err("หยุดแล้ว".into()),
        Run::Done(st, _) if tool_succeeded("ffmpeg", &st) => {
            md5.ok_or_else(|| "อ่าน MD5 ไม่ได้".into())
        }
        Run::Done(st, said) => {
            let lines = crate::app::tools::tool_lines(&said);
            Err(crate::app::tools::explain_fail("ffmpeg", &lines, Some(&st)).line())
        }
    }
}

/// เทียบเสียงไฟล์ใหม่กับต้นฉบับทุกตัวอย่าง (BUGS ข้อ 121 · เพื่อนแคลร์เสนอ พี่กันสั่ง "เอาเข้าคิวเลยละกัน")
/// ตัวเลือก Verify ของ flac ตรวจแค่ว่า flac ถอดไฟล์ของตัวเองได้ตรงกับที่ ffmpeg ส่งให้ ไม่ได้เทียบกับไฟล์ต้นฉบับ อันนี้เทียบปลายทางกับต้นทางจริง
/// คืน Some(true) ตรงทุกบิต · Some(false) ไม่ตรง · None เทียบไม่ได้ พร้อมเหตุผล (ต้นฉบับเสียคุณภาพ หรือตั้งให้เสียงเปลี่ยนโดยตั้งใจ)
pub fn bit_exact(
    tools: &Path,
    (src, f): (&Path, &AudioFile),
    out: &Path,
    spec: &EncodeSpec,
    stop: &dyn Fn() -> bool,
) -> (Option<bool>, String) {
    if !is_lossless(&f.codec) {
        return (None, "ต้นฉบับเป็นแบบเสียคุณภาพ จึงไม่มีเสียงต้นฉบับก่อนบีบให้เทียบ".into());
    }
    // ค่าที่ใช้แปลงจริง ไม่ใช่ค่าที่ตั้ง ชนิดไฟล์บางแบบลดช่องเอง (BUGS ข้อ 1526)
    let spec = &encode::settled(spec, Some(f.channels));
    let mut why: Vec<&str> = vec![];
    if spec.channels.is_some() {
        why.push("เปลี่ยนจำนวนช่อง");
    }
    if spec.bits.is_some_and(|b| Some(b) != f.bits) {
        why.push("เปลี่ยนบิต");
    }
    if spec.rate.is_some_and(|r| r != f.rate) {
        why.push("เปลี่ยนอัตราสุ่ม");
    }
    if spec.gain.abs() > 1e-9 {
        why.push("ปรับความดัง");
    }
    if spec.loudnorm {
        why.push("ปรับความดังมาตรฐาน");
    }
    if spec.speed.is_some() {
        why.push("เปลี่ยนความเร็ว");
    }
    if !spec.polish.is_off() {
        why.push("แต่งเสียง");
    }
    if !why.is_empty() {
        return (
            None,
            format!(
                "ไม่ได้เทียบ เพราะตั้งให้{} เสียงจึงต่างจากต้นฉบับโดยตั้งใจ",
                why.join(" ")
            ),
        );
    }
    // ต้นทาง 32 บิตที่ตัวแปลงเก็บได้แค่ 24 บิต ไม่ใช่ที่ผู้ใช้ตั้ง บอกเหตุตรง ๆ ไม่ขึ้นว่าไม่ตรงเฉย ๆ (AUDIT 2026-12-12 ข้อ 52)
    if crate::audio::encode::depth::cuts_to_24(spec, f.bits) {
        return (
            None,
            format!(
                "ไม่ได้เทียบ เพราะต้นทาง {} บิต{} ตัวแปลงนี้เก็บได้ 24 บิต ลดบิตแล้ว",
                f.bits.unwrap_or(32),
                if f.float { " float" } else { "" }
            ),
        );
    }
    let as_pcm = match f.bits.unwrap_or(24) {
        _ if f.float => "pcm_f64le",
        ..=16 => "pcm_s16le",
        _ => "pcm_s32le",
    };
    match (
        pcm_md5(tools, src, (&format!("0:{}", f.stream), as_pcm), stop),
        pcm_md5(tools, out, ("0:a:0", as_pcm), stop),
    ) {
        (Ok(a), Ok(b)) if a == b => (Some(true), format!("MD5 ของเสียง {a}")),
        (Ok(a), Ok(b)) => (Some(false), format!("MD5 ของเสียงต้นฉบับ {a} ไฟล์ใหม่ {b}")),
        (Err(e), _) | (_, Err(e)) => (None, format!("เทียบเสียงไม่ได้ {e}")),
    }
}
