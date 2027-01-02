//! คำสั่ง mkvmerge ของขั้นรวมไฟล์ (BUGS ข้อ 1068) · แยกจาก mux.rs เพราะเลขแทร็กกับไฟล์แนบของ mkvmerge นับคนละแบบกับ ffmpeg
use std::path::Path;

use serde_json::Value;

use super::args::words;
use super::mux::Parts;
use super::run::Work;
use super::sound::Sound;
use super::source::{PROBE_TIMEOUT, TrackTag};
use super::tracks::AudioOut;
use crate::app::frameserver::is_script;
use crate::app::streams::one_file;
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded};
use crate::subtitle::fonts::mime_of;

fn millis(shift: f64) -> i64 {
    (shift * 1000.0).round() as i64
}

fn yes(b: bool) -> &'static str {
    if b { "yes" } else { "no" }
}

/// เลขแทร็กของ mkvmerge เรียงตามชนิด กับไฟล์แนบ
#[derive(Default)]
pub struct MkvIds {
    audio: Vec<u64>,
    subs: Vec<u64>,
    /// ภาษาแบบละเอียดของแต่ละแทร็กเสียง เช่น zh-Hant ที่ ffprobe บอกแค่ chi
    audio_lang: Vec<String>,
    /// เลขกับขนาด
    images: Vec<(u64, u64)>,
    files: Vec<(u64, u64)>,
}

impl MkvIds {
    pub fn read(w: &Work) -> Result<Self, String> {
        let out = run_tool_timeout(w.cx.tools, "mkvmerge", ["-J", &w.src.path], PROBE_TIMEOUT)?;
        if !tool_succeeded("mkvmerge", &out.status) {
            return Err(format!(
                "อ่านแทร็กของต้นฉบับไม่ได้ {}",
                output_fail("mkvmerge", &out, true)
            ));
        }
        let j: Value = serde_json::from_slice(&out.stdout).map_err(|e| e.to_string())?;
        let mut ids = MkvIds::default();
        for t in j["tracks"].as_array().into_iter().flatten() {
            let id = t["id"].as_u64().unwrap_or(0);
            match t["type"].as_str().unwrap_or("") {
                "audio" => {
                    ids.audio.push(id);
                    let lang = t["properties"]["language_ietf"].as_str().unwrap_or("");
                    ids.audio_lang.push(lang.into());
                }
                "subtitles" => ids.subs.push(id),
                _ => {}
            }
        }
        for a in j["attachments"].as_array().into_iter().flatten() {
            let id = a["id"].as_u64().unwrap_or(0);
            let mime = a["content_type"].as_str().unwrap_or("");
            let size = a["size"].as_u64().unwrap_or(0);
            if mime.starts_with("image/") {
                ids.images.push((id, size));
            } else {
                ids.files.push((id, size));
            }
        }
        Ok(ids)
    }

    /// ไฟล์แนบที่ผู้ใช้ให้เอาไป
    fn wanted(&self, w: &Work) -> impl Iterator<Item = &(u64, u64)> {
        let images = self.images.iter().filter(|_| w.spec.cover);
        images.chain(self.files.iter().filter(|_| w.spec.fonts))
    }

    /// เลขของซับ ASS ที่ผู้ใช้เอาไปทั้งสไตล์
    pub fn styled_subs(&self, w: &Work) -> Vec<u64> {
        let kept = |stream: u64| {
            w.tracks.subs.iter().any(|s| {
                s.src.stream == stream
                    && s.codec == "copy"
                    && matches!(s.src.codec.as_str(), "ass" | "ssa")
            })
        };
        let all = w.src.subs.iter().zip(&self.subs);
        all.filter(|(s, _)| kept(s.stream))
            .map(|(_, id)| *id)
            .collect()
    }

    pub fn attached_bytes(&self, w: &Work) -> u64 {
        self.wanted(w).map(|(_, size)| size).sum()
    }
}

fn joined(ids: &[u64]) -> String {
    ids.iter()
        .map(ToString::to_string)
        .collect::<Vec<_>>()
        .join(",")
}

/// ป้ายพิเศษของแทร็กที่แปลงเสียงมา ไฟล์ที่แปลงแล้วไม่มีป้ายติดมาเอง
fn mkv_flags(flags: &[&str]) -> Vec<String> {
    flags
        .iter()
        .filter_map(|f| {
            Some(match *f {
                "forced" => "--forced-display-flag",
                "hearing_impaired" => "--hearing-impaired-flag",
                "visual_impaired" => "--visual-impaired-flag",
                "comment" => "--commentary-flag",
                "original" => "--original-flag",
                _ => return None,
            })
        })
        .flat_map(|o| [o.to_string(), "0:yes".into()])
        .collect()
}

