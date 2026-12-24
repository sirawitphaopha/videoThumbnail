//! อ่านบทพูดของหนังหนึ่งเรื่องจากทุกแทร็กและทุกไฟล์ซับข้างหนัง (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
//! แกะข้อความด้วยตัวอ่านของหน้าซับไตเติล (subtitle/subs) ประโยคที่ค้นเจอจึงเหมือนที่หน้านั้นแสดง · 🔴 ไม่เขียนอะไรลงโฟลเดอร์หนัง
//! เวลาเป็นวินาทีในไฟล์แบบเดียวกับฉากที่จำไว้ ซับใน MKV จดเวลาดิบ ต้องหักเวลาเริ่มของไฟล์ · ไฟล์ซับข้างหนังนับจากต้นเรื่องอยู่แล้ว
use std::collections::HashMap;
use std::path::Path;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::mkv::{self, Said, Want};
use super::source::{Beside, Print, Sort, beside_path};
use crate::app::streams::ffprobe_json;
use crate::app::tools::timed_out;
use crate::merge::lang_from_name;
use crate::subtitle::subs::{Cue, bytes_of, decode_text, kind_of, parse};
use crate::video::mpvwatch::image_codec;

/// ประโยคเดิมที่ขึ้นต่อกันห่างไม่เกินนี้เป็นประโยคเดียว
const BLINK: f64 = 0.1;
/// ซับข้อความทั้งเรื่องมีไม่กี่ MB ใหญ่กว่านี้เป็นไฟล์อื่นที่นามสกุลเหมือนกัน
const MOST: u64 = 100 << 20;

/// อ่านแล้วได้อะไร
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Lines,
    /// มีแต่ซับภาพที่ยังไม่ได้ OCR
    Image,
    None,
    Failed,
}

