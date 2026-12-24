//! หนังสามมิติ H.264 ใน MKV ที่มีป้ายทั้งในหัวแทร็กและในเนื้อภาพ ffmpeg 9.1 ถอดไม่ได้เลย ขึ้น File exists แม้ดึงภาพเดียว (BUGS ข้อ 1170)
//! ป้ายสองชิ้นชนกันตอนส่งเฟรมเข้าตัวกรอง · ข้ามข้อมูลเสริมในเนื้อ (SEI) ตอนอ่าน เหลือป้ายที่หัวแทร็กที่เดียว ไฟล์ไม่ถูกแตะ
//! 🔴 ใส่เฉพาะคำสั่งที่ถอดภาพ ตัวข้ามที่ติดกับแทร็กที่ไม่มีใครใช้ทำให้ ffmpeg 9.1 ดับ เจอตอนตรวจเสียงอย่างเดียว (24 ธ.ค. 2569)
//! ทำที่ทางเข้ากลาง tools::tool_command ทุกหน้าที่เรียก ffmpeg จึงอ่านหนังแบบนี้ได้ · ffmpeg รุ่นใหม่แก้แล้วเอาออกได้ เทสข้างล่างบอกเอง
use std::ffi::{OsStr, OsString};
use std::io::Read;
use std::path::Path;

use crate::media::ebml;

const SEGMENT: u32 = 0x1853_8067;
const TRACKS: u32 = 0x1654_AE6B;
const TRACK: u32 = 0xAE;
const CODEC: u32 = 0x86;
const VIDEO: u32 = 0xE0;
const STEREO: u32 = 0x53B8;
const CLUSTER: u32 = 0x1F43_B675;
/// หัวแทร็กอยู่ต้นไฟล์เสมอในไฟล์ที่โปรแกรมทั่วไปเขียน ไกลกว่านี้ไม่ตามไปหา คำสั่งทุกตัวต้องผ่านตรงนี้
const HEAD: u64 = 256 * 1024;

/// คำสั่งเดิม เติมเฉพาะหน้าไฟล์ที่ต้องข้ามป้าย
pub fn tamed(args: Vec<OsString>) -> Vec<OsString> {
    // คัดลอกภาพไม่ได้ถอด ไม่ชนกัน และต้องได้เนื้อเดิมทุกไบต์
    let copies = args.windows(2).any(|w| {
        let key = w[0].to_string_lossy();
        w[1] == "copy"
            && (key == "-c" || key == "-codec" || key.starts_with("-c:v") || key == "-vcodec")
    });
    if copies {
        return args;
    }
    let words: Vec<String> = args.iter().map(|a| a.to_string_lossy().into()).collect();
    let mut out = Vec::with_capacity(args.len() + 2);
    let mut input = 0;
    for (at, arg) in args.iter().enumerate() {
        let file = args.get(at + 1).filter(|_| arg == "-i");
        let twice = file.and_then(|f| clashes(f));
        if twice.is_some_and(|track| shows(&words, input, track)) {
            // V ตัวใหญ่คือไม่นับรูปปก รูปปกผ่านตัวข้ามนี้แล้ว ffmpeg ดับ
            out.extend(["-bsf:V".into(), "filter_units=remove_types=6".into()]);
        }
        input += usize::from(file.is_some());
        out.push(arg.clone());
    }
    out
}

/// คำสั่งนี้เอาภาพของไฟล์ที่ input ไปใช้ไหม track คือลำดับของแทร็กภาพในไฟล์
fn shows(words: &[String], input: usize, track: usize) -> bool {
    let after = |keys: &[&str]| -> Vec<&str> {
        let pairs = words.windows(2);
        let hits = pairs.filter(|w| keys.contains(&w[0].as_str()));
        hits.map(|w| w[1].as_str()).collect()
    };
    let silent = words.iter().any(|w| w == "-vn");
    let picks = |pick: &str| {
        let pick = pick.trim_end_matches('?');
        let (from, rest) = pick.split_once(':').unwrap_or((pick, ""));
        if from.parse() != Ok(input) {
            return false;
        }
        match rest.split(':').next().unwrap_or("") {
            "" => !silent,
            "a" | "s" | "d" | "t" => false,
            number => number.parse().map_or(true, |n: usize| n == track),
        }
    };
    let graphs = after(&["-filter_complex", "-lavfi"]);
    // ในกราฟ แต่ละวงเล็บคือแทร็กที่เอาเข้า เช่น [0:v] ชื่อที่ตั้งเองไม่ใช่ตัวเลขจึงไม่ตรง
    let mut inside = graphs.iter().flat_map(|g| g.split('[').skip(1));
    if inside.any(|part| part.split(']').next().is_some_and(picks)) {
        return true;
    }
    let maps = after(&["-map"]);
    if maps.is_empty() && graphs.is_empty() {
        return !silent;
    }
    maps.into_iter().any(picks)
}

/// ลำดับของแทร็กภาพที่มีป้ายสองที่
fn clashes(file: &OsStr) -> Option<usize> {
    let path = Path::new(file);
    if !path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("mkv"))
    {
        return None;
    }
    let mut head = vec![];
    let read = std::fs::File::open(path).and_then(|f| f.take(HEAD).read_to_end(&mut head));
    read.ok().and_then(|_| labelled(&head))
}

/// ลำดับของแทร็ก H.264 ที่หัวแทร็กบอกว่าสามมิติ นับแบบเดียวกับ ffmpeg
fn labelled(head: &[u8]) -> Option<usize> {
    let whole = parts(head).find(|(id, _)| *id == SEGMENT);
    let tracks = whole.and_then(|(_, body)| {
        parts(body)
            .take_while(|(id, _)| *id != CLUSTER)
            .find(|(id, _)| *id == TRACKS)
    });
    let (_, tracks) = tracks?;
    parts(tracks)
        .filter(|(id, _)| *id == TRACK)
        .position(|(_, track)| {
            let part = |want: u32, body| parts(body).find(|(id, _)| *id == want).map(|(_, b)| b);
            let stereo = part(VIDEO, track).and_then(|video| part(STEREO, video));
            part(CODEC, track).is_some_and(|name| name.starts_with(b"V_MPEG4/ISO/AVC"))
                && stereo.is_some_and(|mode| ebml::uint(mode) > 0)
        })
}

/// ชั้นย่อยทีละชั้น · อ่านมาไม่ครบหรือไม่บอกขนาดได้เท่าที่มี
fn parts(body: &[u8]) -> impl Iterator<Item = (u32, &[u8])> {
    let mut at = 0;
    std::iter::from_fn(move || {
        let (id, id_len) = ebml::id(body, at)?;
        let (size, size_len, open) = ebml::vint(body, at + id_len)?;
        let from = at + id_len + size_len;
        let left = body.len().checked_sub(from)?;
        let size = if open {
            left
        } else {
            usize::try_from(size).unwrap_or(left).min(left)
        };
        at = from + size;
        Some((id, body.get(from..at)?))
    })
}

#[cfg(test)]
#[path = "twice_labelled_tests.rs"]
mod tests;
