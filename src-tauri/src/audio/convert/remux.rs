//! ย้ายเสียงโดยไม่แปลง (remux) ขนาดที่ต้องใช้ และอาร์กิวเมนต์ของ ffmpeg
//! แยกจาก audio/convert/run.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R7 (BUGS ข้อ 977.7) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// แทรกอาร์กิวเมนต์ก่อนตัวแรกที่ตรง `before` · ไม่เจอต่อท้าย
pub(super) fn insert_before(args: &mut Vec<String>, before: &str, add: Vec<String>) {
    let at = args.iter().position(|a| a == before).unwrap_or(args.len());
    args.splice(at..at, add);
}

/// เมื่อไหร่ต้องให้ ffmpeg ใส่ข้อมูลเพลงกับปกหลังแปลง (ชนิดที่ ffmpeg เขียนปกได้)
pub(super) fn remux_kind(codec: &str) -> bool {
    matches!(codec, "flac" | "mp3" | "aac" | "alac")
}

/// ที่ว่างที่ต้องใช้ของงานแปลงหนึ่งไฟล์ · ไม่เสียคุณภาพคิดจากเสียงดิบ (ไฟล์จริงเล็กกว่านี้) · เสียคุณภาพคิดเผื่อ 1 Mbps · บวกเผื่อ 16 MB
/// ชนิดที่ใส่ข้อมูลเพลงด้วย ffmpeg รอบสอง มีไฟล์ทำค้างสองไฟล์พร้อมกันจนเสร็จ คิดสองเท่า (AUDIT 2026-12-12 ข้อ 55 · เดิมคิดไฟล์เดียว ที่ว่างหมดกลางทางได้)
pub fn need_bytes(
    codec: &str,
    secs: f64,
    rate: u32,
    ch: u32,
    bytes_per_sample: f64,
    has_meta: bool,
) -> u64 {
    let lossless = matches!(codec, "flac" | "alac" | "wv" | "ape" | "tak");
    let one = if lossless {
        secs * rate as f64 * ch as f64 * bytes_per_sample
    } else {
        secs * 1_000_000.0 / 8.0
    };
    let copies = if remux_kind(codec) && has_meta {
        2.0
    } else {
        1.0
    };
    (one * copies) as u64 + 16 * 1024 * 1024
}

/// คำสั่ง ffmpeg ใส่ข้อมูลเพลงกับปกจากไฟล์เดิมลงไฟล์ที่แปลงแล้ว · ไม่แปลงเสียงซ้ำ (-c copy)
pub fn remux_args(
    enc: &str,
    src: &str,
    out: &str,
    codec: &str,
    f: &AudioFile,
    with_cover: bool,
) -> Vec<String> {
    let mut a: Vec<String> = [
        "-hide_banner",
        "-nostdin",
        "-v",
        "error",
        "-i",
        enc,
        "-i",
        src,
        "-map",
        "0:a:0",
    ]
    .iter()
    .map(ToString::to_string)
    .collect();
    if with_cover && let Some(c) = &f.cover {
        a.extend(["-map".into(), format!("1:{}", c.stream)]);
    }
    a.extend([
        "-c".into(),
        "copy".into(),
        "-map_metadata".into(),
        if f.tags_in_stream {
            format!("1:s:{}", f.stream)
        } else {
            "1".into()
        },
    ]);
    if with_cover && f.cover.is_some() {
        a.extend([
            "-disposition:v:0".into(),
            "attached_pic".into(),
            "-metadata:s:v:0".into(),
            "comment=Cover (front)".into(),
        ]);
    }
    if codec == "mp3" {
        a.extend(["-id3v2_version".into(), "3".into()]);
    }
    a.extend(["-n".into(), out.into()]);
    a
}
