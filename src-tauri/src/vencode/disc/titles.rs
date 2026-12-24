//! ในแผ่นมีเรื่องอะไรบ้าง ยาวเท่าไร มีเสียงกับซับภาษาอะไร (BUGS ข้อ 1170)
//! Blu-ray ถาม mkvmerge ซึ่งอ่านรายการเล่นได้เอง · DVD ถาม ffprobe ทีละเลขเรื่อง
use std::ffi::OsString;
use std::path::Path;

use serde_json::Value;

use super::playlist::{self, Clip};
use super::{Disc, DiscKind, DiscTitle, DiscTrack, Place};
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::media::probe::audio_name;
use crate::vencode::source::PROBE_TIMEOUT;

/// สั้นกว่านี้เป็นเมนู โลโก้ หรือคำเตือน
const SHORT: f64 = 60.0;
/// แสดงแค่นี้ แผ่นซีรีส์ที่ตอนเยอะสุดราวยี่สิบกว่า
const MOST: usize = 40;

pub fn look(tools: &Path, place: &Place, name: String) -> Result<Disc, String> {
    let (mut titles, short) = match place.kind {
        DiscKind::Bluray => bluray(tools, &place.root)?,
        DiscKind::Dvd => dvd(tools, &place.root)?,
    };
    titles.sort_by(|a, b| b.seconds.total_cmp(&a.seconds).then(a.id.cmp(&b.id)));
    Ok(Disc {
        kind: place.kind,
        name,
        titles,
        short,
    })
}

/// รายการเล่นที่เล่นคลิปชุดเดียวกันมีหลายเลขได้ เอาเลขแรก
fn once(all: Vec<(u32, Vec<Clip>)>) -> Vec<(u32, Vec<Clip>)> {
    let mut seen = std::collections::HashSet::new();
    all.into_iter()
        .filter(|(_, clips)| seen.insert(clips.clone()))
        .collect()
}

fn bluray(tools: &Path, root: &Path) -> Result<(Vec<DiscTitle>, usize), String> {
    let all = once(playlist::all(root));
    if all.is_empty() {
        return Err("อ่านรายการเล่นของแผ่นไม่ได้ แผ่นอาจคัดลอกมาไม่ครบ".into());
    }
    let total = all.len();
    let mut long: Vec<(u32, f64)> = all
        .into_iter()
        .map(|(no, clips)| (no, playlist::seconds(&clips)))
        .filter(|(_, secs)| *secs >= SHORT)
        .collect();
    let short = total - long.len();
    long.sort_by(|a, b| b.1.total_cmp(&a.1));
    let titles = long.into_iter().take(MOST).filter_map(|(no, secs)| {
        let file = playlist_file(root, no);
        let said = run_tool_timeout(
            tools,
            "mkvmerge",
            ["-J".into(), file.into_os_string()],
            PROBE_TIMEOUT,
        );
        let said = said
            .ok()
            .filter(|s| tool_succeeded("mkvmerge", &s.status))?;
        Some(title_of(
            no,
            secs,
            &serde_json::from_slice(&said.stdout).ok()?,
        ))
    });
    Ok((titles.collect(), short))
}

pub(super) fn playlist_file(root: &Path, no: u32) -> std::path::PathBuf {
    root.join("BDMV")
        .join("PLAYLIST")
        .join(format!("{no:05}.mpls"))
}

