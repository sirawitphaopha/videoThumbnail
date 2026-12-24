//! ชื่อสีกับรูปแบบภาพที่แต่ละโปรแกรมเรียกไม่เหมือนกัน แปลงเป็นชื่อของ ffmpeg (BUGS ข้อ 1075)
//! เลขตามตาราง H.273 ที่ x265 SVT-AV1 aom และ VVenC รับแทนชื่อ

/// ป้ายสีช่องไหน
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tag {
    Primaries,
    Transfer,
    Matrix,
    Range,
}

impl Tag {
    pub fn of_bind(bind: &str) -> Option<Self> {
        Some(match bind {
            "color.primaries" => Self::Primaries,
            "color.transfer" => Self::Transfer,
            "color.matrix" => Self::Matrix,
            "color.range" => Self::Range,
            _ => return None,
        })
    }
    pub fn bind(self) -> &'static str {
        match self {
            Self::Primaries => "color.primaries",
            Self::Transfer => "color.transfer",
            Self::Matrix => "color.matrix",
            Self::Range => "color.range",
        }
    }
    /// ชื่อตัวเลือกของ ffmpeg ใช้เมื่อตัวเข้ารหัสไม่มีช่องของตัวเอง
    pub fn option(self) -> &'static str {
        match self {
            Self::Primaries => "color_primaries",
            Self::Transfer => "color_trc",
            Self::Matrix => "colorspace",
            Self::Range => "color_range",
        }
    }
}

/// เลขใน H.273 กับชื่อของ ffmpeg
type Codes = &'static [(u8, &'static str)];

const PRIMARIES: Codes = &[
    (1, "bt709"),
    (4, "bt470m"),
    (5, "bt470bg"),
    (6, "smpte170m"),
    (7, "smpte240m"),
    (8, "film"),
    (9, "bt2020"),
    (10, "smpte428"),
    (11, "smpte431"),
    (12, "smpte432"),
];
const TRANSFER: Codes = &[
    (1, "bt709"),
    (4, "bt470m"),
    (5, "bt470bg"),
    (6, "smpte170m"),
    (7, "smpte240m"),
    (8, "linear"),
    (9, "log100"),
    (10, "log316"),
    (11, "iec61966-2-4"),
    (12, "bt1361e"),
    (13, "iec61966-2-1"),
    (14, "bt2020-10"),
    (15, "bt2020-12"),
    (16, "smpte2084"),
    (17, "smpte428"),
    (18, "arib-std-b67"),
];
const MATRIX: Codes = &[
    (1, "bt709"),
    (4, "fcc"),
    (5, "bt470bg"),
    (6, "smpte170m"),
    (7, "smpte240m"),
    (8, "ycgco"),
    (9, "bt2020nc"),
    (10, "bt2020c"),
    (11, "smpte2085"),
    (12, "chroma-derived-nc"),
    (13, "chroma-derived-c"),
    (14, "ictcp"),
];

/// ชื่อที่โปรแกรมอื่นใช้
const NICKNAMES: &[(&str, &str)] = &[
    ("bt601", "smpte170m"),
    ("smpte240", "smpte240m"),
    ("xyz", "smpte428"),
    ("hlg", "arib-std-b67"),
    ("pq", "smpte2084"),
    ("srgb", "iec61966-2-1"),
    ("iec61966", "iec61966-2-4"),
    ("bt1361", "bt1361e"),
    ("log100-sqrt10", "log316"),
    ("gamma22", "bt470m"),
    ("gamma28", "bt470bg"),
    ("bt2020-ncl", "bt2020nc"),
    ("bt2020ncl", "bt2020nc"),
    ("bt2020_ncl", "bt2020nc"),
    ("bt2020-cl", "bt2020c"),
    ("bt2020cl", "bt2020c"),
    ("bt2020_cl", "bt2020c"),
    ("bt2020-10bit", "bt2020-10"),
    ("bt2020-12bit", "bt2020-12"),
    ("chroma-ncl", "chroma-derived-nc"),
    ("chroma-cl", "chroma-derived-c"),
];

