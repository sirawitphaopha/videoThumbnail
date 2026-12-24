//! ตัดฉากเป็นไฟล์โดยไม่เข้ารหัสใหม่ (BUGS ข้อ 1112 · แผน encode ชั้น 2.5 · รายงานข้อ 14.8 17.3)
//! ภาพทุกเฟรมในไฟล์ที่ได้คือข้อมูลเดิมจากหนัง จึงเริ่มได้ที่คีย์เฟรมและจบได้บางจุด บอกก่อนตัดว่าเริ่มเร็วขึ้นกับจบช้าลงเท่าไหร่
//! 🔴 ไฟล์หนังอ่านอย่างเดียว · ตรวจจำนวนเฟรมกับลายนิ้วมือทุกครั้ง ไม่ตรงไม่ปล่อยไฟล์
//!
//! packets.rs อ่านลำดับแพ็กเก็ต edges.rs คิดจุดเริ่มกับจุดจบ film.rs ของที่ต้องพาไปด้วย copy.rs คำสั่งคัดลอก check.rs ตรวจไฟล์ที่ได้ make.rs ทำทั้งงานจนได้ไฟล์
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, LazyLock, Mutex};

use serde::Serialize;

pub mod check;
pub mod copy;
mod edges;
pub mod film;
pub mod make;
pub mod packets;

pub use edges::SLACK;

use super::head::print_of;
use super::saved::Span;
use super::shots::Miss;
use crate::app::lock::LockExt;
use crate::vencode::queue::Sources;
use crate::vencode::source::{self, SourceInfo};

/// ช่วงของหนังที่จะอยู่ในไฟล์ วินาทีนับจากต้นไฟล์หนัง
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Slice {
    /// คีย์เฟรมที่ไฟล์เริ่ม
    pub start: f64,
    /// เวลาของเฟรมสุดท้าย
    pub last: f64,
    pub end: f64,
    /// เลขเฟรมต้นทางตัวแรกกับตัวสุดท้าย
    pub frames: [u32; 2],
    /// เริ่มที่คีย์เฟรมแบบ open-gop ต่อท้ายฉากอื่นไม่ได้
    pub open: bool,
}

impl Slice {
    pub fn seconds(&self) -> f64 {
        self.end - self.start
    }
    pub fn count(&self) -> u32 {
        self.frames[1] - self.frames[0] + 1
    }
}

/// คำตอบก่อนตัด (scene.ts CutPlan)
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct CutPlan {
    pub start: f64,
    /// เริ่มเร็วกว่าที่เลือกกี่วินาที
    pub early: f64,
    pub end: f64,
    pub frames: u32,
    pub ok: bool,
    /// ตัดแบบนี้ไม่ได้เพราะอะไร
    pub why: String,
}

impl CutPlan {
    pub fn of(span: &Span, slice: &Result<Slice, String>) -> Self {
        match slice {
            Ok(slice) => Self {
                start: slice.start,
                early: (span.from - slice.start).max(0.0),
                end: slice.end,
                frames: slice.count(),
                ok: true,
                why: String::new(),
            },
            Err(why) => Self {
                start: span.from,
                early: 0.0,
                end: span.to,
                frames: span.frames[1] - span.frames[0] + 1,
                ok: false,
                why: why.clone(),
            },
        }
    }
}

/// ข้อความให้หน้าจอเมื่อทำไม่สำเร็จ
pub fn told(miss: Miss) -> String {
    match miss {
        Miss::Stopped => "หยุดแล้ว".into(),
        Miss::Slow => "อ่านไฟล์หนังไม่ทัน เครื่องทำงานหนักหรือไดรฟ์ไม่ตอบ ลองใหม่อีกครั้ง".into(),
        Miss::Broken(why) => why,
    }
}

const NO_KEY: &str = "หนังช่วงนี้ไม่มีคีย์เฟรมให้เริ่ม ตัดแบบไม่เข้ารหัสใหม่ไม่ได้";
const NO_END: &str = "หนังช่วงนี้ไม่มีจุดที่จบได้โดยไม่เข้ารหัสใหม่";
const NO_TIME: &str = "ไฟล์หนังไม่ได้บอกเวลาของทุกเฟรม ตัดแบบไม่เข้ารหัสใหม่ไม่ได้";

/// ถอยไปอ่านก่อนจุดที่ต้องการเท่านี้ · ไฟล์ .ts กระโดดแล้วไปโผล่หลังคีย์เฟรมที่ต้องใช้
const EARLIER: [f64; 4] = [0.0, 2.5, 12.0, 40.0];
/// อ่านเลยท้ายฉากเท่านี้ หนังที่เฟรมห่างกันหลายวินาทีต้องอ่านไกลกว่าปกติ
const LATER: [f64; 4] = [2.0, 2.0, 12.0, 60.0];

static KNOWN: LazyLock<Mutex<HashMap<String, Slice>>> = LazyLock::new(Mutex::default);
static FILMS: LazyLock<Sources> = LazyLock::new(Sources::default);

/// ข้อมูลหนัง จำไว้จนไฟล์เปลี่ยน
pub fn source_of(tools: &Path, film: &str) -> Result<Arc<SourceInfo>, String> {
    FILMS.fetch(film, |path| source::read(tools, path))
}

/// ช่วงที่จะได้จริงของฉากนี้ จำไว้จนไฟล์หรือฉากเปลี่ยน
pub fn slice_of(tools: &Path, film: &Path, span: &Span) -> Result<Slice, Miss> {
    let print = format!("{} {span:?}", print_of(film));
    if let Some(slice) = KNOWN.lock_or_recover().get(&print) {
        return Ok(*slice);
    }
    let slice = look(tools, film, span)?;
    KNOWN.lock_or_recover().insert(print, slice);
    Ok(slice)
}

fn look(tools: &Path, film: &Path, span: &Span) -> Result<Slice, Miss> {
    let no = |why: &str| Miss::Broken(why.into());
    let mut head = None;
    for earlier in EARLIER {
        let from = (span.from - earlier).max(0.0);
        let read = packets::read(tools, film, from, span.from + LATER[0])?;
        if read.untimed {
            return Err(no(NO_TIME));
        }
        head = edges::head(&read.packets, span.from);
        if head.is_some() || from <= 0.0 {
            break;
        }
    }
    let head = head.ok_or_else(|| no(NO_KEY))?;
    let mut tail = None;
    for (earlier, later) in EARLIER.into_iter().zip(LATER) {
        let from = (span.to - SLACK - earlier).max(0.0);
        let read = packets::read(tools, film, from, span.to + later)?;
        if read.untimed {
            return Err(no(NO_TIME));
        }
        tail = edges::tail(&read.packets, span.to, read.seen);
        if tail.is_some() {
            break;
        }
    }
    let tail = tail.ok_or_else(|| no(NO_END))?;
    Ok(Slice {
        start: head.at,
        last: tail.last,
        end: tail.end,
        frames: [
            span.frames[0].saturating_sub(head.extra),
            span.frames[1].saturating_add(tail.extra),
        ],
        open: head.open,
    })
}

#[cfg(test)]
mod run_tests;
