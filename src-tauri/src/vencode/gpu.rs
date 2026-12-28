//! ลองตัวเข้ารหัสของการ์ดจอกับเครื่องที่เปิดอยู่ (BUGS ข้อ 1075 · รายงานข้อ 4.1 7.2.2 10.7)
//! ตารางบอกแค่ว่ารุ่นการ์ดทั่วไปทำอะไรได้ ใช้ได้จริงไหมขึ้นกับการ์ดและไดรเวอร์ของเครื่องนี้ จึงเข้ารหัสจริงตัวละครั้ง
//! ยี่ห้อละเธรด ในยี่ห้อเดียวกันทำทีละตัว การ์ดบางรุ่นเข้ารหัสพร้อมกันได้จำกัด
use std::ffi::OsString;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::codecs::{self, Codec};
use super::proc::{self, End};
use super::{Ctx, why};
use crate::app::lock::LockExt;

/// การ์ดที่ค้าง ไม่ให้หน้าจอรอนานกว่านี้
const PATIENCE: Duration = Duration::from_secs(8);

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct GpuState {
    pub id: String,
    pub ok: bool,
    /// ชื่อการ์ดตามไดรเวอร์ ไม่รู้ชื่อเป็นยี่ห้อ
    pub card: String,
    /// ใช้ไม่ได้เพราะอะไร
    pub why: String,
}

/// ผลของรอบล่าสุด จำไว้ตลอดที่เปิดโปรแกรม · ถือล็อกไว้ระหว่างลอง สองหน้าต่างขอพร้อมกันจึงลองครั้งเดียว
static KNOWN: Mutex<Option<Vec<GpuState>>> = Mutex::new(None);

pub fn states(app: &AppHandle, again: bool) -> Result<Vec<GpuState>, String> {
    let mut known = KNOWN.lock_or_recover();
    if let Some(all) = known.as_ref().filter(|_| !again) {
        return Ok(all.clone());
    }
    let tools = crate::app::tools::tools_dir(app)?;
    let jobs = app.state::<Arc<crate::app::jobs::Jobs>>().inner().clone();
    let all = probe(&tools, &|| jobs.cancelled());
    // กำลังปิดโปรแกรม ผลครึ่งเดียวไม่ต้องจำ
    if !jobs.cancelled() {
        *known = Some(all.clone());
    }
    Ok(all)
}

/// ลองทุกตัวในตาราง เรียงตามตาราง
pub(super) fn probe(tools: &Path, stop: &(dyn Fn() -> bool + Sync)) -> Vec<GpuState> {
    let cards: Vec<&Codec> = codecs::table()
        .codecs
        .iter()
        .filter(|c| !c.hardware.is_empty())
        .collect();
    let mut makers: Vec<&str> = cards.iter().map(|c| c.hardware).collect();
    makers.dedup();
    std::thread::scope(|s| {
        let running: Vec<_> = makers
            .into_iter()
            .map(|maker| {
                let own: Vec<&Codec> = cards
                    .iter()
                    .copied()
                    .filter(|c| c.hardware == maker)
                    .collect();
                s.spawn(move || one_maker(tools, maker, &own, stop))
            })
            .collect();
        running
            .into_iter()
            .filter_map(|t| t.join().ok())
            .flatten()
            .collect()
    })
}

fn one_maker(
    tools: &Path,
    maker: &str,
    own: &[&Codec],
    stop: &(dyn Fn() -> bool + Sync),
) -> Vec<GpuState> {
    let card = look_for(tools, maker, stop);
    own.iter()
        .map(|codec| {
            let why = match &card {
                Card::Missing => Some(format!("ไม่เจอการ์ดจอ {maker} ที่ใช้เข้ารหัสได้ในเครื่องนี้")),
                Card::Named(_) | Card::Unknown => trouble(tools, codec, stop),
            };
            GpuState {
                id: codec.id.into(),
                ok: why.is_none(),
                card: match &card {
                    Card::Named(name) => name.clone(),
                    Card::Missing | Card::Unknown => maker.into(),
                },
                why: why.unwrap_or_default(),
            }
        })
        .collect()
}

