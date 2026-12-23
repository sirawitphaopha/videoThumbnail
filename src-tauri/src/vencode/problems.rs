//! ไล่ค่าที่ใช้ด้วยกันไม่ได้ก่อนเริ่ม พร้อมเหตุผลเป็นประโยค (BUGS ข้อ 1068 · รายงานข้อ 8.3 10.3 11.5 12.10 18.3.4 18.6.1)
//! block คือเริ่มไม่ได้จนกว่าจะแก้ ที่เหลือเป็นเรื่องที่ควรรู้ก่อนรอหลายชั่วโมง · field ชี้ช่องบนหน้าจอ
//! 🔴 ห้ามปล่อยให้สีซีด บิตหาย หรือแทร็กหายเงียบ ๆ ต้องมีข้อความที่นี่ก่อนเสมอ
use super::args::{VideoJob, known};
use super::codecs::{Codec, Format, chroma_label, making};
use super::containers::{self, Container};
use super::problems_tracks::{check_extras, check_size, check_tracks};
use super::source::SourceInfo;
use super::spec::{EncodeJob, Problem};
use super::timing::Timing;
use super::{filters, params, tracks};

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
    check_box(&mut f, job, src, codec, container);
    check_cut(&mut f, job, src, codec);
    if codec.is_copy() {
        check_copy(&mut f, job);
    } else {
        check_rate(&mut f, job, codec);
        check_params(&mut f, job, codec);
        match VideoJob::new(job, src) {
            Ok(v) => check_picture(&mut f, job, &v),
            Err(e) => f.block(format_field(codec, job, src), e),
        }
    }
    let t = tracks::resolve(job, src, container);
    check_tracks(&mut f, job, src, container, &t);
    check_extras(&mut f, job, src, container);
    if job.spec.video.rate.mode == "size" && codec.takes("size") {
        check_size(&mut f, job, src, &t);
    }
    // ข้อที่เริ่มไม่ได้ขึ้นก่อน
    f.0.sort_by_key(|p| !p.block);
    f.0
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
    let touched = s.video.hdr == "sdr"
        || s.video.keys_at_chapters
        || s.video.color != Default::default()
        || s.picture.short > 0
        || !s.picture.aspect.is_empty();
    if touched {
        f.block(
            "video.encoder",
            "คัดลอกภาพเดิมแก้ภาพ สี หรือเฟรมหลักไม่ได้ เลือกตัวเข้ารหัสก่อน",
        );
    }
}

fn check_rate(f: &mut Found, job: &EncodeJob, codec: &Codec) {
    let r = &job.spec.video.rate;
    if !codec.takes(&r.mode) {
        let why = match codec.rates {
            ["fixed"] => "ขนาดไฟล์มากับ profile ตั้งคุณภาพแยกไม่ได้",
            ["lossless"] => "เป็นแบบไม่เสียคุณภาพอย่างเดียว ตั้งคุณภาพไม่ได้",
            _ if r.mode == "lossless" => "ไม่มีโหมด lossless ที่ภาพตรงทุกจุดจริง",
            _ => "คุมคุณภาพแบบนี้ไม่ได้",
        };
        f.block("video.rate.mode", format!("{} {why}", codec.label));
        return;
    }
    let range = codec.crf;
    match r.mode.as_str() {
        "crf" if !(range.min..=range.max).contains(&r.crf) => f.block(
            "video.rate.crf",
            format!(
                "ค่าคุณภาพของ {} ต้องอยู่ระหว่าง {} ถึง {}",
                codec.label, range.min, range.max
            ),
        ),
        "bitrate" if r.kbps == 0 => f.block("video.rate.kbps", "ยังไม่ได้ใส่บิตเรต"),
        "size" if r.size_mb.is_nan() || r.size_mb <= 0.0 => {
            f.block("video.rate.sizeMb", "ยังไม่ได้ใส่ขนาดไฟล์");
        }
        _ => {}
    }
    if r.max_kbps > 0 && !matches!(r.mode.as_str(), "lossless" | "fixed") {
        if !codec.caps.contains(&r.mode.as_str()) {
            f.block(
                "video.rate.maxKbps",
                format!("{} ตั้งเพดานบิตเรตกับวิธีคุมคุณภาพนี้ไม่ได้", codec.label),
            );
        } else if r.mode == "bitrate" && r.max_kbps < r.kbps {
            f.block("video.rate.maxKbps", "เพดานบิตเรตต่ำกว่าบิตเรตที่ตั้งไว้");
        }
    }
    if matches!(r.mode.as_str(), "bitrate" | "size") && r.passes > codec.passes {
        f.tell(
            "video.rate.passes",
            format!("{} ทำได้สูงสุด {} รอบ จะทำเท่านี้", codec.label, codec.passes),
        );
    }
}

