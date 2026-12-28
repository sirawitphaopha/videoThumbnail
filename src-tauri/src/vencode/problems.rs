//! ไล่ค่าที่ใช้ด้วยกันไม่ได้ก่อนเริ่ม พร้อมเหตุผลเป็นประโยค (BUGS ข้อ 1068 · รายงานข้อ 8.3 10.3 11.5 12.10 18.3.4 18.6.1)
//! block คือเริ่มไม่ได้จนกว่าจะแก้ ที่เหลือเป็นเรื่องที่ควรรู้ก่อนรอหลายชั่วโมง · field ชี้ช่องบนหน้าจอ
//! ค่าละเอียดอยู่ problems_params.rs เครื่องเล่นปลายทาง problems_device.rs ช่วงเวลา problems_zones.rs ภาพ problems_picture.rs problems_filters.rs แทร็ก problems_tracks.rs
//! 🔴 ห้ามปล่อยให้สีซีด บิตหาย หรือแทร็กหายเงียบ ๆ ต้องมีข้อความที่นี่ก่อนเสมอ
use super::args::{VideoJob, known};
use super::codecs::{Codec, making};
use super::containers::{self, Container};
use super::exe::check::{check_exe, check_keys};
use super::picture::Borders;
use super::problems_device::check_device;
use super::problems_params::check_params;
use super::problems_picture::check_picture;
use super::problems_tracks::{check_extras, check_size, check_split, check_tracks};
use super::problems_view::check_view;
use super::problems_zones::check_zones;
use super::size::planned_kbps;
use super::source::SourceInfo;
use super::spec::{EncodeJob, Problem, Rate};
use super::{target, tracks};
use crate::scene::SceneJob;
use crate::vencode::choice::{Hdr, RateMode};
use crate::vencode::text::fps_text;

/// รายการที่สะสมระหว่างไล่
#[derive(Default)]
pub(super) struct Found(Vec<Problem>);

impl Found {
    pub(super) fn block(&mut self, field: &str, text: impl Into<String>) {
        self.add(field, true, text.into());
    }
    pub(super) fn tell(&mut self, field: &str, text: impl Into<String>) {
        self.add(field, false, text.into());
    }
    fn add(&mut self, field: &str, block: bool, text: String) {
        self.0.push(Problem {
            field: field.into(),
            block,
            text,
        });
    }
}

pub fn problems(job: &EncodeJob, src: &SourceInfo) -> Vec<Problem> {
    let mut f = Found::default();
    let (codec, container) = match known(&job.spec) {
        Ok(k) => k,
        Err(e) => {
            f.block("video.encoder", e);
            return f.0;
        }
    };
    // ไม่มีตัวเข้ารหัสให้ใช้ ข้ออื่นไล่ไม่ได้
    if !check_exe(&mut f, job, codec) {
        return f.0;
    }
    check_box(&mut f, job, src, codec, container);
    check_cut(&mut f, job, src, codec);
    if codec.is_copy() {
        check_copy(&mut f, job);
        if src.video.codec == "vvc" && src.is_mkv() {
            f.block(
                "video.encoder",
                "ffmpeg ที่แนบมาคัดลอกภาพ H.266 จาก MKV แล้วเวลาของเฟรมเพี้ยน เลือกตัวเข้ารหัสแทน",
            );
        }
    } else {
        check_rate(&mut f, job, codec);
        check_aim(&mut f, job, src);
        check_params(&mut f, job, codec);
        if codec.ways.drops_still {
            f.tell(
                "video.encoder",
                format!(
                    "{} ทิ้งเฟรมที่ภาพนิ่งสนิท หนังที่มีภาพนิ่งจะได้เฟรมไม่ครบแล้วแปลงไม่ผ่านตอนจบ เลือกตัวเข้ารหัสอื่นจะแน่กว่า",
                    codec.label
                ),
            );
        }
    }
    let video = VideoJob::new(job, src);
    match &video {
        Ok(v) if !codec.is_copy() => {
            check_picture(&mut f, job, v);
            check_keys(&mut f, v);
        }
        Ok(_) => {}
        Err(e) => f.block(format_field(codec, job, src), e.as_str()),
    }
    check_zones(&mut f, job, codec, video.as_ref().ok());
    let t = tracks::resolve(job, src, container);
    if let Ok(v) = &video {
        // ตั้งขนาดไฟล์ไว้ บิตเรตของภาพรู้ได้หลังหักเสียงกับซับ คิดไม่ได้มีคำเตือนของตัวเองแล้ว (check_size)
        let kbps = planned_kbps(job, src, &t).unwrap_or(0);
        check_device(&mut f, v, kbps);
        check_view(&mut f, job, v);
    }
    check_tracks(&mut f, job, src, container, &t);
    check_extras(&mut f, job, src, container);
    check_split(&mut f, job, container);
    if job.spec.video.rate.mode == RateMode::Size && codec.takes(&RateMode::Size) {
        check_size(&mut f, job, src, &t, video.as_ref().ok());
    }
    check_words(&mut f, job);
    // ข้อที่เริ่มไม่ได้ขึ้นก่อน
    f.0.sort_by_key(|p| !p.block);
    f.0
}

