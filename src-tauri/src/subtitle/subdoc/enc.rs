//! รหัสอักษรของไฟล์ซับ เดาจากไบต์ อ่านตามที่เลือก และเขียนกลับเป็นรหัสเดิม
//! แยกจาก subtitle/subdoc/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R6 (BUGS ข้อ 977.6) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

// ---------------------------------------------------------------- รหัสอักษร

/// รหัสอักษรของไฟล์ · charset คือ UTF-8 UTF-16LE UTF-16BE TIS-620 Windows-1252 หรือชื่อแบบ WHATWG ที่ chardetng เดาได้ เช่น Shift_JIS GBK Big5 EUC-KR (BUGS ข้อ 309)
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Enc {
    pub charset: String,
    pub bom: bool,
}

/// ไบต์เป็นข้อความ พร้อมรหัสอักษรที่ใช้ · เดาแบบเดียวกับตัวดูซับ (subs::guess_charset) แต่แยก UTF-16 สองแบบและจำ BOM
/// ไบต์ UTF-16 ไม่มี BOM เป็นข้อความ · le = ไบต์ต่ำก่อน
pub(super) fn u16s(r: &[u8], le: bool) -> String {
    let v: Vec<u16> = r
        .as_chunks::<2>()
        .0
        .iter()
        .map(|c| {
            if le {
                u16::from_le_bytes([c[0], c[1]])
            } else {
                u16::from_be_bytes([c[0], c[1]])
            }
        })
        .collect();
    String::from_utf16_lossy(&v)
}

pub fn decode(b: &[u8]) -> (String, Enc) {
    let enc = |c: &str, bom: bool| Enc {
        charset: c.into(),
        bom,
    };
    if let Some(r) = b.strip_prefix(&[0xEF, 0xBB, 0xBF]) {
        return (String::from_utf8_lossy(r).into_owned(), enc("UTF-8", true));
    }
    if let Some(r) = b.strip_prefix(&[0xFF, 0xFE]) {
        return (u16s(r, true), enc("UTF-16LE", true));
    }
    if let Some(r) = b.strip_prefix(&[0xFE, 0xFF]) {
        return (u16s(r, false), enc("UTF-16BE", true));
    }
    match guess_charset(b) {
        "UTF-8" => (String::from_utf8_lossy(b).into_owned(), enc("UTF-8", false)),
        "CP874" => (b.iter().map(|&x| cp874(x)).collect(), enc("TIS-620", false)),
        "CP1252" => (
            b.iter().map(|&x| cp1252(x)).collect(),
            enc("Windows-1252", false),
        ),
        other => (
            crate::subtitle::subs::decode_named(b, other),
            enc(other, false),
        ),
    }
}

/// ข้อความที่ผู้ใช้เลือกรหัสเอง (เปิดด้วยการเข้ารหัสที่เลือก) · ไม่ดู BOM ยกเว้น UTF-8 กับ UTF-16
pub fn decode_as(b: &[u8], charset: &str) -> (String, Enc) {
    match charset {
        "TIS-620" => (
            b.iter().map(|&x| cp874(x)).collect(),
            Enc {
                charset: "TIS-620".into(),
                bom: false,
            },
        ),
        "Windows-1252" => (
            b.iter().map(|&x| cp1252(x)).collect(),
            Enc {
                charset: "Windows-1252".into(),
                bom: false,
            },
        ),
        "UTF-8" => {
            let (r, bom) = match b.strip_prefix(&[0xEF, 0xBB, 0xBF]) {
                Some(r) => (r, true),
                None => (b, false),
            };
            (
                String::from_utf8_lossy(r).into_owned(),
                Enc {
                    charset: "UTF-8".into(),
                    bom,
                },
            )
        }
        // UTF-16 ที่ผู้ใช้เลือกเอง ถอดตามฝั่งที่เลือกแม้ไฟล์ไม่มี BOM · มี BOM ฝั่งเดียวกันตัดออก
        // เดิมตกไป decode ที่ดู BOM อย่างเดียว ไฟล์ไม่มี BOM ค่าที่เลือกถูกเมิน ตัวหนังสือเพี้ยน (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 4)
        "UTF-16LE" | "UTF-16BE" => {
            let le = charset == "UTF-16LE";
            let mark: &[u8] = if le { &[0xFF, 0xFE] } else { &[0xFE, 0xFF] };
            let (r, bom) = match b.strip_prefix(mark) {
                Some(r) => (r, true),
                None => (b, false),
            };
            (
                u16s(r, le),
                Enc {
                    charset: charset.into(),
                    bom,
                },
            )
        }
        // รหัสอื่นที่ encoding_rs รู้จัก เช่น Shift_JIS GBK Big5 EUC-KR (BUGS ข้อ 309)
        c if encoding_rs::Encoding::for_label(c.as_bytes()).is_some() => (
            crate::subtitle::subs::decode_named(b, c),
            Enc {
                charset: c.into(),
                bom: false,
            },
        ),
        _ => decode(b),
    }
}

