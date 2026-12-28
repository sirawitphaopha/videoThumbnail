//! ตารางตัวเข้ารหัสวิดีโอทุกตัวที่โปรแกรมสั่งได้ ที่เดียวของทั้งโปรแกรม (BUGS ข้อ 1068 · รายงานข้อ 11.4)
//! หน้าจอได้ตารางนี้ทาง venc_codecs ตัวสร้างคำสั่ง (args.rs) กับตัวไล่ค่าที่ขัดกัน (problems.rs) อ่านแถวเดียวกัน
//! ตัวแถวอยู่ codec_table.rs · รูปแบบภาพที่จะใช้จริงคิดที่ Format::resolve ที่เดียว
use crate::vencode::choice::RateMode;
use serde::Serialize;

use super::codec_table::CODECS;
use super::containers::{CONTAINERS, Container};
use super::source::VideoTrack;
use super::spec::VideoSpec;

/// ส่งเลขคุณภาพให้ ffmpeg แบบไหน
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Quality {
    /// ไม่มีเลขคุณภาพ ขนาดมากับ profile หรือเป็น lossless
    None,
    Crf,
    /// crf คู่กับ -b:v 0 ไม่งั้น libvpx กับ libaom ใช้บิตเรตตั้งต้นเป็นเพดาน
    CrfFree,
    /// VP8 ไม่มีโหมดคุณภาพล้วน ต้องให้เพดานสูงไว้
    CrfCapped,
    Qp,
    QScale,
    Nvenc,
    Amf,
    Qsv,
}

/// ชื่อรูปแบบภาพที่ตัวเข้ารหัสรับ
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pixels {
    Planar,
    Nvenc,
    /// AMD กับ Intel รับ nv12 และ p010le
    SemiPlanar,
}

/// เลือกไม่เสียคุณภาพแล้วบอก ffmpeg ยังไง
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Lossless {
    /// ไม่ต้องบอก หรือไม่มีโหมดนี้
    Silent,
    /// ตัวเลือกของ ffmpeg เอง
    Option(&'static str),
    /// lossless=1 ในช่องรวมค่าละเอียด
    Joined,
}

/// เรื่องที่มีเฉพาะบางตัว · โค้ดที่เหลือถามจากแถวของตาราง ไม่ต้องรู้จักชื่อตัวเข้ารหัส (AUDIT encode ข้อ 70)
#[derive(Clone, Copy, Debug)]
pub struct Ways {
    pub lossless: Lossless,
    /// ชื่อในช่องรวมที่รับเลขคุณภาพแบบมีเศษ ว่างคือตัวเลือกของ ffmpeg รับเศษได้อยู่แล้วหรือไม่รับเลย
    pub fine: &'static str,
    /// ตัวเลือกที่บอกชื่อไฟล์สถิติของการทำหลายรอบ ว่างคือใช้ของ ffmpeg
    pub stats: &'static str,
    /// ffmpeg พยายามเก็บ Dolby Vision ให้เอง ต้องสั่งไม่ให้ทำ
    pub keeps_dolby: bool,
    /// เฟรมที่เหมือนเฟรมก่อนทุกจุดไม่ออกมาในไฟล์ ภาพนิ่งแล้วจำนวนเฟรมไม่ครบ (BUGS ข้อ 1290)
    pub drops_still: bool,
    /// ช่วงเวลานับ QP ของภาพเกิน 8 บิตสูงขึ้นบิตละ 6
    pub deep_qp: bool,
    /// ลองแบ่งท่อนแล้วต่อกลับ เฟรมครบทุกเลข (segment/tests.rs)
    pub divides: bool,
    /// แบ่งท่อนแล้วหนึ่งช่องใช้กี่เธรดจึงคุ้ม · 0 คือทำทีละท่อน (segment/able.rs)
    pub lane_threads: usize,
}

#[derive(Serialize, Clone, Copy, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CrfRange {
    pub min: f64,
    pub max: f64,
    pub default: f64,
    /// ละเอียดสุดที่มีผลจริง ละเอียดกว่านี้ตัวเข้ารหัสปัดทิ้งโดยไม่บอก (ลองแล้ว BUGS ข้อ 1100)
    pub step: f64,
    /// Theora เลขมากคือชัดกว่า ตัวอื่นเลขน้อยคือชัดกว่า
    pub higher_is_better: bool,
}

