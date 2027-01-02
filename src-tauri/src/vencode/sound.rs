//! ขั้นแปลงเสียงของงาน encode ใช้ตัวแปลงเสียงตัวเดียวกับหน้าเสียงและซับ (BUGS ข้อ 1068 · รายงานข้อ 18.3.1)
//! ทำก่อนเข้ารหัสภาพ ตั้งค่าเสียงผิดจะรู้ในนาทีแรก ไม่ใช่หลังรอภาพหลายชั่วโมง และโหมดตั้งขนาดไฟล์รู้ขนาดเสียงจริง
//! PCM ของงานตัดต่อระบบเสียงเดิมยังไม่มี ใช้ขั้นถอดเสียงของ FLAC ซึ่งมีครบทั้งช่อง ความดัง และอัตราสุ่ม แล้วเก็บเป็น PCM แทนการส่งต่อ
use crate::app::finish::Trouble;
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use serde_json::Value;

use super::proc::{self, End};
use super::rest::Rest;
use super::run::Work;
use super::source::{AudioTrack, PROBE_TIMEOUT};
use super::tracks::{audio_label, pcm_bits};
use crate::app::finish::{ApplyProblem, fail};
use crate::app::outfile::ffprobe_json;
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::audio::encode::{self, Done, EncodeSpec as AudioSpec, EncoderInfo, loud};
use crate::vencode::text::size_of;

/// เสียงที่แปลงแล้ว
pub struct Sound {
    pub path: PathBuf,
    /// ต้องเลื่อนไปเท่าไหร่ให้ตรงกับไฟล์ใหม่ วินาที
    pub shift: f64,
    pub bytes: u64,
    /// เสียงแรกที่ถอดได้ช้ากว่าที่หัวไฟล์บอกกี่วินาที · WMA จดว่าเริ่มที่ 0 แต่ถอดได้จริงที่ 0.09
    pub lag: f64,
    /// ต้นฉบับมีช่วงที่ถอดไม่ได้ ไฟล์ใหม่ฟังแล้วอาจขาดทั้งที่ตัวไฟล์ดูสะอาด
    pub damaged: bool,
}

/// แปลงทุกแทร็กที่ตั้งให้แปลง เรียงตามลำดับใน tracks.audio เฉพาะตัวที่มี convert
pub fn convert_all(
    w: &Work,
    rest: &Rest,
    commands: &mut Vec<String>,
) -> Result<Vec<Sound>, ApplyProblem> {
    let todo: Vec<(&AudioTrack, &AudioSpec, f64)> = w
        .tracks
        .audio
        .iter()
        .filter_map(|a| Some((a.src, a.convert.as_ref()?, a.delay)))
        .collect();
    if todo.is_empty() {
        return Ok(vec![]);
    }
    // ถามรุ่นของตัวแปลงทุกตัวใช้ราวหนึ่งวินาที ใช้แต่ ffmpeg ไม่ต้องถาม
    let encoders = if todo.iter().all(|(_, s, _)| s.encoder == "ffmpeg") {
        vec![]
    } else {
        encode::status(w.cx.tools, w.cx.user_encoders)
    };
    let mut done = vec![];
    for (i, (track, spec, delay)) in todo.iter().enumerate() {
        let one = One {
            w,
            encoders: &encoders,
            track,
            spec,
            phase: format!(
                "กำลังแปลงเสียง {} จาก {} เป็น {}",
                i + 1,
                todo.len(),
                spec.codec.to_uppercase()
            ),
            n: i + 1,
        };
        done.push(one.convert(rest, *delay, commands)?);
        w.meter.finish(w.meter.audio);
    }
    Ok(done)
}

struct One<'a> {
    w: &'a Work<'a>,
    encoders: &'a [EncoderInfo],
    track: &'a AudioTrack,
    spec: &'a AudioSpec,
    phase: String,
    n: usize,
}

