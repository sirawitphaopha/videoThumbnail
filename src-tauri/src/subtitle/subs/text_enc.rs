//! รหัสอักษรของซับข้อความ เดา UTF-8 UTF-16 TIS-620 CP874 CP1252 และภาษาเอเชีย แล้วถอดเป็นข้อความ
//! แยกจาก subtitle/subs/text.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R6 (BUGS ข้อ 977.6) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด

// ---------------------------------------------------------------- รหัสอักษร

/// CP874 (Windows ไทย) ช่วง 0x80–0x9F ที่ต่างจาก TIS-620 · ที่เหลือ 0xA1–0xFB = U+0E01–U+0E5B
pub(crate) fn cp874(b: u8) -> char {
    match b {
        0x00..=0x7F => b as char,
        0x80 => '€',
        0x85 => '…',
        0x91 => '\u{2018}',
        0x92 => '\u{2019}',
        0x93 => '\u{201C}',
        0x94 => '\u{201D}',
        0x95 => '•',
        0x96 => '–',
        0x97 => '—',
        0xA0 => '\u{00A0}',
        0xA1..=0xDA | 0xDF..=0xFB => char::from_u32(b as u32 + 0x0D60).unwrap_or('\u{FFFD}'),
        _ => '\u{FFFD}',
    }
}

/// ไบต์ของไฟล์ซับเป็นข้อความ · BOM ก่อน · UTF-8 ที่ถูกต้อง · ไม่ใช่ = ไทยแบบเก่า
/// เดาชุดอักษรของซับที่ไม่มี BOM · UTF-8 (ยอมเศษตัวอักษรที่ขาดท้ายบัฟเฟอร์) · CP874 เฉพาะเมื่อไบต์สูงเกือบทั้งหมดเป็นอักษรไทยจริง
/// และมีพยัญชนะไทยพอ · นอกนั้นถือเป็น Windows-1252 (ซับฝรั่งเศส สเปน เยอรมันแบบเก่า)
/// (ผู้ช่วยตรวจขั้น 10 ข้อ 4 · เดิมไม่ใช่ UTF-8 และมีไบต์ 0xA1–0xFB สักตัว = TIS-620 ซับฝรั่งเศส é กลายเป็นวรรณยุกต์ไทย)
pub fn guess_charset(b: &[u8]) -> &'static str {
    match std::str::from_utf8(b) {
        Ok(_) => return "UTF-8",
        Err(e) if e.error_len().is_none() && e.valid_up_to() > 0 => return "UTF-8",
        // ไฟล์ที่เสียแค่บางตัวอักษรยังเป็น UTF-8 เดิมเสียจุดเดียวทั้งไฟล์กลายเป็นตัวต่างดาว (BUGS ข้อ 1526)
        Err(_) if mostly_utf8(b) => return "UTF-8",
        Err(_) => {}
    }
    let (mut high, mut thai, mut cons) = (0usize, 0usize, 0usize);
    for &c in b {
        if c < 0x80 {
            continue;
        }
        high += 1;
        if (0xA1..=0xDA).contains(&c) || (0xDF..=0xFB).contains(&c) {
            thai += 1;
        }
        if (0xA1..=0xCE).contains(&c) {
            cons += 1;
        }
    }
    // ข้อความสั้นมาก chardetng เดาไม่แม่น (สวัสดี 6 ไบต์ถอดเป็น GBK ได้พอดี) ถามซ้ำเฉพาะไฟล์ที่มีไบต์ภาษาเอเชียตั้งแต่ 32 ตัว
    if high > 0 && thai * 10 >= high * 9 && cons * 10 >= high * 3 {
        if high >= 32 { thai_or_cjk(b) } else { "CP874" }
    } else {
        sniff(b)
    }
}

/// ไบต์สูงอยู่ในลำดับ UTF-8 ที่ถูกต้องตั้งแต่ 95% ขึ้นไป · รหัสภาษาอื่นเรียงตรงแบบ UTF-8 โดยบังเอิญได้น้อยมาก
fn mostly_utf8(b: &[u8]) -> bool {
    let high = b.iter().filter(|c| **c >= 0x80).count();
    let good: usize = b
        .utf8_chunks()
        .map(|c| c.valid().bytes().filter(|x| *x >= 0x80).count())
        .sum();
    good > 0 && good * 20 >= high * 19
}

