//! ความดังมาตรฐาน EBU R128 (−23 LUFS) แบบวัดสองรอบ (BUGS ข้อ 438.4 · AUDIT 2026-12-12 ข้อ 21)
//! รอบแรกวัดทั้งแทร็กด้วย loudnorm print_format=json · รอบสองส่งค่าที่วัดได้ให้ loudnorm ปรับแบบเส้นตรง (linear) ทั้งแทร็กเท่ากัน
//! เดิมใช้ผ่านเดียว ตัวกรองต้องเดาความดังจากหน้าต่าง 3 วินาที ปรับความดังขึ้นลงตลอดเรื่อง (บีบช่วงไดนามิก) · เสียงหนังเสียความต่างดังค่อยที่ผู้มิกซ์ตั้งใจ
//! เส้นตรงทำไม่ได้เมื่อยกเสียงแล้วยอดเกิน −1 dBTP · ffmpeg สลับเป็นแบบปรับตามช่วง (dynamic) เอง หน้าจอบอกเรื่องนี้ในคำอธิบายการ์ด
use std::ffi::OsString;
use std::path::Path;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::{EncodeSpec, pre_filters};

/// ความดังเป้าหมาย LUFS กับยอดเสียงจริงสูงสุด dBTP
pub const TARGET_I: f64 = -23.0;
pub const TARGET_TP: f64 = -1.0;

/// ผลวัดรอบแรก ชื่อตามช่องใน JSON ของ loudnorm
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct LoudMeasured {
    pub input_i: f64,
    pub input_tp: f64,
    pub input_lra: f64,
    pub input_thresh: f64,
    pub target_offset: f64,
}

fn num(v: f64) -> String {
    format!("{v:.2}")
}

/// ตัวกรอง loudnorm · ไม่มีผลวัด = ผ่านเดียวแบบเดิม · มีผลวัด = รอบสองแบบเส้นตรง
pub fn filter(m: Option<&LoudMeasured>) -> String {
    let Some(m) = m else {
        return "loudnorm=I=-23:TP=-1".into();
    };
    // LRA เป้าหมายต่ำกว่าของจริง ffmpeg ไม่ยอมปรับเส้นตรง · ตั้งเท่าของจริง (ขั้นต่ำ 7 ค่าตั้งต้นของ loudnorm เพดาน 50)
    let lra = m.input_lra.clamp(7.0, 50.0);
    format!(
        "loudnorm=I=-23:TP=-1:LRA={}:measured_I={}:measured_TP={}:measured_LRA={}:measured_thresh={}:offset={}:linear=true",
        num(lra),
        num(m.input_i),
        num(m.input_tp),
        num(m.input_lra),
        num(m.input_thresh),
        num(m.target_offset)
    )
}

/// เงียบทั้งแทร็ก ffmpeg วัดได้ −inf
fn silent(stderr: &str) -> bool {
    let told = stderr
        .rfind("\"input_i\"")
        .and_then(|at| stderr[at..].lines().next());
    told.is_some_and(|line| line.contains("-inf"))
}

/// อ่าน JSON ท้ายข้อความของ ffmpeg · ไม่มีผลวัดได้ None ใช้ผ่านเดียวแทน
pub fn parse(stderr: &str) -> Option<LoudMeasured> {
    let at = stderr.rfind("\"input_i\"")?;
    let start = stderr[..at].rfind('{')?;
    let end = start + stderr[start..].find('}')?;
    let v: Value = serde_json::from_str(&stderr[start..=end]).ok()?;
    let f = |k: &str| -> Option<f64> {
        let x = match &v[k] {
            Value::String(s) => s.trim().parse::<f64>().ok()?,
            Value::Number(n) => n.as_f64()?,
            _ => return None,
        };
        x.is_finite().then_some(x)
    };
    Some(LoudMeasured {
        input_i: f("input_i")?,
        input_tp: f("input_tp")?,
        input_lra: f("input_lra")?,
        input_thresh: f("input_thresh")?,
        target_offset: f("target_offset")?,
    })
}

