//! แทร็กเสียงกับซับของไฟล์ใหม่ จากกฎของชุดกับที่ผู้ใช้เลือกรายแทร็ก (BUGS ข้อ 1068 · รายงานข้อ 18.3.1 18.2.5)
//! ผลของไฟล์นี้ใช้ทั้งตอนไล่ค่าที่ขัดกัน (problems.rs) ตอนคิดขนาด (size.rs) และตอนทำจริง จึงตรงกันเสมอ
use super::containers::Container;
use super::source::{AudioTrack, SourceInfo, SubTrack};
use super::spec::{AudioRule, EncodeJob};
use crate::audio::encode::EncodeSpec as AudioSpec;
use crate::media::lang;

/// แทร็กเสียงหนึ่งแทร็กในไฟล์ใหม่ เรียงตามลำดับที่จะอยู่ในไฟล์
#[derive(Clone, Debug, PartialEq)]
pub struct AudioOut<'a> {
    pub src: &'a AudioTrack,
    /// ไม่มีคือคัดลอก
    pub convert: Option<AudioSpec>,
    pub title: String,
    pub default: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub struct SubOut<'a> {
    pub src: &'a SubTrack,
    /// copy mov_text webvtt
    pub codec: &'static str,
}

#[derive(Default, Debug)]
pub struct Tracks<'a> {
    pub audio: Vec<AudioOut<'a>>,
    pub subs: Vec<SubOut<'a>>,
    /// เสียงที่คัดลอกลงกล่องนี้ไม่ได้ · ต้องให้ผู้ใช้เลือกเอง ไม่ทิ้งเงียบ ๆ
    pub stuck_audio: Vec<&'a AudioTrack>,
    /// แทร็กเดิมของคู่ที่แปลงแล้วเก็บเดิมด้วย แต่กล่องใส่ของเดิมไม่ได้ · ยังมีเสียงที่แปลงอยู่ จึงแค่บอก
    pub lost_pairs: Vec<&'a AudioTrack>,
    pub lost_subs: Vec<&'a SubTrack>,
}

/// ชื่อชนิดเสียงของไฟล์ที่แปลงแล้วตามที่ ffprobe เห็น · pcm ระบบเสียงเดิมยังไม่มี งานตัดต่อต้องใช้ จึงทำเองใน sound.rs
pub fn converted_codec(spec: &AudioSpec, src: &AudioTrack) -> &'static str {
    if spec.codec != "pcm" {
        return spec.probe_codec();
    }
    match pcm_bits(spec, src) {
        16 => "pcm_s16le",
        _ => "pcm_s24le",
    }
}

pub fn pcm_bits(spec: &AudioSpec, src: &AudioTrack) -> u32 {
    match spec.bits.or(src.bits) {
        Some(b) if b <= 16 => 16,
        _ => 24,
    }
}

/// เสียงที่แผ่นบลูเรย์กับดีวีดีเก็บแบบเฉพาะ อยู่นอกแผ่นต้องเปลี่ยนเป็น PCM ธรรมดา ค่าเสียงเท่าเดิมทุกตัว
pub fn disc_pcm(codec: &str) -> bool {
    matches!(codec, "pcm_bluray" | "pcm_dvd")
}

fn fits(container: &Container, a: &AudioTrack) -> bool {
    container.takes_audio(&a.codec)
}

pub fn resolve<'a>(job: &EncodeJob, src: &'a SourceInfo, container: &Container) -> Tracks<'a> {
    let mut t = Tracks::default();
    if container.id == "raw" {
        return t;
    }
    let pick = |stream: u64| job.tracks.iter().find(|p| p.stream == stream);
    for a in &src.audio {
        let picked = pick(a.stream);
        if picked.is_some_and(|p| !p.keep) {
            continue;
        }
        let rule = picked
            .and_then(|p| p.audio.as_ref())
            .unwrap_or(&job.spec.audio);
        add_audio(&mut t, a, rule, container);
    }
    for s in &src.subs {
        if !pick(s.stream).map_or(job.spec.subs, |p| p.keep) {
            continue;
        }
        match container.sub_codec(&s.codec, s.text) {
            Some(codec) => t.subs.push(SubOut { src: s, codec }),
            None => t.lost_subs.push(s),
        }
    }
    t
}

fn add_audio<'a>(t: &mut Tracks<'a>, a: &'a AudioTrack, rule: &AudioRule, container: &Container) {
    let copy = |default| AudioOut {
        src: a,
        convert: None,
        title: a.tag.title.clone(),
        default,
    };
    match rule.mode.as_str() {
        "none" => {}
        "convert" => {
            // คู่ที่มีทั้งสองแทร็ก ชื่อต้องต่างกัน ไม่งั้นเลือกในเครื่องเล่นไม่ถูก
            let title = if rule.also_copy {
                format!("{} {}", a.tag.title, rule.spec.codec.to_uppercase())
                    .trim()
                    .to_string()
            } else {
                a.tag.title.clone()
            };
            t.audio.push(AudioOut {
                src: a,
                convert: Some(rule.spec.clone()),
                title,
                default: a.tag.default,
            });
            if rule.also_copy {
                if fits(container, a) {
                    t.audio.push(copy(false));
                } else {
                    t.lost_pairs.push(a);
                }
            }
        }
        _ if fits(container, a) => t.audio.push(copy(a.tag.default)),
        _ => t.stuck_audio.push(a),
    }
}

/// ชื่อแทร็กให้คนอ่าน เช่น เสียงที่ 2 ภาษาญี่ปุ่น ชนิด TRUEHD
pub fn audio_label(src: &SourceInfo, a: &AudioTrack) -> String {
    let n = src.audio.iter().position(|x| x.stream == a.stream);
    label("เสียง", n, &a.tag.lang, &a.codec)
}

pub fn sub_label(src: &SourceInfo, s: &SubTrack) -> String {
    let n = src.subs.iter().position(|x| x.stream == s.stream);
    label("ซับ", n, &s.tag.lang, &s.codec)
}

fn label(kind: &str, n: Option<usize>, code: &str, codec: &str) -> String {
    let lang = lang::thai(code).map_or_else(String::new, |name| {
        // ภาษาที่ตารางไม่รู้จักได้รหัสกลับมา เว้นวรรคก่อนตัวอังกฤษ
        let gap = if name.is_ascii() { " " } else { "" };
        format!(" ภาษา{gap}{name}")
    });
    let codec = match codec {
        "hdmv_pgs_subtitle" => "PGS".to_string(),
        "dvd_subtitle" => "VobSub".into(),
        "dvb_subtitle" => "DVB".into(),
        "subrip" => "SRT".into(),
        c => c.trim_start_matches("lib").to_uppercase(),
    };
    format!("{kind}ที่ {}{lang} ชนิด {codec}", n.map_or(0, |n| n + 1))
}

#[cfg(test)]
#[path = "tracks_tests.rs"]
mod tests;
