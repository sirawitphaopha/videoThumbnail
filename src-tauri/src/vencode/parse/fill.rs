//! เติมค่าที่อ่านได้ลงช่องที่เดียว ใช้ไม่ได้ลง left พร้อมเหตุผล (BUGS ข้อ 1075)
use super::super::codecs::{self, Codec, chroma_label};
use super::super::exe::{self, Engine};
use super::super::fields::{self, Field, Fields, Kind, Usable};
use super::super::spec::EncodeSpec;
use super::super::{grain, params};
use super::colors::{self, Pixels, Tag};
use super::names;
use super::rates::{Asked, Rates, Unit, kbps};
use super::{Left, Parsed, Taken};

pub const FILE_WHY: &str = "เป็นเรื่องของไฟล์เข้าออก โปรแกรมจัดการให้เอง";
pub const FILTER_WHY: &str = "ตัวกรองภาพตั้งในหน้าต่างปรับภาพ";
/// ไฟล์ในเครื่องของคนที่เขียนคำสั่ง · บางค่าเขียนทับไฟล์นั้นด้วย เช่น dump-yuv กับ csv
const PATH_WHY: &str = "เป็นที่อยู่ไฟล์ในเครื่องของคนที่เขียนคำสั่ง เลือกไฟล์ในช่องนี้เอง";

pub struct Fill {
    pub spec: EncodeSpec,
    pub codec: &'static Codec,
    pub fields: Option<&'static Fields>,
    pub rates: Rates,
    pub unit: Unit,
    taken: Vec<Taken>,
    left: Vec<Left>,
    /// แถวล่าสุดของ left ยังต่อได้ ขึ้นคำสั่งใหม่แล้วต่อไม่ได้
    joins: bool,
}

impl Fill {
    pub fn new(spec: EncodeSpec, codec: &'static Codec) -> Self {
        Self {
            spec,
            codec,
            fields: fields::of(codec.id),
            rates: Rates::default(),
            unit: Unit::Kilobits,
            taken: vec![],
            left: vec![],
            joins: false,
        }
    }

    pub fn start_line(&mut self) {
        self.joins = false;
    }

    /// อ่านด้วยตัวเข้ารหัสนี้ · ค่าละเอียดของตัวเดิมใช้กับตัวใหม่ไม่ได้ จึงไม่ตามไป · told คือข้อความบอกชื่อมา
    pub fn turn_to(&mut self, codec: &'static Codec, told: bool) {
        if told {
            self.take("encoder", codec.id);
        }
        let v = &mut self.spec.video;
        if v.encoder == codec.id {
            return;
        }
        v.encoder = codec.id.into();
        v.exe.clear();
        v.params.clear();
        v.extra.clear();
        v.rate.crf = codec.crf.default;
        (v.rate.max_kbps, v.rate.buf_kbps) = (0, 0);
        v.rate.passes = v.rate.passes.min(codec.passes);
        if !codec.takes(&v.rate.by()) {
            v.rate.mode = codec.rates.first().cloned().unwrap_or_default();
        }
        if !codec.bits.contains(&v.bits) {
            v.bits = 0;
        }
        if !codec.chroma.contains(&v.chroma.as_str()) {
            v.chroma.clear();
        }
        self.codec = codec;
        self.fields = fields::of(codec.id);
    }

    /// จดว่าเติมช่องนี้แล้ว บอกซ้ำใช้ค่าหลังสุด
    pub fn take(&mut self, name: &str, value: &str) {
        if let Some(old) = self.taken.iter_mut().find(|t| t.name == name) {
            value.clone_into(&mut old.value);
        } else {
            self.taken.push(Taken {
                name: name.into(),
                value: value.into(),
            });
        }
    }

    pub fn leave(&mut self, text: &str, why: &str) {
        match self.left.last_mut().filter(|l| self.joins && l.why == why) {
            Some(last) => {
                last.text.push(' ');
                last.text.push_str(text);
            }
            None => self.left.push(Left {
                text: text.into(),
                why: why.into(),
            }),
        }
        self.joins = true;
    }

    pub fn done(mut self) -> Parsed {
        self.start_line();
        self.settle_rate();
        let mut left: Vec<Left> = vec![];
        for l in self.left {
            // หลายรอบของคำสั่งเดียวกันบอกเรื่องเดียวกันซ้ำ
            if !left.contains(&l) {
                left.push(l);
            }
        }
        Parsed {
            spec: self.spec,
            taken: self.taken,
            left,
            encoder: self.codec.id.into(),
        }
    }

