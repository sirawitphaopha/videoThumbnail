//! ค่าที่ขัดกันเรื่องแทร็กเสียง ซับ ของแนบ และขนาดไฟล์ (BUGS ข้อ 1068) · แยกจาก problems.rs ที่ไล่เรื่องภาพ
use super::args::VideoJob;
use super::containers::Container;
use super::filters::Pace;
use super::problems::Found;
use super::size;
use super::source::SourceInfo;
use super::spec::EncodeJob;
use super::tracks::{Tracks, audio_label, converted_codec, sub_label};
use crate::vencode::choice::SoundMode;
use crate::vencode::text::count_text;

/// เล็กกว่านี้ไฟล์เดียวอาจไม่พอสำหรับเฟรมหลักสองเฟรมของภาพ 4K
const LEAST_SPLIT: u32 = 10;

pub(super) fn check_tracks(
    f: &mut Found,
    job: &EncodeJob,
    src: &SourceInfo,
    container: &Container,
    t: &Tracks,
) {
    if container.id == "raw" {
        return;
    }
    for a in &t.stuck_audio {
        f.block(
            "audio",
            format!(
                "{} ใส่ใน {} ไม่ได้ ต้องแปลงเสียง เอาออก หรือเลือก MKV",
                audio_label(src, a),
                container.label
            ),
        );
    }
    for a in t.audio.iter().filter(|a| a.convert.is_some()) {
        let Some(spec) = &a.convert else { continue };
        let codec = converted_codec(spec, a.src);
        if codec.is_empty() {
            f.block("audio", "ยังไม่ได้เลือกชนิดเสียงที่จะแปลง");
        } else if !container.takes_audio(codec) || matches!(codec, "ape" | "tak") {
            f.block(
                "audio",
                format!(
                    "เสียง {} ใส่ใน {} ไม่ได้",
                    spec.codec.to_uppercase(),
                    container.label
                ),
            );
        }
    }
    for a in &t.lost_pairs {
        f.tell(
            "audio",
            format!(
                "{} ใส่ใน {} ไม่ได้ จะเก็บแค่เสียงที่แปลง",
                audio_label(src, a),
                container.label
            ),
        );
    }
    for s in &t.lost_subs {
        f.tell(
            "subs",
            format!(
                "{} ใส่ใน {} ไม่ได้ ไฟล์ใหม่จะไม่มีซับนี้",
                sub_label(src, s),
                container.label
            ),
        );
    }
    let styled = t
        .subs
        .iter()
        .any(|s| s.codec != "copy" && matches!(s.src.codec.as_str(), "ass" | "ssa"));
    if styled {
        f.tell(
            "subs",
            format!(
                "ซับ ASS ใน {} เหลือแค่ตัวหนังสือ สี ฟอนต์ และตำแหน่งหายไป",
                container.label
            ),
        );
    }
    if !src.audio.is_empty() && t.audio.is_empty() && t.stuck_audio.is_empty() {
        let by_choice = job.spec.audio.mode == SoundMode::Mute || !job.tracks.is_empty();
        if by_choice {
            f.tell("audio", "ไฟล์ใหม่จะไม่มีเสียง");
        }
    }
}

/// แบ่งไฟล์ทำได้เฉพาะ MKV ตัวแบ่งคือ mkvmerge
pub(super) fn check_split(f: &mut Found, job: &EncodeJob, container: &Container) {
    let each = job.spec.split_mb;
    if each == 0 {
        return;
    }
    if container.id != "mkv" {
        f.block(
            "splitMb",
            format!("แบ่งไฟล์ได้เฉพาะ MKV ตอนนี้เลือก {}", container.label),
        );
    } else if each < LEAST_SPLIT {
        f.block("splitMb", format!("แบ่งไฟล์ละน้อยกว่า {LEAST_SPLIT} MB ไม่ได้"));
    }
}

/// บท ฟอนต์ ปก ที่กล่องเก็บไม่ได้
pub(super) fn check_extras(f: &mut Found, job: &EncodeJob, src: &SourceInfo, c: &Container) {
    if c.id == "raw" {
        return;
    }
    let s = &job.spec;
    if s.chapters && src.chapters > 0 && !c.chapters {
        f.tell("chapters", format!("{} เก็บบทไม่ได้ ไฟล์ใหม่จะไม่มีบท", c.label));
    }
    if s.fonts && src.fonts > 0 && !c.fonts {
        f.tell("fonts", format!("{} เก็บไฟล์แนบไม่ได้ ฟอนต์ไม่ไปด้วย", c.label));
    }
    if s.cover && src.cover && !c.cover {
        f.tell("cover", format!("{} เก็บปกไม่ได้ ไฟล์ใหม่จะไม่มีปก", c.label));
    }
    // เดิมบอกแค่ว่ามีหลายแทร็ก คนที่เปิดแผ่น UHD ตรง ๆ ไม่รู้ว่าเสีย Dolby Vision (AUDIT encode ข้อ 51)
    if src.dv_apart {
        f.tell(
            "video",
            "Dolby Vision ของไฟล์นี้อยู่ในแทร็กภาพที่แยกออกไป แปลงได้แทร็กแรกแทร็กเดียว ไฟล์ใหม่จะไม่มี Dolby Vision",
        );
    } else if src.videos > 1 {
        f.tell("video", "ไฟล์นี้มีภาพหลายแทร็ก จะแปลงแทร็กแรกแทร็กเดียว");
    }
}

/// v ไม่มีคืองานที่เริ่มไม่ได้อยู่แล้ว ใช้ขนาดของต้นฉบับแทน
pub(super) fn check_size(
    f: &mut Found,
    job: &EncodeJob,
    src: &SourceInfo,
    t: &Tracks,
    v: Option<&VideoJob>,
) {
    let known = size::known_bytes(src, t, job.cut);
    match size::video_kbps(job, src, known) {
        Err(e) => f.block("video.rate.sizeMb", e),
        Ok(kbps) => {
            let film = &src.video;
            let (w, h) = v.map_or((film.width, film.height), |v| {
                let size = v.picture().size();
                (size.w, size.h)
            });
            let pace = Pace::of(&job.spec.picture.filters, film);
            let pixels = f64::from(w) * f64::from(h) * pace.avg.max(1.0);
            // ต่ำกว่านี้ x264 กับ x265 ที่ 1080p เหลือแค่เค้าโครงของภาพ
            if pixels > 0.0 && f64::from(kbps) * 1000.0 / pixels < 0.012 {
                f.tell(
                    "video.rate.sizeMb",
                    format!("เหลือให้ภาพแค่ {kbps} kbps ภาพจะแตก ควรย่อขนาดภาพ ตัดให้สั้นลง หรือเพิ่มขนาดไฟล์"),
                );
            }
            let cap = job.spec.video.rate.max_kbps;
            if cap > 0 && cap < kbps {
                f.block(
                    "video.rate.maxKbps",
                    format!(
                        "ขนาดที่ตั้งต้องใช้บิตเรตราว {} kbps สูงกว่าเพดาน {} kbps เพิ่มเพดาน หรือลดขนาดไฟล์",
                        count_text(kbps.into()),
                        count_text(cap.into())
                    ),
                );
            }
        }
    }
}
