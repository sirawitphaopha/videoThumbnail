//! เตรียมของที่กราฟตัวกรองต้องใช้ก่อนสร้างคำสั่ง วัดเวลาจริงของเฟรมแรกกับเฟรมสุดท้าย แล้วดึงซับกับฟอนต์ (BUGS ข้อ 1074)
//! ใช้ร่วมกันสามทาง แปลงจริง ลองคาดขนาด และภาพตัวอย่าง ทั้งสามจึงได้ภาพเดียวกัน · ปิดตัวกรองหมดแล้วไม่ทำอะไรเลย
use std::path::Path;

use super::args::VideoJob;
use super::filters::Clock;
use super::scratch::Scratch;
use super::source::{SourceInfo, frame_from};
use super::spec::EncodeJob;
use super::{Ctx, burn, timing};
use crate::app::finish::{ApplyProblem, fail};

/// วัดนาฬิกาของงาน · ความยาวในหัวไฟล์รวมเสียงที่ยาวกว่าภาพ ใช้คิดจุดที่เริ่มมืดท้ายเรื่องไม่ได้
fn measure(tools: &Path, src: &SourceInfo, cut: Option<[f64; 2]>) -> Result<Clock, String> {
    let v = &src.video;
    let path = Path::new(&src.path);
    let frame = 1.0 / v.fps.max(1.0);
    let end = timing::last_shown(tools, path, src.start + src.duration)?
        .map_or(src.duration, |last| last + frame - src.start);
    let (origin, until) = match cut {
        None => (v.first - src.start, end),
        Some([from, to]) => {
            let first = frame_from(tools, path, src.start + from - 0.3 * frame)?;
            (first.map_or(from, |f| f.time - src.start), to.min(end))
        }
    };
    Ok(Clock {
        origin,
        lead: 0.0,
        secs: (until - origin).max(0.0),
    })
}

/// มีตัวไหนต้องรู้เวลาจริงไหม
fn needs_clock(v: &VideoJob) -> bool {
    let f = &v.spec.picture.filters;
    v.burns
        || f.fade_in > 0.0
        || f.fade_out > 0.0
        || f.text.as_ref().is_some_and(|t| t.timecode)
        || v.pace().changes()
}

/// วัดเวลากับเตรียมซับ ฟอนต์ และข้อความ · window คือช่วงของต้นฉบับที่จะป้อน ไม่มีคือทั้งเรื่อง
pub fn ready(
    v: &mut VideoJob,
    job: &EncodeJob,
    cx: &Ctx,
    scratch: &Scratch,
    window: Option<[f64; 2]>,
) -> Result<(), ApplyProblem> {
    if v.codec.is_copy() {
        return Ok(());
    }
    // ป้อนเฉพาะช่วงของงานที่ตัดช่วง ต้องรู้เฟรมแรกจริงถึงจะจบที่เฟรมเดียวกับทั้งงาน
    if needs_clock(v) || (window.is_some() && job.cut.is_some()) {
        v.clock = measure(cx.tools, v.src, job.cut)
            .map_err(|e| fail("tool", "วัดเวลาของภาพไม่ได้", vec![e]))?;
    }
    v.art = burn::prepare(v, job, cx, scratch, window)?;
    Ok(())
}