/// ที่มาของประโยค
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Origin {
    /// เลขสตรีมของ ffmpeg ไฟล์ซับข้างหนังเป็น 0
    pub track: u64,
    /// ส่วนท้ายชื่อของไฟล์ซับข้างหนัง ซับในหนังไม่มี
    pub beside: Option<String>,
    /// รหัสสามตัว ไม่รู้คือ und
    pub lang: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Line {
    /// ที่เท่าไหร่ใน origins
    #[serde(rename = "o")]
    pub origin: usize,
    #[serde(rename = "a")]
    pub from: f64,
    #[serde(rename = "b")]
    pub to: f64,
    #[serde(rename = "t")]
    pub text: String,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Told {
    pub kind: Kind,
    /// อ่านไม่ได้เพราะอะไร · มีแทร็กอื่นที่อ่านได้ก็ยังบอก
    pub why: String,
    pub origins: Vec<Origin>,
    /// เรียงตามเวลา
    pub lines: Vec<Line>,
}

impl Told {
    pub fn failed(why: String) -> Self {
        Self {
            kind: Kind::Failed,
            why,
            origins: vec![],
            lines: vec![],
        }
    }
}

/// ซับข้อความหนึ่งชุดที่กำลังอ่าน
struct Text {
    origin: Origin,
    cues: Result<Vec<Cue>, String>,
}

/// แทร็กซับในหนังตามที่ ffprobe บอก
struct Inside {
    /// ที่เท่าไหร่ในหมู่แทร็กซับ รวมซับภาพ
    nth: usize,
    index: u64,
    codec: String,
    lang: String,
    count: Option<usize>,
}

pub struct Reader<'a> {
    pub tools: &'a Path,
    /// ที่วางไฟล์ชั่วคราว
    pub work: &'a Path,
}

impl Reader<'_> {
    /// Err คืออ่านไม่ได้ตอนนี้ เครื่องแน่นหรือไดรฟ์ไม่ตอบ ลองใหม่ได้ · ไฟล์เสียจริงบอกใน Told
    pub fn read(&self, film: &Path, print: &Print) -> Result<Told, String> {
        let mut texts = vec![];
        let mut image = false;
        for beside in &print.beside {
            match beside.sort(&print.beside) {
                Sort::Image => image = true,
                Sort::Text => texts.push(self.beside(film, beside)),
            }
        }
        match ffprobe_json(self.tools, film) {
            Ok(head) => {
                let tracks = tracks_of(&head).into_iter();
                let (images, words): (Vec<_>, Vec<_>) = tracks.partition(|t| image_codec(&t.codec));
                image |= !images.is_empty();
                let start = head["format"]["start_time"].as_str();
                let start = start.and_then(|s| s.parse().ok()).unwrap_or(0.0);
                texts.extend(self.inside(film, start, &words));
            }
            Err(why) if timed_out(&why) => return Err(why),
            // หนังเสียแต่ไฟล์ซับข้างหนังยังดี ค้นได้
            Err(why) => texts.push(Text {
                origin: Origin {
                    track: 0,
                    beside: None,
                    lang: String::new(),
                },
                cues: Err(why),
            }),
        }
        told(texts, image)
    }

    fn beside(&self, film: &Path, beside: &Beside) -> Text {
        let path = beside_path(film, &beside.tail);
        let cues = if beside.stamp.size > MOST {
            Err("ไฟล์ซับใหญ่ผิดปกติ อาจไม่ใช่ซับข้อความ".into())
        } else {
            self.text(&path, false, 0)
        };
        let lang = lang_from_name(beside.label()).map(String::from);
        let lang = lang.unwrap_or_else(|| spoken(cues.as_deref().unwrap_or_default()));
        Text {
            origin: Origin {
                track: 0,
                beside: Some(beside.tail.clone()),
                lang,
            },
            cues,
        }
    }

    fn inside(&self, film: &Path, start: f64, tracks: &[Inside]) -> Vec<Text> {
        if tracks.is_empty() {
            return vec![];
        }
        let wants = tracks.iter().map(|track| Want {
            nth: track.nth,
            count: track.count,
        });
        // ไม่ใช่ MKV หรือ MKV แบบที่ตัวอ่านเร็วไม่แน่ใจ ใช้เครื่องมือที่อ่านทั้งไฟล์
        let quick = mkv::read(film, &wants.collect::<Vec<_>>()).unwrap_or_default();
        let mut quick = quick.into_iter();
        let is_mkv = film.extension().is_some_and(|ext| {
            let ext = ext.to_string_lossy().to_lowercase();
            matches!(ext.as_str(), "mkv" | "webm")
        });
        // ชนิดอื่นผ่าน ffmpeg ซึ่งหักเวลาเริ่มให้แล้ว
        let shift = if is_mkv { start } else { 0.0 };
        let text = |track: &Inside| {
            let cues = match quick.next() {
                Some(said) => Ok(spell(&said)),
                None => self.text(film, true, track.index),
            };
            let cues = cues.map(|cues| moved(cues, shift));
            let lang = lang_from_name(&track.lang).map_or_else(|| track.lang.clone(), String::from);
            let lang = if lang == "und" {
                spoken(cues.as_deref().unwrap_or_default())
            } else {
                lang
            };
            Text {
                origin: Origin {
                    track: track.index,
                    beside: None,
                    lang,
                },
                cues,
            }
        };
        tracks.iter().map(text).collect()
    }

    /// ทางเดียวกับหน้าซับไตเติล · เลขแทร็กของ mkvmerge ตรงกับเลขสตรีมของ ffmpeg
    fn text(&self, path: &Path, in_movie: bool, track: u64) -> Result<Vec<Cue>, String> {
        let (bytes, hint) = bytes_of(self.tools, self.work, path, in_movie, track, track)?;
        let (raw, _) = decode_text(&bytes);
        let kind = kind_of(&raw, &hint);
        if kind != "ass" {
            return Ok(parse(&raw, kind));
        }
        let words = raw.lines().filter(|line| !is_drawing(line));
        Ok(parse(&words.collect::<Vec<_>>().join("\n"), kind))
    }
}

/// แทร็กซับทุกชนิดในหนัง
fn tracks_of(head: &Value) -> Vec<Inside> {
    let streams = head["streams"].as_array().into_iter().flatten();
    let subs = streams.filter(|s| s["codec_type"] == "subtitle");
    let track = |(nth, s): (usize, &Value)| {
        let tag = |name: &str| {
            let tags = s["tags"].as_object()?;
            let found = tags.iter().find(|(key, _)| key.starts_with(name));
            found.and_then(|(_, value)| value.as_str())
        };
        Some(Inside {
            nth,
            index: s["index"].as_u64()?,
            codec: s["codec_name"].as_str().unwrap_or_default().into(),
            lang: tag("language").unwrap_or("und").to_lowercase(),
            count: tag("NUMBER_OF_FRAMES").and_then(|n| n.parse().ok()),
        })
    };
    subs.enumerate().filter_map(track).collect()
}

