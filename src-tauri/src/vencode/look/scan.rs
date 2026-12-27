//! ดูว่าเป็นภาพสลับเส้น ฟิล์มที่แปลงเป็นภาพสลับเส้น หรือปนกัน (BUGS ข้อ 1074 · รายงานข้อ 7.4.4)
//! ตัวกรอง idet บอกทีละเฟรมว่าเห็นเส้นหวีไหม และครึ่งภาพไหนซ้ำกับเฟรมก่อน · ฟิล์มแบบ 3:2 มีครึ่งภาพซ้ำที่ตำแหน่งเดิมทุกห้าเฟรม
//! ป้ายในหัวไฟล์ใช้ตัดสินไม่ได้ ไฟล์ที่ติดป้ายสลับเส้นแต่ภาพปกติมีมาก และกลับกันก็มี
use crate::vencode::choice::Scan;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};

use super::super::picture::PictureFilters;
use super::super::scratch::Scratch;
use super::super::source::SourceInfo;
use super::super::{Ctx, args::words};
use super::{FoundScan, Hand, SHORT, Search, Stop};
use crate::app::lock::LockExt;
use crate::vencode::text::fps_text;

const SPOTS: usize = 12;
/// ห้าสิบเฟรมได้ฟิล์มสิบรอบพอดี
const FRAMES: usize = 50;
/// ไฟล์สั้นดูทุกเฟรม หนึ่งนาทีมากสุดก็ไม่กี่พัน
const WHOLE: usize = 100_000;