/// แทร็กที่จะวัด · channels ช่องของต้นทาง ใช้ตัดสินว่าต้องรวมช่องก่อนวัดไหม
#[derive(Clone, Copy, Debug)]
pub struct Heard<'a> {
    pub src: &'a str,
    pub stream: u64,
    pub channels: Option<u32>,
}

/// คำสั่ง ffmpeg รอบวัด · ตัวกรองก่อนความดังมาตรฐานชุดเดียวกับรอบแปลง · ความคืบหน้าออกช่องผลปกติ JSON ออกช่องข้อผิดพลาด
pub fn measure_args(spec: &EncodeSpec, heard: Heard) -> Vec<String> {
    let Heard {
        src,
        stream,
        channels,
    } = heard;
    let spec = &super::build::settled(spec, channels);
    let mix = super::filters::mix_first(spec, super::build::channels_cap(spec, channels), false);
    let mut a: Vec<String> = [
        "-hide_banner",
        "-nostdin",
        "-nostats",
        "-progress",
        "pipe:1",
        "-i",
    ]
    .iter()
    .map(ToString::to_string)
    .collect();
    a.push(src.into());
    a.extend([
        "-map".into(),
        format!("0:{stream}"),
        "-vn".into(),
        "-sn".into(),
        "-dn".into(),
    ]);
    let mut f = pre_filters(spec, mix);
    f.push(format!(
        "loudnorm=I={}:TP={}:print_format=json",
        TARGET_I, TARGET_TP
    ));
    a.extend([
        "-af".into(),
        f.join(","),
        "-f".into(),
        "null".into(),
        "-".into(),
    ]);
    a
}

/// ผลรอบวัด
pub enum Measure {
    Done(Option<LoudMeasured>),
    /// เงียบทั้งแทร็ก 🔴 ห้ามปรับความดังต่อ loudnorm แบบผ่านเดียวคูณความเงียบจนได้ค่าที่ไม่ใช่ตัวเลข AAC MP3 FLAC ล้มทั้งงาน (BUGS ข้อ 1268)
    Silent,
    Cancelled,
}

/// วัดความดังทั้งแทร็ก · progress รับเปอร์เซ็นต์ของรอบวัด · วัดไม่ได้คืน Done(None)
pub fn measure(
    tools: &Path,
    spec: &EncodeSpec,
    heard: Heard,
    total_secs: Option<f64>,
    stop: &dyn Fn() -> bool,
    progress: &mut dyn FnMut(f64),
) -> Result<Measure, String> {
    let args: Vec<OsString> = measure_args(spec, heard)
        .into_iter()
        .map(OsString::from)
        .collect();
    let mut on_line = |l: &str| {
        if let (Some(us), Some(total)) = (
            l.strip_prefix("out_time_us=")
                .and_then(|v| v.parse::<f64>().ok()),
            total_secs,
        ) && total > 0.0
        {
            progress((us / 1e6 / total * 100.0).clamp(0.0, 100.0));
        }
    };
    match crate::app::outfile::run_live(tools, "ffmpeg", &args, stop, &mut on_line)? {
        crate::app::outfile::Run::Cancelled => Ok(Measure::Cancelled),
        crate::app::outfile::Run::Done(st, err) if st.success() => Ok(if silent(&err) {
            Measure::Silent
        } else {
            Measure::Done(parse(&err))
        }),
        crate::app::outfile::Run::Done(_, err) => Err(format!(
            "วัดความดังไม่สำเร็จ {}",
            err.lines()
                .rev()
                .find(|l| !l.trim().is_empty())
                .unwrap_or("")
                .chars()
                .take(160)
                .collect::<String>()
        )),
    }
}

/// คำสั่งรอบวัดแบบพิมพ์ใน Command Prompt ได้ · ผลแปลงแสดงคู่กับคำสั่งรอบแปลง
pub fn measure_text(spec: &EncodeSpec, heard: Heard) -> String {
    super::text_of(&[super::Step {
        tool: "ffmpeg".into(),
        args: measure_args(spec, heard),
    }])
}

#[cfg(test)]
#[path = "loud_tests.rs"]
mod tests;
