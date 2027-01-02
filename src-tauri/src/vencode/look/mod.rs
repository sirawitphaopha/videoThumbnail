//! ดูหนังก่อนตั้งค่า หาขอบดำ ภาพสลับเส้น และจอดำหัวท้าย (BUGS ข้อ 1074 · รายงานข้อ 7.4.1 7.4.4 8.2.7 18.2.4)
//! edges.rs ขอบดำ · scan.rs ภาพสลับเส้น · black.rs จอดำ · บอกผลอย่างเดียว ไม่แก้ค่าของงาน
//! อ่านหลายช่วงทั่วเรื่องพร้อมกันสี่ช่วง ไม่ถอดทั้งเรื่อง หนังสองชั่วโมงจึงเสร็จในไม่กี่วินาที · ไฟล์หนังอ่านอย่างเดียว
use crate::app::finish::Trouble;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc;

use serde::{Deserialize, Serialize};

use super::proc::{self, End};
use super::scratch::Scratch;
use super::source::{self, SourceInfo};
use super::spec::EncodeJob;
use super::{Ctx, Step};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::vencode::text::UNTOUCHED;

mod black;
mod edges;
mod scan;

pub use scan::settle_field;

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct EncodeLook {
    /// ไม่มีคือดูขอบไม่ได้ ทั้งเรื่องมืดหรือถอดภาพไม่ได้ · ไม่มีขอบได้สี่ด้านเป็น 0
    pub crop: Option<FoundCrop>,
    pub scan: FoundScan,
    pub black: BlackEnds,
}

/// ขอบดำที่หาได้ จุดภาพของต้นฉบับหลังหมุนตามป้าย
#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct FoundCrop {
    pub top: u32,
    pub bottom: u32,
    pub left: u32,
    pub right: u32,
    /// ทุกช่วงขอบเท่ากัน · เท็จคือบางช่วงขอบกว้างกว่านี้ เช่นหนังที่สลับสัดส่วนกลางเรื่อง
    pub sure: bool,
    /// จำนวนช่วงที่ใช้ตัดสินได้
    pub samples: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct FoundScan {
    /// progressive interlaced telecine mixed unknown
    pub kind: String,
    /// ครึ่งไหนมาก่อน tff bff ว่างคือไม่เกี่ยว
    pub order: String,
    /// สัดส่วนเฟรมที่มีเส้นสลับ 0 ถึง 1
    pub share: f64,
    /// ประโยคให้คนอ่าน
    pub text: String,
}

/// วินาทีจอดำต้นเรื่องกับท้ายเรื่อง
#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct BlackEnds {
    pub start: f64,
    pub end: f64,
}

/// อ่านพร้อมกันกี่ช่วง ฮาร์ดดิสก์กระโดดไปมาหลายที่พร้อมกันแล้วช้าลง
const HANDS: usize = 4;

/// สั้นไม่เกินนี้อ่านรอบเดียวทั้งไฟล์ เร็วกว่ากระโดดหลายจุด และไฟล์สั้นมักมีเฟรมหลักเฟรมเดียว
const SHORT: f64 = 60.0;

/// ของที่ทุกตัวหาใช้
struct Search<'a> {
    cx: &'a Ctx<'a>,
    src: &'a SourceInfo,
    scratch: &'a Scratch,
}

/// กดหยุดกลางทาง หรือเหตุที่ทำต่อไม่ได้
enum Stop {
    Asked,
    Why(String),
}

impl From<String> for Stop {
    fn from(why: String) -> Self {
        Self::Why(why)
    }
}

/// มือหนึ่งที่อ่านหนังช่วงหนึ่ง ใช้ในเธรดของตัวเอง
struct Hand<'a> {
    cx: &'a Ctx<'a>,
    src: &'a SourceInfo,
    cwd: &'a Path,
}

impl Hand<'_> {
    /// เรียก ffmpeg on_line ได้ทุกบรรทัดของช่องผลปกติ
    fn ffmpeg(&self, args: &[String], on_line: &mut dyn FnMut(&str)) -> Result<(), Stop> {
        match proc::run(self.cx, self.cwd, "ffmpeg", args, on_line)? {
            // ดูแค่ขอบดำกับจอดำ เฟรมที่ถอดไม่ได้ไม่มีผล
            End::Clean(_) | End::Flawed(_) => Ok(()),
            End::Cancelled => Err(Stop::Asked),
            End::Failed(why) => Err(Stop::Why(why.line())),
        }
    }
}

