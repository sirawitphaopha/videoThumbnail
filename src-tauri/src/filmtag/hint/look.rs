//! ให้ JoyTag ดูภาพของทั้งเรื่องทุกไม่กี่วินาที (แผนใหญ่ข้อ 1.60 · BUGS ข้อ 1231)
//! 🔴 ไฟล์หนังอ่านอย่างเดียว ภาพส่งทางท่อเข้าโมเดลตรง ๆ ไม่เขียนลงดิสก์ เก็บเฉพาะคะแนนเป็นตัวเลข
use std::ffi::OsString;
use std::path::Path;
use std::process::Command;
use std::time::Duration;

use super::Miss;
use super::brain::Brain;
use super::pipe::Blocks;
use super::tags::{NAMES, Shot, score};
use super::work::Pieces;
use crate::app::tools::tool_command;
use crate::grab::calc::full_filter;
use crate::grab::hdr::{color_of, sdr_pre};
use crate::scene::head::head_of;

/// ภาพที่โมเดลรับ ด้านละ
const SIDE: usize = 448;
/// ค่ากลางกับส่วนเบี่ยงเบนของสีแบบ CLIP ที่โมเดลฝึกมา
const MEAN: [f32; 3] = [0.481_454_66, 0.457_827_5, 0.408_210_73];
const SPREAD: [f32; 3] = [0.268_629_54, 0.261_302_6, 0.275_777_1];
/// ffmpeg ใช้เธรดเท่านี้ ที่เหลือให้โมเดล
const THREADS: u32 = 3;
/// ทำต่อจากกลางเรื่อง เริ่มก่อนเท่านี้แล้วทิ้งภาพที่เกิน วินาที · ไฟล์ .ts กระโดดแล้วเริ่มที่คีย์เฟรมถัดไป ภาพแรกจึงผิดเวลา
const EARLY: u32 = 20;
const PATIENCE: Duration = Duration::from_secs(60);

/// JoyTag กับตำแหน่งของแท็กที่ใช้
pub struct Eyes {
    brain: Brain,
    places: [usize; NAMES.len()],
}

/// แท็กที่ใช้อยู่ช่องที่เท่าไหร่ของผล · รายชื่อบรรทัดละแท็ก ลำดับเดียวกับผล
fn places(list: &str) -> Result<[usize; NAMES.len()], String> {
    let mut places = [0; NAMES.len()];
    for (place, name) in places.iter_mut().zip(NAMES) {
        let mut tags = list.lines().map(str::trim).filter(|tag| !tag.is_empty());
        let found = tags.position(|tag| tag == name);
        *place = found.ok_or_else(|| format!("รายชื่อแท็กของ JoyTag ไม่มี {name} ไฟล์อาจเสีย"))?;
    }
    Ok(places)
}

impl Eyes {
    /// folder มี model.onnx กับ top_tags.txt
    pub fn open(ocr: &Path, folder: &Path) -> Result<Self, String> {
        let list = std::fs::read_to_string(folder.join("top_tags.txt"))
            .map_err(|e| format!("อ่านรายชื่อแท็กของ JoyTag ไม่ได้ {e}"))?;
        Ok(Self {
            places: places(&list)?,
            brain: Brain::open(ocr, &folder.join("model.onnx"))?,
        })
    }

    /// คะแนนของภาพ RGB หนึ่งภาพ
    fn see(&mut self, picture: &[u8]) -> Result<Shot, String> {
        let raw = self.brain.ask([1, 3, SIDE, SIDE], planes(picture))?;
        Ok(self
            .places
            .map(|place| raw.get(place).map_or(0, |raw| score(*raw))))
    }
}