impl One<'_> {
    /// ชื่อที่บอกผู้ใช้ นับจากแทร็กในต้นฉบับ · n นับเฉพาะที่แปลง ใช้ตั้งชื่อไฟล์พัก (AUDIT encode ข้อ 62)
    fn name(&self) -> String {
        audio_label(self.w.src, self.track)
    }

    fn bad(&self, why: impl Into<String>) -> ApplyProblem {
        fail(
            Trouble::Tool,
            "แปลงเสียงไม่สำเร็จ",
            vec![why.into(), self.w.untouched.into()],
        )
    }

    fn show(&self, part: f64) {
        self.w
            .meter
            .show(&self.phase, self.w.meter.audio, part, None, 0);
    }

    fn convert(
        &self,
        rest: &Rest,
        delay: f64,
        commands: &mut Vec<String>,
    ) -> Result<Sound, ApplyProblem> {
        let (path, stream) = rest.input(self.track.stream);
        let (first, lag) = first_time(self.w.cx.tools, path, stream).map_err(|e| self.bad(e))?;
        let src = path.to_string_lossy().to_string();
        let mut spec = self.spec.clone();
        spec.src_rate = Some(self.track.rate);
        spec.src_float = self.track.codec.starts_with("pcm_f");
        self.show(0.0);
        if spec.loudnorm {
            let heard = loud::Heard {
                src: &src,
                stream,
                channels: Some(self.track.channels),
            };
            commands.push(loud::measure_text(&spec, heard));
            self.measure(&mut spec, heard)?;
        }
        let made = self.encode(&spec, &src, stream, commands)?;
        let sound = self.settle(made, first + rest.shift + delay, commands)?;
        Ok(Sound { lag, ..sound })
    }

    /// ความดังมาตรฐานวัดทั้งแทร็กก่อนหนึ่งรอบ รอบแปลงจะปรับเท่ากันทั้งเรื่อง
    fn measure(&self, spec: &mut AudioSpec, heard: loud::Heard) -> Result<(), ApplyProblem> {
        let r = loud::measure(
            &encode::dir_for(self.encoders, self.w.cx.tools, "ffmpeg"),
            spec,
            heard,
            Some(self.w.secs),
            self.w.cx.stop,
            &mut |p| self.show(p / 100.0 * 0.4),
        )
        .map_err(|e| self.bad(e))?;
        match r {
            loud::Measure::Cancelled => return Err(self.w.stopped()),
            loud::Measure::Silent => {
                spec.loudnorm = false;
                self.w
                    .note(format!("{} เงียบทั้งแทร็ก จึงไม่ได้ปรับความดัง", self.name()));
            }
            loud::Measure::Done(None) => self.w.note(format!(
                "{} วัดความดังไม่ได้ ปรับความดังมาตรฐานแบบผ่านเดียวแทน",
                self.name()
            )),
            loud::Measure::Done(m) => spec.loud_measured = m,
        }
        Ok(())
    }

    fn encode(
        &self,
        spec: &AudioSpec,
        src: &str,
        stream: u64,
        commands: &mut Vec<String>,
    ) -> Result<(PathBuf, bool), ApplyProblem> {
        let pcm = spec.codec == "pcm";
        let ext = if pcm { "mka" } else { spec.ext() };
        let out = self
            .w
            .scratch
            .file(&format!("partial-audio{}.{ext}", self.n))
            .map_err(|e| self.bad(e))?;
        let to = out.to_string_lossy().to_string();
        let channels = Some(self.track.channels);
        let plan = if pcm {
            pcm_plan(spec, self.track, src, stream, &to)
        } else {
            encode::build(spec, src, stream, &to, channels, self.track.bits)
        }
        .map_err(|e| self.bad(e))?;
        commands.push(self.w.scratch.readable(&encode::text_of(&plan.steps)));
        let from = if spec.loudnorm { 0.4 } else { 0.0 };
        let r = encode::run(
            &|name| encode::dir_for(self.encoders, self.w.cx.tools, name),
            &plan,
            Some(self.w.secs),
            self.w.cx.stop,
            &mut |p| self.show(from + p / 100.0 * (1.0 - from)),
        )
        .map_err(|e| self.bad(e))?;
        match r {
            Done::Ok => Ok((out, false)),
            Done::Flawed(flaws) => {
                self.w.note(format!(
                    "{} ของต้นฉบับมีจุดเสีย {} จุด ช่วงนั้นอาจเงียบหรือเพี้ยน จุดแรกคือ {}",
                    self.name(),
                    flaws.count,
                    flaws.first
                ));
                Ok((out, true))
            }
            Done::Cancelled => Err(self.w.stopped()),
            Done::Failed(m) => Err(self.bad(m)),
        }
    }

    /// ดูว่าเสียงในไฟล์ที่ได้เริ่มที่เวลาไหน แล้วคิดระยะเลื่อน
    /// MKV ผ่าน ffmpeg อีกรอบให้ช่วงเงียบหัวไฟล์ของ AAC กับ MP3 จดเป็น CodecDelay · mkvmerge อ่านตรงแล้วเสียงช้าไปราว 21 ถึง 50 มิลลิวินาที
    fn settle(
        &self,
        (made, damaged): (PathBuf, bool),
        at: f64,
        commands: &mut Vec<String>,
    ) -> Result<Sound, ApplyProblem> {
        let path =
            if self.w.video.container.id == "mkv" && made.extension().is_none_or(|e| e != "mka") {
                let boxed = self
                    .w
                    .scratch
                    .file(&format!("partial-audio{}.mka", self.n))
                    .map_err(|e| self.bad(e))?;
                let mut args = super::args::head();
                args.extend(["-i".into(), made.to_string_lossy().to_string()]);
                args.extend(super::args::words(
                    "-map 0:a:0 -map_metadata -1 -c copy -f matroska",
                ));
                args.push(boxed.to_string_lossy().to_string());
                commands.push(self.w.readable("ffmpeg", &args));
                match proc::run(
                    self.w.cx,
                    self.w.scratch.cwd(),
                    "ffmpeg",
                    &args,
                    &mut |_| {},
                )
                .map_err(|e| self.bad(e))?
                {
                    End::Clean(_) => {}
                    End::Flawed(log) => self.w.note_errors("ห่อเสียงที่แปลง", &log),
                    End::Cancelled => return Err(self.w.stopped()),
                    End::Failed(why) => return Err(self.bad(why.line())),
                }
                boxed
            } else {
                made
            };
        let start = start_of(self.w.cx.tools, &path).map_err(|e| self.bad(e))?;
        Ok(Sound {
            bytes: size_of(&path),
            path,
            shift: at - start,
            lag: 0.0,
            damaged,
        })
    }
}

