//! ที่มาของทุกอย่างที่ไม่ใช่ภาพ เสียง ซับ บท ข้อมูลเรื่อง (BUGS ข้อ 1068)
//! ปกติอ่านจากไฟล์ต้นทางตรง ๆ · สามกรณีต้องแยกออกมาเป็นไฟล์พักก่อน ให้ ffmpeg เป็นคนนับเวลาทั้งภาพและเสียง
//! ① ตัดช่วง ② ไฟล์ทีวีที่เวลากระโดดกลางเรื่อง ③ ปลายทางเป็น MKV แต่ต้นทางไม่ใช่
//! ข้อ ③ mkvmerge อ่าน MP4 แล้วเสียง AAC ช้าไป 21 มิลลิวินาที (ลองแล้ว) เพราะไม่ได้จดช่วงเงียบหัวไฟล์
use crate::app::finish::Trouble;
use std::path::{Path, PathBuf};

use super::args::{head, words};
use super::burn::lead;
use super::proc::{self, End, Progress};
use super::run::Work;
use super::source::TrackTag;
use super::tracks::{disc_pcm, pcm_bits};
use crate::app::finish::{ApplyProblem, fail};
use crate::app::outfile::ffprobe_json;

pub struct Rest {
    pub path: PathBuf,
    /// เลขสตรีมในต้นทาง กับเลขในไฟล์นี้ · ว่างคือใช้ต้นทางตรง ๆ เลขเดิม
    index: Vec<(u64, u64)>,
    /// เวลาในไฟล์นี้บวกค่านี้ได้เวลาในไฟล์ใหม่
    pub shift: f64,
    pub prepared: bool,
}

/// เวลาที่เผื่อไว้หัวไฟล์พักของช่วงที่ตัด แพ็กเก็ตเสียงที่คร่อมต้นช่วงเริ่มก่อน 0 เล็กน้อย
/// ไม่เผื่อแล้ว ffmpeg เลื่อนทั้งไฟล์ให้พ้นศูนย์เอง ภาพกับเสียงจะคลาดกันโดยไม่มีอะไรบอก
const HEAD: f64 = 1.0;
/// สั่ง ffmpeg อ่านเลยท้ายช่วงเท่านี้ แล้วตัดเองให้พอดี · แทร็กที่คัดลอกมันหยุดก่อนถึงท้ายได้เท่ากับที่เลื่อนเวลาไว้ เสียงท้ายช่วงเคยหายไปหนึ่งวินาที (BUGS ข้อ 1137)
const SPARE_SECS: f64 = HEAD + 2.0;

/// แทร็กที่ต้องเอามาจากต้นทาง เสียงก่อนซับ ไม่ซ้ำแม้ใช้สองครั้ง
fn wanted(w: &Work) -> Vec<Want> {
    let mut list: Vec<Want> = vec![];
    for a in &w.tracks.audio {
        if list.iter().all(|x| x.stream != a.src.stream) {
            let spec = crate::audio::encode::EncodeSpec::default();
            list.push(Want {
                stream: a.src.stream,
                kind: 'a',
                codec: if disc_pcm(&a.src.codec) {
                    if pcm_bits(&spec, a.src) == 16 {
                        "pcm_s16le"
                    } else {
                        "pcm_s24le"
                    }
                } else {
                    "copy"
                },
                start: a.src.start,
                tag: a.src.tag.clone(),
            });
        }
    }
    for s in &w.tracks.subs {
        list.push(Want {
            stream: s.src.stream,
            kind: 's',
            // ไฟล์พักเป็น MKV ซึ่งเก็บซับแบบของ MP4 ไม่ได้
            codec: if s.src.codec == "mov_text" {
                "srt"
            } else {
                "copy"
            },
            start: s.src.start,
            tag: s.src.tag.clone(),
        });
    }
    list
}

struct Want {
    stream: u64,
    kind: char,
    codec: &'static str,
    start: f64,
    tag: TrackTag,
}