impl CrfRange {
    pub(super) const fn by(self, step: f64) -> Self {
        Self { step, ..self }
    }

    /// เลขนี้ใช้กับตัวเข้ารหัสชื่อนี้ไม่ได้เพราะอะไร
    pub fn refuses(&self, label: &str, value: f64) -> Option<String> {
        let (min, max, step) = (self.min, self.max, self.step);
        let how = if !(min..=max).contains(&value) {
            format!("ต้องอยู่ระหว่าง {min} ถึง {max}")
        } else if (value / step - (value / step).round()).abs() < 1e-6 {
            return None;
        } else if step < 1.0 {
            format!("ปรับได้ทีละ {step}")
        } else {
            "ใส่ได้เฉพาะเลขจำนวนเต็ม".into()
        };
        Some(format!("ค่าคุณภาพของ {label} {how}"))
    }
}

#[derive(Serialize, Clone, Copy, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Codec {
    /// รหัสใน spec.video.encoder
    pub id: &'static str,
    pub label: &'static str,
    /// ชนิดภาพที่คนเรียก เช่น H.265
    pub format: &'static str,
    /// ชื่อที่ ffprobe เห็นในไฟล์
    pub codec: &'static str,
    /// ชื่อใน ffmpeg
    pub lib: &'static str,
    /// ยี่ห้อการ์ดจอ ว่างคือซีพียู
    pub hardware: &'static str,
    /// ช่องรวมค่าละเอียด เช่น -x265-params · ไม่มีคือทุกค่าเป็นตัวเลือกของ ffmpeg ตรง ๆ
    pub params_flag: Option<&'static str>,
    pub containers: &'static [&'static str],
    /// นามสกุลของวิดีโอล้วน ว่างคือไม่มี เหตุผลอยู่ raw_why
    pub raw_ext: &'static str,
    pub raw_why: &'static str,
    pub bits: &'static [u8],
    pub chroma: &'static [&'static str],
    /// crf bitrate size lossless fixed
    pub rates: &'static [RateMode],
    pub crf: CrfRange,
    /// โหมดที่ตั้งเพดานบิตเรตได้จริง ตัวที่ยังไม่ได้พิสูจน์ว่าทำตามไม่นับ
    pub caps: &'static [RateMode],
    /// จำนวนรอบสูงสุด
    pub passes: u8,
    /// ชื่อค่าใน params ที่คุมความเร็ว preset cpu-used speed · ว่างคือไม่มี
    pub speed_param: &'static str,
    pub presets: &'static [&'static str],
    pub tunes: &'static [&'static str],
    pub profiles: &'static [&'static str],
    /// ข้อมูลจอกับ MaxCLL ติดไปครบ · ตัวที่ใช้ซีพียูลองแล้วทุกตัว การ์ดจอลองแล้วตัวไหนบ้างอยู่หัวไฟล์ codec_gpu.rs
    pub hdr: bool,
    /// จดป้ายสีไว้ในเนื้อภาพเอง กล่องที่ไม่มีที่จดก็ยังไม่หาย
    #[serde(skip)]
    pub colors: bool,
    /// เก็บเฟรมเรตแปรผันได้
    pub vfr: bool,
    #[serde(skip)]
    pub quality: Quality,
    #[serde(skip)]
    pub pixels: Pixels,
    /// ชื่อตัวเขียนวิดีโอล้วนใน ffmpeg
    #[serde(skip)]
    pub raw_muxer: &'static str,
    #[serde(skip)]
    pub ways: Ways,
}

/// ตารางที่ส่งให้หน้าจอ
#[derive(Serialize, Clone, Copy, Debug)]
pub struct CodecTable {
    pub codecs: &'static [Codec],
    pub containers: &'static [Container],
}

pub fn table() -> CodecTable {
    CodecTable {
        codecs: &CODECS,
        containers: &CONTAINERS,
    }
}

pub fn find(id: &str) -> Option<&'static Codec> {
    CODECS.iter().find(|c| c.id == id)
}

