//! จับคู่เฟรมของสองข้างด้วยเวลา (แผน encode ชั้น 4.2) · ไม่รู้จัก ffmpeg เทสป้อนเฟรมปลอมได้
//! 🔴 เฟรมที่ไม่มีคู่ข้ามไป ไม่เอาเฟรมข้างเคียงมาแทน เลื่อนเฟรมเดียวคะแนนก็ตกจนบอกอะไรไม่ได้
use super::Miss;
use super::feed::Frame;

pub type Next<'a> = &'a mut dyn FnMut() -> Result<Option<Frame>, Miss>;

pub struct Pairs<'a> {
    base: Next<'a>,
    film: Next<'a>,
    /// ห่างได้ไม่เกินนี้
    reach: f64,
    /// เฟรมของ film ที่ใกล้สุดตอนนี้ กับเฟรมถัดจากนั้น
    held: Option<Frame>,
    after: Option<Frame>,
    /// เฟรมของ base ที่ข้ามไประหว่างคู่แรกกับคู่ล่าสุด
    pub alone: usize,
    /// ข้ามมาแล้วตั้งแต่คู่ล่าสุด ยังไม่รู้ว่าเป็นท้ายเรื่องหรือเปล่า · None คือยังไม่เจอคู่แรก
    since: Option<usize>,
}

/// เฟรมถัดไปที่รู้เวลา
fn pull(from: &mut Next) -> Result<Option<Frame>, Miss> {
    while let Some(frame) = from()? {
        if frame.at.is_finite() {
            return Ok(Some(frame));
        }
    }
    Ok(None)
}

impl<'a> Pairs<'a> {
    pub fn new(base: Next<'a>, film: Next<'a>, reach: f64) -> Self {
        Self {
            base,
            film,
            reach,
            held: None,
            after: None,
            alone: 0,
            since: None,
        }
    }

    /// คู่ถัดไป ต้นฉบับอยู่หน้า · None คือข้างใดข้างหนึ่งหมดแล้ว
    pub fn next(&mut self) -> Result<Option<(Frame, Frame)>, Miss> {
        while let Some(base) = pull(&mut self.base)? {
            let far = |frame: &Option<Frame>| {
                let frame = frame.as_ref();
                frame.map_or(f64::INFINITY, |f| (f.at - base.at).abs())
            };
            loop {
                if self.after.is_none() {
                    self.after = pull(&mut self.film)?;
                }
                if self.after.is_none() || far(&self.after) > far(&self.held) {
                    break;
                }
                self.held = self.after.take();
            }
            if far(&self.held) <= self.reach {
                self.alone += self.since.replace(0).unwrap_or(0);
                return Ok(self.held.take().map(|film| (base, film)));
            }
            let past = self.held.as_ref().is_none_or(|f| f.at < base.at);
            if self.after.is_none() && past {
                return Ok(None);
            }
            self.since = self.since.map(|skipped| skipped + 1);
        }
        Ok(None)
    }
}

#[cfg(test)]
#[path = "pairs_tests.rs"]
mod tests;
