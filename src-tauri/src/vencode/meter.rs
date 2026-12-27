//! ความคืบหน้ารวมของงาน encode หนึ่งงาน (BUGS ข้อ 1068)
//! แต่ละขั้นมีน้ำหนักตามเวลาที่ใช้จริงโดยประมาณ แถบจึงเดินไปข้างหน้าอย่างเดียว ไม่กลับไป 0 ทุกขั้น
use crate::vencode::choice::RateMode;
use std::cell::{Cell, RefCell};
use std::time::Instant;

use super::Step;
use super::args::{Pass, VideoJob};
use super::dynamic::plan;
use super::segment::SegmentsNow;
use super::tracks::Tracks;

pub struct Meter<'a> {
    emit: &'a dyn Fn(Step),
    t0: Instant,
    total: f64,
    done: Cell<f64>,
    shown: Cell<f64>,
    /// ร้อยละที่ทำไว้ตั้งแต่รอบก่อน ไม่นับเป็นความเร็วของรอบนี้
    carried: Cell<f64>,
    /// ท่อนของงานที่แบ่ง ส่งไปกับทุกขั้นหลังเริ่มแบ่ง
    segments: RefCell<Option<SegmentsNow>>,
    /// น้ำหนักของแต่ละขั้น รอบเข้ารหัสจริงหนึ่งรอบคือ 1
    pub rounds: f64,
    pub rest: f64,
    pub audio: f64,
    pub mux: f64,
    /// อ่าน ใส่ และตรวจข้อมูลความสว่างรายฉาก อย่างละเท่านี้ (dynamic/)
    pub light: f64,
    pub verify: f64,
    pub compare: f64,
    /// อ่านเสียงกับซับของทั้งสองไฟล์มาเทียบกัน
    pub proof: f64,
}

/// ร้อยละของงานรอบนี้เอง ไม่นับที่ทำไว้ตั้งแต่รอบก่อน ไม่งั้นทำต่อจากครึ่งเรื่องแล้วบอกว่าเหลือไม่กี่วินาที
fn this_round(pct: f64, carried: f64) -> f64 {
    if carried > 0.0 {
        (pct - carried) / (100.0 - carried) * 100.0
    } else {
        pct
    }
}

impl<'a> Meter<'a> {
    pub fn new(emit: &'a dyn Fn(Step), v: &VideoJob, t: &Tracks) -> Self {
        // ชนิดที่เข้ารหัสเร็วมาก เวลาไปอยู่ที่ขั้นอื่นเป็นสัดส่วนมากกว่า
        let quick =
            v.codec.is_copy() || matches!(v.codec.rates, [RateMode::Fixed] | [RateMode::Lossless]);
        let side = if quick { 0.4 } else { 0.06 };
        let mut m = Self {
            emit,
            t0: Instant::now(),
            total: 0.0,
            done: Cell::new(0.0),
            shown: Cell::new(0.0),
            carried: Cell::new(0.0),
            segments: RefCell::new(None),
            rounds: 0.0,
            rest: side * 0.5,
            audio: side,
            mux: side * 0.5,
            light: side * 0.4,
            verify: side * 1.5,
            compare: side * 1.5,
            proof: side * 0.5,
        };
        let sounds = t.audio.iter().filter(|a| a.convert.is_some()).count();
        m.rounds = v.plan().into_iter().map(|p| m.pass(p)).sum();
        let exact = v.spec.video.rate.mode == RateMode::Lossless;
        m.total = m.rounds
            + sounds as f64 * m.audio
            + m.rest
            + m.mux
            + if plan::wanted(v).any() {
                m.light * 3.0
            } else {
                0.0
            }
            + m.verify
            + m.proof
            + if exact { m.compare } else { 0.0 };
        m
    }

    /// รอบแรกเก็บแค่สถิติ เร็วกว่ารอบจริงราวครึ่ง
    pub fn pass(&self, p: Pass) -> f64 {
        if p == Pass::Of(1) { 0.5 } else { 1.0 }
    }

    /// part คือส่วนที่เสร็จของขั้นนี้ 0 ถึง 1
    pub fn show(&self, phase: &str, weight: f64, part: f64, fps: Option<f64>, bytes: u64) {
        let part = if part.is_finite() {
            part.clamp(0.0, 1.0)
        } else {
            0.0
        };
        let now = (self.done.get() + weight * part) / self.total * 100.0;
        let pct = now.min(99.9).max(self.shown.get());
        self.shown.set(pct);
        let own = this_round(pct, self.carried.get());
        (self.emit)(Step {
            phase: phase.into(),
            pct,
            eta: crate::app::outfile::eta(self.t0, own),
            fps,
            bytes,
            segments: self.segments.borrow().clone(),
        });
    }

    /// ท่อนที่ทำเสร็จตั้งแต่รอบก่อน น้ำหนักเท่านี้
    pub fn carry(&self, weight: f64) {
        self.carried.set(weight / self.total * 100.0);
    }

    /// สถานะของทุกท่อน ขึ้นจอพร้อมความคืบหน้าถัดไป
    pub fn divided(&self, now: SegmentsNow) {
        *self.segments.borrow_mut() = Some(now);
    }

    /// น้ำหนักที่ทำไปแล้วก่อนเริ่มแบ่งท่อน
    pub fn mark(&self) -> f64 {
        self.done.get()
    }

    /// เลิกแบ่งท่อนกลางทาง แถบถอยไปที่ก่อนเริ่มแบ่ง
    pub fn undivided(&self, mark: f64) {
        *self.segments.borrow_mut() = None;
        self.carried.set(0.0);
        self.done.set(mark);
        self.again(0.0);
    }

    pub fn finish(&self, weight: f64) {
        self.done.set(self.done.get() + weight);
    }

    /// ทำรอบเข้ารหัสซ้ำ แถบถอยหลังตามน้ำหนักของรอบที่ทำใหม่
    pub fn again(&self, weight: f64) {
        self.done.set((self.done.get() - weight).max(0.0));
        self.shown.set(0.0);
    }

    pub fn complete(&self) {
        (self.emit)(Step {
            phase: "เสร็จ".into(),
            pct: 100.0,
            eta: Some(0.0),
            fps: None,
            bytes: 0,
            segments: self.segments.borrow().clone(),
        });
    }
}

#[cfg(test)]
#[path = "meter_tests.rs"]
mod tests;