/// ชื่อ ภาษา และป้ายของแทร็กลำดับ n ของชนิดนั้น สำหรับ ffmpeg
pub fn tag_args(kind: char, n: usize, tag: &TrackTag, title: &str, default: bool) -> Vec<String> {
    let mut flags: Vec<&str> = tag.flags.clone();
    if default {
        flags.insert(0, "default");
    }
    let flags = if flags.is_empty() {
        "0".to_string()
    } else {
        flags.join("+")
    };
    vec![
        format!("-metadata:s:{kind}:{n}"),
        format!("language={}", tag.lang),
        format!("-metadata:s:{kind}:{n}"),
        format!("title={title}"),
        format!("-disposition:{kind}:{n}"),
        flags,
    ]
}

impl Rest {
    /// ใช้ต้นทางตรง ๆ · MKV ไป MKV คงเวลาเดิมในไฟล์ไว้ ปลายทางอื่นเริ่มนับที่ 0
    fn direct(w: &Work) -> Self {
        let keep = w.video.container.id == "mkv" && w.src.is_mkv();
        Self {
            path: PathBuf::from(&w.src.path),
            index: vec![],
            shift: if keep { 0.0 } else { -w.src.start },
            prepared: false,
        }
    }

    /// ไฟล์กับเลขสตรีมที่จะอ่านแทร็กนี้
    pub fn input(&self, stream: u64) -> (&Path, u64) {
        let at = self
            .index
            .iter()
            .find(|(from, _)| *from == stream)
            .map_or(stream, |(_, to)| *to);
        (&self.path, at)
    }

    pub fn prepare(w: &Work, commands: &mut Vec<String>) -> Result<Self, ApplyProblem> {
        let c = w.video.container;
        let need =
            w.video.cut.is_some() || w.src.time_jumps() || (c.id == "mkv" && !w.src.is_mkv());
        let list = wanted(w);
        if c.id == "raw" || !need || list.is_empty() {
            return Ok(Self::direct(w));
        }
        let bad = |why: String| {
            fail(
                Trouble::Tool,
                "แยกเสียงกับซับไม่สำเร็จ",
                vec![why, w.untouched.into()],
            )
        };
        let out = w.scratch.file("partial-rest.mkv").map_err(bad)?;
        let args = prepare_args(w, &list, &out);
        commands.push(w.readable("ffmpeg", &args));
        let phase = "กำลังแยกเสียงกับซับ";
        w.meter.show(phase, w.meter.rest, 0.0, None, 0);
        let mut p = Progress::default();
        let end = proc::run(w.cx, w.scratch.cwd(), "ffmpeg", &args, &mut |l| {
            if p.read(l) {
                w.meter
                    .show(phase, w.meter.rest, p.secs / w.secs.max(0.1), None, 0);
            }
        })
        .map_err(bad)?;
        match end {
            End::Clean(_) => {}
            End::Flawed(log) => w.note_errors("แยกเสียงกับซับ", &log),
            End::Cancelled => return Err(w.stopped()),
            End::Failed(why) => return Err(bad(why.line())),
        }
        w.meter.finish(w.meter.rest);
        let index: Vec<(u64, u64)> = list
            .iter()
            .enumerate()
            .map(|(i, x)| (x.stream, i as u64))
            .collect();
        // ffmpeg เลื่อนเวลาให้เริ่มที่ 0 ตามแทร็กที่ใช้ ไม่ใช่ทั้งไฟล์ วัดจากไฟล์ที่ได้แม่นกว่าเดา
        let shift = match (w.video.cut, list.first()) {
            (None, Some(first)) => {
                let j = ffprobe_json(w.cx.tools, &out).map_err(bad)?;
                let got = j["streams"][0]["start_time"]
                    .as_str()
                    .and_then(|s| s.parse::<f64>().ok())
                    .unwrap_or(0.0);
                first.start - w.src.start - got
            }
            _ => -HEAD,
        };
        Ok(Self {
            path: out,
            index,
            shift,
            prepared: true,
        })
    }
}