/// แถวแรกที่ทำภาพชนิดนี้ ชื่อแบบ ffprobe · ใช้ตอนคัดลอกภาพเดิม กล่องที่ใส่ได้ขึ้นกับชนิดของต้นฉบับ
pub fn making(codec: &str) -> Option<&'static Codec> {
    CODECS.iter().find(|c| !c.is_copy() && c.codec == codec)
}

impl Codec {
    pub fn is_copy(&self) -> bool {
        self.id == "copy"
    }
    pub fn takes(&self, rate: &RateMode) -> bool {
        self.rates.contains(rate)
    }

    /// ชื่อเลขคุณภาพที่คนใช้ตัวเข้ารหัสนั้นเรียก
    pub fn quality_name(&self) -> &'static str {
        match self.quality {
            Quality::None => "",
            Quality::Crf | Quality::CrfFree | Quality::CrfCapped => "crf",
            Quality::Qp | Quality::Amf => "qp",
            Quality::QScale => "qscale",
            Quality::Nvenc => "cq",
            Quality::Qsv => "global_quality",
        }
    }
}

/// รูปแบบภาพที่จะเข้ารหัสจริง
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Format {
    pub bits: u8,
    pub chroma: String,
    /// ชื่อของ ffmpeg เช่น yuv420p10le
    pub pix: String,
}

impl Format {
    /// บิตกับสีที่ใช้จริง · ช่องว่างคือเท่าต้นฉบับ ตัวเข้ารหัสเก็บเท่าต้นฉบับไม่ได้ใช้ตัวที่ใกล้สุดโดยไม่ลดก่อน
    /// lossless ใช้เท่าต้นฉบับเสมอไม่ว่าจะตั้งอะไร (รายงานข้อ 12.10) เก็บไม่ได้คืนข้อผิดพลาด
    pub fn resolve(codec: &Codec, spec: &VideoSpec, src: &VideoTrack) -> Result<Self, String> {
        if spec.rate.mode == RateMode::Lossless {
            return Self::exact(codec, src);
        }
        let forced = profile_format(codec, spec);
        let bits = match forced {
            Some((b, _)) => b,
            None if spec.bits > 0 => spec.bits,
            None => nearest(codec.bits, src.bits),
        };
        let chroma = match forced {
            Some((_, c)) => c,
            None if !spec.chroma.is_empty() => spec.chroma.as_str(),
            None => nearest_chroma(codec.chroma, &src.chroma),
        };
        if !codec.bits.contains(&bits) {
            return Err(format!(
                "{} เก็บภาพ {bits} บิตไม่ได้ เลือกได้ {}",
                codec.label,
                list(codec.bits)
            ));
        }
        if !codec.chroma.contains(&chroma) {
            return Err(format!(
                "{} เก็บสีแบบ {} ไม่ได้",
                codec.label,
                chroma_label(chroma)
            ));
        }
        // DNxHR แบบ 4:4:4 มีแค่ 10 บิต
        let bits = if codec.id == "dnxhr" && chroma == "444" {
            10
        } else {
            bits
        };
        Ok(Self {
            bits,
            chroma: chroma.into(),
            pix: pix_name(codec.pixels, bits, chroma),
        })
    }

    fn exact(codec: &Codec, src: &VideoTrack) -> Result<Self, String> {
        // FFV1 เก็บได้ทุกแบบที่ ffmpeg ถอดมา รวมภาพขาวดำกับ RGB จึงใช้รูปแบบเดิมตรงตัว
        let any = codec.id == "ffv1";
        if !any && !(codec.bits.contains(&src.bits) && codec.chroma.contains(&src.chroma.as_str()))
        {
            return Err(format!(
                "ต้นฉบับ {} บิต สี {} ซึ่ง {} เก็บเท่าเดิมไม่ได้ ภาพจะไม่ตรงทุกจุด เลือก FFV1 แทน",
                src.bits,
                chroma_label(&src.chroma),
                codec.label
            ));
        }
        Ok(Self {
            bits: src.bits,
            chroma: src.chroma.clone(),
            pix: if any {
                src.pix_fmt.replace("yuvj", "yuv")
            } else {
                pix_name(codec.pixels, src.bits, &src.chroma)
            },
        })
    }
}

