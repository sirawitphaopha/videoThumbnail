//! ภาพเฟรมเดียวก่อนกับหลังปรับ ให้หน้าต่างปรับภาพ (BUGS ข้อ 1074 · รายงานข้อ 7.7.1 18.6.3)
//! ใช้กราฟตัวกรองตัวเดียวกับตอนแปลงจริง ภาพหลังจึงตรงกับเฟรมเดียวกันในไฟล์ที่แปลงแบบไม่เสียคุณภาพทุกจุด
//! ตัวกรองที่ดูหลายเฟรมต้องได้เฟรมก่อนหน้าด้วย จึงเริ่มป้อนก่อนเฟรมที่ขอ · คืนฟิล์มนับเฟรมทีละห้าจากต้นเรื่อง ต้องเริ่มที่ต้นรอบ
//! ข้อยกเว้นสองตัว กันสั่นจำการขยับตั้งแต่ต้นเรื่อง ภาพตัวอย่างขยับต่างได้เล็กน้อย · ลบเฟรมซ้ำไม่เปลี่ยนภาพของเฟรมที่เหลือ ที่นี่จึงข้าม
use crate::app::finish::Trouble;
use crate::vencode::choice::{PaceMode, Scan};
use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;

use super::args::{VideoJob, words};
use super::picture::{PictureFilters, PictureSpec};
use super::proc::{self, End};
use super::scratch::Scratch;
use super::source::SourceInfo;
use super::spec::{EncodeJob, EncodeSpec};
use super::{Ctx, look, setup, timing};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::app::lock::LockExt;
use crate::grab::hdr::{ColorInfo, sdr_pre};
use crate::vencode::text::UNTOUCHED;
use crate::video::seek::open_at;

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct EncodeShot {
    /// ที่อยู่รูป PNG เฟรมต้นฉบับหลังหมุนตามป้าย
    pub before: String,
    pub after: String,
    /// ขนาดภาพของไฟล์ใหม่
    pub width: u32,
    pub height: u32,
    /// เฟรมที่เท่าไหร่ของไฟล์ใหม่ นับจาก 0
    pub frame: u64,
}

pub(super) fn bad(why: impl Into<String>) -> ApplyProblem {
    fail(Trouble::Tool, "ทำภาพตัวอย่างไม่สำเร็จ", vec![why.into()])
}

/// ต้องป้อนกี่เฟรมก่อนเฟรมที่ขอ ถึงได้ภาพเท่ากับแปลงทั้งเรื่อง (วัดกับทุกตัวกรองแล้ว hqdn3d แรงสุดต้องใช้ 16)
fn run_up(f: &PictureFilters) -> u64 {
    let scan = match &f.scan {
        Scan::Ivtc | Scan::IvtcAnime => 25,
        Scan::Deint if f.only_marked => 24,
        Scan::Deint => 3,
        _ => 0,
    };
    let noise = if f.noise.kind == "hqdn3d" { 48 } else { 0 };
    let light = if f.deflicker { 12 } else { 0 };
    let shake = if f.deshake { 72 } else { 0 };
    let rate = match &f.fps.mode {
        PaceMode::Smooth => 16,
        PaceMode::Off => 0,
        _ => 4,
    };
    scan + noise + light + shake + rate
}

/// ตำแหน่งของเฟรมที่ขอ วินาทีนับจากเฟรมแรกของไฟล์ใหม่
struct Aim {
    /// เฟรมของไฟล์ใหม่
    after: f64,
    frame: u64,
    /// เผื่อก่อนเวลาของเฟรมใหม่เท่านี้ เลือกเฟรมโดยไม่พลาดเพราะการปัดเศษ
    slack: f64,
    /// เฟรมต้นฉบับที่แสดงอยู่ตอนนั้น
    before: f64,
    /// เฟรมแรกที่ป้อน
    start: f64,
}

