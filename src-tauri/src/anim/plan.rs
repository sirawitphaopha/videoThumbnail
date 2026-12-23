//! คิดงานครบก่อนลงมือ จาก AnimSpec กับหนังหนึ่งเรื่องเป็นงานที่กราฟตัวกรองของ encode รับได้ เฟรมเรต จำนวนเฟรม และขนาด (BUGS ข้อ 1113)
use std::path::Path;
use std::sync::Arc;

use super::limits::limits;
use super::spec::{AnimSpec, Kind};
use super::{pace, sizing};
use crate::vencode::args::VideoJob;
use crate::vencode::picture::{Burn, FpsRule};
use crate::vencode::problems;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::{AudioRule, EncodeJob, EncodeSpec, VideoSpec};
use crate::vencode::timing::Rational;

pub struct Plan {
    pub src: Arc<SourceInfo>,
    /// งานสำหรับสร้างกราฟ ไม่เคยเข้ารหัสตามนี้จริง
    pub job: EncodeJob,
    pub rate: Rational,
    /// จำนวนเฟรมของช่วงนี้ ยังไม่คิดไปแล้วกลับ
    pub frames: u64,
    pub size: sizing::Size,
    /// ตัวกรองต่อท้ายกราฟ ตัดส่วนเกินกับเว้นเฟรม
    pub tail: String,
    /// รูปแบบภาพที่พักไว้
    pub pix: String,
}

impl Plan {
    pub fn new(spec: &AnimSpec, src: Arc<SourceInfo>) -> Result<Self, String> {
        spec.check()?;
        let cap = limits()?.of(spec.kind);
        let mut job = graph_job(spec, &src.path);
        let (size, trim) = sizing::fit(&mut job, spec, &src)?;
        if size.w.max(size.h) > cap.side {
            return Err(format!(
                "{} เก็บภาพได้ด้านละไม่เกิน {} จุด ที่ตั้งไว้ได้ {} × {}",
                spec.kind.label(),
                cap.side,
                size.w,
                size.h
            ));
        }
        refuse(&job, &src)?;
        let video = VideoJob::new(&job, &src)?;
        let pace = video.pace();
        let film = pace.grid.unwrap_or_else(|| Rational::near(pace.avg));
        let rate = pace::rate_of(spec.fps, film, cap)?;
        // ความยาวในหัวไฟล์ของแผ่นกับ .mpg สั้นกว่าจริงได้หลายเฟรม เชื่อช่วงที่เลือก ภาพไม่ครบค่อยรู้ตอนถอด
        let secs = spec.to - spec.from;
        let frames = pace::frames_of(secs, pace.grid, spec.speed, rate);
        let steps = trim
            .into_iter()
            .chain([pace::sampling(pace.grid, spec.speed, rate)]);
        let tail = steps.collect::<Vec<_>>().join(",");
        let pix = video.format.pix.clone();
        Ok(Self {
            src,
            job,
            rate,
            frames,
            size,
            tail,
            pix,
        })
    }

    /// สองงานที่ได้ภาพชุดเดียวกันทุกจุดได้กุญแจเดียวกัน แม้คุณภาพหรือจำนวนรอบต่างกัน
    pub fn key(&self) -> String {
        let burned = match &self.job.burn {
            Some(Burn::File { path }) => changed(path),
            _ => None,
        };
        format!(
            "{:?} {:?} {:?} {} {} {}",
            changed(&self.src.path),
            burned,
            self.job,
            self.frames,
            self.tail,
            self.pix
        )
    }
}

fn changed(path: &str) -> Option<(u64, std::time::SystemTime)> {
    let meta = std::fs::metadata(Path::new(path)).ok()?;
    Some((meta.len(), meta.modified().ok()?))
}

/// งานของ encode ที่ให้กราฟตัวกรองแบบที่ต้องการ · หนัง HDR แปลงเป็นภาพธรรมดาเสมอ
/// GIF กับ WebP ใช้สีเต็มทุกจุด สีถูกลดครั้งเดียวตอนทำไฟล์
fn graph_job(spec: &AnimSpec, path: &str) -> EncodeJob {
    let (encoder, bits, chroma) = match spec.kind {
        Kind::Avif => ("svt-av1", if spec.bits > 8 { 10 } else { 8 }, "420"),
        Kind::Gif | Kind::Webp => ("x264", 8, "444"),
    };
    let mut picture = spec.picture.clone();
    // เฟรมเรตเป็นของ pace.rs ที่เดียว
    picture.filters.fps = FpsRule::default();
    EncodeJob {
        src: path.into(),
        spec: EncodeSpec {
            video: VideoSpec {
                encoder: encoder.into(),
                bits,
                chroma: chroma.into(),
                hdr: "sdr".into(),
                ..VideoSpec::default()
            },
            picture,
            audio: AudioRule {
                mode: "none".into(),
                ..AudioRule::default()
            },
            subs: false,
            fonts: false,
            ..EncodeSpec::default()
        },
        cut: Some([spec.from, spec.to]),
        crop: spec.crop,
        burn: spec.burn.clone(),
        ..EncodeJob::default()
    }
}

/// ค่าปรับภาพที่ใช้ด้วยกันไม่ได้ ใช้ตัวไล่ของหน้า encode
fn refuse(job: &EncodeJob, src: &SourceInfo) -> Result<(), String> {
    let found = problems::problems(job, src);
    let stop: Vec<String> = found
        .into_iter()
        .filter(|p| p.block)
        .map(|p| p.text)
        .collect();
    if stop.is_empty() {
        Ok(())
    } else {
        Err(stop.join(" "))
    }
}

#[cfg(test)]
#[path = "plan_tests.rs"]
mod tests;
