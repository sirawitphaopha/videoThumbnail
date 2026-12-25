//! งานนี้แบ่งท่อนได้ไหม ควรแบ่งไหม และทำพร้อมกันกี่ท่อน (BUGS ข้อ 1164) · หน้าจอกับตอนเริ่มจริงถามจากที่นี่ที่เดียว
//! แบ่งได้เมื่อทุกท่อนได้ภาพเดียวกับตอนทำรวดเดียว ตัวไหนยังไม่ได้พิสูจน์ถือว่าแบ่งไม่ได้
use serde::Serialize;

use super::SegmentRule;
use crate::vencode::args::{VideoJob, known};
use crate::vencode::burn::is_image;
use crate::vencode::fields;
use crate::vencode::picture::{Burn, PictureFilters};
use crate::vencode::size::out_secs;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::EncodeJob;

/// ท่อนละราวสามนาที จุดตัดเลื่อนหาฉากเปลี่ยนได้ ท่อนจริงจึงยาวสองถึงห้านาที
pub const LONG: f64 = 180.0;
/// สั้นสุดของท่อน เทียบกับความยาวที่ตั้ง
const LEAST: f64 = 2.0 / 3.0;
/// ตั้งเป็นอัตโนมัติ แบ่งเมื่อคาดว่าใช้เวลาเกินเท่านี้ วินาที
const WORTH: f64 = 3600.0;

/// ตัวเข้ารหัสที่ลองแบ่งแล้วต่อกลับ เฟรมครบทุกเลข (segment/tests.rs)
const PROVEN: [&str; 8] = [
    "x264", "x265", "svt-av1", "aom", "rav1e", "vvenc", "vp9", "ffv1",
];

/// ค่าที่นับเฟรมหรือเวลาจากต้นเรื่อง หรืออ่านเขียนไฟล์เดียวทั้งเรื่อง
const WHOLE_FILM: [&str; 16] = [
    "force-key-frames",
    "sframe-posi",
    "frame-resz-events",
    "pass",
    "stats",
    "zones",
    "zonefile",
    "qpfile",
    "csv",
    "dump-yuv",
    "nalu-file",
    "analysis-save",
    "analysis-load",
    "analysis-reuse-file",
    "dhdr10-info",
    "rate-distribution-info",
];
/// ตารางเกรนของผู้ใช้แบ่งช่วงตามเวลา ตารางที่โปรแกรมทำจากค่า ISO เหมือนกันทั้งเรื่อง
const GRAIN: [&str; 3] = ["film-grain-table", "aom-film-grain", "fgs-table"];

pub(super) const UNEVEN: &str = "ต้นฉบับเฟรมเรตไม่คงที่";

/// คำตอบของสวิตช์แบ่งท่อนบนหน้าจอ
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct SegmentAnswer {
    /// แบ่งได้ไหม
    pub can: bool,
    /// กดเริ่มตอนนี้จะแบ่งไหม
    pub on: bool,
    /// ประโยคเดียวว่าทำไมไม่แบ่ง
    pub why: String,
    pub together: usize,
}

/// ที่คิวรู้อยู่แล้วของเรื่องนี้
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Known {
    /// เวลาทั้งงานที่คาดไว้
    pub seconds: Option<f64>,
    /// มีท่อนที่เสร็จค้างอยู่
    pub kept: bool,
}

pub(super) fn answer(job: &EncodeJob, src: &SourceInfo, known: Known, jobs: u8) -> SegmentAnswer {
    if let Some(why) = why_not(job, src, LONG) {
        return SegmentAnswer {
            why: format!("{why} จึงทำรวดเดียว"),
            together: 1,
            ..SegmentAnswer::default()
        };
    }
    let (on, why) = match (job.segments, known.seconds) {
        (SegmentRule::Off, _) => (false, ""),
        (SegmentRule::On, _) => (true, ""),
        _ if known.kept => (true, ""),
        (_, None) => (false, "ยังไม่ได้คาดเวลา โปรแกรมดูให้ตอนเริ่มว่าควรแบ่งไหม"),
        (_, Some(seconds)) if long_enough(seconds) => (true, ""),
        _ => (false, "งานนี้คาดว่าใช้เวลาไม่ถึงหนึ่งชั่วโมง จึงทำรวดเดียว"),
    };
    SegmentAnswer {
        can: true,
        on,
        why: why.into(),
        together: VideoJob::new(job, src).map_or(1, |v| together(&v, jobs)),
    }
}

pub(super) fn long_enough(seconds: f64) -> bool {
    seconds > WORTH
}

/// แบ่งเรื่องยาวเท่านี้ได้กี่ท่อน
pub(super) fn count(secs: f64, long: f64) -> usize {
    let whole = (secs / long).floor() as usize;
    // ยาวพอสำหรับสองท่อนที่สั้นสุด
    if secs >= 2.0 * long * LEAST {
        whole.max(2)
    } else {
        1
    }
}

