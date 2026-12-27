//! วิธีคุมคุณภาพที่ข้อความขอ รวมให้เหลือแบบเดียวหลังอ่านครบ (BUGS ข้อ 1075)
//! คำสั่งบอกทั้งเลขคุณภาพและบิตเรตพร้อมกันได้ ความหมายขึ้นกับตัวเข้ารหัส จึงตัดสินตอนจบ ไม่ใช่ทีละตัว
use super::super::codecs::{Codec, Quality};
use super::super::rate::amf_frames;
use super::super::text::number_text;
use super::fill::Fill;
use crate::vencode::choice::RateMode;

/// หน่วยของเลขบิตเรตที่ไม่ได้บอกหน่วย
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Unit {
    Bits,
    Kilobits,
}

/// ค่าที่ขอ กับข้อความเดิมไว้บอกเมื่อใช้ไม่ได้
#[derive(Clone, Debug)]
pub struct Asked<T> {
    pub value: T,
    pub shown: String,
}

/// ทุกอย่างที่เกี่ยวกับการคุมคุณภาพ
#[derive(Default, Debug)]
pub struct Rates {
    pub crf: Option<Asked<f64>>,
    pub kbps: Option<Asked<u32>>,
    pub max: Option<Asked<u32>>,
    pub buf: Option<Asked<u32>>,
    /// บัฟเฟอร์เป็นมิลลิวินาที ต้องรู้บิตเรตก่อน
    pub buf_ms: Option<Asked<f64>>,
    pub passes: Option<Asked<u8>>,
    pub exact: Option<String>,
    /// lossless ที่บอกทาง tune ของ NVENC · คำสั่งที่ตั้งเลขคุณภาพไว้ด้วยหมายถึงค่า tune เฉย ๆ
    pub by_tune: bool,
    /// ข้อความบอกตรง ๆ ว่าคุมด้วยบิตเรต เลขคุณภาพไม่มีผล
    pub by_bitrate: bool,
    /// เป็นคำสั่งเต็มบรรทัด ไม่พูดถึงจำนวนรอบแปลว่ารอบเดียว
    pub whole: bool,
    /// QP ของเฟรม P กับ B ของ AMF
    pub amf: Vec<(String, String)>,
}

/// บิตเรตเป็น kbit/s รับหน่วยต่อท้าย เช่น 5000k 1.5M 5Mbps
pub fn kbps(text: &str, unit: Unit) -> Option<u32> {
    let t = text.trim().to_lowercase();
    let t = t.trim_end_matches("bps").trim_end_matches("bit/s");
    let (number, scale) = if let Some(n) = t.strip_suffix('k') {
        (n, 1.0)
    } else if let Some(n) = t.strip_suffix('m') {
        (n, 1000.0)
    } else if let Some(n) = t.strip_suffix('g') {
        (n, 1e6)
    } else {
        (t, if unit == Unit::Bits { 0.001 } else { 1.0 })
    };
    let n = number.trim().parse::<f64>().ok()? * scale;
    (n.is_finite() && (0.0..=1e7).contains(&n)).then_some(n.round() as u32)
}

impl Fill {
    /// ลงเลขคุณภาพ บิตเรต เพดาน และจำนวนรอบ
    pub(super) fn settle_rate(&mut self) {
        let mut asked = std::mem::take(&mut self.rates);
        let codec = self.codec;
        if asked.by_bitrate
            && let Some(crf) = asked.crf.take()
        {
            self.leave(&crf.shown, "คำสั่งนี้คุมด้วยบิตเรต เลขคุณภาพไม่มีผล");
        }
        self.settle_mode(&mut asked, codec);
        if let Some(passes) = asked.passes.take().filter(|p| p.value > 1) {
            self.leave(&passes.shown, "ทำหลายรอบเฉพาะตอนคุมด้วยบิตเรตหรือตั้งขนาดไฟล์");
        }
        self.settle_ceiling(asked, codec);
    }