/// ทางเลือกที่โปรแกรมรุ่นนี้ไม่รู้จัก มาจากไฟล์ชุดที่แก้มือหรือรุ่นใหม่กว่า · ปล่อยผ่านแล้วค่านั้นไม่มีผลโดยไม่มีใครรู้
fn check_words(f: &mut Found, job: &EncodeJob) {
    let (video, picture) = (&job.spec.video, &job.spec.picture);
    let filters = &picture.filters;
    let strange = [
        ("video.hdr", video.hdr.unknown()),
        ("audio.mode", job.spec.audio.mode.unknown()),
        ("picture.aspectFit", picture.aspect_fit.unknown()),
        ("picture.filters.scan", filters.scan.unknown()),
        ("picture.filters.deint", filters.deint.unknown()),
        ("picture.filters.fps", filters.fps.mode.unknown()),
    ];
    for (field, word) in strange {
        if let Some(word) = word {
            f.block(field, format!("ไม่รู้จักค่า {word} เลือกค่าที่ต้องการใหม่"));
        }
    }
}

fn check_box(
    f: &mut Found,
    job: &EncodeJob,
    src: &SourceInfo,
    codec: &Codec,
    container: &Container,
) {
    // คัดลอกภาพ ดูจากชนิดของต้นฉบับ
    let kind = if codec.is_copy() {
        making(&src.video.codec)
    } else {
        Some(codec)
    };
    let name = kind.map_or_else(|| src.video.codec.to_uppercase(), |k| k.format.to_string());
    if container.id == "raw" {
        match kind {
            Some(k) if !k.raw_ext.is_empty() => {
                if !src.audio.is_empty() || !src.subs.is_empty() {
                    f.tell("container", "วิดีโอล้วนมีแค่ภาพ เสียง ซับ และบทไม่ไปด้วย");
                }
                f.tell(
                    "container",
                    format!(
                        "วิดีโอล้วนไม่จดเวลาของเฟรม ตอนครอบกลับเป็นกล่องไฟล์ต้องบอกเฟรมเรต {}",
                        fps_text(src.video.fps)
                    ),
                );
            }
            Some(k) => f.block("container", format!("{name} {}", k.raw_why)),
            None => f.block("container", format!("{name} แยกเป็นวิดีโอล้วนไม่ได้")),
        }
        return;
    }
    let fits = match kind {
        Some(k) => k.containers.contains(&container.id),
        // ชนิดเก่าที่โปรแกรมไม่ได้ทำ คัดลอกได้เฉพาะ MKV
        None => container.id == "mkv",
    };
    if !fits {
        let can: Vec<&str> = kind.map_or_else(|| vec!["mkv"], |k| k.containers.to_vec());
        let can: Vec<&str> = can
            .into_iter()
            .filter_map(containers::find)
            .map(|c| c.label)
            .collect();
        f.block(
            "container",
            format!(
                "ภาพ {name} ใส่ใน {} ไม่ได้ เลือกได้ {}",
                container.label,
                can.join(" ")
            ),
        );
    }
    let gap = src
        .audio
        .first()
        .map_or(0.0, |a| (a.start - src.video.first).abs());
    if !container.keeps_start() && gap > 0.5 / src.video.fps.max(1.0) && job.cut.is_none() {
        f.block(
            "container",
            format!(
                "ภาพกับเสียงของไฟล์นี้เริ่มไม่พร้อมกัน {:.2} วินาที ซึ่ง {} เก็บไม่ได้ เสียงจะไม่ตรงภาพ เลือก MOV หรือ MKV",
                gap, container.label
            ),
        );
    }
}

fn check_cut(f: &mut Found, job: &EncodeJob, src: &SourceInfo, codec: &Codec) {
    let Some([from, to]) = job.cut else { return };
    if !(from.is_finite() && to.is_finite()) || from < 0.0 || to <= from {
        f.block("cut", "ช่วงที่ตัดไม่ถูก เวลาจบต้องอยู่หลังเวลาเริ่ม");
    } else if src.duration > 0.0 && from >= src.duration {
        f.block("cut", "ช่วงที่ตัดเริ่มหลังจบเรื่อง");
    }
    if codec.is_copy() {
        f.block(
            "cut",
            "คัดลอกภาพเดิมเริ่มได้เฉพาะที่เฟรมหลัก จึงตัดตรงเฟรมที่เลือกไม่ได้ เลือกตัวเข้ารหัสก่อน",
        );
    }
}