/// แทร็กเสียงที่แปลงแล้วหนึ่งแทร็ก ป้ายกับเวลามาก่อนที่อยู่ไฟล์
fn sound_args(w: &Work, own: Option<&MkvIds>, t: &AudioOut, sound: &Sound) -> Vec<String> {
    let mut a = vec![];
    let lang = own
        .and_then(|o| {
            let nth = w.src.audio.iter().position(|x| x.stream == t.src.stream)?;
            o.audio_lang.get(nth).filter(|l| !l.is_empty())
        })
        .unwrap_or(&t.src.tag.lang);
    a.extend(["--language".into(), format!("0:{}", lang_or_und(lang))]);
    a.extend(["--track-name".into(), format!("0:{}", t.title)]);
    a.extend([
        "--default-track-flag".into(),
        format!("0:{}", yes(t.default)),
    ]);
    a.extend(mkv_flags(&t.src.tag.flags));
    a.extend(["--sync".into(), format!("0:{}", millis(sound.shift))]);
    a.push(sound.path.to_string_lossy().to_string());
    a
}

pub fn mkv_args(w: &Work, p: &Parts, shift: f64, out: &Path) -> Vec<String> {
    let own = p.extras.own.as_ref();
    let v = &w.src.video.tag;
    let mut a = words("--gui-mode --output");
    a.push(out.to_string_lossy().to_string());
    // แท็กของไฟล์พักบอกแค่ว่า ffmpeg เขียน ไม่ใช่ข้อมูลของหนัง
    a.extend(words("--no-global-tags --no-chapters"));
    a.extend(["--language".into(), format!("0:{}", lang_or_und(&v.lang))]);
    a.extend(["--track-name".into(), format!("0:{}", v.title)]);
    a.extend([
        "--default-track-flag".into(),
        format!("0:{}", yes(v.default)),
    ]);
    a.extend(["--sync".into(), format!("0:{}", millis(shift))]);
    if w.video.hides_full_range() {
        a.extend(words("--color-range 0:2"));
    }
    a.extend(w.video.view.mkv_args());
    a.push(p.video.to_string_lossy().to_string());

    let mut order = vec!["0:0".to_string()];
    let kept = Kept::of(w, p, own);
    // เลขไฟล์ของ mkvmerge นับตามลำดับที่ใส่ ไฟล์ภาพเป็น 0
    let mut file = 1;
    if needs_rest(w, p) {
        a.extend(rest_args(w, p, &kept, own));
        a.push(only(&p.rest.path));
        file += 1;
    }

    let mut n = 0;
    for (i, t) in w.tracks.audio.iter().enumerate() {
        let Some(sound) = t.convert.as_ref().and_then(|_| p.sounds.get(n)) else {
            order.push(format!("1:{}", kept.audio[i]));
            continue;
        };
        n += 1;
        a.extend(sound_args(w, own, t, sound));
        order.push(format!("{file}:0"));
        file += 1;
    }
    order.extend(kept.subs.iter().map(|id| format!("1:{id}")));

    // ไฟล์พักไม่มีไฟล์แนบ เอาจากต้นฉบับอีกทาง
    if p.rest.prepared
        && let Some(ids) = own.map(|o| wanted_files(w, o)).filter(|i| !i.is_empty())
    {
        a.extend(words("-D -A -S -B -T --no-global-tags --no-chapters -m"));
        a.extend([joined(&ids), only(Path::new(&w.src.path))]);
    }
    if let Some((path, mime)) = &p.extras.cover {
        let ext = path.extension().unwrap_or_default().to_string_lossy();
        a.extend(["--attachment-name".into(), format!("cover.{ext}")]);
        a.extend(["--attachment-mime-type".into(), (*mime).into()]);
        a.extend(["--attach-file".into(), path.to_string_lossy().to_string()]);
    }
    for font in &p.extras.fonts {
        a.extend(["--attachment-mime-type".into(), mime_of(font).into()]);
        a.extend(["--attach-file".into(), font.to_string_lossy().to_string()]);
    }
    a.extend(["--track-order".into(), order.join(",")]);
    a
}

fn lang_or_und(lang: &str) -> &str {
    if lang.is_empty() { "und" } else { lang }
}

fn wanted_files(w: &Work, own: &MkvIds) -> Vec<u64> {
    own.wanted(w).map(|(id, _)| *id).collect()
}

/// เลขของแทร็กที่คัดลอก ในไฟล์ที่ mkvmerge จะอ่าน · ตำแหน่งตรงกับ tracks.audio และ tracks.subs
struct Kept {
    audio: Vec<u64>,
    subs: Vec<u64>,
}

