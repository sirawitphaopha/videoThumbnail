//! แทร็กกับไฟล์แนบในไฟล์หนัง อ่านด้วย ffprobe และ mkvmerge · แทร็กไหนใส่ MP4 ได้ นับแทร็ก ความยาว ปกที่ฝัง
//! แยกจาก outfile.rs ตอนแบ่งไฟล์ (BUGS ข้อ 840.5) เนื้อโค้ดเดิม · outfile.rs ส่งต่อชื่อเดิมให้ ผู้เรียกไม่ต้องแก้
use std::ffi::{OsStr, OsString};
use std::path::Path;
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;

use crate::app::tools::{run_tool_timeout, tool_succeeded};

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StreamInfo {
    pub index: u64,
    /// video audio subtitle
    pub kind: String,
    pub codec: String,
    pub lang: Option<String>,
    /// ok ใส่ใน MP4 ได้ · style ได้แต่สีกับฟอนต์หาย · no ใส่ไม่ได้
    pub mp4: String,
    /// คำอธิบายว่าเป็นแทร็กอะไร ทำไมใส่ MP4 ไม่ได้
    pub why: Option<String>,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Counts {
    pub video: usize,
    pub audio: usize,
    pub subs: usize,
}

/// แทร็กนี้ใส่ใน MP4 แบบไม่แปลงภาพเสียงใหม่ได้ไหม (ffmpeg ตัวเก็บไฟล์ MP4)
pub fn mp4_fit(kind: &str, codec: &str) -> (&'static str, Option<String>) {
    match kind {
        "video" => match codec {
            "h264" | "hevc" | "av1" | "vp9" | "mpeg4" | "mpeg2video" | "mpeg1video" => ("ok", None),
            c => ("no", Some(format!("ภาพชนิด {c} ใส่ใน MP4 ไม่ได้"))),
        },
        "audio" => match codec {
            "aac" | "mp3" | "ac3" | "eac3" | "opus" | "flac" | "alac" | "mp2" | "dts" => {
                ("ok", None)
            }
            "wmav1" | "wmav2" | "wmapro" => ("no", Some("เป็นเสียงแบบ Windows Media".into())),
            "vorbis" => ("no", Some("เป็นเสียงแบบ Vorbis".into())),
            "truehd" => ("no", Some("เป็นเสียงแบบ Dolby TrueHD".into())),
            c if c.starts_with("pcm_") => ("no", Some("เป็นเสียงแบบไม่บีบอัด (PCM)".into())),
            c => ("no", Some(format!("เป็นเสียงชนิด {c}"))),
        },
        "subtitle" => match codec {
            "mov_text" | "subrip" | "webvtt" | "text" => ("ok", None),
            "ass" | "ssa" => (
                "style",
                Some("ซับ ASS ใน MP4 สีกับฟอนต์หาย เหลือตัวหนังสือล้วน".into()),
            ),
            "hdmv_pgs_subtitle" => ("no", Some("เป็นซับแบบภาพจากแผ่นบลูเรย์".into())),
            "dvd_subtitle" => ("no", Some("เป็นซับแบบภาพจากแผ่น DVD".into())),
            "dvb_subtitle" => ("no", Some("เป็นซับแบบภาพจากทีวีดิจิทัล".into())),
            c => ("no", Some(format!("เป็นซับชนิด {c}"))),
        },
        _ => ("no", None),
    }
}

/// แทร็กที่คัดลอกลงไฟล์ชนิดนี้แล้ว ffprobe อ่านได้เป็นชื่อนี้ถูกไหม · เนื้อหาเดิมแต่กล่องบางชนิดเก็บในอีกชื่อ (BUGS ข้อ 1526)
/// mkvmerge เขียนซับของ MP4 เป็น SRT และเสียง PCM ของแผ่นเป็น PCM ธรรมดา ค่าเสียงเท่าเดิมทุกตัว
/// was ว่าง คือไม่รู้ชนิดของต้นทาง เทียบได้แค่ว่าเป็นภาพ เสียง หรือซับ
pub fn arrives_as(mp4: bool, kind: &str, was: &str, now: &str) -> bool {
    if was.is_empty() || was == now {
        return true;
    }
    match (kind, was) {
        ("subtitle", _) if mp4 => now == "mov_text",
        ("subtitle", "mov_text" | "text") => now == "subrip",
        ("audio", "pcm_bluray" | "pcm_dvd") => now.starts_with("pcm_s"),
        _ => false,
    }
}

/// แทร็กในไฟล์ใหม่ไม่ตรงกับที่ต้องมี ประโยคบอกทั้งสองฝั่ง · want คู่ละ (ชนิด, codec ของต้นทาง) ตามลำดับ
pub fn tracks_differ(mp4: bool, want: &[(&str, &str)], got: &[StreamInfo]) -> Option<String> {
    let same = want.len() == got.len()
        && want
            .iter()
            .zip(got)
            .all(|((kind, was), s)| *kind == s.kind && arrives_as(mp4, kind, was, &s.codec));
    if same {
        return None;
    }
    let show = |all: &mut dyn Iterator<Item = (&str, &str)>| {
        all.map(|(kind, codec)| format!("{}{codec}", kind_word(kind)))
            .collect::<Vec<_>>()
            .join(" ")
    };
    Some(format!(
        "{} แต่ไฟล์ใหม่ {}",
        show(&mut want.iter().copied()),
        show(&mut got.iter().map(|s| (s.kind.as_str(), s.codec.as_str())))
    ))
}

/// แทร็กภาพกับเสียงที่เลือกจบช้าสุดวินาทีไหน · ไม่มีคือมีแทร็กที่ไฟล์ไม่ได้บอกความยาว
pub fn film_end(j: &Value, picked: impl Fn(u64) -> bool) -> Option<f64> {
    let ends = j["streams"].as_array()?.iter().filter_map(|s| {
        let film = matches!(s["codec_type"].as_str(), Some("video" | "audio"))
            && s["disposition"]["attached_pic"].as_i64() != Some(1);
        (film && picked(s["index"].as_u64()?)).then(|| stated(s))
    });
    ends.collect::<Option<Vec<f64>>>()?
        .into_iter()
        .reduce(f64::max)
}

/// เวลาแบบ 00:01:00.021000000 เป็นวินาที
pub fn hms(t: &str) -> Option<f64> {
    t.split(':').try_fold(0.0, |sum, part| {
        Some(sum * 60.0 + part.parse::<f64>().ok()?)
    })
}

/// ความยาวที่ไฟล์จดไว้ให้แทร็กนี้
pub fn stated(s: &Value) -> Option<f64> {
    s["duration"]
        .as_str()
        .and_then(|d| d.parse().ok())
        .or_else(|| hms(s["tags"]["DURATION"].as_str()?))
}

/// ป้ายชนิดภาพของแต่ละสตรีมใน MP4 ตามลำดับที่ใส่ · HEVC ที่มาจาก MKV ffmpeg ติดป้าย hev1 ให้ เครื่อง Apple กับ QuickTime ไม่เปิด
/// ใช้ทุกทางที่ทำ MP4 โดยไม่แปลงภาพ รวมเสียงกับซับ และใส่โปสเตอร์ (BUGS ข้อ 1505 · รายงานตรวจรวมข้อ 88)
pub fn mp4_tags<'a>(codecs: impl Iterator<Item = &'a str>) -> Vec<std::ffi::OsString> {
    codecs
        .enumerate()
        .filter(|(_, c)| *c == "hevc")
        .flat_map(|(i, _)| [format!("-tag:{i}").into(), "hvc1".into()])
        .collect()
}