/// แยกเป็นแผ่นละสี ปรับค่าตามที่โมเดลฝึกมา
fn planes(picture: &[u8]) -> Vec<f32> {
    let mut out = Vec::with_capacity(picture.len());
    for (color, (mean, spread)) in MEAN.into_iter().zip(SPREAD).enumerate() {
        let values = picture.iter().skip(color).step_by(3);
        out.extend(values.map(|value| (f32::from(*value) / 255.0 - mean) / spread));
    }
    out
}

/// ภาพทุก every วินาที เริ่มที่ภาพที่ first · ย่อให้พอดีสี่เหลี่ยม ที่เหลือเป็นขาว
fn pictures(tools: &Path, film: &Path, every: u32, first: usize) -> Command {
    let words = |text: &str| text.split(' ').map(OsString::from).collect::<Vec<_>>();
    let mut args = words(&format!("-nostdin -v error -threads {THREADS}"));
    let early = first.min((EARLY / every) as usize);
    if first > early {
        let start = (first - early) as u64 * u64::from(every);
        args.extend(words(&format!("-ss {start}")));
    }
    args.push("-i".into());
    args.push(film.into());
    args.extend(words("-map 0:V:0 -an -sn -vf"));
    // fps ปัดเวลาไปค่าที่ใกล้สุด ภาพที่ n จึงเป็นเฟรมกลางช่วงของมัน (วินาทีที่ n กับอีกครึ่ง คูณ every) ค่าโหวตจูนมาจากภาพแบบนี้
    // แปลงแสงเฉพาะหนัง HDR และแปลงหลังย่อ หนัง 4K จะได้ไม่ช้า
    // 🔴 หนังธรรมดาที่ไม่ติดป้ายสีไม่แก้เมทริกซ์ให้ ค่าโหวตจูนมาจากสีแบบนี้ แก้แล้ว APAA-384 ทักใช้ปากผิดเพิ่มจาก 24% เป็น 32%
    let color = color_of(tools, film);
    let light = if color.hdr {
        sdr_pre(&color)
    } else {
        String::new()
    };
    args.push(
        format!(
            "fps=1/{every}:start_time=0,trim=start_frame={early},{},scale={SIDE}:{SIDE}:force_original_aspect_ratio=decrease:flags=area,{light}format=rgb24,pad={SIDE}:{SIDE}:(ow-iw)/2:(oh-ih)/2:white",
            full_filter()
        )
        .into(),
    );
    args.extend(words("-f rawvideo -"));
    tool_command(tools, "ffmpeg", args)
}

pub struct Watch<'a> {
    pub tools: &'a Path,
    pub film: &'a Path,
    pub every: u32,
    pub over: &'a dyn Fn() -> bool,
}

impl Watch<'_> {
    /// มีกี่ภาพทั้งเรื่อง
    pub fn total(duration: f64, every: u32) -> usize {
        (duration / f64::from(every)).ceil().max(1.0) as usize
    }

    /// ดูต่อจากภาพที่ค้างไว้จนจบเรื่อง · seen บอกว่าดูแล้วกี่ภาพ
    pub fn run(
        &self,
        eyes: &mut Eyes,
        work: &mut Pieces<Shot>,
        seen: &dyn Fn(usize),
    ) -> Result<(), Miss> {
        let head = head_of(self.tools, self.film, PATIENCE)?;
        if head.duration > 0.0 && work.done.len() >= Self::total(head.duration, self.every) {
            return Ok(());
        }
        let first = work.done.len();
        let source = pictures(self.tools, self.film, self.every, first);
        let mut blocks = Blocks::start(source, |_| SIDE * SIDE * 3)?;
        while let Some(picture) = blocks.next(self.over)? {
            if picture.len() < SIDE * SIDE * 3 {
                break;
            }
            let shot = eyes.see(&picture).map_err(Miss::Broken)?;
            work.push(shot).map_err(Miss::Broken)?;
            seen(work.done.len());
        }
        if work.done.is_empty() {
            return Err(Miss::Broken("ไฟล์นี้ไม่มีภาพให้ดู".into()));
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "look_tests.rs"]
mod tests;