impl Kept {
    fn of(w: &Work, p: &Parts, own: Option<&MkvIds>) -> Self {
        // ไฟล์พักที่ ffmpeg เขียน เลขของ mkvmerge ตรงกับลำดับสตรีม · ไฟล์ต้นทางนับจากแทร็กลำดับเดียวกันของชนิดเดียวกัน
        let id = |stream: u64, all: &[u64], of: fn(&MkvIds) -> &Vec<u64>| {
            if p.rest.prepared {
                return p.rest.input(stream).1;
            }
            let nth = all.iter().position(|s| *s == stream);
            own.zip(nth)
                .and_then(|(o, n)| of(o).get(n).copied())
                .unwrap_or(stream)
        };
        let audio: Vec<u64> = w.src.audio.iter().map(|a| a.stream).collect();
        let subs: Vec<u64> = w.src.subs.iter().map(|s| s.stream).collect();
        Self {
            audio: w
                .tracks
                .audio
                .iter()
                .map(|a| id(a.src.stream, &audio, |o| &o.audio))
                .collect(),
            subs: w
                .tracks
                .subs
                .iter()
                .map(|s| id(s.src.stream, &subs, |o| &o.subs))
                .collect(),
        }
    }
}

/// ต้นฉบับที่เป็น VOB ไม่ต่อไฟล์ถัดไปของแผ่นมาด้วย เสียงจะยาวเกินภาพที่แปลง
fn only(file: &Path) -> String {
    one_file(file).to_string_lossy().into()
}

/// มีอะไรให้เอาจากไฟล์นี้ไหม · ไม่มีแล้วยังใส่ในคำสั่ง ไฟล์ชนิดที่ mkvmerge ไม่รู้จัก เช่น WMV กับสคริปต์ ล้มทั้งงานหลังเข้ารหัสภาพจบ (BUGS ข้อ 1235)
fn needs_rest(w: &Work, p: &Parts) -> bool {
    let sounds = w.tracks.audio.iter().any(|t| t.convert.is_none());
    // MKV มีป้ายของทั้งไฟล์ติดไปด้วย
    if sounds || !w.tracks.subs.is_empty() || p.rest.prepared || w.src.is_mkv() {
        return true;
    }
    w.spec.chapters && w.src.chapters > 0 && w.video.cut.is_none() && mkvmerge_reads(w)
}

/// ชนิดไฟล์ที่ ffmpeg อ่านได้แต่ mkvmerge อ่านไม่ได้
fn mkvmerge_reads(w: &Work) -> bool {
    let unknown = ["asf", "mxf", "nut", "gxf", "dv"];
    !is_script(Path::new(&w.src.path)) && !unknown.contains(&w.src.container.as_str())
}

/// ตัวเลือกของไฟล์ที่ให้เสียงกับซับ
fn rest_args(w: &Work, p: &Parts, kept: &Kept, own: Option<&MkvIds>) -> Vec<String> {
    let mut a = words("-D -B");
    let copied: Vec<(usize, u64)> = w
        .tracks
        .audio
        .iter()
        .enumerate()
        .filter(|(_, t)| t.convert.is_none())
        .map(|(i, _)| (i, kept.audio[i]))
        .collect();
    let ids: Vec<u64> = copied.iter().map(|(_, id)| *id).collect();
    if ids.is_empty() {
        a.push("-A".into());
    } else {
        a.extend(["-a".into(), joined(&ids)]);
    }
    if kept.subs.is_empty() {
        a.push("-S".into());
    } else {
        a.extend(["-s".into(), joined(&kept.subs)]);
    }
    // แทร็กเดิมที่เก็บคู่กับแทร็กที่แปลง ไม่เป็นแทร็กหลักแล้ว
    for (i, id) in &copied {
        let t = &w.tracks.audio[*i];
        if t.default != t.src.tag.default {
            a.extend([
                "--default-track-flag".into(),
                format!("{id}:{}", yes(t.default)),
            ]);
        }
    }
    for (s, id) in w.tracks.subs.iter().zip(&kept.subs) {
        let on = |t: &TrackTag| t.flags.contains(&"forced");
        if on(&s.tag) != on(&s.src.tag) {
            a.extend([
                "--forced-display-flag".into(),
                format!("{id}:{}", yes(on(&s.tag))),
            ]);
        }
    }
    let delays = copied.iter().map(|(i, _)| w.tracks.audio[*i].delay);
    let delays = delays.chain(w.tracks.subs.iter().map(|s| s.delay));
    for (id, delay) in ids.iter().chain(&kept.subs).zip(delays) {
        let by = millis(p.rest.shift + delay);
        if by != 0 {
            a.extend(["--sync".into(), format!("{id}:{by}")]);
        }
    }
    let shift = millis(p.rest.shift);
    if !w.spec.chapters || (w.video.cut.is_some() && !p.rest.prepared) {
        a.push("--no-chapters".into());
    } else if shift != 0 && w.src.chapters > 0 {
        a.extend(["--chapter-sync".into(), shift.to_string()]);
    }
    let files = match own {
        Some(o) if !p.rest.prepared => wanted_files(w, o),
        _ => vec![],
    };
    if files.is_empty() {
        a.push("-M".into());
    } else {
        a.extend(["-m".into(), joined(&files)]);
    }
    a
}
