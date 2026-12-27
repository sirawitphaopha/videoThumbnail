//! ช่องของหน้าตั้งค่าละเอียด อ่านจาก src/lib/encode/data/fields ชุดเดียวกับหน้าจอและคู่มือ (BUGS ข้อ 1075)
//! ชนิดเต็มกับความหมายของแต่ละช่องอยู่ src/lib/encode/fields.ts · ที่นี่มีเฉพาะที่ฝั่ง Rust ใช้
//! ตัวเข้ารหัสที่ไม่มีค่าละเอียดให้ปรับ เช่น vp9 ffv1 prores ไม่มีไฟล์
use crate::vencode::choice::RateMode;
use std::collections::BTreeMap;
use std::sync::OnceLock;

use serde::Deserialize;

use super::codecs::Codec;
use super::spec::VideoSpec;

/// ปรับได้ · เห็นแต่กดไม่ได้ · โปรแกรมจัดการให้
#[derive(Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Usable {
    Yes,
    No,
    Program,
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Switch,
    Number,
    Choice,
    Text,
    File,
    Parts,
    Matrix,
    /// เวลาเป็นวินาทีคั่นด้วยจุลภาค
    Times,
}

#[derive(Deserialize, Clone, Debug)]
pub struct Choice {
    pub value: String,
}

/// เลขที่รับ ไม่มีด้านไหนคือไม่รู้ขอบด้านนั้น
#[derive(Deserialize, Clone, Copy, Debug, Default)]
pub struct Span {
    pub min: Option<f64>,
    pub max: Option<f64>,
}

#[derive(Deserialize, Clone, Debug)]
pub struct Part {
    pub name: String,
    #[serde(flatten)]
    pub span: Span,
}

/// ช่องที่คุมช่องอื่น ค่าเป็นหนึ่งใน off แล้วช่องลูกไม่มีผล
#[derive(Deserialize, Clone, Debug)]
pub struct Parent {
    pub name: String,
    pub off: Vec<String>,
}

/// ค่า value ใช้ได้เมื่อช่อง name ไม่เกิน max เกินแล้วตัวเข้ารหัสล้มกลางทาง
#[derive(Deserialize, Clone, Debug)]
pub struct Limit {
    pub value: String,
    pub name: String,
    pub max: f64,
}

#[derive(Deserialize, Clone, Debug)]
pub struct Field {
    pub name: String,
    pub kind: Kind,
    /// ค่าที่ส่งจริงของ switch
    #[serde(default = "one")]
    pub on: String,
    #[serde(default = "zero")]
    pub off: String,
    #[serde(flatten)]
    pub span: Span,
    /// รับเฉพาะจำนวนเต็ม ตัวเข้ารหัสอ่าน 2.5 เป็น 2 เงียบ ๆ
    #[serde(default)]
    pub whole: bool,
    /// คำพิเศษที่รับนอกจากค่าปกติ เช่น -1 อัตโนมัติ
    #[serde(default)]
    pub words: Vec<Choice>,
    #[serde(default)]
    pub choices: Vec<Choice>,
    /// เลือกได้หลายตัว คั่นด้วยจุลภาค
    #[serde(default)]
    pub many: bool,
    #[serde(default)]
    pub parts: Vec<Part>,
    #[serde(default = "colon")]
    pub join: String,
    #[serde(default)]
    pub unit: String,
    /// ตารางกี่ช่อง
    #[serde(default)]
    pub size: usize,
    /// คุมช่องอื่นของ VideoSpec เช่น rate.crf ไม่ลง params
    #[serde(default)]
    pub bind: String,
    pub parent: Option<Parent>,
    pub limit: Option<Limit>,
    #[serde(rename = "use")]
    pub usable: Usable,
    #[serde(default)]
    pub why: String,
    /// encoder คือใช้ได้เมื่อเลือกตัวเข้ารหัสต้นฉบับ (exe/)
    #[serde(default)]
    later: String,
    /// ตัวเข้ารหัสเขียนไฟล์นี้ออก ไม่ใช่อ่าน (side_files.rs)
    #[serde(default)]
    pub writes: bool,
    /// นามสกุลของไฟล์ที่เขียนแล้วกลับมาใช้ซ้ำ มีอยู่แล้วก็ใช้ได้
    #[serde(default, rename = "ownExt")]
    pub own_ext: String,
    /// ชื่ออีกแบบของค่าเดียวกัน
    #[serde(default)]
    pub same: String,
}