impl Codec {
    /// profile ที่ต้องมีเสมอแต่ผู้ใช้ไม่ได้เลือก · DNxHR ไม่บอก profile แล้ว ffmpeg ใช้แบบ DNxHD เดิมที่รับแค่บางขนาด ล้มทุกขนาดที่ลอง (BUGS ข้อ 1235)
    pub fn missing_profile(&self, spec: &VideoSpec, format: &Format) -> Option<&'static str> {
        let missing = self.id == "dnxhr" && !spec.params.contains_key("profile");
        missing.then_some(match (format.chroma.as_str(), format.bits) {
            ("444", _) => "dnxhr_444",
            (_, 8) => "dnxhr_hq",
            _ => "dnxhr_hqx",
        })
    }
}

/// profile ที่ล็อกบิตกับสีไว้ในตัว ตั้งไม่ตรงแล้ว ffmpeg ไม่ยอมเริ่ม
fn profile_format(codec: &Codec, spec: &VideoSpec) -> Option<(u8, &'static str)> {
    match (codec.id, spec.params.get("profile")?.as_str()) {
        ("dnxhr", "dnxhr_444") => Some((10, "444")),
        ("dnxhr", "dnxhr_hqx") => Some((10, "422")),
        ("dnxhr", _) => Some((8, "422")),
        ("prores", "4444" | "4444xq") => Some((10, "444")),
        ("prores", _) => Some((10, "422")),
        _ => None,
    }
}

/// บิตน้อยสุดที่ไม่ต่ำกว่าต้นฉบับ ไม่มีใช้มากสุดที่เก็บได้
fn nearest(have: &[u8], want: u8) -> u8 {
    let up = have.iter().copied().filter(|b| *b >= want).min();
    up.or_else(|| have.iter().copied().max()).unwrap_or(want)
}

fn nearest_chroma(have: &'static [&'static str], want: &str) -> &'static str {
    // ภาพขาวดำใช้ 4:2:0 ได้โดยไม่เสียอะไร · RGB ไม่ลดสีต้องเป็น 4:4:4
    // 4:4:0 เก็บสีเต็มแนวนอน 4:1:1 ของเทป DV เก็บเต็มแนวตั้ง ลง 4:2:0 แล้วแนวนั้นเสียไปครึ่งหนึ่ง (AUDIT encode ข้อ 67)
    let want = match want {
        "444" | "rgb" | "440" => "444",
        "422" | "411" => "422",
        _ => "420",
    };
    let up = have.iter().copied().filter(|c| *c >= want).min();
    up.or_else(|| have.iter().copied().max()).unwrap_or("420")
}

fn list(bits: &[u8]) -> String {
    let all: Vec<String> = bits.iter().map(|b| format!("{b} บิต")).collect();
    all.join(" ")
}

/// จุดสีหนึ่งจุดคลุมกี่จุดภาพ แนวนอนกับแนวตั้ง · RGB กับภาพขาวดำไม่มีช่องสีแยก
pub fn chroma_step(chroma: &str) -> (u32, u32) {
    match chroma {
        "420" => (2, 2),
        "422" => (2, 1),
        "440" => (1, 2),
        "411" => (4, 1),
        "410" => (4, 4),
        _ => (1, 1),
    }
}

/// 420 เป็น 4:2:0
pub fn chroma_label(c: &str) -> String {
    match c {
        "420" | "422" | "444" | "440" | "411" | "410" => {
            let mut digits = c.chars().map(String::from);
            [digits.next(), digits.next(), digits.next()]
                .into_iter()
                .flatten()
                .collect::<Vec<_>>()
                .join(":")
        }
        "rgb" => "RGB".into(),
        "gray" => "ขาวดำ".into(),
        other => other.into(),
    }
}

fn pix_name(pixels: Pixels, bits: u8, chroma: &str) -> String {
    match (pixels, bits, chroma) {
        (Pixels::Planar, 8, _) | (Pixels::Nvenc, 8, "444") => format!("yuv{chroma}p"),
        (Pixels::Planar, ..) => format!("yuv{chroma}p{bits}le"),
        // NVENC รับ 4:4:4 10 บิตเป็นช่อง 16 บิต ไฟล์ที่ได้เป็น 10 บิต (ลองแล้ว)
        (Pixels::Nvenc, _, "444") => "yuv444p16le".into(),
        (_, 8, _) => "nv12".into(),
        _ => "p010le".into(),
    }
}