impl Default for FoundScan {
    fn default() -> Self {
        Self {
            kind: "unknown".into(),
            order: String::new(),
            share: 0.0,
            text: "ดูไม่ออกว่าเป็นภาพสลับเส้นไหม ภาพนิ่งเกือบทั้งเรื่องหรือถอดภาพไม่ได้".into(),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Kind {
    Progressive,
    Interlaced,
    Telecine,
}

/// สิ่งที่เห็นในช่วงหนึ่ง
#[derive(Default, Debug)]
pub(super) struct Spot {
    /// อักษรแรกของคำที่ idet ตอบ t ครึ่งบนก่อน b ครึ่งล่างก่อน p ปกติ u ดูไม่ออก
    pub fields: Vec<u8>,
    /// ครึ่งภาพที่ซ้ำกับเฟรมก่อน n ไม่ซ้ำ
    pub repeats: Vec<u8>,
}

impl Spot {
    pub fn read(&mut self, line: &str) {
        let last = |v: &str| v.bytes().next();
        if let Some(v) = line.strip_prefix("lavfi.idet.multiple.current_frame=") {
            self.fields.extend(last(v));
        } else if let Some(v) = line.strip_prefix("lavfi.idet.repeated.current_frame=") {
            self.repeats.extend(last(v));
        }
    }

    /// แบ่งเป็นช่วงละห้าสิบเฟรม ตัดสินทีละช่วงเหมือนไฟล์ยาว
    fn pieces(&self) -> Vec<Self> {
        self.fields
            .chunks(FRAMES)
            .zip(self.repeats.chunks(FRAMES))
            .map(|(fields, repeats)| Self {
                fields: fields.into(),
                repeats: repeats.into(),
            })
            .collect()
    }

    fn count(&self, kinds: &[u8]) -> usize {
        self.fields.iter().filter(|k| kinds.contains(k)).count()
    }

    /// ครึ่งภาพซ้ำตกที่ไม่เกินสองตำแหน่งในรอบห้าเฟรม และมีบ่อยพอ
    fn film(&self) -> bool {
        let mut phase = [0usize; 5];
        for (i, _) in self.repeats.iter().enumerate().filter(|(_, r)| **r != b'n') {
            phase[i % 5] += 1;
        }
        let all: usize = phase.iter().sum();
        phase.sort_unstable();
        let steady = phase[3] + phase[4];
        all * 8 >= self.repeats.len().max(8) && steady * 20 >= all * 17
    }

    /// None คือดูไม่ออก ภาพนิ่งหรือสั้นเกิน
    pub fn kind(&self) -> Option<Kind> {
        let (combed, plain) = (self.count(b"tb"), self.count(b"p"));
        if self.film() {
            return Some(Kind::Telecine);
        }
        if (combed + plain) * 5 < self.fields.len().max(10) {
            return None;
        }
        Some(if combed >= plain {
            Kind::Interlaced
        } else {
            Kind::Progressive
        })
    }
}

pub(super) fn conclude(spots: &[Spot], fps: f64) -> FoundScan {
    let kinds: Vec<Kind> = spots.iter().filter_map(Spot::kind).collect();
    let of = |k: Kind| kinds.iter().filter(|x| **x == k).count();
    let (woven, film) = (of(Kind::Interlaced), of(Kind::Telecine));
    let all = kinds.len();
    if all == 0 {
        return FoundScan::default();
    }
    // ฟิล์มแบบ 3:2 มีเส้นหวีสองในห้าเฟรม
    let share = (woven as f64 + film as f64 * 0.4) / all as f64;
    // ช่วงเดียวอาจเป็นลายคมที่ดูเหมือนเส้นหวี
    let some = |n: usize| n >= 2 && n * 100 >= all * 15;
    let order = {
        let sum = |k: &[u8]| spots.iter().map(|s| s.count(k)).sum::<usize>();
        if sum(b"t") >= sum(b"b") { "tff" } else { "bff" }
    };
    let first = if order == "tff" {
        "ครึ่งบน"
    } else {
        "ครึ่งล่าง"
    };
    let (kind, text) = if some(film) && some(woven) {
        ("mixed", format!("ปนกันทั้งฟิล์มและวิดีโอสลับเส้น {first}มาก่อน"))
    } else if film * 10 >= all * 6 {
        (
            "telecine",
            format!(
                "ฟิล์มที่ถูกแปลงเป็นภาพสลับเส้น คืนเป็น {} เฟรมต่อวินาทีได้",
                fps_text(fps * 0.8)
            ),
        )
    } else if woven * 10 >= all * 6 {
        ("interlaced", format!("ภาพสลับเส้น {first}มาก่อน"))
    } else if some(film + woven) {
        // ฉากนิ่งของวิดีโอสลับเส้นดูเหมือนภาพปกติ ที่เหลือเป็นภาพปกติจริง
        ("mixed", format!("บางช่วงเป็นภาพสลับเส้น {first}มาก่อน"))
    } else {
        return FoundScan {
            kind: "progressive".into(),
            text: "ภาพปกติ ไม่ใช่ภาพสลับเส้น".into(),
            ..FoundScan::default()
        };
    };
    FoundScan {
        kind: kind.into(),
        order: order.into(),
        share,
        text,
    }
}

pub(super) fn find(s: &Search, span: (f64, f64)) -> Result<FoundScan, Stop> {
    let v = &s.src.video;
    // ภาพสลับเส้นมีถึงแค่ 1080 เส้น ภาพ 4K ไม่ต้องเสียเวลาดู
    if v.width.min(v.height) > 1152 {
        return Ok(conclude(&[plain_spot()], v.fps));
    }
    let spots = if s.src.duration <= SHORT {
        match one_spot(&s.hand(), 0.0, WHOLE) {
            Err(Stop::Why(_)) => vec![],
            made => made?.pieces(),
        }
    } else {
        watch(s, SPOTS, span)?
    };
    s.show(span.1);
    Ok(conclude(&spots, v.fps))
}

fn plain_spot() -> Spot {
    Spot {
        fields: vec![b'p'; FRAMES],
        repeats: vec![b'n'; FRAMES],
    }
}

/// ดูหลายช่วงทั่วเรื่อง ช่วงละห้าสิบเฟรม
fn watch(s: &Search, n: usize, span: (f64, f64)) -> Result<Vec<Spot>, Stop> {
    let long = FRAMES as f64 / s.src.video.fps.max(1.0);
    let n = n.min((s.src.duration / long).ceil().max(1.0) as usize);
    let half = if n == 1 { s.src.duration } else { long } / 2.0;
    let starts: Vec<f64> = s.spots(n).iter().map(|t| (t - half).max(0.0)).collect();
    let all = s.each(n, span, |i, hand| one_spot(hand, starts[i], FRAMES))?;
    Ok(all.into_iter().flatten().collect())
}

fn one_spot(hand: &Hand, at: f64, most: usize) -> Result<Spot, Stop> {
    // ป้ายหมุนทำให้เส้นนอนกลายเป็นเส้นตั้ง ดูภาพก่อนหมุน
    let mut args = words("-hide_banner -nostdin -loglevel level+error -noautorotate");
    args.extend([
        "-ss".into(),
        format!("{at:.3}"),
        "-i".into(),
        hand.src.path.clone(),
    ]);
    args.extend(["-map".into(), format!("0:{}", hand.src.video.stream)]);
    args.extend(["-frames:v".into(), most.to_string()]);
    args.extend(words("-vf idet,metadata=print:file=- -f null -"));
    let mut spot = Spot::default();
    hand.ffmpeg(&args, &mut |l| spot.read(l.trim()))?;
    if spot.fields.is_empty() {
        return Err(Stop::Why("ถอดภาพไม่ได้".into()));
    }
    Ok(spot)
}

/// ลำดับครึ่งภาพที่วัดไว้แล้วระหว่างเปิดโปรแกรม ที่อยู่กับขนาดไฟล์
static MEASURED: LazyLock<Mutex<HashMap<(String, u64), &'static str>>> =
    LazyLock::new(Mutex::default);

/// ไฟล์ที่ไม่ได้จดว่าครึ่งไหนมาก่อน วัดจากภาพก่อนแก้สลับเส้น · ถือผิดครึ่งแล้วภาพที่ได้เดินหน้าถอยหลังสลับกันทุกเฟรม
/// วัดไม่ได้ปล่อยให้ตัวกรองถือว่าครึ่งบนมาก่อนตามเดิม
/// จำผลไว้ ภาพตัวอย่างถามไฟล์เดิมหลายสิบครั้ง
pub fn settle_field(src: &mut SourceInfo, f: &PictureFilters, cx: &Ctx) {
    if f.scan == Scan::Off || src.video.interlaced() {
        return;
    }
    let file = (src.path.clone(), src.size);
    if let Some(known) = MEASURED.lock_or_recover().get(&file) {
        src.video.first_field = known;
        return;
    }
    let Ok(scratch) = Scratch::new(cx.work, "field", cx.work) else {
        return;
    };
    let search = Search {
        cx,
        src,
        scratch: &scratch,
    };
    let Ok(spots) = watch(&search, 4, (0.0, 0.0)) else {
        return;
    };
    src.video.first_field = match conclude(&spots, src.video.fps).order.as_str() {
        "tff" => "tff",
        "bff" => "bff",
        _ => "",
    };
    let mut all = MEASURED.lock_or_recover();
    if all.len() >= 1000 {
        all.clear();
    }
    all.insert(file, src.video.first_field);
}

#[cfg(test)]
#[path = "scan_tests.rs"]
mod tests;
