//! ที่อยู่ไฟล์ยาวเกิน 259 ตัวอักษร (MAX_PATH) เติมคำนำหน้าแบบที่อยู่ยาวของ Windows · ที่เดียวทั้งโปรแกรม (BUGS ข้อ 856)
//! std::fs ของ Rust เติมให้เองอยู่แล้ว ใช้ไฟล์นี้กับของที่ไม่เติมเอง คือคำสั่ง Windows ที่เรียกตรง mpv และเครื่องมือชุด MKVToolNix

use std::ffi::{OsStr, OsString};
use std::path::Path;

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