/// หาเฟรมที่จะแสดงกับเฟรมที่ต้องเริ่มป้อน · times คือเวลาจริงของเฟรมต้นฉบับแถวนั้น
fn aim(v: &VideoJob, at: f64, times: &[f64]) -> Aim {
    let f = &v.spec.picture.filters;
    let src = &v.src.video;
    let fps = src.fps.max(1.0);
    let clock = v.clock;
    // ตัวแทรกเฟรมต้องเห็นเฟรมถัดไปก่อน ไฟล์จริงจึงจบก่อนเฟรมสุดท้ายของต้นฉบับ
    let tail = if f.fps.mode == PaceMode::Smooth {
        2.5
    } else {
        0.5
    };
    let last = (clock.secs - tail / fps).max(0.0);
    let wanted = (at - clock.origin).clamp(0.0, last);
    let shown = |t: f64| times.iter().copied().rfind(|x| *x <= t + 0.002);
    let pace = v.pace();
    let (after, frame, slack) = if let Some(rate) = pace.grid {
        let rate = rate.fps().max(1.0);
        // เวลาจากหน้าจอปัดเป็นมิลลิวินาทีได้ เฟรมที่ขอต้องไม่ถอยไปหนึ่งเฟรมเพราะเศษที่หายไป
        let n = ((wanted + 0.0006) * rate).floor();
        // ตัวตัดช่วงปัดเวลาตามช่องของเฟรมเรตใหม่ กึ่งกลางพอดีปัดไปเฟรมก่อนได้
        (n / rate, n as u64, 0.25 / rate)
    } else {
        let t = shown(wanted).unwrap_or(wanted);
        (t, (t * pace.avg).round() as u64, 0.002)
    };
    let before = shown(after).unwrap_or(after);
    let back = run_up(f);
    // เวลาจริงในไฟล์ปัดเป็นมิลลิวินาที ใช้ค่าจริงแล้วช่องเวลาจึงตรงกับตอนแปลงทั้งเรื่อง
    let start = if matches!(f.scan, Scan::Ivtc | Scan::IvtcAnime) {
        let n = ((before * fps).round() as u64).saturating_sub(back);
        let ideal = (n - n % 5) as f64 / fps;
        let real = times.iter().copied().find(|t| *t >= ideal - 0.3 / fps);
        real.unwrap_or(ideal)
    } else {
        let here = times.partition_point(|t| *t <= before + 0.002);
        let real = times.get(here.saturating_sub(back as usize + 1));
        real.copied()
            .unwrap_or((before - back as f64 / fps).max(0.0))
    };
    Aim {
        after,
        frame,
        slack,
        before,
        start,
    }
}

/// ตัวกรองท้ายสุดที่เปลี่ยนเป็นสีบนจอ
fn on_screen(color: &ColorInfo) -> String {
    format!("{}format=rgb24", sdr_pre(color))
}

fn colors(v: &VideoJob, hdr: bool, matrix: &str, range: &str) -> ColorInfo {
    let src = &v.src.video;
    ColorInfo {
        transfer: src.transfer.clone(),
        matrix: matrix.into(),
        range: range.into(),
        hdr,
        width: src.width,
        height: src.height,
        ..ColorInfo::default()
    }
}

/// งานเดียวกันที่ไม่ลบเฟรมซ้ำ
fn without_dedup(spec: &EncodeSpec) -> EncodeSpec {
    EncodeSpec {
        picture: PictureSpec {
            filters: PictureFilters {
                dedup: false,
                ..spec.picture.filters.clone()
            },
            ..spec.picture.clone()
        },
        ..spec.clone()
    }
}