/// เหตุที่ใช้ตัวนี้ไม่ได้ · ไดรเวอร์ของ AMD ล้มสุ่มราวหนึ่งในร้อยครั้ง ลองซ้ำหนึ่งครั้งก่อนบอกว่าใช้ไม่ได้
fn trouble(tools: &Path, codec: &Codec, stop: &(dyn Fn() -> bool + Sync)) -> Option<String> {
    let once = || attempt(tools, &encode_words(codec), stop);
    twice(once, |f| why::driver_fell(codec, f.code)).map(|f| match f {
        Trouble::Failed(f) => why::of_failure(codec, &f).unwrap_or(f.why).line(),
        Trouble::Slow => format!("การ์ดจอ {} ไม่ตอบภายในเวลา ลองใหม่อีกครั้ง", codec.hardware),
        Trouble::Other(e) => e,
    })
}

enum Trouble {
    Failed(proc::Failure),
    Slow,
    Other(String),
}

/// ล้มเพราะเหตุที่ลองใหม่แล้วหายได้ ลองอีกหนึ่งครั้ง ผลครั้งหลังคือคำตอบ
fn twice(
    mut once: impl FnMut() -> Result<Vec<String>, Trouble>,
    fleeting: impl Fn(&proc::Failure) -> bool,
) -> Option<Trouble> {
    match once() {
        Err(Trouble::Failed(f)) if fleeting(&f) => once().err(),
        other => other.err(),
    }
}

/// ภาพทดสอบ 24 เฟรมขนาดที่การ์ดทุกรุ่นรับ
fn encode_words(codec: &Codec) -> Vec<String> {
    let text = format!(
        "-f lavfi -i testsrc2=s=640x360:r=24:d=1 -frames:v 24 -pix_fmt nv12 -c:v {} -f null -",
        codec.lib
    );
    text.split(' ').map(String::from).collect()
}

enum Card {
    Named(String),
    /// Windows ไม่เห็นการ์ดยี่ห้อนี้ ไม่ต้องลองเข้ารหัส
    Missing,
    /// ถามไม่สำเร็จเพราะเรื่องอื่น ยังต้องลอง
    Unknown,
}

fn look_for(tools: &Path, maker: &str, stop: &(dyn Fn() -> bool + Sync)) -> Card {
    let vendor = match maker {
        "NVIDIA" => "0x10de",
        "AMD" => "0x1002",
        _ => "0x8086",
    };
    let text = format!(
        "-init_hw_device d3d11va=card,vendor_id={vendor} -f lavfi -i nullsrc=s=16x16:d=0.1 -f null -"
    );
    let words: Vec<String> = text.split(' ').map(String::from).collect();
    match attempt(tools, &words, stop) {
        Ok(lines) => name_in(&lines).map_or(Card::Unknown, Card::Named),
        Err(Trouble::Failed(f)) if f.lines.iter().any(|l| l.contains("Failed to find")) => {
            Card::Missing
        }
        Err(_) => Card::Unknown,
    }
}

/// Using device 10de:1f99 (NVIDIA GeForce GTX 1650).
fn name_in(lines: &[String]) -> Option<String> {
    let line = lines.iter().find(|l| l.contains("Using device "))?;
    let (_, name) = line.split_once(" (")?;
    Some(
        name.trim_end()
            .trim_end_matches('.')
            .trim_end_matches(')')
            .into(),
    )
    .filter(|n: &String| !n.is_empty())
}

/// รัน ffmpeg หนึ่งครั้ง คืนข้อความที่พิมพ์
fn attempt(
    tools: &Path,
    words: &[String],
    stop: &(dyn Fn() -> bool + Sync),
) -> Result<Vec<String>, Trouble> {
    if stop() {
        return Err(Trouble::Slow);
    }
    let until = Instant::now() + PATIENCE;
    let cx = Ctx {
        tools,
        work: tools,
        user_encoders: tools,
        priority: "normal",
        expect: None,
        stop: &|| stop() || Instant::now() > until,
        emit: &|_| {},
    };
    let args: Vec<OsString> = "-hide_banner -nostdin -loglevel level+info"
        .split(' ')
        .map(OsString::from)
        .chain(words.iter().map(OsString::from))
        .collect();
    match proc::run(&cx, tools, "ffmpeg", &args, &mut |_| {}) {
        // คนเรียกอ่านทุกบรรทัดเองว่าการ์ดทำได้ไหม
        Ok(End::Clean(log) | End::Flawed(log)) => Ok(log.lines().cloned().collect()),
        Ok(End::Failed(f)) => Err(Trouble::Failed(f)),
        Ok(End::Cancelled) => Err(Trouble::Slow),
        Err(e) => Err(Trouble::Other(e)),
    }
}

#[cfg(test)]
#[path = "gpu_tests.rs"]
mod tests;