/// ไบต์ช่วงไทยทับกับช่วงของ GBK Big5 EUC-KR ตัวนับข้างบนจึงเหมาซับจีนเป็นไทย (BUGS ข้อ 309)
/// ถาม chardetng ซ้ำ ได้รหัสจีน ญี่ปุ่น เกาหลี และถอดได้ไม่มีไบต์เสีย จึงเชื่อ chardetng · นอกนั้นคงไทย
pub(super) fn thai_or_cjk(b: &[u8]) -> &'static str {
    let s = sniff(b);
    let cjk = ["GBK", "gb18030", "Big5", "Shift_JIS", "EUC-JP", "EUC-KR"].contains(&s);
    if !cjk {
        return "CP874";
    }
    let e = encoding_rs::Encoding::for_label(s.as_bytes()).unwrap_or(encoding_rs::WINDOWS_874);
    if e.decode_without_bom_handling_and_without_replacement(b)
        .is_some()
    {
        s
    } else {
        "CP874"
    }
}

/// รหัสอักษรอื่นนอกจาก UTF-8 กับไทยชัด ๆ เดาด้วย chardetng ตัวเดียวกับ Firefox (BUGS ข้อ 309 · ROADMAP 64.2)
/// ได้ชื่อแบบ WHATWG เช่น Shift_JIS GBK Big5 EUC-KR windows-1251 · ยุโรปตะวันตกคืน CP1252 ไทยคืน CP874 ชื่อเดิมของโปรแกรม
/// เดิมทุกไฟล์ที่ไม่ใช่ไทยถูกอ่านเป็น Windows-1252 ซับจีน ญี่ปุ่น เกาหลีรหัสเก่ากลายเป็นตัวต่างดาว
pub(crate) fn sniff(b: &[u8]) -> &'static str {
    let mut d = chardetng::EncodingDetector::new();
    d.feed(b, true);
    let e = d.guess(None, true);
    if e == encoding_rs::WINDOWS_874 {
        "CP874"
    } else if e == encoding_rs::WINDOWS_1252 || e == encoding_rs::UTF_8 {
        "CP1252"
    } else {
        e.name()
    }
}

/// ไบต์เป็นข้อความตามชื่อรหัสแบบ WHATWG (ชื่อที่ sniff ให้) · ไม่รู้จักชื่ออ่านเป็น Windows-1252
pub(crate) fn decode_named(b: &[u8], name: &str) -> String {
    let e = encoding_rs::Encoding::for_label(name.as_bytes()).unwrap_or(encoding_rs::WINDOWS_1252);
    e.decode_without_bom_handling(b).0.into_owned()
}

/// Windows-1252 ช่วง 0x80–0x9F (นอกนั้นตรงกับ Latin-1)
pub(crate) fn cp1252(b: u8) -> char {
    const T: [u16; 32] = [
        0x20AC, 0x81, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160,
        0x2039, 0x0152, 0x8D, 0x017D, 0x8F, 0x90, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013,
        0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0x9D, 0x017E, 0x0178,
    ];
    if (0x80..=0x9F).contains(&b) {
        char::from_u32(T[(b - 0x80) as usize] as u32).unwrap_or('�')
    } else {
        b as char
    }
}

pub fn decode_text(b: &[u8]) -> (String, String) {
    if let Some(r) = b.strip_prefix(&[0xEF, 0xBB, 0xBF]) {
        return (String::from_utf8_lossy(r).into_owned(), "UTF-8".into());
    }
    let u16s = |r: &[u8], le: bool| -> String {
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
    };
    if let Some(r) = b.strip_prefix(&[0xFF, 0xFE]) {
        return (u16s(r, true), "UTF-16".into());
    }
    if let Some(r) = b.strip_prefix(&[0xFE, 0xFF]) {
        return (u16s(r, false), "UTF-16".into());
    }
    match guess_charset(b) {
        "UTF-8" => (String::from_utf8_lossy(b).into_owned(), "UTF-8".into()),
        "CP874" => (b.iter().map(|&x| cp874(x)).collect(), "TIS-620".into()),
        "CP1252" => (
            b.iter().map(|&x| cp1252(x)).collect(),
            "Windows-1252".into(),
        ),
        other => (decode_named(b, other), other.into()),
    }
}
