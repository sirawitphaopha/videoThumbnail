//! ชื่อกับรุ่นของตัวเข้ารหัสตามที่ตัวมันบอกเอง จดไว้กับไฟล์ที่แปลง (BUGS ข้อ 1068 · รายงานข้อ 7.14.4)
use std::io::Read;
use std::path::Path;

use super::codecs::Codec;
use super::proc::Log;

/// คำที่อยู่หน้าเลขรุ่นในข้อความของแต่ละตัว
fn marker(codec: &Codec) -> Option<&'static str> {
    Some(match codec.id {
        "x265" => "HEVC encoder version ",
        "svt-av1" => "SVT-AV1 Encoder Lib ",
        "vvenc" => "libvvenc version: ",
        _ => return None,
    })
}

pub fn of(codec: &Codec, log: &Log, file: &Path) -> String {
    let word = |text: &str| text.split_whitespace().next().unwrap_or("").to_string();
    if let Some(m) = marker(codec)
        && let Some(v) = log.lines().find_map(|l| l.split_once(m))
    {
        return format!("{} {}", codec.label, word(v.1));
    }
    if codec.id == "x264"
        && let Some(v) = x264_in(file)
    {
        return format!("x264 {v}");
    }
    if codec.lib.starts_with("libvpx") {
        // libvpx พิมพ์แค่เลขรุ่นต่อจากป้ายของตัวเอง
        let version = log.lines().find_map(|l| {
            let (_, v) = l.split_once("[info] v")?;
            (l.contains("libvpx") && v.starts_with(|c: char| c.is_ascii_digit())).then(|| word(v))
        });
        if let Some(v) = version {
            return format!("{} {v}", codec.label);
        }
    }
    // ตัวที่ไม่บอกรุ่น ใช้ป้ายที่ ffmpeg เขียนลงไฟล์ เช่น Lavc63.24.100 libaom-av1
    log.lines()
        .filter_map(|l| l.split_once("encoder         : "))
        .map(|(_, v)| v.trim())
        .filter(|v| v.contains(codec.lib))
        .last()
        .map_or_else(|| codec.label.to_string(), String::from)
}

/// x264 เขียนชื่อกับค่าที่ใช้ไว้ในเฟรมแรก
fn x264_in(file: &Path) -> Option<String> {
    let mut head = vec![];
    std::fs::File::open(file)
        .ok()?
        .take(1 << 20)
        .read_to_end(&mut head)
        .ok()?;
    let key = b"x264 - core ";
    let at = head.windows(key.len()).position(|w| w == key)? + key.len();
    let text: String = head
        .get(at..)?
        .iter()
        .take(40)
        .map(|b| char::from(*b))
        .take_while(|c| c.is_ascii_graphic() || *c == ' ')
        .collect();
    // core 165 r3222 b35605a - H.264
    let mut words = text.split(' ').take_while(|w| *w != "-");
    let core = words.next()?;
    Some(match words.next() {
        Some(rev) => format!("core {core} {rev}"),
        None => format!("core {core}"),
    })
}