fn one() -> String {
    "1".into()
}
fn zero() -> String {
    "0".into()
}
fn colon() -> String {
    ":".into()
}

type Values = BTreeMap<String, String>;

/// ค่าที่ตัวเข้ารหัสใช้เองเมื่อไม่ได้ตั้ง · ชั้นหลังมีเฉพาะที่ต่าง
#[derive(Deserialize, Debug, Default)]
struct Defaults {
    base: Values,
    speed: BTreeMap<String, Values>,
    tune: BTreeMap<String, Values>,
    pair: BTreeMap<String, Values>,
}

#[derive(Deserialize, Debug)]
pub struct Fields {
    pub fields: Vec<Field>,
    defaults: Defaults,
    /// ชื่อที่ฝังในไฟล์ เป็นชื่อค่า เฉพาะที่ไม่ตรงกัน
    pub embedded: Values,
}

struct Sheet {
    id: &'static str,
    text: &'static str,
    read: OnceLock<Option<Fields>>,
}

macro_rules! sheets {
    ($($id:literal),+ $(,)?) => {
        [$(Sheet {
            id: $id,
            text: include_str!(concat!("../../../src/lib/encode/data/fields/", $id, ".json")),
            read: OnceLock::new(),
        }),+]
    };
}

static SHEETS: [Sheet; 15] = sheets![
    "x264",
    "x265",
    "svt-av1",
    "aom",
    "rav1e",
    "vvenc",
    "hevc_nvenc",
    "h264_nvenc",
    "av1_nvenc",
    "hevc_amf",
    "h264_amf",
    "av1_amf",
    "hevc_qsv",
    "h264_qsv",
    "av1_qsv",
];

/// ช่องของตัวเข้ารหัส อ่านครั้งแรกที่ใช้ ทั้งชุดราวเจ็ดแสนตัวอักษร
pub fn of(encoder: &str) -> Option<&'static Fields> {
    let sheet = SHEETS.iter().find(|s| s.id == encoder)?;
    // ไฟล์ฝังมากับโปรแกรมและมีเทสคุมว่าอ่านได้ครบ
    sheet
        .read
        .get_or_init(|| serde_json::from_str(sheet.text).ok())
        .as_ref()
}

impl Fields {
    /// ช่องชื่อนี้ ชื่ออีกแบบได้ช่องหลัก
    pub fn get(&self, name: &str) -> Option<&Field> {
        let field = self.fields.iter().find(|f| f.name == name)?;
        if field.same.is_empty() {
            Some(field)
        } else {
            self.fields.iter().find(|f| f.name == field.same)
        }
    }

    /// ช่องที่เขียนชื่อนี้ตรงตัว ชื่ออีกแบบได้ช่องของชื่อนั้นเอง
    pub fn exact(&self, name: &str) -> Option<&Field> {
        self.fields.iter().find(|f| f.name == name)
    }

    /// ช่องที่คุมค่าหลักตัวนี้ เช่น rate.crf
    pub fn bound(&self, bind: &str) -> Option<&Field> {
        self.fields.iter().find(|f| f.bind == bind)
    }

    /// ค่าที่ตัวเข้ารหัสใช้เองกับความเร็วและ tune นี้ แบบเดียวกับ encoderValues ของหน้าจอ
    pub fn values(&self, speed: &str, tune: &str) -> Values {
        let d = &self.defaults;
        let mut all = d.base.clone();
        // ช่อง tune ของ x265 เขียน zero-latency ค่าตั้งต้นเก็บในชื่อ zerolatency
        let tune = d
            .tune
            .keys()
            .find(|t| same_word(t, tune))
            .map_or(tune, String::as_str);
        let layers = [
            d.speed.get(speed),
            d.tune.get(tune),
            d.pair.get(&format!("{speed}/{tune}")),
        ];
        for layer in layers.into_iter().flatten() {
            all.extend(layer.clone());
        }
        all
    }
}