impl Search<'_> {
    fn hand(&self) -> Hand<'_> {
        Hand {
            cx: self.cx,
            src: self.src,
            cwd: self.scratch.cwd(),
        }
    }

    /// ทำงานย่อย n ชิ้นพร้อมกันหลายมือ ได้ผลเรียงตามลำดับ · งานย่อยที่ล้มไม่ทำให้ทั้งหมดล้ม ช่วงนั้นแค่ไม่มีผล
    fn each<T: Send>(
        &self,
        n: usize,
        (from, to): (f64, f64),
        one: impl Fn(usize, &Hand) -> Result<T, Stop> + Sync,
    ) -> Result<Vec<Option<T>>, Stop> {
        let next = AtomicUsize::new(0);
        let (tx, rx) = mpsc::channel();
        let quiet = self.cx.quiet();
        let stop = quiet.stop;
        let (src, cwd) = (self.src, self.scratch.cwd());
        let mut all: Vec<Option<T>> = std::iter::repeat_with(|| None).take(n).collect();
        std::thread::scope(|s| {
            for _ in 0..HANDS.min(n) {
                let (tx, next, one) = (tx.clone(), &next, &one);
                s.spawn(move || {
                    let cx = quiet.cx();
                    let hand = Hand { cx: &cx, src, cwd };
                    loop {
                        let i = next.fetch_add(1, Ordering::SeqCst);
                        if i >= n || stop() || tx.send((i, one(i, &hand))).is_err() {
                            return;
                        }
                    }
                });
            }
            drop(tx);
            for (done, (i, made)) in rx.iter().enumerate() {
                if let Some(slot) = all.get_mut(i) {
                    *slot = made.ok();
                }
                let part = (done + 1) as f64 / n as f64;
                self.show(from + (to - from) * part);
            }
        });
        if stop() { Err(Stop::Asked) } else { Ok(all) }
    }

    fn show(&self, pct: f64) {
        (self.cx.emit)(Step {
            phase: "กำลังดูขอบดำกับภาพสลับเส้น".into(),
            pct,
            ..Step::default()
        });
    }

    /// จุดกลางของแต่ละส่วน เมื่อแบ่งเรื่องเป็น n ส่วนเท่ากัน วินาทีนับจากต้นไฟล์
    fn spots(&self, n: usize) -> Vec<f64> {
        let part = self.src.duration / n as f64;
        (0..n).map(|i| part * (i as f64 + 0.5)).collect()
    }
}

/// ค่าความสว่างดิบเทียบเป็น 8 บิต · ภาพเกิน 8 บิตเก็บจุดละสองไบต์
fn brightness(data: &[u8], bits: u8) -> impl Iterator<Item = f64> + '_ {
    let bytes = if bits > 8 { 2 } else { 1 };
    let scale = f64::from(1u32 << (bits.clamp(8, 16) - 8));
    data.chunks_exact(bytes).map(move |px| match px {
        [low, high] => f64::from(u16::from_le_bytes([*low, *high])) / scale,
        [v] => f64::from(*v),
        _ => 0.0,
    })
}

/// ค่าของสีดำ เทียบเป็น 8 บิต
fn black_level(v: &source::VideoTrack) -> f64 {
    if v.range == "pc" || v.chroma == "rgb" {
        0.0
    } else {
        16.0
    }
}

/// ตัวกรองที่ได้แผ่นความสว่าง บิตเท่าต้นฉบับ · ภาพ RGB ไม่มีแผ่นนี้ แปลงแบบเต็มช่วงก่อน ดำจึงเป็น 0
fn luma(v: &source::VideoTrack) -> String {
    let deep = match v.bits {
        ..=8 => String::new(),
        bits => format!("{bits}le"),
    };
    if v.chroma == "rgb" {
        format!("scale=out_range=pc,format=yuv444p{deep},extractplanes=y")
    } else {
        "extractplanes=y".into()
    }
}

pub fn look(job: &EncodeJob, cx: &Ctx) -> Result<EncodeLook, ApplyProblem> {
    let bad = |e: String| fail(Trouble::Other, "ดูไฟล์นี้ไม่สำเร็จ", vec![e]);
    let src = source::read(cx.tools, Path::new(&job.src)).map_err(bad)?;
    look_at(&src, cx)
}

/// ดูไฟล์ที่อ่านข้อมูลไว้แล้ว
pub fn look_at(src: &SourceInfo, cx: &Ctx) -> Result<EncodeLook, ApplyProblem> {
    let bad = |e: String| fail(Trouble::Other, "ดูไฟล์นี้ไม่สำเร็จ", vec![e]);
    let scratch = Scratch::new(cx.work, "look", cx.work).map_err(bad)?;
    let search = Search {
        cx,
        src,
        scratch: &scratch,
    };
    let find = || -> Result<EncodeLook, Stop> {
        let crop = edges::find(&search, (0.0, 45.0))?;
        let scan = scan::find(&search, (45.0, 85.0))?;
        let black = black::find(&search, crop)?;
        search.show(100.0);
        Ok(EncodeLook { crop, scan, black })
    };
    find().map_err(|stop| match stop {
        Stop::Asked => cancelled(UNTOUCHED, None),
        Stop::Why(why) => bad(why),
    })
}

#[cfg(test)]
mod tests;