fn check_copy(f: &mut Found, job: &EncodeJob) {
    let s = &job.spec;
    let touched = s.video.hdr == Hdr::Sdr
        || s.video.keys_at_chapters
        || s.video.color != Default::default()
        || s.picture.short > 0
        || !s.picture.aspect.is_empty()
        || job.crop.is_some_and(Borders::any)
        || job.burn.is_some()
        || s.picture.filters.any()
        || s.picture.filters.rotate != 0
        || !s.picture.filters.flip.is_empty()
        || s.picture.filters.pad.any();
    if touched {
        f.block(
            "video.encoder",
            "คัดลอกภาพเดิมแก้ภาพ สี หรือเฟรมหลักไม่ได้ เลือกตัวเข้ารหัสก่อน",
        );
    }
}

fn check_rate(f: &mut Found, job: &EncodeJob, codec: &Codec) {
    let r = &job.spec.video.rate;
    if !codec.takes(&r.by()) {
        let why = match codec.rates {
            [RateMode::Fixed] => "ขนาดไฟล์มากับ profile ตั้งคุณภาพแยกไม่ได้",
            [RateMode::Lossless] => "เป็นแบบไม่เสียคุณภาพอย่างเดียว ตั้งคุณภาพไม่ได้",
            _ if r.mode == RateMode::Lossless => "ไม่มีโหมด lossless ที่ภาพตรงทุกจุดจริง",
            _ => "คุมคุณภาพแบบนี้ไม่ได้",
        };
        f.block("video.rate.mode", format!("{} {why}", codec.label));
        return;
    }
    match &r.mode {
        RateMode::Crf => {
            if let Some(why) = codec.crf.refuses(codec.label, r.crf) {
                f.block("video.rate.crf", why);
            }
        }
        RateMode::Bitrate if r.kbps == 0 => f.block("video.rate.kbps", "ยังไม่ได้ใส่บิตเรต"),
        RateMode::Size if r.size_mb.is_nan() || r.size_mb <= 0.0 => {
            f.block("video.rate.sizeMb", "ยังไม่ได้ใส่ขนาดไฟล์");
        }
        _ => {}
    }
    if r.max_kbps > 0 && !matches!(r.mode, RateMode::Lossless | RateMode::Fixed) {
        if !codec.caps.contains(&r.by()) {
            f.block(
                "video.rate.maxKbps",
                format!("{} ตั้งเพดานบิตเรตกับวิธีคุมคุณภาพนี้ไม่ได้", codec.label),
            );
        } else if r.mode == RateMode::Bitrate && r.max_kbps < r.kbps {
            f.block("video.rate.maxKbps", "เพดานบิตเรตต่ำกว่าบิตเรตที่ตั้งไว้");
        }
    }
    if matches!(r.mode, RateMode::Bitrate | RateMode::Size) && r.passes > codec.passes {
        f.tell(
            "video.rate.passes",
            format!("{} ทำได้สูงสุด {} รอบ จะทำเท่านี้", codec.label, codec.passes),
        );
    }
}

/// คะแนนที่ตั้ง (แผน encode ชั้น 4.3)
fn check_aim(f: &mut Found, job: &EncodeJob, src: &SourceInfo) {
    let Rate { mode, score, .. } = &job.spec.video.rate;
    if *mode != RateMode::Score {
        return;
    }
    if matches!(job.scene, Some(SceneJob::Join(_))) {
        f.block(
            "video.rate.mode",
            "รวมหลายฉากเป็นไฟล์เดียวยังตั้งคะแนนไม่ได้ แต่ละฉากต้องใช้ค่าคุณภาพไม่เท่ากัน เลือกล็อกคุณภาพแทน",
        );
    }
    let Some(aim) = score else {
        return f.block("video.rate.score", "ยังไม่ได้ตั้งคะแนนที่อยากได้");
    };
    let hdr = src.video.is_hdr() && job.spec.video.hdr != Hdr::Sdr;
    if let Some(why) = target::refuses(aim.kind, aim.value, hdr) {
        f.block("video.rate.score", why);
    }
}

/// บิตหรือสีที่เก็บไม่ได้ ชี้ช่องที่ผิด
fn format_field(codec: &Codec, job: &EncodeJob, src: &SourceInfo) -> &'static str {
    let v = &job.spec.video;
    if v.rate.mode == RateMode::Lossless {
        "video.rate.mode"
    } else if v.bits > 0 && !codec.bits.contains(&v.bits) {
        "video.bits"
    } else if v.chroma.is_empty() && !codec.bits.contains(&src.video.bits) {
        "video.encoder"
    } else {
        "video.chroma"
    }
}

#[cfg(test)]
#[path = "problems_tests.rs"]
mod tests;
