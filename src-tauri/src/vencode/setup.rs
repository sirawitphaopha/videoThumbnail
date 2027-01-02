//! เตรียมของที่กราฟตัวกรองต้องใช้ก่อนสร้างคำสั่ง วัดเวลาจริงของเฟรมแรกกับเฟรมสุดท้าย แล้วดึงซับกับฟอนต์ (BUGS ข้อ 1074)
//! มีช่วงเวลาที่ตั้งคุณภาพแยก นับเฟรมจริงของต้นฉบับตอนแปลง (zones.rs · BUGS ข้อ 1075)
//! ใช้ร่วมกันสามทาง แปลงจริง ลองคาดขนาด และภาพตัวอย่าง ทั้งสามจึงได้ภาพเดียวกัน · ปิดตัวกรองหมดแล้วไม่ทำอะไรเลย
use crate::app::finish::Trouble;
use std::path::Path;

use super::args::VideoJob;
use super::filters::Clock;
use super::proc::{self, End};
use super::scratch::Scratch;
use super::source::{SourceInfo, frame_from};
use super::spec::EncodeJob;
use super::{Ctx, Step, burn, grain, timing};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::vencode::text::UNTOUCHED;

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
            let first = frame_from(tools, path, src.start, (from - 0.3 * frame).max(0.0))?;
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
pub fn needs_clock(v: &VideoJob) -> bool {
    let f = &v.spec.picture.filters;
    v.burns
        || f.fade_in > 0.0
        || f.fade_out > 0.0
        || f.text.as_ref().is_some_and(|t| t.timecode)
        || v.pace().changes()
}

/// เวลาแสดงของทุกเฟรมตั้งแต่ต้นไฟล์จนพ้นช่วงสุดท้ายที่ตั้งไว้ · อ่านหัวแพ็กเก็ตทั้งช่วง หนังใหญ่บนฮาร์ดดิสก์ใช้เป็นนาที จึงหยุดได้
fn count_frames(v: &VideoJob, cx: &Ctx, scratch: &Scratch) -> Result<Vec<f64>, ApplyProblem> {
    let bad = |why: String| fail(Trouble::Tool, "นับเฟรมของต้นฉบับไม่ได้", vec![why]);
    let last = v.zones.iter().map(|z| z.to).fold(0.0, f64::max);
    // เฟรมเก็บสลับลำดับได้ อ่านเลยไปอีกนิดให้ได้ครบ
    let spot = format!("%{:.3}", v.src.start + last + 2.0);
    let args = timing::shown_args(Path::new(&v.src.path), &spot);
    (cx.emit)(Step {
        phase: "กำลังนับเฟรมของต้นฉบับ".into(),
        ..Step::default()
    });
    let mut times = vec![];
    let end = proc::run(cx, scratch.cwd(), "ffprobe", &args, &mut |line| {
        times.extend(line.trim_end_matches(',').parse::<f64>().ok());
    });
    match end.map_err(bad)? {
        // อ่านแค่เวลาของเฟรม จุดเสียของภาพขั้นเข้ารหัสบอกเอง
        End::Clean(_) | End::Flawed(_) => {}
        End::Cancelled => return Err(cancelled(UNTOUCHED, None)),
        End::Failed(why) => return Err(bad(why.line())),
    }
    times.sort_by(f64::total_cmp);
    times.dedup();
    // เฟรมที่ถอดไม่ได้ต้นไฟล์ TS ไม่ได้ไปถึงตัวเข้ารหัส
    let first = v.src.video.first - 0.002;
    times.retain(|t| *t >= first);
    Ok(times)
}

/// วัดเวลากับเตรียมซับ ฟอนต์ ข้อความ และตารางเกรน · window คือช่วงของต้นฉบับที่จะป้อน ไม่มีคือทั้งเรื่อง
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
            .map_err(|e| fail(Trouble::Tool, "วัดเวลาของภาพไม่ได้", vec![e]))?;
    }
    // ลองคาดขนาดใช้ที่คิดจากเวลาพอ คลาดเฟรมเดียวไม่ทำให้ขนาดเปลี่ยน
    if window == job.cut && v.must_count() {
        v.frame_times = count_frames(v, cx, scratch)?;
    }
    v.art = burn::prepare(v, job, cx, scratch, window)?;
    grain::prepare(v, scratch.cwd()).map_err(|e| fail(Trouble::Tool, "เตรียมเกรนฟิล์มไม่ได้", vec![e]))
}
