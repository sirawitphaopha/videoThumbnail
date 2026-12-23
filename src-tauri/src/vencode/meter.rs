//! ความคืบหน้ารวมของงาน encode หนึ่งงาน (BUGS ข้อ 1068)
//! แต่ละขั้นมีน้ำหนักตามเวลาที่ใช้จริงโดยประมาณ แถบจึงเดินไปข้างหน้าอย่างเดียว ไม่กลับไป 0 ทุกขั้น
use std::cell::Cell;
use std::time::Instant;

use super::Step;
use super::args::{Pass, VideoJob};
use super::tracks::Tracks;

pub struct Meter<'a> {
    emit: &'a dyn Fn(Step),
    t0: Instant,
    total: f64,
    done: Cell<f64>,
    shown: Cell<f64>,
    /// น้ำหนักของแต่ละขั้น รอบเข้ารหัสจริงหนึ่งรอบคือ 1
    pub rounds: f64,
    pub rest: f64,
    pub audio: f64,
    pub mux: f64,
    pub verify: f64,
    pub compare: f64,
}

impl<'a> Meter<'a> {
    pub fn new(emit: &'a dyn Fn(Step), v: &VideoJob, t: &Tracks) -> Self {
        // ชนิดที่เข้ารหัสเร็วมาก เวลาไปอยู่ที่ขั้นอื่นเป็นสัดส่วนมากกว่า
        let quick = v.codec.is_copy() || matches!(v.codec.rates, ["fixed"] | ["lossless"]);
        let side = if quick { 0.4 } else { 0.06 };
        let mut m = Self {
            emit,
            t0: Instant::now(),
            total: 0.0,
            done: Cell::new(0.0),
            shown: Cell::new(0.0),
            rounds: 0.0,
            rest: side * 0.5,
            audio: side,
            mux: side * 0.5,
            verify: side * 1.5,
            compare: side * 1.5,
        };
        let sounds = t.audio.iter().filter(|a| a.convert.is_some()).count();
        m.rounds = v.plan().into_iter().map(|p| m.pass(p)).sum();
        let exact = v.spec.video.rate.mode == "lossless";
        m.total = m.rounds
            + sounds as f64 * m.audio
            + m.rest
            + m.mux
            + m.verify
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
        (self.emit)(Step {
            phase: phase.into(),
            pct,
            eta: crate::app::outfile::eta(self.t0, pct),
            fps,
            bytes,
        });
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
        });
    }
}