/// at วินาทีนับจากต้นไฟล์ · shelf ที่เก็บรูปที่หน้าจอเปิดได้
pub fn shoot(
    job: &EncodeJob,
    at: f64,
    src: &SourceInfo,
    shelf: &Shelf,
    cx: &Ctx,
) -> Result<EncodeShot, ApplyProblem> {
    let job = EncodeJob {
        spec: without_dedup(&job.spec),
        ..job.clone()
    };
    let scratch = Scratch::new(cx.work, "preview", cx.work).map_err(bad)?;
    let src = &{
        let mut src = src.clone();
        look::settle_field(&mut src, &job.spec.picture.filters, cx);
        src
    };
    let mut v = VideoJob::new(&job, src).map_err(bad)?;
    let at = if at.is_finite() { at.max(0.0) } else { 0.0 };
    // เผื่อช่วงที่ต้องอ่านย้อน ตัวกรองที่ต้องการมากสุดไม่ถึงแปดวินาที
    let reach = run_up(&job.spec.picture.filters) as f64 / src.video.fps.max(1.0) + 1.0;
    setup::ready(&mut v, &job, cx, &scratch, Some([at - reach, at + 2.0]))?;
    let clock = &mut v.clock;
    let path = Path::new(&src.path);
    let near = clock.origin.max(at.min(clock.origin + clock.secs));
    let zero = src.start + clock.origin;
    let times: Vec<f64> = timing::shown_between(
        cx.tools,
        path,
        src.start + near - reach,
        src.start + near + 1.0,
    )
    .map_err(bad)?
    .into_iter()
    .map(|t| t - zero)
    .filter(|t| *t > -0.002)
    .collect();
    let aim = aim(&v, at, &times);
    v.clock.lead = aim.start;
    let size = v.picture().size();
    let before = shelf.known(&format!("{} {:.4}", stamp(src), zero + aim.before));
    let after = shelf.fresh();
    let args = command(&v, &aim, &before, &after);
    let made = match proc::run(cx, scratch.cwd(), "ffmpeg", &args, &mut |_| {}) {
        // รูปขึ้นให้ดูด้วยตา ภาพแตกเห็นเอง
        Ok(End::Clean(_) | End::Flawed(_)) if after.is_file() && before.path.is_file() => Ok(()),
        Ok(End::Clean(_) | End::Flawed(_)) => Err(bad("ถอดภาพตรงเวลานี้ไม่ได้")),
        Ok(End::Cancelled) => Err(cancelled(UNTOUCHED, None)),
        Ok(End::Failed(why)) => Err(bad(why.line())),
        Err(why) => Err(bad(why)),
    };
    if made.is_err() {
        // ถูกสั่งเลิกกลางทาง รูปครึ่งเดียวไม่ค้างไว้
        let _ = std::fs::remove_file(&after);
        if !before.made {
            let _ = std::fs::remove_file(&before.path);
        }
    }
    made?;
    shelf.keep([before.path.clone(), after.clone()]);
    Ok(EncodeShot {
        before: before.path.to_string_lossy().into(),
        after: after.to_string_lossy().into(),
        width: size.w,
        height: size.h,
        frame: aim.frame,
    })
}

/// ไฟล์เดิมที่ไม่ได้ถูกแก้
fn stamp(src: &SourceInfo) -> String {
    let changed = std::fs::metadata(&src.path).and_then(|m| m.modified()).ok();
    format!("{} {} {changed:?}", src.path, src.size)
}

