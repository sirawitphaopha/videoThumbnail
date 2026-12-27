//! ค่าที่ขัดกันเรื่องภาพ ชนิดภาพ บิต สี HDR lossless และเฟรมเรตแปรผัน (BUGS ข้อ 1068 1074) · แยกจาก problems.rs ตอนเพิ่มตัวกรอง
//! ตัวกรอง ขอบ และซับที่ฝังอยู่ problems_filters.rs
use super::args::VideoJob;
use super::codecs::{Format, chroma_label, chroma_step};
use super::dynamic::plan::{self, Fate};
use super::problems::Found;
use super::problems_filters::check_filters;
use super::source::SourceInfo;
use super::spec::EncodeJob;
use super::timing::Timing;
use crate::vencode::choice::{Hdr, RateMode};
use crate::vencode::text::fps_text;

pub(super) fn check_picture(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    check_hdr(f, job, v);
    check_label(f, v);
    check_light(f, job, v);
    let src = v.src;
    let exact = job.spec.video.rate.mode == RateMode::Lossless;
    if exact {
        check_exact(f, job, v);
    } else {
        check_loss(f, &v.format, src);
    }
    check_filters(f, job, v);
    if let Some(profile) = v.codec.missing_profile(&job.spec.video, &v.format) {
        f.tell(
            "params.profile",
            format!(
                "{} ต้องมี profile ยังไม่ได้เลือก โปรแกรมใช้ {profile} ตามบิตกับสีของภาพ",
                v.codec.label
            ),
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
    if r.mode == RateMode::Bitrate
        && r.max_kbps == 0
        && let Some((max, _)) = v.ceiling(r.kbps)
    {
        f.tell(
            "video.rate.kbps",
            format!("บิตเรตต่ำเมื่อเทียบกับขนาดภาพ โปรแกรมใส่เพดาน {max} kbps ให้ กันฉากเดียวใช้บิตจนหมด"),
        );
    }
    let p = &job.spec.picture;
    let out = v.picture().size();
    if p.short > out.short() && !p.aspect.is_empty() && !p.filters.enlarge {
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
    // เก็บสีแบบเฉพาะของ Dolby ถอดแบบธรรมดาแล้วภาพเป็นม่วงเขียว
    if plan::own_colors(&src.dv)
        && let Some(row) = plan::rows(v)
            .into_iter()
            .find(|r| r.kind == "dv" && r.fate == Fate::Drop)
    {
        f.block(
            "video.hdr",
            format!(
                "{} ไม่มีภาพ HDR10 ข้างใน ต้องเก็บ Dolby Vision ไว้ ไม่งั้นสีเพี้ยนทั้งเรื่อง ตอนนี้เก็บไม่ได้เพราะ{}",
                row.name, row.why
            ),
        );
        return;
    }
    if job.spec.video.hdr == Hdr::Sdr {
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
    // เก็บ Dolby Vision กับ HDR10+ ได้ไหมขึ้นใต้ตัวเลือก HDR กับป้ายในคิวแล้ว (venc_dynamic) ไม่บอกซ้ำตรงนี้
}

/// ป้าย HDR ไม่มีที่อยู่ในไฟล์ใหม่ ตัวตรวจท้ายงานไม่รับ จึงบอกก่อนเริ่ม ไม่ใช่หลังแปลงจบทั้งเรื่อง (BUGS ข้อ 1235)
fn check_label(f: &mut Found, v: &VideoJob) {
    let hdr = matches!(v.transfer(), "smpte2084" | "arib-std-b67");
    if hdr && !v.codec.is_copy() && v.codec.hdr && !v.codec.colors && !v.container.colors {
        f.block(
            "container",
            format!(
                "{} ไม่มีที่จดว่า {} เป็นภาพ HDR เปิดแล้วสีจะซีดทั้งเรื่อง เลือก MKV หรือแปลงเป็นภาพธรรมดา",
                v.container.label, v.codec.label
            ),
        );
    }
}

/// ป้ายบอกจอว่าภาพนี้สว่างแบบไหน แก้ป้ายไม่ได้แก้ภาพ ป้ายไม่ตรงภาพแล้วสีซีดหรือจ้าทั้งเรื่อง (AUDIT encode ข้อ 4)
/// ต้นฉบับไม่ได้บอกไว้ คนตั้งอาจกำลังแก้ให้ถูก ไม่เตือน
fn check_light(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    let kind = |transfer: &str| match transfer {
        "smpte2084" => "HDR แบบ PQ",
        "arib-std-b67" => "HDR แบบ HLG",
        _ => "ภาพธรรมดา",
    };
    let told = job.spec.video.color.transfer.as_str();
    let film = v.src.video.transfer.as_str();
    if told.is_empty() || film.is_empty() || v.codec.is_copy() {
        return;
    }
    let real = if v.picture().sdr_steps().is_empty() {
        kind(film)
    } else {
        kind("bt709")
    };
    if kind(told) != real {
        let field = format!("params.{}", v.named("color.transfer"));
        f.tell(
            &field,
            format!(
                "ป้ายสีที่ตั้งไว้ {told} บอกจอว่าเป็น{} แต่ภาพที่จะได้เป็น{real} สีจะเพี้ยนทั้งเรื่อง เว้นว่างไว้โปรแกรมใช้ตามต้นฉบับ",
                kind(told)
            ),
        );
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
    if v.picture().touched() {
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
    let (had, kept) = (chroma_step(&v.chroma), chroma_step(&format.chroma));
    let coarser = kept.0 > had.0 || kept.1 > had.1;
    if coarser && v.chroma != "gray" {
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
