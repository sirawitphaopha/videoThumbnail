//! ที่อยู่ไฟล์ยาวเกิน 259 ตัวอักษร (MAX_PATH) เติมคำนำหน้าแบบที่อยู่ยาวของ Windows · ที่เดียวทั้งโปรแกรม (BUGS ข้อ 856)
//! std::fs ของ Rust เติมให้เองอยู่แล้ว ใช้ไฟล์นี้กับของที่ไม่เติมเอง คือคำสั่ง Windows ที่เรียกตรง mpv และเครื่องมือชุด MKVToolNix

use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};

/// ยาวเท่านี้ขึ้นไปค่อยเติม เผื่อชื่อไฟล์ชั่วคราวที่ต่อท้ายอีกไม่กี่ตัว
const LIMIT: usize = 248;
const PREFIX: &str = r"\\?\";

/// ที่อยู่เต็มที่ยาวเกิน ได้แบบเติมคำนำหน้า · สั้นอยู่แล้ว เติมแล้ว หรือไม่ใช่ที่อยู่ไฟล์ ได้ None
pub fn prefixed(p: &str) -> Option<String> {
    if p.encode_utf16().count() < LIMIT || p.starts_with(PREFIX) || !Path::new(p).is_absolute() {
        return None;
    }
    let p = p.replace('/', r"\");
    Some(match p.strip_prefix(r"\\") {
        Some(share) => format!(r"{PREFIX}UNC\{share}"),
        None => format!("{PREFIX}{p}"),
    })
}

/// ที่อยู่แบบไม่มีคำนำหน้า ใช้เทียบว่าเป็นไฟล์เดียวกันไหม
fn plain(p: &str) -> String {
    let p = p.replace('/', r"\");
    match p.strip_prefix(PREFIX) {
        Some(rest) => rest
            .strip_prefix(r"UNC\")
            .map_or_else(|| rest.to_string(), |share| format!(r"\\{share}")),
        None => p,
    }
}

/// ความยาวที่อยู่แบบที่ Windows นับ ไม่รวมคำนำหน้า
pub fn units(p: &str) -> usize {
    plain(p).encode_utf16().count()
}

/// สองที่อยู่นี้คือไฟล์เดียวกันไหม ไม่สนว่าข้างไหนมีคำนำหน้า
/// mpv ตัดคำนำหน้าออกเองเมื่อที่อยู่สั้นกว่า 260 ตัว ส่งไปอย่างหนึ่งได้กลับมาอีกอย่าง (BUGS ข้อ 1413)
pub fn same(a: &str, b: &str) -> bool {
    plain(a) == plain(b)
}

/// กุญแจของที่อยู่ไฟล์หรือโฟลเดอร์ ไว้เทียบแบบ Windows · ตัวพิมพ์ / กับ \ ท้าย และคำนำหน้าไม่นับ
/// ที่เดียวทั้งโปรแกรม เดิมเขียนแยกกันหกที่ กติกาไม่เท่ากัน (BUGS ข้อ 1534) · ห้ามเก็บลงไฟล์ ใช้เทียบอย่างเดียว
pub fn place_key(p: &str) -> String {
    plain(p).trim_end_matches('\\').to_lowercase()
}

pub fn same_place(a: &str, b: &str) -> bool {
    place_key(a) == place_key(b)
}

/// ชื่อไฟล์หนึ่งชื่อยาวได้เท่านี้ เกินแล้ว Windows ไม่ให้สร้าง ใส่คำนำหน้าก็ไม่ช่วย
const NAME_MAX: usize = 255;

/// เลขสั้นจากชื่อเต็ม (FNV-1a) สองเรื่องที่ชื่อต่างกันแค่ท้าย เช่น CD1 กับ CD2 ตัดแล้วยังไม่ชนกัน
fn mark(name: &str) -> String {
    let n = name.bytes().fold(0x811c_9dc5_u32, |h, b| {
        (h ^ u32::from(b)).wrapping_mul(0x0100_0193)
    });
    format!("~{n:08x}")
}

/// ไฟล์ใน dir ชื่อ stem ต่อด้วย tail · ยาวเกินที่ตั้งได้ ตัดท้าย stem แล้วใส่เลขกันชนแทน tail อยู่ครบเสมอ (BUGS ข้อ 1413.1)
/// ใช้กับไฟล์ชั่วคราวและไฟล์ที่ต้องชื่อเดียวกับหนัง · ชื่อใหม่ที่ให้คนใช้ต่อใช้ cover::rename::fit_stem
pub fn named(dir: &Path, stem: &str, tail: &str) -> PathBuf {
    let long = |s: &str| s.encode_utf16().count();
    if long(stem) + long(tail) <= NAME_MAX {
        return dir.join(format!("{stem}{tail}"));
    }
    let mark = mark(stem);
    let room = NAME_MAX.saturating_sub(long(tail) + long(&mark));
    let mut used = 0;
    let cut = stem
        .char_indices()
        .find(|(_, c)| {
            used += c.len_utf16();
            used > room
        })
        .map_or(stem, |(at, _)| stem[..at].trim_end_matches([' ', '.']));
    dir.join(format!("{cut}{mark}{tail}"))
}

/// ไฟล์ชื่อเดียวกับ file แต่เปลี่ยนท้ายเป็น tail ซึ่งรวมจุดกับนามสกุล เช่น หนัง.ts กับ .mkv ได้ หนัง.mkv
pub fn with_tail(file: &Path, tail: &str) -> PathBuf {
    let stem = file.file_stem().unwrap_or_default().to_string_lossy();
    named(file.parent().unwrap_or(Path::new("")), &stem, tail)
}

/// ไฟล์ชั่วคราวข้าง file เติม tail ต่อท้ายทั้งชื่อ เช่น หนัง.mkv กับ .partial ได้ หนัง.mkv.partial
pub fn beside(file: &Path, tail: &str) -> PathBuf {
    let name = file.file_name().unwrap_or_default().to_string_lossy();
    named(file.parent().unwrap_or(Path::new("")), &name, tail)
}

/// คำสั่งของตัวแปลงเสียง (flac lame opusenc refalac wavpack) เติมคำนำหน้าให้ที่อยู่ยาว
/// flac กับ refalac อ่านไฟล์ที่มีคำนำหน้าไม่ได้แต่เขียนได้ จึงเติมเฉพาะไฟล์ผลที่อยู่หลัง -o
pub fn audio_args(tool: &str, args: &[OsString]) -> Vec<OsString> {
    let only_out = matches!(tool, "flac" | "refalac64" | "qaac64");
    let out = |i: usize| i > 0 && args[i - 1] == "-o";
    (0..args.len())
        .map(|i| {
            if only_out && !out(i) {
                args[i].clone()
            } else {
                args[i]
                    .to_str()
                    .and_then(prefixed)
                    .map_or_else(|| args[i].clone(), OsString::from)
            }
        })
        .collect()
}

/// คำสั่งหนึ่งตัวของ mkvmerge mkvextract mkvpropedit · รับทั้งที่อยู่ล้วน และแบบเลขแทร็กนำหน้าของ mkvextract เช่น 2:D:\หนัง\ซับ.srt
pub fn mkv_arg(a: &OsStr) -> OsString {
    let fixed = a.to_str().and_then(|s| {
        prefixed(s).or_else(|| {
            let (id, path) = s.split_once(':')?;
            let number = !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit());
            number
                .then(|| prefixed(path))
                .flatten()
                .map(|path| format!("{id}:{path}"))
        })
    });
    fixed.map_or_else(|| a.to_os_string(), OsString::from)
}

#[cfg(test)]
#[path = "long_path_tests.rs"]
mod tests;