pub fn ffprobe_json(tools: &Path, file: &Path) -> Result<Value, String> {
    let out = run_tool_timeout(
        tools,
        "ffprobe",
        [
            OsStr::new("-v"),
            OsStr::new("error"),
            OsStr::new("-print_format"),
            OsStr::new("json"),
            OsStr::new("-show_format"),
            OsStr::new("-show_streams"),
            file.as_os_str(),
        ],
        Duration::from_secs(60),
    )?;
    if !tool_succeeded("ffprobe", &out.status) {
        return Err(format!(
            "อ่านข้อมูลไฟล์ไม่ได้ {}",
            String::from_utf8_lossy(&out.stderr)
                .lines()
                .last()
                .unwrap_or("")
                .trim()
        ));
    }
    serde_json::from_slice(&out.stdout).map_err(|e| format!("อ่านผลของ ffprobe ไม่ได้: {e}"))
}

/// แทร็กภาพ เสียง ซับ ของไฟล์ (ไม่นับรูปปกที่ติดมา)
/// ชื่อภาษาใช้ตาราง probe::lang_th ตัวเดียวกับชั้นวาง (AUDIT ข้อ 50 · เดิมใช้ตารางหกภาษาของตัวเอง เสียงเยอรมันขึ้นว่าเสียงภาษาger)
pub fn streams_of(j: &Value) -> Vec<StreamInfo> {
    let empty = vec![];
    j["streams"]
        .as_array()
        .unwrap_or(&empty)
        .iter()
        .filter_map(|st| {
            let kind = st["codec_type"].as_str().unwrap_or("");
            if !matches!(kind, "video" | "audio" | "subtitle")
                || st["disposition"]["attached_pic"].as_i64() == Some(1)
            {
                return None;
            }
            let codec = st["codec_name"].as_str().unwrap_or("").to_string();
            let (fit, why) = mp4_fit(kind, &codec);
            Some(StreamInfo {
                index: st["index"].as_u64().unwrap_or(0),
                kind: kind.into(),
                lang: crate::media::probe::lang_th(st["tags"]["language"].as_str().unwrap_or("")),
                mp4: fit.into(),
                why,
                codec,
            })
        })
        .collect()
}