    fn settle_mode(&mut self, asked: &mut Rates, codec: &Codec) {
        if let Some(shown) = asked.exact.take() {
            let aimed = asked.crf.is_some() || asked.kbps.as_ref().is_some_and(|k| k.value > 0);
            if asked.by_tune && (aimed || !codec.takes(&RateMode::Lossless)) {
                self.set("tune", Some("lossless"), &shown);
            } else if codec.takes(&RateMode::Lossless) {
                self.spec.video.rate.mode = RateMode::Lossless;
                self.take(self.named("rate.lossless", "lossless"), "1");
                let unused = [
                    asked.crf.take().map(|c| c.shown),
                    asked.kbps.take().filter(|k| k.value > 0).map(|k| k.shown),
                ];
                for text in unused.into_iter().flatten() {
                    self.leave(&text, "เป็นแบบไม่เสียคุณภาพ เลขคุณภาพกับบิตเรตไม่มีผล");
                }
                return;
            } else {
                self.leave(
                    &shown,
                    &format!("{} ไม่มีโหมด lossless ที่ภาพตรงทุกจุดจริง", codec.label),
                );
            }
        }
        if let Some(crf) = asked.crf.take() {
            self.settle_crf(asked, codec, &crf);
        } else if let Some(k) = asked.kbps.take().filter(|k| k.value > 0) {
            if !codec.takes(&RateMode::Bitrate) {
                self.leave(&k.shown, &format!("{} คุมคุณภาพแบบนี้ไม่ได้", codec.label));
                return;
            }
            let rate = &mut self.spec.video.rate;
            rate.mode = RateMode::Bitrate;
            rate.kbps = k.value;
            self.take("bitrate", &k.value.to_string());
            if let Some(ms) = asked.buf_ms.take() {
                asked.buf = Some(Asked {
                    value: (f64::from(k.value) * ms.value / 1000.0).round() as u32,
                    shown: ms.shown,
                });
            }
            let given = asked.passes.take().map(|p| p.value);
            if let Some(n) = given.or(asked.whole.then_some(1)) {
                let n = n.clamp(1, codec.passes);
                self.spec.video.rate.passes = n;
                self.take("passes", &n.to_string());
            }
        }
    }

    fn settle_crf(&mut self, asked: &mut Rates, codec: &Codec, crf: &Asked<f64>) {
        if !codec.takes(&RateMode::Crf) {
            self.leave(&crf.shown, &format!("{} คุมคุณภาพแบบนี้ไม่ได้", codec.label));
            return;
        }
        if let Some(why) = codec.crf.refuses(codec.label, crf.value) {
            self.leave(&crf.shown, &why);
            return;
        }
        let rate = &mut self.spec.video.rate;
        rate.mode = RateMode::Crf;
        rate.crf = crf.value;
        self.take("crf", &number_text(crf.value));
        self.leave_amf(asked, codec);
        let Some(k) = asked.kbps.take().filter(|k| k.value > 0) else {
            return;
        };
        // libvpx กับ libaom บิตเรตที่ใส่คู่กับ crf คือเพดาน · 100M ของ VP8 คือที่โปรแกรมใส่แทนไม่จำกัด
        match codec.quality {
            Quality::CrfCapped if k.value == 100_000 => {}
            Quality::CrfFree | Quality::CrfCapped => asked.max = asked.max.take().or(Some(k)),
            _ => self.leave(&k.shown, "ตั้งเลขคุณภาพไว้แล้ว บิตเรตไม่มีผล"),
        }
    }

    /// QP ของเฟรม P กับ B ที่เท่ากับที่โปรแกรมใส่ให้เองไม่ต้องบอก
    fn leave_amf(&mut self, asked: &mut Rates, codec: &Codec) {
        let mut auto = std::collections::BTreeMap::new();
        amf_frames(codec, &self.spec.video.rate, &mut auto);
        for (name, value) in std::mem::take(&mut asked.amf) {
            if auto.get(&name) != Some(&value) {
                self.leave(&format!("-{name} {value}"), "โปรแกรมตั้งให้จากเลขคุณภาพ");
            }
        }
    }

    fn settle_ceiling(&mut self, asked: Rates, codec: &Codec) {
        if let Some(ms) = asked.buf_ms {
            self.leave(&ms.shown, "บัฟเฟอร์บอกเป็นมิลลิวินาที ต้องมีบิตเรตด้วยถึงคิดขนาดได้");
        }
        let fits = codec.caps.contains(&self.spec.video.rate.by());
        let why = format!("{} ตั้งเพดานบิตเรตกับวิธีคุมคุณภาพนี้ไม่ได้", codec.label);
        for (ask, bind, option) in [
            (asked.max, "rate.maxKbps", "maxrate"),
            (asked.buf, "rate.bufKbps", "bufsize"),
        ] {
            let Some(ask) = ask.filter(|a| a.value > 0) else {
                continue;
            };
            if !fits {
                self.leave(&ask.shown, &why);
                continue;
            }
            let rate = &mut self.spec.video.rate;
            if bind == "rate.maxKbps" {
                rate.max_kbps = ask.value;
            } else {
                rate.buf_kbps = ask.value;
            }
            self.take(self.named(bind, option), &ask.value.to_string());
        }
    }
}
