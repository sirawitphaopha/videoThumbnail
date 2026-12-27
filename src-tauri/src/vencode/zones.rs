//! คุณภาพแยกช่วงเวลา เป็นข้อความ zones ของ x264 กับ x265 (BUGS ข้อ 1075 · รายงานข้อ 8.1.1)
//! ผู้ใช้ตั้งเป็นวินาทีของต้นฉบับ ตัวเข้ารหัสนับเป็นเฟรมที่มันได้รับ จึงนับหลังตัดช่วงและหลังตัวกรองที่เปลี่ยนจำนวนเฟรม
//! ขอบของช่วงใช้ตัวนับเดียวกับจุดตัด (timing.rs) ตั้งที่เวลาไหนกับตัดที่เวลานั้นจึงเริ่มที่เฟรมเดียวกัน
use crate::vencode::choice::ZoneMode;
use std::path::Path;

use super::args::VideoJob;
use super::codecs::Codec;
use super::fields;
use super::spec::Zone;
use super::text::number_text;
use super::timing::{self, Timing};
use crate::video::seek::open_at;

/// ชื่อค่าในช่องรวมของตัวเข้ารหัส และชื่อช่องบนจอ
pub const ZONES: &str = "zones";

/// ตัวเข้ารหัสนี้ตั้งคุณภาพแยกช่วงได้
pub fn has_zones(codec: &Codec) -> bool {
    fields::of(codec.id).is_some_and(|f| f.exact(ZONES).is_some())
}

/// เลขเฟรมของไฟล์ใหม่คิดจากอะไร
#[derive(Clone, Copy, Debug, PartialEq)]
enum Count {
    /// ทุกเฟรมของต้นฉบับกลายเป็นเท่านี้เฟรม
    Source(f64),
    /// สร้างเฟรมใหม่ตามเวลา ต่อวินาทีเท่านี้
    Clock(f64),
}