/// ต้นทางของเสียง และของซับเมื่อตัดช่วง
fn inputs(w: &Work, subs: bool) -> Vec<String> {
    let src = ["-i".to_string(), w.src.path.clone()];
    let Some([from, to]) = w.video.cut else {
        return src.to_vec();
    };
    let head = ["-itsoffset".to_string(), HEAD.to_string()];
    let part = |at: f64, long: f64| {
        let mut a = head.to_vec();
        // สั่งไปที่ 0 แล้ว ffmpeg กระโดดไปเฟรมหลักแรกของภาพ ซับที่อยู่ก่อนหน้านั้นหายทั้งแทร็ก
        if at > 0.0 {
            a.extend(["-ss".into(), format!("{at:.6}")]);
        }
        a.extend(["-t".into(), format!("{:.6}", long + SPARE_SECS)]);
        a.extend(src.clone());
        a
    };
    let mut a = part(from, to - from);
    if subs {
        let from = subs_from(w, from);
        a.extend(part(from, to - from));
    }
    a
}

/// เริ่มอ่านซับที่วินาทีไหน เมื่อช่วงที่ตัดเริ่มที่ from
fn subs_from(w: &Work, from: f64) -> f64 {
    let text = w.tracks.subs.iter().any(|s| s.src.text);
    (from - lead(text)).max(0.0)
}

/// ตัดเสียงให้พอดีช่วง ก้อนที่คร่อมต้นหรือท้ายช่วงเก็บไว้ทั้งก้อน
fn trim_sound([from, to]: [f64; 2]) -> String {
    let end = HEAD + to - from;
    format!("noise=drop='lte((pts+duration)*tb,{HEAD})+gte(pts*tb,{end:.6})'")
}

/// ตัดซับให้พอดีช่วง ขึ้นค้างก่อนเริ่มให้เริ่มที่ต้นช่วง ค้างเลยท้ายให้จบที่ท้ายช่วง นอกช่วงทิ้ง
/// start คือที่เริ่มอ่านซับ
fn trim_subs(start: f64, [from, to]: [f64; 2]) -> String {
    let moved = from - start;
    let begin = moved + HEAD;
    let end = begin + to - from;
    format!(
        "noise=drop='lte((pts+duration)*tb,{begin:.6})+gte(pts*tb,{end:.6})',\
         setts=pts='max(PTS-{moved:.6}/TB,{HEAD}/TB)':dts='max(PTS-{moved:.6}/TB,{HEAD}/TB)':\
         duration='min(PTS+DURATION,{end:.6}/TB)-max(PTS,{begin:.6}/TB)'"
    )
}

fn prepare_args(w: &Work, list: &[Want], out: &Path) -> Vec<String> {
    let has_subs = list.iter().any(|x| x.kind == 's');
    let mut a = head();
    a.extend(inputs(w, has_subs));
    for x in list {
        let from = usize::from(x.kind == 's' && w.video.cut.is_some());
        a.extend(["-map".into(), format!("{from}:{}", x.stream)]);
    }
    a.extend(words("-map_metadata 0 -map_chapters"));
    a.push(if w.spec.chapters { "0" } else { "-1" }.into());
    a.extend(words("-c copy"));
    let (mut audio, mut subs) = (0, 0);
    for x in list {
        let n = if x.kind == 'a' { &mut audio } else { &mut subs };
        if x.codec != "copy" {
            a.extend([format!("-c:{}:{n}", x.kind), x.codec.into()]);
        }
        a.extend(tag_args(x.kind, *n, &x.tag, &x.tag.title, x.tag.default));
        *n += 1;
    }
    if let Some(cut) = w.video.cut {
        if audio > 0 {
            a.extend(["-bsf:a".into(), trim_sound(cut)]);
        }
        if subs > 0 {
            a.extend(["-bsf:s".into(), trim_subs(subs_from(w, cut[0]), cut)]);
        }
    }
    a.extend(words("-f matroska"));
    a.push(out.to_string_lossy().to_string());
    a
}

#[cfg(test)]
#[path = "rest_tests.rs"]
mod tests;