fn title_of(id: u32, seconds: f64, j: &Value) -> DiscTitle {
    let mut title = DiscTitle {
        id,
        seconds,
        size: j["container"]["properties"]["playlist_size"]
            .as_u64()
            .unwrap_or(0),
        chapters: j["chapters"][0]["num_entries"].as_u64().unwrap_or(0) as usize,
        ..DiscTitle::default()
    };
    for t in j["tracks"].as_array().into_iter().flatten() {
        let p = &t["properties"];
        let track = || DiscTrack {
            codec: t["codec"].as_str().unwrap_or("").replace("HDMV ", ""),
            lang: lang_of(&p["language"]),
        };
        match t["type"].as_str().unwrap_or("") {
            "audio" => title.audio.push(track()),
            "subtitles" => title.subs.push(track()),
            "video" if title.width == 0 => {
                let size = p["pixel_dimensions"].as_str().unwrap_or("");
                let (w, h) = size.split_once('x').unwrap_or(("0", "0"));
                (title.width, title.height) = (w.parse().unwrap_or(0), h.parse().unwrap_or(0));
            }
            _ => {}
        }
    }
    title
}

fn lang_of(v: &Value) -> String {
    let lang = v.as_str().unwrap_or("");
    if lang == "und" {
        String::new()
    } else {
        lang.into()
    }
}

/// เลขเรื่องของ DVD เรียงติดกันตั้งแต่ 1 ถามจนไม่มี
fn dvd(tools: &Path, root: &Path) -> Result<(Vec<DiscTitle>, usize), String> {
    let mut titles = vec![];
    let mut short = 0;
    for id in 1..=99 {
        let Some(title) = dvd_title(tools, root, id)? else {
            break;
        };
        if title.seconds >= SHORT {
            titles.push(title);
        } else {
            short += 1;
        }
    }
    if titles.is_empty() && short == 0 {
        return Err("อ่านรายชื่อเรื่องในแผ่นไม่ได้ แผ่นอาจคัดลอกมาไม่ครบ".into());
    }
    Ok((titles, short))
}

/// คำสั่งส่วนที่ชี้เรื่องหนึ่งใน DVD ใช้ทั้งตอนถามและตอนคัดลอก
pub(super) fn dvd_input(root: &Path, id: u32) -> Vec<OsString> {
    let title = id.to_string();
    let mut args: Vec<OsString> = ["-f", "dvdvideo", "-title", &title, "-i"]
        .map(OsString::from)
        .into();
    args.push(root.join("VIDEO_TS").into());
    args
}

pub(super) fn dvd_json(tools: &Path, root: &Path, id: u32) -> Result<Option<Value>, String> {
    let ask = "-v error -of json -show_format -show_streams -show_chapters";
    let mut args: Vec<OsString> = ask.split(' ').map(OsString::from).collect();
    args.extend(dvd_input(root, id));
    let said = run_tool_timeout(tools, "ffprobe", &args, PROBE_TIMEOUT)?;
    if !tool_succeeded("ffprobe", &said.status) {
        return Ok(None);
    }
    serde_json::from_slice(&said.stdout)
        .map(Some)
        .map_err(|e| format!("อ่านผลของ ffprobe ไม่ได้ {e}"))
}

fn dvd_title(tools: &Path, root: &Path, id: u32) -> Result<Option<DiscTitle>, String> {
    let Some(j) = dvd_json(tools, root, id)? else {
        return Ok(None);
    };
    let mut title = DiscTitle {
        id,
        seconds: j["format"]["duration"]
            .as_str()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0),
        chapters: j["chapters"].as_array().map_or(0, Vec::len),
        ..DiscTitle::default()
    };
    for s in j["streams"].as_array().into_iter().flatten() {
        let codec = s["codec_name"].as_str().unwrap_or("");
        let lang = lang_of(&s["tags"]["language"]);
        match s["codec_type"].as_str().unwrap_or("") {
            "video" => {
                title.width = s["width"].as_u64().unwrap_or(0) as u32;
                title.height = s["height"].as_u64().unwrap_or(0) as u32;
            }
            "audio" => title.audio.push(DiscTrack {
                codec: audio_name(codec, s["profile"].as_str().unwrap_or("")),
                lang,
            }),
            "subtitle" => title.subs.push(DiscTrack {
                codec: "VobSub".into(),
                lang,
            }),
            _ => {}
        }
    }
    Ok(Some(title))
}

#[cfg(test)]
#[path = "titles_tests.rs"]
mod tests;