/// ชื่อของ ffmpeg · Some("") คือไม่ระบุ · None คือไม่รู้จัก
pub fn color(tag: Tag, value: &str) -> Option<&'static str> {
    let v = value.trim().to_lowercase();
    if matches!(
        v.as_str(),
        "undef" | "unspecified" | "unknown" | "auto" | "reserved"
    ) {
        return Some("");
    }
    let codes = match tag {
        Tag::Range => {
            return Some(match v.as_str() {
                "tv" | "limited" | "studio" | "mpeg" | "0" => "tv",
                "pc" | "full" | "jpeg" | "1" => "pc",
                _ => return None,
            });
        }
        Tag::Primaries => PRIMARIES,
        Tag::Transfer => TRANSFER,
        Tag::Matrix => MATRIX,
    };
    if let Ok(n) = v.parse::<u8>() {
        let named = codes
            .iter()
            .find(|(code, _)| *code == n)
            .map(|(_, name)| *name);
        return named.or((n == 2).then_some(""));
    }
    let v = NICKNAMES
        .iter()
        .find(|(nick, _)| *nick == v)
        .map_or(v.as_str(), |(_, name)| *name);
    codes
        .iter()
        .find(|(_, name)| *name == v)
        .map(|(_, name)| *name)
}

/// เลขใน H.273 ของชื่อแบบ ffmpeg · ช่วงสีไม่มีเลข
pub fn code(tag: Tag, name: &str) -> Option<u8> {
    let codes = match tag {
        Tag::Primaries => PRIMARIES,
        Tag::Transfer => TRANSFER,
        Tag::Matrix => MATRIX,
        Tag::Range => return None,
    };
    codes.iter().find(|(_, n)| *n == name).map(|(c, _)| *c)
}

/// รูปแบบภาพที่คำสั่งบอก
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Pixels {
    pub bits: u8,
    pub chroma: &'static str,
    /// ชื่อขึ้นต้นด้วย yuvj คือช่วงเต็ม
    pub full: bool,
}

/// ชื่อรูปแบบภาพของ ffmpeg เช่น yuv420p10le nv12 p010le
pub fn pixels(name: &str) -> Option<Pixels> {
    let of = |bits, chroma| Pixels {
        bits,
        chroma,
        full: false,
    };
    let n = name.trim().to_lowercase();
    let n = n.trim_end_matches("le").trim_end_matches("be");
    Some(match n {
        "nv12" | "nv21" => of(8, "420"),
        "nv16" => of(8, "422"),
        "nv24" => of(8, "444"),
        "p010" => of(10, "420"),
        "p012" => of(12, "420"),
        "p210" => of(10, "422"),
        "p410" => of(10, "444"),
        // NVENC รับ 4:4:4 10 บิตในช่อง 16 บิต
        "yuv444p16" => of(10, "444"),
        _ => {
            let (full, rest) = match n.strip_prefix("yuvj") {
                Some(rest) => (true, rest),
                None => (false, n.strip_prefix("yuv")?),
            };
            let (chroma, depth) = rest.split_once('p')?;
            let bits = if depth.is_empty() {
                8
            } else {
                depth.parse().ok()?
            };
            Pixels {
                bits,
                chroma: self::chroma(chroma)?,
                full,
            }
        }
    })
}

/// ชนิดสีแบบที่ตัวเข้ารหัสเรียก เช่น i420 yuv420 4:2:0
pub fn chroma(name: &str) -> Option<&'static str> {
    let digits: String = name.chars().filter(char::is_ascii_digit).collect();
    // vvencapp เขียนบิตต่อท้าย เช่น yuv420_10
    ["420", "422", "444"]
        .into_iter()
        .find(|c| digits.starts_with(c) && name.len() <= 10)
}