pub fn count(streams: &[StreamInfo]) -> Counts {
    Counts {
        video: streams.iter().filter(|s| s.kind == "video").count(),
        audio: streams.iter().filter(|s| s.kind == "audio").count(),
        subs: streams.iter().filter(|s| s.kind == "subtitle").count(),
    }
}

pub fn duration_of(j: &Value) -> Option<f64> {
    j["format"]["duration"]
        .as_str()
        .and_then(|d| d.parse().ok())
}

pub fn kind_word(k: &str) -> &'static str {
    match k {
        "video" => "ภาพ",
        "audio" => "เสียง",
        _ => "ซับ",
    }
}

/// ไฟล์ที่ส่งให้ mkvmerge รวม ใช้ไฟล์นี้ไฟล์เดียว · ไม่มี = ข้างหน้าแล้ว VTS_01_1.VOB ถูกต่อด้วย VTS_01_2.VOB ให้เองโดยไม่บอก (BUGS ข้อ 1532)
pub fn one_file(src: impl AsRef<OsStr>) -> OsString {
    let mut only = OsString::from("=");
    only.push(src);
    only
}

/// ไฟล์แนบใน MKV (ชื่อ ชนิด เลข) จาก mkvmerge -J
/// ชื่อไฟล์แนบแบบไม่รวมโฟลเดอร์ แบบเดียวกับที่ mkvmerge เขียนลงไฟล์ใหม่
/// ffmpeg บน Windows ใส่ที่อยู่เต็มของเครื่องที่ทำไฟล์เป็นชื่อฟอนต์ที่แนบ (BUGS ข้อ 1532)
pub fn attached_name(name: &str) -> &str {
    name.rsplit(['\\', '/']).next().unwrap_or(name)
}

pub fn mkv_attachments(tools: &Path, file: &Path) -> Result<Vec<(String, String, u64)>, String> {
    let out = run_tool_timeout(
        tools,
        "mkvmerge",
        [OsStr::new("-J"), file.as_os_str()],
        Duration::from_secs(60),
    )?;
    if !tool_succeeded("mkvmerge", &out.status) {
        return Err("mkvmerge อ่านไฟล์ไม่ได้".into());
    }
    let j: Value = serde_json::from_slice(&out.stdout).map_err(|e| e.to_string())?;
    Ok(j["attachments"]
        .as_array()
        .map(|a| {
            a.iter()
                .map(|x| {
                    (
                        x["file_name"].as_str().unwrap_or("").to_string(),
                        x["content_type"].as_str().unwrap_or("").to_string(),
                        x["id"].as_u64().unwrap_or(0),
                    )
                })
                .collect()
        })
        .unwrap_or_default())
}

/// ดึงไฟล์แนบเลข id ของ MKV ออกเป็นไฟล์ out · ไม่สำเร็จไม่เหลือไฟล์ค้าง และบอกเหตุเป็นประโยคไทย
/// ที่เดียวทั้งโปรแกรม เดิมเขียนแยกกันหกที่ แก้เรื่องไฟล์ค้างที่หนึ่งแล้วอีกที่ยังค้าง (BUGS ข้อ 1534)
pub fn pull_attachment(
    tools: &Path,
    file: &Path,
    id: u64,
    out: &Path,
    wait: Duration,
) -> Result<(), String> {
    let mut target = std::ffi::OsString::from(format!("{id}:"));
    target.push(out.as_os_str());
    let args = [file.as_os_str(), OsStr::new("attachments"), &target];
    let pulled = run_tool_timeout(tools, "mkvextract", args, wait).and_then(|r| {
        if tool_succeeded("mkvextract", &r.status) && out.is_file() {
            Ok(())
        } else {
            Err(crate::app::tools::output_fail(
                "mkvextract",
                &r,
                out.is_file(),
            ))
        }
    });
    pulled.inspect_err(|_| {
        let _ = std::fs::remove_file(out);
    })
}

pub fn has_attached_pic(j: &Value) -> bool {
    j["streams"].as_array().is_some_and(|a| {
        a.iter()
            .any(|s| s["disposition"]["attached_pic"].as_i64() == Some(1))
    })
}

#[cfg(test)]
#[path = "streams_tests.rs"]
mod tests;