/// เหตุที่แบ่งไม่ได้ ไม่มีจุดจบประโยค ผู้เรียกต่อท้ายเองว่าแล้วทำยังไง
pub(super) fn why_not(job: &EncodeJob, src: &SourceInfo, long: f64) -> Option<String> {
    let (codec, container) = match known(&job.spec) {
        Ok(both) => both,
        Err(why) => return Some(why),
    };
    let (video, filters) = (&job.spec.video, &job.spec.picture.filters);
    if job.scene.is_some() {
        Some("งานจากหน้าฉากสั้นอยู่แล้ว".into())
    } else if codec.is_copy() {
        Some("คัดลอกภาพมาทั้งดุ้น ไม่ต้องเข้ารหัส".into())
    } else if !codec.hardware.is_empty() {
        Some("การเข้ารหัสด้วยการ์ดจอแบ่งท่อนไม่ได้".into())
    } else if !video.exe.is_empty() {
        Some("ตัวเข้ารหัสที่เพิ่มเองยังไม่ได้ลองแบ่งท่อน".into())
    } else if !PROVEN.contains(&codec.id) {
        Some(format!("{} ยังไม่ได้ลองแบ่งท่อน", codec.label))
    } else if codec.id == "vvenc" && container.id == "mkv" {
        // ffmpeg 9.1 คัดลอก H.266 จาก MKV แล้วเวลาของเฟรมเพี้ยน จำนวนเฟรมยังครบ
        Some("H.266 ใน MKV ต่อท่อนแล้วเวลาของเฟรมเพี้ยน".into())
    } else if matches!(container.id, "raw" | "avi" | "mxf") {
        Some(format!("ไฟล์แบบ {} ต่อท่อนไม่ได้", container.label))
    } else if matches!(video.rate.by(), "bitrate" | "size") {
        Some("การตั้งบิตเรตหรือขนาดไฟล์ต้องแบ่งบิตจากทั้งเรื่อง".into())
    } else if src.video.vfr {
        Some(UNEVEN.into())
    } else if src.container == "mpeg" {
        Some("ไฟล์จากแผ่น DVD ไม่ได้จดเวลาของทุกเฟรมไว้".into())
    } else if let Some(name) = looks_around(filters) {
        Some(format!("{name}ต้องเห็นเฟรมข้างเคียง"))
    } else if burns_images(job, src) {
        Some("ซับภาพที่ฝังอาจขึ้นค้างข้ามท่อน".into())
    } else if let Some(name) = tied_to_the_film(job) {
        Some(format!("ค่า {name} ใช้กับทั้งเรื่อง"))
    } else if !video.extra.trim().is_empty() {
        Some("ค่าที่พิมพ์เพิ่มเองอาจนับเวลาจากต้นเรื่อง".into())
    } else if count(out_secs(src, job.cut), long) < 2 {
        Some("เรื่องนี้สั้นเกินกว่าจะแบ่ง".into())
    } else {
        None
    }
}

/// ตัวกรองที่ภาพหนึ่งเฟรมมาจากหลายเฟรม หรือเปลี่ยนจำนวนเฟรม เริ่มกลางเรื่องแล้วได้ภาพไม่เหมือนเดิม
fn looks_around(f: &PictureFilters) -> Option<&'static str> {
    [
        (f.scan == "deint", "การแก้ภาพสลับเส้น"),
        (!f.scan.is_empty(), "การคืนฟิล์ม"),
        (!f.fps.mode.is_empty(), "การเปลี่ยนเฟรมเรต"),
        (f.dedup, "การลบเฟรมซ้ำ"),
        (f.noise.kind == "hqdn3d", "การลดนอยส์แบบ hqdn3d "),
        (f.deflicker, "การแก้ภาพวูบวาบ"),
        (f.deshake, "การกันภาพสั่น"),
    ]
    .into_iter()
    .find_map(|(on, name)| on.then_some(name))
}

fn burns_images(job: &EncodeJob, src: &SourceInfo) -> bool {
    match &job.burn {
        Some(Burn::File { path }) => is_image(path),
        Some(Burn::Track { stream }) => src.subs.iter().any(|s| s.stream == *stream && !s.text),
        None => false,
    }
}

fn tied_to_the_film(job: &EncodeJob) -> Option<&str> {
    let mut set = job.spec.video.params.iter();
    let sheet = fields::of(&job.spec.video.encoder);
    let tied = |name: &str, value: &str| {
        WHOLE_FILM.contains(&name)
            || sheet.and_then(|s| s.exact(name)).is_some_and(|f| f.writes)
            || (GRAIN.contains(&name) && !value.starts_with("iso:"))
            // x265 รับเป็นไฟล์ของทั้งเรื่อง SVT-AV1 รับเป็นระดับ
            || (name == "film-grain" && value.trim().parse::<u32>().is_err())
    };
    set.find(|(name, value)| !value.trim().is_empty() && tied(name, value))
        .map(|(name, _)| name.as_str())
}

/// ทำพร้อมกันกี่ท่อนจึงเร็วสุดบนเครื่องนี้ · คิวทำหลายเรื่องพร้อมกันอยู่แล้วแบ่งเครื่องกัน
pub(super) fn together(v: &VideoJob, jobs: u8) -> usize {
    let cores = std::thread::available_parallelism().map_or(4, usize::from);
    lanes(v, cores).div_euclid(usize::from(jobs.max(1))).max(1)
}

/// วัดกับ 1080p บนเครื่อง 12 เธรด 24 ธ.ค. 2569 ทุกท่อนใช้ฉากเดียวกัน · x264 สามท่อนเร็วขึ้น 1.32 เท่า สี่ท่อนไม่เพิ่ม
/// SVT-AV1 สองท่อน 1.15 เท่า สี่ท่อน 1.20 แต่ใช้แรมเพิ่มอีกเกือบสี่ GB จึงใช้สอง
/// x265 ผลสองรอบไม่ตรงกัน กับตัวที่ยังไม่ได้วัด ทำทีละท่อน ยังได้เรื่องหยุดแล้วทำต่อ
fn lanes(v: &VideoJob, cores: usize) -> usize {
    match v.codec.id {
        "x264" => (cores / 4).max(1),
        "svt-av1" => (cores / 6).max(1),
        _ => 1,
    }
}

#[cfg(test)]
#[path = "able_tests.rs"]
mod tests;