fn check_params(f: &mut Found, job: &EncodeJob, codec: &Codec) {
    let v = &job.spec.video;
    for (name, why) in params::refused(codec, &v.params) {
        f.block(
            &format!("video.params.{name}"),
            format!("{name} ใช้ไม่ได้ {why}"),
        );
    }
    if let Err(e) = params::split_extra(&v.extra) {
        f.block("video.extra", e);
    }
}

/// บิตหรือสีที่เก็บไม่ได้ ชี้ช่องที่ผิด
fn format_field(codec: &Codec, job: &EncodeJob, src: &SourceInfo) -> &'static str {
    let v = &job.spec.video;
    if v.rate.mode == "lossless" {
        "video.rate.mode"
    } else if v.bits > 0 && !codec.bits.contains(&v.bits) {
        "video.bits"
    } else if v.chroma.is_empty() && !codec.bits.contains(&src.video.bits) {
        "video.encoder"
    } else {
        "video.chroma"
    }
}

fn check_picture(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    check_hdr(f, job, v);
    let src = v.src;
    let exact = job.spec.video.rate.mode == "lossless";
    if exact {
        check_exact(f, job, v);
    } else {
        check_loss(f, &v.format, src);
    }
    if src.video.interlaced() {
        f.tell(
            "picture",
            "ต้นฉบับเป็นภาพสลับเส้น ไฟล์ใหม่จะเก็บเส้นหวีไว้ในภาพ ควรแก้ภาพสลับเส้นก่อนเข้ารหัส",
        );
    }
    if let Timing::Constant(rate) = v.timing
        && src.video.vfr
    {
        let who = if v.codec.vfr {
            v.container.label
        } else {
            v.codec.label
        };
        f.tell(
            "video.encoder",
            format!(
                "ต้นฉบับเฟรมเรตแปรผัน ซึ่ง {who} เก็บไม่ได้ จะทำเป็น {} เฟรมต่อวินาทีเท่ากันทั้งเรื่อง มีเฟรมซ้ำบ้าง",
                fps_text(rate.fps())
            ),
        );
    }
    let r = &job.spec.video.rate;
    if r.mode == "bitrate"
        && r.max_kbps == 0
        && let Some((max, _)) = v.ceiling(r.kbps)
    {
        f.tell(
            "video.rate.kbps",
            format!("บิตเรตต่ำเมื่อเทียบกับขนาดภาพ โปรแกรมใส่เพดาน {max} kbps ให้ กันฉากเดียวใช้บิตจนหมด"),
        );
    }
    let p = &job.spec.picture;
    let out = filters::out_size(p, &src.video, &v.format);
    if p.short > out.short() && !p.aspect.is_empty() {
        f.tell(
            "picture.short",
            format!(
                "ภาพที่ตัดแล้วเล็กกว่า {} โปรแกรมไม่ขยายภาพ จะได้ {} × {}",
                p.short, out.w, out.h
            ),
        );
    }
}