/// ขั้นถอดเสียงของ FLAC เขียนลงไฟล์เป็น PCM แทนการส่งทางท่อ
fn pcm_plan(
    spec: &AudioSpec,
    track: &AudioTrack,
    src: &str,
    stream: u64,
    out: &str,
) -> Result<encode::Plan, String> {
    let as_flac = AudioSpec {
        codec: "flac".into(),
        encoder: "native".into(),
        ..spec.clone()
    };
    let mut plan = encode::build(&as_flac, src, stream, "-", Some(track.channels), track.bits)?;
    plan.steps.truncate(1);
    plan.piped = false;
    let decode = plan.steps.first_mut().ok_or("สร้างคำสั่งถอดเสียงไม่ได้")?;
    let at = decode
        .args
        .iter()
        .position(|a| a == "-c:a")
        .ok_or("สร้างคำสั่งถอดเสียงไม่ได้")?;
    decode.args.truncate(at);
    let kind = if pcm_bits(spec, track) == 16 {
        "pcm_s16le"
    } else {
        "pcm_s24le"
    };
    decode.args.extend(
        ["-c:a", kind, "-f", "matroska", "-n", out]
            .iter()
            .map(ToString::to_string),
    );
    plan.text = encode::text_of(&plan.steps);
    Ok(plan)
}

/// เวลาของเสียงแรกที่ถอดได้จริง กับที่ช้ากว่าหัวไฟล์ · หัวไฟล์นับช่วงเงียบที่ตัวเข้ารหัสเติมไว้ด้วย
fn first_time(tools: &Path, path: &Path, stream: u64) -> Result<(f64, f64), String> {
    let pick = stream.to_string();
    let mut args: Vec<OsString> = [
        "-v",
        "error",
        "-select_streams",
        &pick,
        "-read_intervals",
        "%+#20",
        "-show_entries",
        "frame=pts_time:stream=start_time",
        "-of",
        "json",
    ]
    .iter()
    .map(OsString::from)
    .collect();
    args.push(path.into());
    let out = run_tool_timeout(tools, "ffprobe", &args, PROBE_TIMEOUT)?;
    if !tool_succeeded("ffprobe", &out.status) {
        return Err("อ่านเวลาเริ่มของเสียงไม่ได้".into());
    }
    let j: Value = serde_json::from_slice(&out.stdout).map_err(|e| e.to_string())?;
    let secs = |v: &Value| v.as_str()?.parse::<f64>().ok();
    let first = j["frames"]
        .as_array()
        .into_iter()
        .flatten()
        .find_map(|f| secs(&f["pts_time"]))
        .ok_or("แทร็กเสียงนี้ถอดไม่ได้ ไฟล์อาจเสีย")?;
    let told = secs(&j["streams"][0]["start_time"]);
    Ok((first, told.map_or(0.0, |told| first - told)))
}

fn start_of(tools: &Path, path: &Path) -> Result<f64, String> {
    let j = ffprobe_json(tools, path)?;
    Ok(j["streams"][0]["start_time"]
        .as_str()
        .and_then(|s| s.parse().ok())
        .unwrap_or(0.0))
}