/// ข้อความเป็นไบต์ด้วยรหัสเก่าของ encoding_rs · ตัวที่รหัสนี้เก็บไม่ได้ส่งตัวนั้นกลับมา ผู้ใช้จะได้รู้ว่าต้องบันทึกเป็น UTF-8
pub(super) fn encode_legacy(e: &'static encoding_rs::Encoding, s: &str) -> Result<Vec<u8>, char> {
    let mut enc = e.new_encoder();
    let mut out = vec![
        0u8;
        enc.max_buffer_length_from_utf8_without_replacement(s.len())
            .unwrap_or(s.len() * 4 + 16)
    ];
    let (res, _read, written) = enc.encode_from_utf8_without_replacement(s, &mut out, true);
    match res {
        encoding_rs::EncoderResult::InputEmpty => {
            out.truncate(written);
            Ok(out)
        }
        encoding_rs::EncoderResult::Unmappable(c) => Err(c),
        encoding_rs::EncoderResult::OutputFull => Err('\u{FFFD}'),
    }
}

/// CP874 กลับเป็นไบต์ · ตัวที่เก็บไม่ได้ส่ง None
pub(super) fn to_cp874(c: char) -> Option<u8> {
    let u = c as u32;
    Some(match u {
        0..=0x7F => u as u8,
        0x0E01..=0x0E3A | 0x0E3F..=0x0E5B => (u - 0x0D60) as u8,
        0x20AC => 0x80,
        0x2026 => 0x85,
        0x2018 => 0x91,
        0x2019 => 0x92,
        0x201C => 0x93,
        0x201D => 0x94,
        0x2022 => 0x95,
        0x2013 => 0x96,
        0x2014 => 0x97,
        0xA0 => 0xA0,
        _ => return None,
    })
}

/// Windows-1252 กลับเป็นไบต์
pub(super) fn to_cp1252(c: char) -> Option<u8> {
    let u = c as u32;
    if u < 0x80 || (0xA0..=0xFF).contains(&u) {
        return Some(u as u8);
    }
    (0x80u8..=0x9F).find(|&b| cp1252(b) == c)
}

/// ข้อความเป็นไบต์ตามรหัสอักษร · ตัวอักษรที่รหัสนี้เก็บไม่ได้ ส่งตัวนั้นกลับมาเป็นข้อผิดพลาด
pub fn encode(s: &str, enc: &Enc) -> Result<Vec<u8>, char> {
    let mut out = Vec::with_capacity(s.len() + 3);
    match enc.charset.as_str() {
        "UTF-16LE" | "UTF-16BE" => {
            let le = enc.charset == "UTF-16LE";
            if enc.bom {
                out.extend_from_slice(if le { &[0xFF, 0xFE] } else { &[0xFE, 0xFF] });
            }
            for u in s.encode_utf16() {
                out.extend_from_slice(&if le { u.to_le_bytes() } else { u.to_be_bytes() });
            }
        }
        "TIS-620" => {
            for c in s.chars() {
                out.push(to_cp874(c).ok_or(c)?);
            }
        }
        "Windows-1252" => {
            for c in s.chars() {
                out.push(to_cp1252(c).ok_or(c)?);
            }
        }
        // รหัสเก่าภาษาอื่นที่เปิดมา บันทึกกลับเป็นรหัสเดิม (BUGS ข้อ 309)
        c if c != "UTF-8" && encoding_rs::Encoding::for_label(c.as_bytes()).is_some() => {
            let e = encoding_rs::Encoding::for_label(c.as_bytes()).unwrap_or(encoding_rs::UTF_8);
            return encode_legacy(e, s);
        }
        _ => {
            if enc.bom {
                out.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
            }
            out.extend_from_slice(s.as_bytes());
        }
    }
    Ok(out)
}