fn check_hdr(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    let src = &v.src.video;
    if !src.is_hdr() {
        return;
    }
    // โปรไฟล์ 5 เก็บสีแบบเฉพาะของ Dolby ถอดแบบธรรมดาแล้วภาพเป็นม่วงเขียว
    if src.dv.starts_with("5.") {
        f.block(
            "video.hdr",
            "Dolby Vision โปรไฟล์ 5 ไม่มีภาพ HDR10 ข้างใน เข้ารหัสตอนนี้สีจะเพี้ยนทั้งเรื่อง",
        );
        return;
    }
    if job.spec.video.hdr == "sdr" {
        return;
    }
    if v.format.bits < 10 {
        f.block(
            "video.hdr",
            format!(
                "ต้นฉบับเป็น HDR แต่ไฟล์ใหม่เป็น {} บิต สีจะซีด เลือกแปลงเป็นภาพธรรมดา หรือใช้ 10 บิต",
                v.format.bits
            ),
        );
    } else if !v.codec.hdr {
        f.block(
            "video.hdr",
            format!("{} เก็บข้อมูล HDR ไม่ได้ เลือกแปลงเป็นภาพธรรมดา", v.codec.label),
        );
    }
    match src.hdr.as_str() {
        "dv" => f.tell("video.hdr", "ไฟล์ใหม่จะเหลือ HDR10 ไม่มี Dolby Vision"),
        "hdr10plus" if v.codec.id != "x265" => {
            f.tell(
                "video.hdr",
                "ข้อมูล HDR10+ รายฉากอาจไม่ไปด้วย ไฟล์ใหม่จะเหลือ HDR10",
            );
        }
        _ => {}
    }
}

/// lossless ต้องได้ภาพเท่าต้นฉบับ อะไรที่แตะภาพทำให้คำนี้ไม่จริง
fn check_exact(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    if v.hides_full_range() && v.container.id != "mkv" {
        f.block(
            "container",
            "ต้นฉบับเป็นภาพช่วงเต็ม FFV1 เก็บแบบนี้ได้เฉพาะใน MKV กล่องอื่นสีจะเพี้ยน",
        );
    }
    let set = &job.spec.video;
    let ignored = (set.bits > 0 && set.bits != v.format.bits)
        || (!set.chroma.is_empty() && set.chroma != v.format.chroma);
    if ignored {
        f.tell(
            "video.bits",
            format!(
                "lossless ใช้ {} บิต {} เท่าต้นฉบับเสมอ ไม่ใช้ค่าที่ตั้งไว้",
                v.format.bits,
                chroma_label(&v.format.chroma)
            ),
        );
    }
    if filters::makes_sdr(set, &v.src.video)
        || filters::reshapes(&job.spec.picture, &v.src.video, &v.format)
    {
        f.tell(
            "video.rate.mode",
            "ภาพถูกแก้ก่อนเข้ารหัส ไฟล์ใหม่จึงไม่เท่าต้นฉบับทุกจุด และจะไม่ได้เทียบทุกเฟรมให้",
        );
    }
}

fn check_loss(f: &mut Found, format: &Format, src: &SourceInfo) {
    let v = &src.video;
    if format.bits < v.bits && !v.is_hdr() {
        f.tell(
            "video.bits",
            format!(
                "ต้นฉบับ {} บิต ไฟล์ใหม่ {} บิต การไล่สีจะหยาบลง",
                v.bits, format.bits
            ),
        );
    }
    let depth = |c: &str| match c {
        "444" | "rgb" => 3,
        "422" => 2,
        _ => 1,
    };
    if depth(&format.chroma) < depth(&v.chroma) {
        f.tell(
            "video.chroma",
            format!(
                "ต้นฉบับเก็บสีแบบ {} ไฟล์ใหม่ {} ขอบสีจะนุ่มลง",
                chroma_label(&v.chroma),
                chroma_label(&format.chroma)
            ),
        );
    }
}

/// ใส่จุลภาคคั่นหลักพัน 1440 เป็น 1,440
pub fn count_text(n: u64) -> String {
    let digits = n.to_string();
    let mut text = String::with_capacity(digits.len() + digits.len() / 3);
    for (i, d) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i).is_multiple_of(3) {
            text.push(',');
        }
        text.push(d);
    }
    text
}

/// เฟรมเรตให้คนอ่าน 23.976 29.97 25
pub fn fps_text(fps: f64) -> String {
    let s = format!("{fps:.3}");
    s.trim_end_matches('0').trim_end_matches('.').to_string()
}

#[cfg(test)]
#[path = "problems_tests.rs"]
mod tests;