/// รูปก่อนกับหลังเปิดหนังคนละรอบ ไม่แยกจากกราฟเดียวกัน · แยกแล้ว ffmpeg เลือกจุดแปลงชนิดภาพต่างจากตอนแปลงจริง สีเพี้ยนไปห้าระดับ (วัดแล้ว)
fn command(v: &VideoJob, aim: &Aim, before: &Known, after: &Path) -> Vec<String> {
    let src = v.src;
    let slack = 0.25 / src.video.fps.max(1.0);
    let mut a = words("-hide_banner -nostdin -loglevel level+error -y");
    let open = |a: &mut Vec<String>, at: f64| {
        let seek = v.clock.origin + at - slack;
        if seek > 0.0 {
            a.extend(open_at(&src.tools, Path::new(&src.path), seek));
        }
    };
    open(&mut a, aim.start);
    if let Some([from, to]) = v.cut {
        // จบที่เฟรมเดียวกับตอนแปลงจริง ตัวกรองที่ดูเฟรมถัดไปจะไม่เห็นเฟรมที่ไฟล์จริงไม่มี
        let rest = timing::cut_secs(v.lands_on(from + aim.start), to, src.video.fps);
        a.extend(["-t".into(), format!("{rest:.6}")]);
    }
    a.extend(["-i".into(), src.path.clone()]);
    let mut inputs = 1;
    if let Some(subs) = &v.art.images {
        inputs += subs.input.iter().filter(|a| *a == "-i").count();
        a.extend(subs.input.iter().cloned());
    }
    let light = v.picture().light().to_string();
    let hdr = src.video.is_hdr();
    // ต้นฉบับ RGB ออกจากกราฟเป็น YUV แล้ว ตารางกับช่วงไม่ใช่ของต้นฉบับ
    let (matrix, range) = match v.picture().turned_rgb() {
        Some(matrix) => (matrix, v.picture().range_label()),
        None if v.picture().makes_sdr() => ("bt709", src.video.range.as_str()),
        None => (src.video.matrix.as_str(), src.video.range.as_str()),
    };
    let mut graphs = vec![format!(
        "[0:{}]{},trim=start={:.6},{}[after]",
        src.video.stream,
        v.picture().graph(v.clock, &v.art, &src.tools),
        aim.after - aim.slack,
        on_screen(&colors(v, !light.is_empty(), matrix, range))
    )];
    if !before.made {
        open(&mut a, aim.before);
        a.extend(["-i".into(), src.path.clone()]);
        graphs.push(format!(
            "[{inputs}:{}]{}[before]",
            src.video.stream,
            on_screen(&colors(v, hdr, &src.video.matrix, &src.video.range))
        ));
    }
    a.extend(["-filter_complex".into(), graphs.join(";")]);
    let png = |a: &mut Vec<String>, label: &str, to: &Path| {
        a.extend(["-map".into(), format!("[{label}]")]);
        a.extend(words(
            "-frames:v 1 -c:v png -compression_level 1 -f image2 -update 1",
        ));
        a.push(to.to_string_lossy().into());
    };
    if !before.made {
        png(&mut a, "before", &before.path);
    }
    png(&mut a, "after", after);
    a
}

/// รูปที่เก็บไว้ไม่เกินเท่านี้ หน้าจอยังแสดงคู่ก่อนหน้าอยู่ตอนคู่ใหม่เสร็จ จึงลบทันทีไม่ได้
const MOST: usize = 12;

/// รูปที่ทำไปแล้ว ใช้ล่าสุดอยู่ท้าย · โฟลเดอร์นี้โปรแกรมล้างให้ตอนเปิดทุกครั้ง (app/boot.rs)
pub struct Shelf {
    dir: PathBuf,
    kept: Mutex<VecDeque<PathBuf>>,
}

/// รูปก่อนปรับของเฟรมนี้ made คือทำไว้แล้วตอนขอครั้งก่อน
struct Known {
    path: PathBuf,
    made: bool,
}

impl Shelf {
    pub fn new(dir: PathBuf) -> Result<Self, String> {
        std::fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์ภาพตัวอย่างไม่ได้ {e}"))?;
        Ok(Self {
            dir,
            kept: Mutex::default(),
        })
    }

    fn known(&self, frame: &str) -> Known {
        use std::hash::{DefaultHasher, Hash, Hasher};
        let mut hash = DefaultHasher::new();
        frame.hash(&mut hash);
        let path = self.dir.join(format!("before-{:016x}.png", hash.finish()));
        let made = self.kept.lock_or_recover().contains(&path) && path.is_file();
        Known { path, made }
    }

    fn fresh(&self) -> PathBuf {
        self.dir.join(format!(
            "after-{}.png",
            crate::cover::poster_image::unique()
        ))
    }

    fn keep(&self, new: [PathBuf; 2]) {
        let mut kept = self.kept.lock_or_recover();
        kept.retain(|p| !new.contains(p));
        kept.extend(new);
        while kept.len() > MOST {
            if let Some(old) = kept.pop_front() {
                let _ = std::fs::remove_file(old);
            }
        }
    }
}

#[cfg(test)]
#[path = "preview_tests.rs"]
mod tests;
