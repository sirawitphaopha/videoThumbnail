//! ชื่อ codec กับชื่อตัวเข้ารหัสแบบที่คนอ่าน จากผล JSON ของ MediaInfo (แยกจาก fileinfo.rs BUGS ข้อ 730)

use serde_json::Value;

/// ชื่อตัวเข้ารหัส เช่น LAME4.0 เป็น LAME 4.0 · Lavf63.1.102 เป็น Lavf 63.1.102
fn split_lib(lib: &str) -> String {
    let t = lib.trim().trim_end_matches('.'); // บางไฟล์เขียนจุดค้างท้าย เช่น Lavc63.1.
    match t.find(|c: char| c.is_ascii_digit()) {
        Some(i) if i > 0 && !t[..i].ends_with(' ') => format!("{} {}", &t[..i], &t[i..]),
        _ => t.to_string(),
    }
}

/// รายละเอียด codec หนึ่งแทร็กจากข้อมูล JSON ของ MediaInfo · MPEG Audio เป็น MPEG-1 Layer 3 · อื่น ๆ เป็นชื่อรูปแบบกับโปรไฟล์ เช่น AAC LC
/// มีชื่อตัวเข้ารหัสต่อท้ายในวงเล็บ เช่น (LAME 3.99r)
pub fn codec_detail(t: &Value) -> Option<String> {
    let g = |k: &str| t[k].as_str().map(str::trim).filter(|v| !v.is_empty());
    let fmt = g("Format")?;
    let mut s = if fmt == "MPEG Audio" {
        match (g("Format_Version"), g("Format_Profile")) {
            (Some(v), Some(p)) => format!("MPEG-{} {}", v.trim_start_matches("Version ").trim(), p),
            (None, Some(p)) => format!("MPEG {}", p),
            _ => fmt.to_string(),
        }
    } else {
        match g("Format_Profile").or(g("Format_AdditionalFeatures")) {
            Some(p) => format!("{} {}", fmt, p),
            None => fmt.to_string(),
        }
    };
    let lib = match (g("Encoded_Library_Name"), g("Encoded_Library_Version")) {
        (Some(n), Some(v)) => Some(format!("{} {}", n, v)),
        _ => g("Encoded_Library").map(split_lib),
    };
    if let Some(l) = lib {
        s = format!("{} ({})", s, l);
    }
    Some(s)
}

#[cfg(test)]
#[path = "codec_name_tests.rs"]
mod tests;