/// ก้อนจาก MKV เขียนเป็น SRT แล้วให้ตัวอ่านเดิมแกะ ป้ายจัดหน้ากับรหัสอักษรเก่าถูกจัดการแบบเดียวกับไฟล์ซับ
fn spell(said: &[Said]) -> Vec<Cue> {
    let mut raw = vec![];
    for line in said
        .iter()
        .filter(|s| !is_drawing(&String::from_utf8_lossy(&s.text)))
    {
        raw.extend(format!("0:0:{:.6} --> 0:0:{:.6}\n", line.from, line.to).bytes());
        let rows = line.text.split(|b| *b == b'\n');
        // บรรทัดว่างกลางประโยคคือจบประโยคของ SRT
        for row in rows.filter(|row| !row.trim_ascii().is_empty()) {
            raw.extend(row);
            raw.push(b'\n');
        }
        raw.push(b'\n');
    }
    parse(&decode_text(&raw).0, "srt")
}

/// ASS วาดรูปด้วยพิกัดในบรรทัดบทพูดได้ \p ตามด้วยเลขที่ไม่ใช่ศูนย์ ไม่ใช่คำพูด
fn is_drawing(line: &str) -> bool {
    let mut tags = line.split("\\p").skip(1);
    tags.any(|tag| tag.starts_with(|c: char| ('1'..='9').contains(&c)))
}

fn moved(mut cues: Vec<Cue>, back: f64) -> Vec<Cue> {
    for cue in &mut cues {
        cue.start = (cue.start - back).max(0.0);
        cue.end = (cue.end - back).max(cue.start);
    }
    cues
}

/// ซับไม่บอกภาษา ดูจากตัวอักษร เฉพาะตัวอักษรที่ใช้อยู่ภาษาเดียว
fn spoken(cues: &[Cue]) -> String {
    let mut count: HashMap<&str, usize> = HashMap::new();
    for c in cues.iter().take(400).flat_map(|cue| cue.text.chars()) {
        let lang = match c {
            '\u{e01}'..='\u{e5b}' => "tha",
            'ぁ'..='ヿ' => "jpn",
            '가'..='힣' => "kor",
            _ => continue,
        };
        *count.entry(lang).or_default() += 1;
    }
    let most = count.into_iter().max_by_key(|(_, n)| *n);
    most.map_or("und", |(lang, _)| lang).into()
}

/// ป้ายกับคำบรรยายของแฟนซับขยับทีละเฟรม หนึ่งประโยคเป็นหลายสิบบรรทัด และซ้อนหลายชั้นเวลาเดียวกัน รวมเป็นบรรทัดเดียว
fn joined(cues: Vec<Cue>) -> Vec<Cue> {
    let mut whole: Vec<Cue> = vec![];
    let mut last: HashMap<String, usize> = HashMap::new();
    for cue in cues {
        let same = last.get(&cue.text).and_then(|at| whole.get_mut(*at));
        if let Some(same) = same.filter(|same| cue.start <= same.end + BLINK) {
            same.end = same.end.max(cue.end);
            continue;
        }
        last.insert(cue.text.clone(), whole.len());
        whole.push(cue);
    }
    whole
}

fn told(texts: Vec<Text>, image: bool) -> Result<Told, String> {
    let mut told = Told {
        kind: Kind::None,
        why: String::new(),
        origins: vec![],
        lines: vec![],
    };
    for text in texts {
        let cues = match text.cues {
            Ok(cues) => cues,
            Err(why) if timed_out(&why) => return Err(why),
            Err(why) => {
                if told.why.is_empty() {
                    told.why = why.split_whitespace().collect::<Vec<_>>().join(" ");
                }
                continue;
            }
        };
        let origin = told.origins.len();
        told.origins.push(text.origin);
        let mut cues: Vec<Cue> = cues
            .into_iter()
            .filter(|cue| !cue.text.is_empty() && cue.start.is_finite() && cue.end.is_finite())
            .collect();
        cues.sort_by(|a, b| a.start.total_cmp(&b.start));
        told.lines.extend(joined(cues).into_iter().map(|cue| Line {
            origin,
            from: cue.start,
            to: cue.end.max(cue.start),
            text: cue.text,
        }));
    }
    told.lines.sort_by(|a, b| a.from.total_cmp(&b.from));
    told.kind = if !told.origins.is_empty() {
        Kind::Lines
    } else if !told.why.is_empty() {
        Kind::Failed
    } else if image {
        Kind::Image
    } else {
        Kind::None
    };
    Ok(told)
}

#[cfg(test)]
#[path = "read_tests.rs"]
mod tests;