/// คำเดียวกันที่ใส่ขีดไม่เหมือนกัน เช่น zero-latency กับ zerolatency · เลขไม่นับ เพราะ -1 ไม่ใช่ 1
pub fn same_word(a: &str, b: &str) -> bool {
    let letters = |s: &str| {
        s.chars()
            .filter(|c| !matches!(c, '-' | '_'))
            .flat_map(char::to_lowercase)
            .collect::<String>()
    };
    a == b || (a.contains(|c: char| c.is_ascii_alphabetic()) && letters(a) == letters(b))
}

impl Span {
    /// เลขนี้อยู่นอกที่รับยังไง
    pub fn outside(self, text: &str) -> Option<String> {
        let Some(n) = text.trim().parse::<f64>().ok().filter(|n| n.is_finite()) else {
            return Some("ใส่ได้เฉพาะตัวเลข".into());
        };
        if self.min.is_none_or(|m| n >= m) && self.max.is_none_or(|m| n <= m) {
            return None;
        }
        Some(match (self.min, self.max) {
            (Some(min), Some(max)) => format!("รับตั้งแต่ {min} ถึง {max}"),
            (Some(min), None) => format!("รับตั้งแต่ {min} ขึ้นไป"),
            (None, max) => format!("รับไม่เกิน {}", max.unwrap_or_default()),
        })
    }
}

impl Field {
    /// ค่าที่ตัวที่แนบรับไม่ได้ ต้องใช้ตัวเข้ารหัสต้นฉบับ
    pub fn needs_exe(&self) -> bool {
        self.later == "encoder"
    }

    /// ค่าพิเศษที่ข้ามการตรวจช่วง
    pub fn is_word(&self, value: &str) -> bool {
        self.words.iter().any(|w| w.value == value)
    }

    fn chooses(&self, value: &str) -> bool {
        self.choices.iter().any(|c| c.value == value)
    }

    /// ค่านี้ใช้กับช่องนี้ไม่ได้เพราะอะไร ข้อความเดียวกับ badValue ของหน้าจอ
    pub fn bad(&self, value: &str) -> Option<String> {
        if self.is_word(value) {
            return None;
        }
        if value.trim().is_empty() {
            return Some("ยังไม่ได้ใส่ค่า".into());
        }
        match self.kind {
            Kind::Switch => {
                (value != self.on && value != self.off).then(|| "เลือกได้แค่เปิดกับปิด".into())
            }
            Kind::Choice => {
                let given: Vec<&str> = if self.many {
                    value.split(',').collect()
                } else {
                    vec![value]
                };
                let unknown = given.into_iter().find(|v| !self.chooses(v))?;
                Some(format!("ไม่มีตัวเลือก {unknown}"))
            }
            Kind::Number => self.span.outside(value).or_else(|| {
                let broken = value.trim().parse::<f64>().is_ok_and(|n| n.fract() != 0.0);
                (self.whole && broken).then(|| "ใส่ได้เฉพาะเลขจำนวนเต็ม".into())
            }),
            Kind::Parts => {
                let given: Vec<&str> = value.split(self.join.as_str()).collect();
                if given.len() != self.parts.len() {
                    return Some(format!("ต้องใส่ {} ค่า", self.parts.len()));
                }
                self.parts.iter().zip(given).find_map(|(part, v)| {
                    let why = part.span.outside(v)?;
                    Some(format!("{} {why}", part.name))
                })
            }
            Kind::Matrix => {
                let cells: Vec<&str> = value.split(',').collect();
                if cells.len() != self.size {
                    return Some(format!("ต้องใส่ครบ {} ช่อง", self.size));
                }
                let fits = |c: &&str| {
                    c.trim()
                        .parse::<u16>()
                        .is_ok_and(|n| (1..=255).contains(&n))
                };
                (!cells.iter().all(fits)).then(|| "แต่ละช่องรับตั้งแต่ 1 ถึง 255".into())
            }
            Kind::Times => (!value.split(',').all(|at| seconds(at).is_some()))
                .then(|| "ใส่เวลาเป็นวินาที คั่นด้วยจุลภาค เช่น 0,61.5".into()),
            Kind::Text | Kind::File => None,
        }
    }
}