impl VideoJob<'_> {
    fn count(&self) -> Option<Count> {
        if let Timing::Constant(rate) = self.timing {
            return Some(Count::Clock(rate.fps()));
        }
        let pace = self.pace();
        let steady = || pace.grid.filter(|_| pace.full);
        pace.per_source()
            .map(Count::Source)
            .or_else(|| steady().map(|rate| Count::Clock(rate.fps())))
    }

    /// รู้ก่อนเข้ารหัสว่าช่วงเวลาตรงกับเฟรมไหน · ลบเฟรมซ้ำแล้วไม่มีทางรู้
    pub(super) fn countable(&self) -> bool {
        self.count().is_some()
    }

    /// ต้องดูเวลาจริงของทุกเฟรมก่อน · เฟรมเรตแปรผัน หรือไฟล์อัดทีวีที่เฟรมขาดเป็นช่วง คิดจากเวลาแล้วเลื่อน
    /// จำนวนเฟรมในหัวไฟล์ตรงกับความยาวแปลว่าไม่มีเฟรมขาด ไม่ต้องอ่านทั้งไฟล์
    pub(super) fn must_count(&self) -> bool {
        let v = &self.src.video;
        let whole = v.frames.is_some_and(|n| {
            let ideal = self.src.duration * v.fps;
            (n as f64 - ideal).abs() < 2.0
        });
        !self.zones.is_empty() && has_zones(self.codec) && (v.vfr || !whole)
    }

    /// เวลาของเฟรมแรกในต้นฉบับ นับจากต้นไฟล์
    fn opening(&self) -> f64 {
        self.src.video.first - self.src.start
    }

    /// เวลานี้อยู่ตรงเฟรมที่เท่าไหร่ของต้นฉบับ
    fn position(&self, at: f64) -> f64 {
        let v = &self.src.video;
        if self.frame_times.is_empty() {
            let fps = if v.vfr { v.avg_fps } else { v.fps };
            ((at - self.opening()) * fps).max(0.0)
        } else {
            timing::position(&self.frame_times, self.src.start + at, v.fps)
        }
    }

    /// เวลาของเฟรมที่เท่านี้ของต้นฉบับ นับจากต้นไฟล์
    fn time_of(&self, frame: u64) -> f64 {
        let real = self.frame_times.get(frame as usize);
        real.map_or_else(
            || self.opening() + frame as f64 / self.src.video.fps.max(1.0),
            |t| t - self.src.start,
        )
    }

    /// เวลาของเฟรมแรกที่ได้เมื่อเริ่มอ่านตรงนี้ · เฟรมเรตแปรผันที่ยังไม่ได้นับ ไม่รู้ล่วงหน้า ถือว่าตรงกับที่ขอ
    pub(super) fn lands_on(&self, from: f64) -> f64 {
        if self.src.video.vfr && self.frame_times.is_empty() {
            return from;
        }
        self.time_of(timing::frame_at(self.position(from), 1.0))
    }

    /// ส่วนของต้นฉบับที่ให้ ffmpeg อ่าน ใส่ก่อน -i
    pub(super) fn cut_args(&self) -> Vec<String> {
        let Some([from, to]) = self.cut else {
            return vec![];
        };
        let fps = self.src.video.fps;
        let open = |at: f64| open_at(&self.src.tools, Path::new(&self.src.path), at);
        if self.frames.is_some() {
            // ท่อนจบด้วยจำนวนเฟรม จบด้วยเวลาแล้วขอบของสองท่อนขาดหรือซ้ำได้
            return open((from - 0.5 / fps.max(1.0)).max(0.0));
        }
        let mut args = open(timing::cut_start(from, fps));
        let secs = timing::cut_secs(self.lands_on(from), to, fps);
        args.extend(["-t".into(), format!("{secs:.6}")]);
        args
    }

    /// เฟรมแรกของไฟล์ใหม่ตั้งแต่เวลานี้ของต้นฉบับ
    fn new_frame(&self, count: Count, at: f64) -> u64 {
        let first = self
            .cut
            .map_or(0, |[from, _]| timing::frame_at(self.position(from), 1.0));
        let here = self.position(at);
        match count {
            Count::Source(each) => timing::frame_at(here - first as f64, each),
            // ตัวจัดเฟรมเรตให้เฟรมของต้นฉบับลงช่องที่ใกล้ที่สุด
            Count::Clock(rate) => {
                let since = self.time_of(timing::frame_at(here, 1.0)) - self.time_of(first);
                (since * rate).round().max(0.0) as u64
            }
        }
    }

    /// เฟรมแรกกับเฟรมสุดท้ายของช่วง นับในไฟล์ใหม่ · ไม่มีเฟรมไหนอยู่ในช่วงได้ None
    pub(super) fn zone_frames(&self, zone: &Zone) -> Option<[u64; 2]> {
        if self.cut.is_some_and(|[_, end]| zone.from >= end) {
            return None;
        }
        let count = self.count()?;
        let [from, to] = [zone.from, zone.to].map(|at| self.new_frame(count, at));
        (to > from).then(|| [from, to - 1])
    }

    /// ค่าที่ส่งให้ตัวเข้ารหัส เช่น 240,491,q=18/1200,1439,b=0.4 · ว่างคือไม่มีช่วงที่ตั้งไว้
    pub(super) fn zone_text(&self) -> String {
        if self.zones.is_empty() || !has_zones(self.codec) {
            return String::new();
        }
        let each = self.zones.iter().filter_map(|zone| {
            let [first, last] = self.zone_frames(zone)?;
            let how = if zone.mode == ZoneMode::Qp {
                format!("q={}", number_text(zone.value + self.qp_shift()))
            } else {
                format!("b={}", number_text(zone.value))
            };
            Some(format!("{first},{last},{how}"))
        });
        each.collect::<Vec<_>>().join("/")
    }

    /// x264 นับ QP ของภาพเกิน 8 บิตสูงขึ้นบิตละ 6 ในช่วงเวลา แต่ไม่ทำกับ crf · ไม่บวกให้แล้ว 28 ของภาพ 10 บิตคือ 16 ชัดกว่าทั้งเรื่อง (ลองแล้ว)
    pub(super) fn qp_shift(&self) -> f64 {
        if self.codec.ways.deep_qp {
            f64::from(self.format.bits.saturating_sub(8)) * 6.0
        } else {
            0.0
        }
    }
}

#[cfg(test)]
#[path = "zones_run_tests.rs"]
mod run_tests;
#[cfg(test)]
#[path = "zones_tests.rs"]
mod tests;
