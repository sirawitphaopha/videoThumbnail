//! อ่านไฟล์ต้นทางของงาน encode ให้ครบก่อนตั้งค่าหรือเริ่ม (BUGS ข้อ 1068) · อ่านอย่างเดียว ไม่แตะไฟล์
//! ① ffprobe บอกแทร็ก ② เฟรมแรกบอกข้อมูลจอ HDR10 กับเวลาเริ่มจริงของภาพ ③ สุ่มดูเวลาเฟรมหลายจุดทั้งเรื่องว่าเฟรมเรตคงที่ไหม
//! ข้อมูลจอของ HDR10 อยู่ในเฟรม ไม่อยู่ในหัวไฟล์เสมอ และ TS กับ DVD เริ่มด้วยเฟรมที่ถอดไม่ได้ จึงเชื่อหัวไฟล์อย่างเดียวไม่ได้
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;

use super::args::words;
use super::source_parse::{add_frame_info, canvas_of, number, parse};
use super::timing::{self, Rational, Sampled};
use super::view::View;
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded};
use crate::video::seek::runway;

/// เวลารอของตัวอ่านทุกตัวในโฟลเดอร์นี้ · ปกติตอบในหนึ่งวินาที เผื่อฮาร์ดดิสก์ที่เพิ่งตื่นกับเครื่องที่งานอื่นใช้เต็ม
pub(super) const PROBE_TIMEOUT: Duration = Duration::from_secs(300);

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SourceInfo {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub duration: f64,
    /// เวลาเริ่มของไฟล์ วินาที ไฟล์ทีวีไม่ได้เริ่มที่ 0
    pub start: f64,
    pub container: String,
    pub video: VideoTrack,
    pub audio: Vec<AudioTrack>,
    pub subs: Vec<SubTrack>,
    pub chapters: usize,
    /// ไฟล์แนบที่ไม่ใช่รูป
    pub fonts: usize,
    pub cover: bool,
    /// จำนวนแทร็กภาพ ไม่นับปก · แปลงแทร็กแรกแทร็กเดียว
    pub videos: usize,
    #[serde(skip)]
    pub chapter_starts: Vec<f64>,
    /// เลขสตรีมกับชนิดของรูปปกหลัก
    #[serde(skip)]
    pub cover_stream: Option<(u64, String)>,
    /// โฟลเดอร์เครื่องมือที่ใช้อ่านไฟล์นี้ ตัวกรองบางตัวใช้ไฟล์ในนั้นด้วย
    #[serde(skip)]
    pub tools: PathBuf,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VideoTrack {
    pub stream: u64,
    pub codec: String,
    pub profile: String,
    pub width: u32,
    pub height: u32,
    pub sar: String,
    /// องศาที่ต้องหมุนตอนแสดง ffmpeg หมุนให้ตอนถอดภาพ
    pub rotation: i32,
    pub fps: f64,
    pub avg_fps: f64,
    pub vfr: bool,
    pub pix_fmt: String,
    pub bits: u8,
    /// 420 422 444 rgb gray
    pub chroma: String,
    pub frames: Option<u64>,
    pub bitrate: Option<u64>,
    pub field_order: String,
    pub primaries: String,
    pub transfer: String,
    pub matrix: String,
    pub range: String,
    /// ว่าง hdr10 hlg pq dv hdr10plus
    pub hdr: String,
    /// ข้อมูลจอแบบที่ x265 เขียน G(..)B(..)R(..)WP(..)L(..)
    pub mastering: String,
    /// MaxCLL,MaxFALL
    pub max_cll: String,
    /// โปรไฟล์ Dolby Vision เช่น 8.1
    pub dv: String,
    /// ชั้นเสริมของโปรไฟล์ 7 mel หรือ fel ว่างคือไม่มีหรืออ่านไม่ได้
    pub el: String,
    /// ป้ายหนังสามมิติกับวิดีโอ 360 องศา
    pub view: View,
    /// มีข้อมูล HDR10+ รายฉาก · อยู่คู่กับ Dolby Vision ได้ จึงดูจาก hdr อย่างเดียวไม่ได้
    pub plus: bool,
    #[serde(skip)]
    pub rate: Rational,
    /// เฟรมต่อวินาทีของช่วงที่เร็วสุดเท่าที่สุ่มเจอ
    #[serde(skip)]
    pub peak_fps: f64,
    /// เวลาของเฟรมแรกที่ถอดได้
    #[serde(skip)]
    pub first: f64,
    /// tff หรือ bff ที่วัดจากภาพ เมื่อไฟล์ไม่ได้จดว่าครึ่งไหนมาก่อน (look/scan.rs)
    #[serde(skip)]
    pub first_field: &'static str,
    #[serde(skip)]
    pub tag: TrackTag,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AudioTrack {
    pub stream: u64,
    pub codec: String,
    pub profile: String,
    pub channels: u32,
    pub layout: String,
    pub rate: u32,
    pub bits: Option<u32>,
    pub bitrate: Option<u64>,
    pub duration: Option<f64>,
    #[serde(skip)]
    pub start: f64,
    #[serde(flatten)]
    pub tag: TrackTag,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SubTrack {
    pub stream: u64,
    pub codec: String,
    pub text: bool,
    pub forced: bool,
    /// ไม่มีป้าย forced แต่น่าจะใช่ เหตุผลให้คนอ่าน ว่างคือไม่ใช่ (forced.rs)
    pub likely: String,
    /// จำนวนบรรทัดจากป้ายสถิติของ MKV
    #[serde(skip)]
    pub lines: Option<u64>,
    #[serde(skip)]
    pub start: f64,
    /// ขนาดผืนของซับภาพ
    #[serde(skip)]
    pub canvas: Option<(u32, u32)>,
    #[serde(flatten)]
    pub tag: TrackTag,
}

/// ชื่อ ภาษา และป้ายที่ต้องตามแทร็กไปไฟล์ใหม่
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TrackTag {
    pub lang: String,
    pub title: String,
    pub default: bool,
    /// ป้ายพิเศษที่ติดอยู่ ชื่อแบบ disposition ของ ffmpeg
    #[serde(skip)]
    pub flags: Vec<&'static str>,
}

/// ป้ายที่ทั้ง MKV และ MP4 มีที่เก็บ
pub const FLAGS: [&str; 5] = [
    "forced",
    "hearing_impaired",
    "visual_impaired",
    "comment",
    "original",
];

pub fn read(tools: &Path, path: &Path) -> Result<SourceInfo, String> {
    let meta = std::fs::metadata(path)
        .map_err(|_| "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว".to_string())?;
    let j = probe(
        tools,
        path,
        &["-show_format", "-show_streams", "-show_chapters"],
    )?;
    let mut info = parse(&j)?;
    info.tools = tools.to_path_buf();
    info.path = path.to_string_lossy().to_string();
    info.name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    // ขนาดของสคริปต์ไม่ใช่ขนาดของหนัง เทียบกับไฟล์ใหม่ไม่ได้
    let script = crate::app::frameserver::is_script(path);
    info.size = if script { 0 } else { meta.len() };
    let seen = timing::sample(tools, path, info.duration)?;
    let v = &mut info.video;
    if let Some(frame) = opening_frame(tools, path, &seen)? {
        v.first = frame.time;
        add_frame_info(v, &frame.side);
    }
    if v.dv.starts_with("7.") {
        v.el = super::dynamic::layer(tools, path, v.stream);
    }
    let constant = seen.constant(v.rate);
    v.vfr = constant.is_none();
    v.rate = constant.unwrap_or_else(|| Rational::near(seen.fps().unwrap_or(v.avg_fps)));
    v.fps = v.rate.fps();
    v.peak_fps = seen.peak().unwrap_or(v.fps);
    // ไฟล์ที่ไม่ได้จดเฟรมเรตเฉลี่ยไว้ ใช้ค่าที่วัดได้
    if v.avg_fps <= 0.0 {
        v.avg_fps = seen.fps().unwrap_or(v.fps);
    }
    Ok(info)
}

fn probe(tools: &Path, path: &Path, what: &[&str]) -> Result<Value, String> {
    let mut args: Vec<OsString> = ["-v", "error", "-print_format", "json"]
        .iter()
        .chain(what)
        .map(OsString::from)
        .collect();
    args.push(path.into());
    let out = run_tool_timeout(tools, "ffprobe", &args, PROBE_TIMEOUT)?;
    if !tool_succeeded("ffprobe", &out.status) {
        // ต้องอ่านข้อความเต็ม ที่ย่อแล้วเหลือแค่ว่าเปิดไม่ได้ แยกไม่ออกว่าสคริปต์ผิดหรือไม่มีตัวอ่าน
        let said = String::from_utf8_lossy(&out.stderr);
        if let Some(why) = crate::app::frameserver::reason(path, &said) {
            return Err(why);
        }
        return Err(format!(
            "อ่านไฟล์นี้ไม่ได้ {}",
            output_fail("ffprobe", &out, true)
        ));
    }
    serde_json::from_slice(&out.stdout).map_err(|e| format!("อ่านผลของ ffprobe ไม่ได้ {e}"))
}

/// อ่านหัวแพ็กเก็ตทั้งไฟล์ หนังบลูเรย์ 50 GB บนฮาร์ดดิสก์ใช้หลายนาที เผื่อที่ 20 MB ต่อวินาที
pub(super) fn whole_read(file: &Path) -> Duration {
    read_time(std::fs::metadata(file).map_or(0, |m| m.len()))
}

fn read_time(bytes: u64) -> Duration {
    PROBE_TIMEOUT + Duration::from_secs(bytes / 20_000_000)
}

/// จำนวนเฟรมในไฟล์ อ่านแค่หัวแพ็กเก็ต ไม่ถอดภาพ
pub(super) fn count_packets(tools: &Path, file: &Path) -> Result<u64, String> {
    let mut args: Vec<OsString> =
        words("-v error -select_streams V:0 -count_packets -show_entries stream=nb_read_packets -of csv=p=0")
            .into_iter()
            .map(OsString::from)
            .collect();
    args.push(file.into());
    let said = run_tool_timeout(tools, "ffprobe", &args, whole_read(file))?;
    if !tool_succeeded("ffprobe", &said.status) {
        return Err(output_fail("ffprobe", &said, true));
    }
    let text = String::from_utf8_lossy(&said.stdout);
    let number = text.trim().trim_end_matches(',');
    // ไฟล์ที่มีแต่หัว ไม่มีเฟรมเลย ffprobe จบสำเร็จแต่ไม่ตอบอะไร
    if number.is_empty() {
        return Ok(0);
    }
    number
        .parse()
        .map_err(|_| format!("นับเฟรมในไฟล์ไม่ได้ ได้คำตอบว่า {number:?}"))
}

/// ผืนของไฟล์ซับภาพ อ่านไม่ได้คือไม่รู้
pub(super) fn canvas_of_file(tools: &Path, path: &Path) -> Option<(u32, u32)> {
    let j = probe(tools, path, &["-show_streams"]).ok()?;
    canvas_of(&j["streams"][0])
}

/// เฟรมแรกที่ถอดได้ตั้งแต่เวลาที่บอก
pub(super) struct FirstFrame {
    pub time: f64,
    pub side: Vec<Value>,
}

/// เฟรมแรกของเรื่อง · ถอดเฟรมเดียวพอเกือบทุกไฟล์ ถอดเผื่อเฉพาะที่จำเป็น เพราะภาพ 4K ถอดสามสิบเฟรมใช้สองวินาที
/// ที่จำเป็นคือ ต้นไฟล์ TS ที่ถอดไม่ได้หลายเฟรม กับไฟล์ที่เก็บเฟรมแรกไว้หลังเฟรมหลัก
fn opening_frame(tools: &Path, path: &Path, seen: &Sampled) -> Result<Option<FirstFrame>, String> {
    let one = first_frame(tools, path, "%+#1", f64::MIN)?;
    let earlier = |f: &FirstFrame| seen.first().is_some_and(|t| t < f.time - 0.001);
    match one {
        Some(f) if !earlier(&f) => Ok(Some(f)),
        _ => first_frame(tools, path, "%+#40", f64::MIN),
    }
}

/// เฟรมแรกตั้งแต่ at วินาทีจากต้นไฟล์ ซึ่งเริ่มที่เวลา start
/// ffprobe กระโดดในไฟล์ที่ไม่มีดัชนีแล้วเริ่มถอดที่คีย์เฟรมถัดไปเหมือน ffmpeg (seek.rs) และไม่เผื่อถอยให้ จึงถอยเพิ่มอีกครึ่งวินาที
pub(super) fn frame_from(
    tools: &Path,
    path: &Path,
    start: f64,
    at: f64,
) -> Result<Option<FirstFrame>, String> {
    let back = runway(tools, path, at);
    let (open, until) = (at - back - 0.5, start + at + 2.0);
    let interval = if back <= 0.0 {
        format!("{:.3}%{until:.3}", start + at)
    } else if open > 0.0 {
        format!("{:.3}%{until:.3}", start + open)
    } else {
        format!("%{until:.3}")
    };
    first_frame(tools, path, &interval, start + at)
}

/// interval คือช่วงที่ให้ ffprobe ถอด · from คือเวลาต่ำสุดที่รับ
fn first_frame(
    tools: &Path,
    path: &Path,
    interval: &str,
    from: f64,
) -> Result<Option<FirstFrame>, String> {
    let j = probe(
        tools,
        path,
        &[
            "-select_streams",
            "V:0",
            "-read_intervals",
            interval,
            "-show_frames",
            "-show_entries",
            "frame=pts_time,best_effort_timestamp_time,side_data_list",
        ],
    )?;
    let none = vec![];
    Ok(j["frames"]
        .as_array()
        .unwrap_or(&none)
        .iter()
        .filter_map(|f| {
            let time =
                number(&f["best_effort_timestamp_time"]).or_else(|| number(&f["pts_time"]))?;
            (time >= from).then(|| FirstFrame {
                time,
                side: f["side_data_list"].as_array().cloned().unwrap_or_default(),
            })
        })
        .next())
}

impl SourceInfo {
    pub fn is_mkv(&self) -> bool {
        self.container == "matroska"
    }
    /// TS กับ VOB เวลาในไฟล์กระโดดกลางเรื่องได้ ffmpeg ต่อเวลาให้เฉพาะตอนไม่สั่งคงเวลาเดิม
    pub fn time_jumps(&self) -> bool {
        matches!(self.container.as_str(), "mpegts" | "mpeg")
    }
}

impl VideoTrack {
    pub fn is_hdr(&self) -> bool {
        !self.hdr.is_empty()
    }
    /// ครึ่งล่างแสดงก่อน ที่วัดจากภาพมาก่อนที่จดไว้ · tb คือเก็บครึ่งบนก่อนแต่แสดงครึ่งล่างก่อน
    pub fn bottom_first(&self) -> bool {
        match self.first_field {
            "" => matches!(self.field_order.as_str(), "bb" | "tb"),
            measured => measured == "bff",
        }
    }
    pub fn interlaced(&self) -> bool {
        !matches!(self.field_order.as_str(), "" | "progressive")
    }
}

#[cfg(test)]
#[path = "source_tests.rs"]
mod tests;