/// 61.5 หรือ 61.5s เป็นตัวเลข
fn seconds(at: &str) -> Option<&str> {
    let at = at.trim();
    let at = at.strip_suffix('s').unwrap_or(at);
    let digits = |part: &str| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit());
    let (whole, rest) = at.split_once('.').unwrap_or((at, "0"));
    (digits(whole) && digits(rest)).then_some(at)
}

/// จุดที่พิมพ์ไว้ในช่องบังคับเฟรมหลัก ทีละจุด · ตัวต้นฉบับอ่านเลขเปล่าเป็นเลขเฟรม จึงให้คนเรียกใส่หน่วยเอง
/// เขียนไม่ถูกถูกกันก่อนเริ่มแล้ว ส่งตามที่พิมพ์
pub fn typed_times(value: &str) -> impl Iterator<Item = &str> {
    value
        .split(',')
        .map(|at| seconds(at).unwrap_or_else(|| at.trim()))
}

/// ค่าที่มีผลจริงของทุกช่อง ที่ตั้งเองชนะค่าที่ตัวเข้ารหัสใช้เอง
pub struct InUse<'a> {
    set: &'a VideoSpec,
    sheet: &'static Fields,
    usual: Values,
}

impl<'a> InUse<'a> {
    /// ตัวเข้ารหัสที่ไม่มีค่าละเอียดได้ None
    pub fn of(codec: &Codec, set: &'a VideoSpec) -> Option<Self> {
        let sheet = of(codec.id)?;
        let param = |name: &str| set.params.get(name).map(String::as_str);
        let speed = param(codec.speed_param).or_else(|| {
            sheet
                .defaults
                .base
                .get(codec.speed_param)
                .map(String::as_str)
        });
        let usual = sheet.values(speed.unwrap_or_default(), param("tune").unwrap_or_default());
        Some(Self { set, sheet, usual })
    }

    pub fn field(&self, name: &str) -> Option<&'static Field> {
        self.sheet.exact(name)
    }

    /// ไม่ได้ตั้งและไม่รู้ว่าตัวเข้ารหัสใช้เท่าไหร่ ได้ว่าง
    pub fn get(&self, name: &str) -> String {
        let bind = self.sheet.exact(name).map_or("", |f| f.bind.as_str());
        let r = &self.set.rate;
        let amount = |kbps: u32| kbps.to_string();
        match bind {
            "rate.kbps" if matches!(r.mode, RateMode::Bitrate | RateMode::Size) => {
                amount(r.kbps.max(1))
            }
            "rate.kbps" => "0".into(),
            "rate.maxKbps" => amount(r.max_kbps),
            // ไม่ได้ตั้งบัฟเฟอร์ โปรแกรมใช้เท่าเพดาน
            "rate.bufKbps" if r.max_kbps > 0 && r.buf_kbps == 0 => amount(r.max_kbps),
            "rate.bufKbps" => amount(r.buf_kbps),
            _ => {
                let own = self.set.params.get(name);
                own.or_else(|| self.usual.get(name))
                    .cloned()
                    .unwrap_or_default()
            }
        }
    }

    /// ค่าที่ตัวเข้ารหัสใช้เองกับความเร็วและ tune นี้ ไม่รู้ได้ None
    pub fn usual(&self, name: &str) -> Option<&str> {
        self.usual.get(name).map(String::as_str)
    }

    pub fn number(&self, name: &str) -> Option<f64> {
        self.get(name).trim().parse().ok()
    }

    /// ค่าแม่ที่ปิดอยู่จนช่องนี้ไม่มีผล ไล่ถึงแม่ของแม่
    pub fn off_because(&self, field: &Field) -> Option<&'static str> {
        let sheet = self.sheet;
        let mut parent = field.parent.as_ref();
        while let Some(p) = parent {
            let above = sheet.exact(&p.name)?;
            if p.off.contains(&self.get(&p.name)) {
                return Some(&above.name);
            }
            parent = above.parent.as_ref();
        }
        None
    }
}

#[cfg(test)]
#[path = "fields_tests.rs"]
mod tests;
