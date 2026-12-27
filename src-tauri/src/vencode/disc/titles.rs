//! ในแผ่นมีเรื่องอะไรบ้าง ยาวเท่าไร มีเสียงกับซับภาษาอะไร (BUGS ข้อ 1170)
//! Blu-ray ถาม mkvmerge ซึ่งอ่านรายการเล่นได้เอง · DVD ถาม ffprobe ทีละเลขเรื่อง
use std::ffi::OsString;
use std::path::Path;

use serde_json::Value;

use super::playlist::{self, Clip};
use super::{Disc, DiscKind, DiscTitle, DiscTrack, Place};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::media::probe::audio_name;
use crate::vencode::source::PROBE_TIMEOUT;
use crate::vencode::{Ctx, Step};

/// สั้นกว่านี้เป็นเมนู โลโก้ หรือคำเตือน
const SHORT: f64 = 60.0;
/// แสดงแค่นี้ แผ่นซีรีส์ที่ตอนเยอะสุดราวยี่สิบกว่า
const MOST: usize = 40;

/// เรื่องที่เจอ กับจำนวนที่ไม่ได้แสดงแยกตามเหตุ
#[derive(Default)]
struct Listed {
    titles: Vec<DiscTitle>,
    short: usize,
    broken: usize,
    over: usize,
}

/// ถามทีละเรื่อง แผ่นที่อ่านช้ากินเวลาได้หลายนาที จึงบอกว่าถึงเรื่องไหนและหยุดได้ระหว่างเรื่อง (AUDIT encode ข้อ 86)
struct Ask<'a> {
    cx: &'a Ctx<'a>,
    root: &'a Path,
}

impl Ask<'_> {
    /// จะถามเรื่องที่ n จาก of · ถูกหยุดแล้วคืนเท็จ
    fn next(&self, n: usize, of: usize) -> bool {
        (self.cx.emit)(Step {
            phase: format!("กำลังอ่านเรื่องที่ {n} จาก {of}"),
            pct: (n - 1) as f64 / of.max(1) as f64 * 100.0,
            ..Step::default()
        });
        !(self.cx.stop)()
    }
}

pub fn look(cx: &Ctx, place: &Place, name: String) -> Result<Disc, ApplyProblem> {
    let ask = Ask {
        cx,
        root: &place.root,
    };
    let Listed {
        mut titles,
        short,
        broken,
        over,
    } = match place.kind {
        DiscKind::Bluray => bluray(&ask),
        DiscKind::Dvd => dvd(&ask),
    }
    .map_err(|why| fail("other", why, vec![]))?;
    if (cx.stop)() {
        return Err(cancelled("แผ่นไม่ถูกแตะ อ่านอย่างเดียว", None));
    }
    titles.sort_by(|a, b| b.seconds.total_cmp(&a.seconds).then(a.id.cmp(&b.id)));
    Ok(Disc {
        kind: place.kind,
        name,
        titles,
        short,
        broken,
        over,
    })
}

/// รายการเล่นที่เล่นคลิปชุดเดียวกันมีหลายเลขได้ เอาเลขแรก
fn once(all: Vec<(u32, Vec<Clip>)>) -> Vec<(u32, Vec<Clip>)> {
    let mut seen = std::collections::HashSet::new();
    all.into_iter()
        .filter(|(_, clips)| seen.insert(clips.clone()))
        .collect()
}

fn bluray(ask: &Ask) -> Result<Listed, String> {
    let all = once(playlist::all(ask.root));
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
    let over = long.len().saturating_sub(MOST);
    let asked = long.len() - over;
    let going = |(n, _): &(usize, (u32, f64))| ask.next(n + 1, asked);
    let asking = long.into_iter().take(MOST).enumerate().take_while(going);
    let titles = asking.filter_map(|(_, (no, secs))| {
        let file = playlist_file(ask.root, no);
        let said = run_tool_timeout(
            ask.cx.tools,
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
    let titles: Vec<DiscTitle> = titles.collect();
    Ok(Listed {
        broken: asked - titles.len(),
        titles,
        short,
        over,
    })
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

fn dvd(ask: &Ask) -> Result<Listed, String> {
    let folder = ask.root.join("VIDEO_TS");
    // BUP คือสำเนาของ IFO ที่แผ่นเก็บไว้คนละที่
    let count = ["VIDEO_TS.IFO", "VIDEO_TS.BUP"]
        .iter()
        .find_map(|name| title_count(&std::fs::read(folder.join(name)).ok()?));
    let of = count.unwrap_or(99) as usize;
    every(count, &|id| {
        if ask.next(id as usize, of) {
            dvd_title(ask.cx.tools, ask.root, id).map(Some)
        } else {
            Ok(None)
        }
    })
}

/// แผ่นมีกี่เรื่อง จากสารบัญของแผ่น · ช่องที่ 0xC4 บอกเซกเตอร์ของตารางเรื่อง สองไบต์แรกของตารางคือจำนวน
fn title_count(ifo: &[u8]) -> Option<u32> {
    if !ifo.starts_with(b"DVDVIDEO-VMG") {
        return None;
    }
    let sector = u32::from_be_bytes(ifo.get(0xC4..0xC8)?.try_into().ok()?);
    let at = usize::try_from(sector).ok()?.checked_mul(2048)?;
    let count = u16::from_be_bytes(ifo.get(at..at.checked_add(2)?)?.try_into().ok()?);
    (1..=99).contains(&count).then_some(count.into())
}

/// ไล่ครบทุกเรื่องตามสารบัญ เรื่องที่เปิดไม่ได้ข้ามแล้วนับ · เดิมหยุดที่เรื่องแรกที่เปิดไม่ได้ หนังหลักที่อยู่หลังจากนั้นหายไปเงียบ ๆ (AUDIT encode ข้อ 36)
/// อ่านสารบัญไม่ได้ ถามจนไม่มี · ask คืน None คือถูกหยุด
fn every(
    count: Option<u32>,
    ask: &dyn Fn(u32) -> Result<Option<Option<DiscTitle>>, String>,
) -> Result<Listed, String> {
    let mut found = Listed::default();
    let mut why = None;
    for id in 1..=count.unwrap_or(99) {
        match ask(id) {
            Ok(None) => return Ok(found),
            Ok(Some(Some(title))) if title.seconds >= SHORT => found.titles.push(title),
            Ok(Some(Some(_))) => found.short += 1,
            Ok(Some(None)) if count.is_none() => break,
            Ok(Some(None)) => found.broken += 1,
            Err(e) => {
                found.broken += 1;
                why = Some(e);
            }
        }
    }
    if found.titles.is_empty() && found.short == 0 {
        let unread = "อ่านรายชื่อเรื่องในแผ่นไม่ได้ แผ่นอาจคัดลอกมาไม่ครบ";
        return Err(why.unwrap_or_else(|| unread.into()));
    }
    Ok(found)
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