    /// ชื่อช่องที่คุมค่าหลักนี้ ตัวเข้ารหัสไม่มีช่องของตัวเองใช้ชื่อสำรอง
    pub fn named(&self, bind: &str, other: &'static str) -> &'static str {
        self.fields
            .and_then(|f| f.bound(bind))
            .map_or(other, |f| f.name.as_str())
    }

    /// ค่าของตัวเข้ารหัสหนึ่งตัว · value ไม่มีคือเขียนชื่อเปล่า · shown คือข้อความเดิม
    pub fn set(&mut self, name: &str, value: Option<&str>, shown: &str) {
        if self.codec.is_copy() {
            self.leave(shown, "คัดลอกภาพเดิม ไม่มีค่าของตัวเข้ารหัสให้ตั้ง");
            return;
        }
        let hit = self
            .fields
            .and_then(|f| names::resolve(self.codec, f, name, value));
        match hit {
            Some(hit) => self.put(hit.field, hit.value, shown),
            // ช่องรวมของตัวที่ทำ lossless ได้แต่ไม่มีช่องของตัวเอง
            None if name == "lossless" && value != Some("0") => {
                self.rates.exact = Some(shown.into());
            }
            // ค่าที่ mod เพิ่มเอง ชื่อต้องตรงกับที่อ่านจาก help ของตัวที่เลือกไว้
            None if self.engine().is_some_and(|e| e.exe.adds(name)) => {
                let value = value.unwrap_or("1");
                if value.contains(['/', '\\', ':']) {
                    return self.leave(shown, PATH_WHY);
                }
                self.take(name, value);
                let set = &mut self.spec.video.params;
                set.insert(name.into(), value.into());
            }
            None => {
                let why = format!("{} ไม่มีค่าชื่อนี้", self.codec.label);
                self.leave(shown, &why);
            }
        }
    }

    /// ตัวเข้ารหัสต้นฉบับที่เลือกไว้ รับค่าได้มากกว่าตัวที่แนบ
    fn engine(&self) -> Option<Engine> {
        exe::chosen(self.codec, &self.spec.video).ok().flatten()
    }

    fn put(&mut self, field: &'static Field, value: String, shown: &str) {
        let value = grain::word_of(&value).unwrap_or(value);
        let engine = self.engine().filter(|_| field.needs_exe());
        if field.usable != Usable::Yes && engine.is_none() {
            self.leave(shown, &field.why);
        } else if !field.bind.is_empty() {
            self.bind(field, &value, shown);
        } else if field.kind == Kind::File && !field.is_word(&value) {
            self.leave(shown, PATH_WHY);
        } else if let Some(why) = params::why_not(self.codec, &field.name)
            && engine.is_none()
        {
            self.leave(shown, &why);
        } else if let Some(why) = field.bad(&value) {
            self.leave(shown, &why);
        } else {
            self.take(&field.name, &value);
            self.spec.video.params.insert(field.name.clone(), value);
        }
    }

    /// ช่องที่คุมค่าหลักของงาน
    fn bind(&mut self, field: &Field, value: &str, shown: &str) {
        match field.bind.as_str() {
            "rate.crf" => self.quality(value, shown),
            "rate.kbps" => self.bitrate(value, self.unit, shown),
            "rate.maxKbps" => self.ceiling(value, self.unit, shown),
            "rate.bufKbps" if field.unit == "ms" => match value.parse::<f64>() {
                Ok(ms) if ms.is_finite() && ms >= 0.0 => {
                    self.rates.buf_ms = Some(Asked {
                        value: ms,
                        shown: shown.into(),
                    });
                }
                _ => self.leave(shown, "ใส่ได้เฉพาะตัวเลข"),
            },
            "rate.bufKbps" => self.buffer(value, self.unit, shown),
            // passes คือจำนวนรอบ pass คือกำลังทำรอบที่เท่าไหร่
            "rate.passes" => self.passes(value, field.name.ends_with("passes"), shown),
            "rate.lossless" => {
                if value == field.on {
                    self.rates.exact = Some(shown.into());
                }
            }
            "bits" => match value.parse() {
                Ok(bits) => self.bits(bits, shown),
                Err(_) => self.leave(shown, "ใส่ได้เฉพาะตัวเลข"),
            },
            "chroma" => match colors::chroma(value) {
                Some(chroma) => self.chroma(chroma, shown),
                None => self.leave(shown, &format!("ไม่รู้จักสีแบบ {value}")),
            },
            bind => match Tag::of_bind(bind) {
                Some(tag) => self.color(tag, value, shown),
                None => self.leave(shown, "โปรแกรมตั้งให้เองจากช่องอื่น"),
            },
        }
    }

    pub fn quality(&mut self, value: &str, shown: &str) {
        match value.trim().parse::<f64>().ok().filter(|n| n.is_finite()) {
            Some(value) => {
                self.rates.crf = Some(Asked {
                    value,
                    shown: shown.into(),
                });
            }
            None => self.leave(shown, "ใส่ได้เฉพาะตัวเลข"),
        }
    }

    fn amount(&mut self, value: &str, unit: Unit, shown: &str) -> Option<Asked<u32>> {
        let Some(value) = kbps(value, unit) else {
            self.leave(shown, "อ่านเลขบิตเรตไม่ได้");
            return None;
        };
        Some(Asked {
            value,
            shown: shown.into(),
        })
    }

    pub fn bitrate(&mut self, value: &str, unit: Unit, shown: &str) {
        self.rates.kbps = self.amount(value, unit, shown).or(self.rates.kbps.take());
    }

    pub fn ceiling(&mut self, value: &str, unit: Unit, shown: &str) {
        self.rates.max = self.amount(value, unit, shown).or(self.rates.max.take());
    }

    pub fn buffer(&mut self, value: &str, unit: Unit, shown: &str) {
        self.rates.buf = self.amount(value, unit, shown).or(self.rates.buf.take());
    }

    /// count จริงคือเลขเป็นจำนวนรอบ ไม่จริงคือรอบที่กำลังทำ
    pub fn passes(&mut self, value: &str, count: bool, shown: &str) {
        let n = match (value.trim().parse::<u8>(), count) {
            (Ok(n @ 0..=3), true) => n.max(1),
            (Ok(0), false) => 1,
            // รอบที่ 3 ของ x264 กับ x265 คือรอบกลางของสามรอบ
            (Ok(n @ 1..=3), false) => n.max(2),
            _ => {
                self.leave(shown, "จำนวนรอบใช้ได้ 1 ถึง 3");
                return;
            }
        };
        let most = self.rates.passes.as_ref().map_or(0, |p| p.value);
        if n >= most {
            self.rates.passes = Some(Asked {
                value: n,
                shown: shown.into(),
            });
        }
    }

    pub fn bits(&mut self, bits: u8, shown: &str) {
        if self.codec.bits.contains(&bits) {
            self.spec.video.bits = bits;
            self.take("bits", &bits.to_string());
        } else {
            let why = format!("{} เก็บภาพ {bits} บิตไม่ได้", self.codec.label);
            self.leave(shown, &why);
        }
    }

    pub fn chroma(&mut self, chroma: &str, shown: &str) {
        if self.codec.chroma.contains(&chroma) {
            self.spec.video.chroma = chroma.into();
            self.take("chroma", chroma);
        } else {
            let label = chroma_label(chroma);
            let why = format!("{} เก็บสีแบบ {label} ไม่ได้", self.codec.label);
            self.leave(shown, &why);
        }
    }

    pub fn pixels(&mut self, p: Pixels, shown: &str) {
        self.bits(p.bits, shown);
        self.chroma(p.chroma, shown);
        if p.full {
            self.color(Tag::Range, "pc", shown);
        }
    }

    pub fn color(&mut self, tag: Tag, value: &str, shown: &str) {
        let Some(name) = colors::color(tag, value) else {
            self.leave(shown, &format!("ไม่รู้จักป้ายสี {value}"));
            return;
        };
        if name.is_empty() {
            return;
        }
        let c = &mut self.spec.video.color;
        let slot = match tag {
            Tag::Primaries => &mut c.primaries,
            Tag::Transfer => &mut c.transfer,
            Tag::Matrix => &mut c.matrix,
            Tag::Range => &mut c.range,
        };
        *slot = name.into();
        self.take(self.named(tag.bind(), tag.option()), name);
    }

    /// ค่าที่ชื่อคือตัวเลือกของ ffmpeg ตรง ๆ และรู้แล้วว่าปลอดภัย · ตัวที่มีช่องรวมลงช่องพิมพ์เพิ่ม ตัวที่ไม่มีลง params
    pub fn take_option(&mut self, name: &str, value: &str) {
        if self.engine().is_some() {
            let shown = format!("-{name} {value}");
            return self.leave(&shown, "เป็นตัวเลือกของ ffmpeg ตัวเข้ารหัสต้นฉบับไม่รู้จัก");
        }
        let v = &mut self.spec.video;
        if self.codec.params_flag.is_none() {
            v.params.insert(name.into(), value.into());
            self.take(name, value);
            return;
        }
        let mut words = params::split_extra(&v.extra).unwrap_or_default();
        let option = format!("-{name}");
        if let Some(at) = words.iter().position(|w| *w == option) {
            words.drain(at..words.len().min(at + 2));
        }
        words.extend([option, value.to_string()]);
        for w in words.iter_mut().filter(|w| w.contains(char::is_whitespace)) {
            *w = format!("\"{w}\"");
        }
        v.extra = words.join(" ");
        let extra = v.extra.clone();
        self.take("extra", &extra);
    }
}

/// ตัวเข้ารหัสที่ไม่รู้จัก ค่าที่เหลือทั้งบรรทัดเป็นของมัน
pub fn unknown_encoder(name: &str) -> String {
    format!("โปรแกรมไม่มีตัวเข้ารหัส {name}")
}

/// รหัสของการ์ดจอยี่ห้อหนึ่งที่ทำภาพชนิดนี้
pub fn on_card(card: &str, format: &str) -> Option<&'static Codec> {
    let kind = match format.to_lowercase().as_str() {
        "h264" | "avc" => "h264",
        "h265" | "hevc" => "hevc",
        "av1" => "av1",
        _ => return None,
    };
    codecs::table()
        .codecs
        .iter()
        .find(|c| c.hardware == card && c.codec == kind)
}
