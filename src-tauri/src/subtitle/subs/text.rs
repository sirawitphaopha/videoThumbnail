//! ซับข้อความ รหัสอักษร แยกบรรทัด SRT VTT ASS ดึงซับจากไฟล์ และภาพหนังหนึ่งภาพ
//! แยกจาก subs/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;

// ---------------------------------------------------------------- แยกบรรทัด

/// เวลา 00:01:02,345 · 00:01:02.345 · 01:02.345 · 0:01:02.34 (ASS ทศนิยมสองหลัก)
fn time(s: &str) -> Option<f64> {
    let s = s.trim().replace(',', ".");
    let parts: Vec<&str> = s.split(':').collect();
    let (h, m, sec) = match parts.as_slice() {
        [h, m, sec] => (
            h.parse::<f64>().ok()?,
            m.parse::<f64>().ok()?,
            sec.parse::<f64>().ok()?,
        ),
        [m, sec] => (0.0, m.parse::<f64>().ok()?, sec.parse::<f64>().ok()?),
        _ => return None,
    };
    Some(h * 3600.0 + m * 60.0 + sec)
}

/// ข้อความที่คนอ่าน ไม่มีแท็ก {\an8} <i> </font> ไม่มีโค้ดรูปวาด (\p1) · \N \n เป็นขึ้นบรรทัด \h เป็นเว้นวรรค
/// ส่วนปีกกาใช้ตัวเดียวกับตัวแปลงชนิดซับ เดิมป้ายวาดของอนิเมะขึ้นเป็นตัวเลขเต็มรายการ (BUGS ข้อ 1534)
pub(crate) fn clean(t: &str) -> String {
    let text = crate::subtitle::subdoc::bare(&crate::subtitle::subdoc::ass_to_srt_text(t));
    without_angles(&text)
        .lines()
        .map(str::trim_end)
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string()
}

/// ตัดแท็กแบบ <font color=…> · < ที่ไม่ได้ตามด้วยชื่อแท็ก หรือไม่มีตัวปิด เป็นข้อความธรรมดา เช่น 1 < 2
fn without_angles(t: &str) -> String {
    let mut out = String::new();
    let mut rest = t;
    while let Some((head, tail)) = rest.split_once('<') {
        out.push_str(head);
        let named = tail.starts_with(|c: char| c.is_ascii_alphabetic() || c == '/');
        match tail.split_once('>').filter(|_| named) {
            Some((_, after)) => rest = after,
            None => {
                out.push('<');
                rest = tail;
            }
        }
    }
    out.push_str(rest);
    out
}

pub fn kind_of(raw: &str, ext: &str) -> &'static str {
    let head = raw.trim_start_matches('\u{FEFF}').trim_start();
    if head.starts_with("WEBVTT") || ext == "vtt" {
        "vtt"
    } else if raw.contains("[Events]")
        || raw.contains("\nDialogue:")
        || matches!(ext, "ass" | "ssa")
    {
        "ass"
    } else {
        "srt"
    }
}

/// SRT กับ VTT · บล็อกที่มีบรรทัด --> คือหนึ่งบรรทัดซับ ข้อความคือบรรทัดถัดไปจนบรรทัดว่าง
fn parse_timed(raw: &str) -> Vec<Cue> {
    let lines: Vec<&str> = raw.lines().collect();
    let mut cues = Vec::new();
    let mut i = 0;
    while i < lines.len() {
        let l = lines[i];
        if let Some((a, b)) = l.split_once("-->") {
            let b = b.split_whitespace().next().unwrap_or("");
            if let (Some(s), Some(e)) = (time(a), time(b)) {
                let mut text = Vec::new();
                i += 1;
                while i < lines.len() && !lines[i].trim().is_empty() {
                    text.push(lines[i]);
                    i += 1;
                }
                cues.push(Cue {
                    n: cues.len() + 1,
                    start: s,
                    end: e,
                    text: clean(&text.join("\n")),
                });
                continue;
            }
        }
        i += 1;
    }
    cues
}

/// ASS SSA · ใช้บรรทัด Format ของ [Events] หาว่า Start End Text อยู่ช่องไหน
fn parse_ass(raw: &str) -> Vec<Cue> {
    let mut fields: Vec<String> = vec![
        "layer", "start", "end", "style", "name", "marginl", "marginr", "marginv", "effect", "text",
    ]
    .into_iter()
    .map(String::from)
    .collect();
    let mut in_events = false;
    let mut out = Vec::new();
    for l in raw.lines() {
        let t = l.trim();
        if t.starts_with('[') {
            in_events = t.eq_ignore_ascii_case("[events]");
            continue;
        }
        if !in_events {
            continue;
        }
        if let Some(f) = t.strip_prefix("Format:") {
            fields = f.split(',').map(|x| x.trim().to_lowercase()).collect();
        } else if let Some(d) = t.strip_prefix("Dialogue:") {
            let parts: Vec<&str> = d.splitn(fields.len(), ',').collect();
            let at = |k: &str| {
                fields
                    .iter()
                    .position(|f| f == k)
                    .and_then(|i| parts.get(i))
                    .map(|s| s.trim())
            };
            if let (Some(s), Some(e), Some(tx)) = (
                at("start").and_then(time),
                at("end").and_then(time),
                fields
                    .iter()
                    .position(|f| f == "text")
                    .and_then(|i| parts.get(i)),
            ) {
                out.push(Cue {
                    n: 0,
                    start: s,
                    end: e,
                    text: clean(tx),
                });
            }
        }
    }
    out.sort_by(|a, b| {
        a.start
            .partial_cmp(&b.start)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    for (i, c) in out.iter_mut().enumerate() {
        c.n = i + 1;
    }
    out
}

pub fn parse(raw: &str, kind: &str) -> Vec<Cue> {
    if kind == "ass" {
        parse_ass(raw)
    } else {
        parse_timed(raw)
    }
}

// ---------------------------------------------------------------- ดึงซับ

/// ไฟล์ในตระกูล Matroska ที่ mkvextract ดึงแทร็กได้ ดูจากนามสกุล
pub(crate) fn is_mkv(p: &Path) -> bool {
    matches!(
        p.extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .as_deref(),
        Some("mkv" | "mka" | "mks" | "mk3d" | "webm")
    )
}

/// โฟลเดอร์ชั่วคราวของโปรแกรม ล้างเองตอนเปิดครั้งหน้า
pub(crate) fn work_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("tmp");
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

/// ข้อความของซับ · ไฟล์ที่เพิ่มอ่านตรง · ซับในหนัง MKV ดึงด้วย mkvextract · MP4 ให้ ffmpeg แปลงเป็น SRT
pub fn text_of(
    tools: &Path,
    work: &Path,
    path: &Path,
    in_movie: bool,
    tid: u64,
    ff: u64,
) -> Result<SubText, String> {
    let (bytes, hint) = bytes_of(tools, work, path, in_movie, tid, ff)?;
    let (raw, charset) = decode_text(&bytes);
    let kind = kind_of(&raw, &hint).to_string();
    let cues = parse(&raw, &kind);
    Ok(SubText {
        raw,
        kind,
        charset,
        cues,
    })
}

/// ซับข้อความชนิดที่ ffmpeg อ่านได้แต่ตัวอ่านของโปรแกรมไม่รู้จัก · เปิดแล้วแปลงเป็น ASS ด้วย ffmpeg สีกับตัวเอียงตามแท็กเดิมไม่หาย
/// (พี่กันสั่ง 15 พ.ย. 2569 "เราอยากให้มันแปลงจาก text sub ตัวอื่นมา PGS ได้") · .sub ที่เป็นซับภาพของ DVD ไปตัวดูซับภาพ ไม่มาถึงตรงนี้
pub const FF_TEXT: &[&str] = &[
    "smi", "sami", "lrc", "rt", "jss", "aqt", "pjs", "mpl", "sub", "scc",
];
/// ซับข้อความที่ ffmpeg ไม่มีตัวอ่าน โปรแกรมแปลงเป็น SRT เอง (subconv.rs)
pub const OWN_TEXT: &[&str] = &["sbv", "ttml", "dfxp"];

/// ไบต์ของซับตามที่อยู่ในไฟล์ กับนามสกุลที่ใช้ช่วยเดาชนิด (ว่าง = ดูจากเนื้อ) · ตัวแก้ซับ (subdoc.rs) ใช้ร่วม
pub fn bytes_of(
    tools: &Path,
    work: &Path,
    path: &Path,
    in_movie: bool,
    tid: u64,
    ff: u64,
) -> Result<(Vec<u8>, String), String> {
    bytes_with(tools, work, path, in_movie, tid, ff, &|_| {})
}

/// ดึงแทร็กซับข้อความออกจากหนังลงไฟล์ · หนังใหญ่บนไดรฟ์ช้าอ่านเกินสิบนาทีได้ จึงไม่มีเวลาตาย บอกความคืบหน้าและกดหยุดได้แทน
/// เดิมครบ 600 วินาทีแล้วถูกหยุด เปิดกี่ครั้งก็ไม่ได้ (BUGS ข้อ 1526)
fn pull_track(
    tools: &Path,
    work: &Path,
    path: &Path,
    (tid, ff): (u64, u64),
    on: &dyn Fn(f64),
) -> Result<Vec<u8>, String> {
    let shown = path.to_string_lossy();
    let _held = crate::app::reading::reading(&shown, "กำลังดึงซับจากหนัง");
    let _stop = crate::subtitle::imgstop::begin(&crate::subtitle::imgstop::key(path, ff));
    let out = work.join(format!("sub-{}.srt", crate::cover::poster_image::unique()));
    let mkv = is_mkv(path);
    let (tool, args): (&str, Vec<OsString>) = if mkv {
        let mut to = OsString::from(format!("{tid}:"));
        to.push(&out);
        let args = ["--ui-language", "en", "--gui-mode", "tracks"].map(OsString::from);
        (
            "mkvextract",
            args.into_iter().chain([path.into(), to]).collect(),
        )
    } else {
        let head = [
            "-v",
            "error",
            "-nostdin",
            "-nostats",
            "-progress",
            "pipe:1",
            "-i",
        ];
        let map = format!("0:{ff}");
        let tail = ["-map", map.as_str(), "-f", "srt"].map(OsString::from);
        let args = head.map(OsString::from).into_iter().chain([path.into()]);
        (
            "ffmpeg",
            args.chain(tail).chain([out.clone().into()]).collect(),
        )
    };
    let length = if mkv { 0.0 } else { film_length(tools, path) };
    let ran = crate::subtitle::vobsub::run_progress(tools, tool, &args, length, on);
    let got = std::fs::read(&out);
    let _ = std::fs::remove_file(&out);
    let ran = ran.map_err(|e| {
        if e == crate::subtitle::vobsub::IMG_CANCELLED {
            "หยุดดึงซับจากหนังแล้ว เปิดแทร็กนี้อีกครั้งเพื่อเริ่มใหม่".into()
        } else {
            e
        }
    });
    match (ran?, got) {
        ((true, _, _), Ok(b)) => Ok(b),
        ((_, tail, _), _) => Err(format!(
            "ดึงซับจากหนังไม่ได้  {}",
            crate::app::tools::explain_fail(tool, &tail, None).line()
        )),
    }
}

fn film_length(tools: &Path, path: &Path) -> f64 {
    let probe = crate::app::streams::ffprobe_json(tools, path).unwrap_or_default();
    let length = probe["format"]["duration"].as_str().unwrap_or_default();
    length.parse().unwrap_or(0.0)
}

/// เรื่องที่ต้องบอกคนที่เปิดไฟล์ซับนี้ · เฟรมเรตที่เลือกให้ หรือบรรทัดที่แปลงมาไม่ได้
pub fn note_for(tools: &Path, sub: &Path, raw: &[u8]) -> Option<String> {
    if let Some(rate) = rate_for(tools, sub, raw) {
        return Some(rate.note);
    }
    let ext = sub.extension()?.to_string_lossy().to_lowercase();
    if !OWN_TEXT.contains(&ext.as_str()) {
        return None;
    }
    let made = crate::subtitle::subconv::to_srt(&ext, &decode_text(raw).0).ok()?;
    Some(made.note())
}

/// แบบเดียวกัน พร้อมบอกความคืบหน้าตอนอ่านทั้งหนัง 0 ถึง 100
pub fn bytes_with(
    tools: &Path,
    work: &Path,
    path: &Path,
    in_movie: bool,
    tid: u64,
    ff: u64,
    on: &dyn Fn(f64),
) -> Result<(Vec<u8>, String), String> {
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    // อ่านตรงเฉพาะไฟล์ซับข้อความ · ไฟล์ห่อที่เพิ่ม (MKS MKA MP4) ดึงแทร็กด้วยเครื่องมือแบบซับในหนัง
    // (ผู้ช่วยตรวจขั้น 10 ข้อ 6 · เดิมอ่าน MKS ทั้งไฟล์เป็นข้อความ ได้อักษรขยะ 0 บรรทัด)
    let plain = matches!(ext.as_str(), "srt" | "ass" | "ssa" | "vtt" | "txt");
    if !in_movie && OWN_TEXT.contains(&ext.as_str()) {
        let raw = std::fs::read(path).map_err(|e| format!("อ่านไฟล์ซับไม่ได้ {e}"))?;
        return Ok((
            crate::subtitle::subconv::to_srt(&ext, &decode_text(&raw).0)?
                .text
                .into_bytes(),
            "srt".into(),
        ));
    }
    if !in_movie && FF_TEXT.contains(&ext.as_str()) {
        // ffmpeg อ่านซับข้อความเป็น UTF-8 · ไฟล์ไทยแบบเก่าบอกชุดอักษรที่เดาได้ก่อน
        let raw = std::fs::read(path).map_err(|e| format!("อ่านไฟล์ซับไม่ได้ {e}"))?;
        let cs = guess_charset(&raw);
        let mut args: Vec<OsString> = vec!["-v".into(), "error".into(), "-nostdin".into()];
        if cs != "UTF-8" && !raw.starts_with(&[0xFF, 0xFE]) && !raw.starts_with(&[0xFE, 0xFF]) {
            args.push("-sub_charenc".into());
            args.push(cs.into());
        }
        if let Some(rate) = rate_for(tools, path, &raw) {
            // ไฟล์ที่มีไม่ถึงสามบรรทัด ffmpeg เดาชนิดเองไม่ออก
            args.extend(["-f".into(), "microdvd".into()]);
            if let Some(fps) = rate.fps {
                args.extend(["-subfps".into(), fps.into()]);
            }
        }
        args.extend([
            "-i".into(),
            path.into(),
            "-map".into(),
            "0:s:0".into(),
            "-c:s".into(),
            "ass".into(),
            "-f".into(),
            "ass".into(),
            "-".into(),
        ]);
        let o = run_tool_timeout(tools, "ffmpeg", &args, Duration::from_secs(120))?;
        if !tool_succeeded("ffmpeg", &o.status) || o.stdout.is_empty() {
            let why = String::from_utf8_lossy(&o.stderr)
                .lines()
                .rev()
                .find(|l| !l.trim().is_empty())
                .unwrap_or("")
                .trim()
                .to_string();
            return Err(format!("แปลงซับ .{ext} ไม่สำเร็จ {why}"));
        }
        return Ok((o.stdout, "ass".into()));
    }
    let bytes = if !in_movie && plain {
        std::fs::read(path).map_err(|e| format!("อ่านไฟล์ซับไม่ได้ {e}"))?
    } else {
        pull_track(tools, work, path, (tid, ff), on)?
    };
    let hint = if plain && !in_movie {
        ext
    } else if is_mkv(path) {
        String::new()
    } else {
        "srt".into()
    };
    Ok((bytes, hint))
}

/// ภาพหนังหนึ่งภาพที่เวลา t สูง h จุด เป็น data URL (JPEG)
pub fn frame(tools: &Path, movie: &Path, t: f64, h: u32) -> Result<String, String> {
    Ok(format!(
        "data:image/jpeg;base64,{}",
        crate::audio::audiograph::b64(&frame_jpg(tools, movie, t, h)?)
    ))
}

/// ภาพหนังหนึ่งภาพ เป็นไบต์ JPEG · ใช้ตัวดึงภาพตรงเฟรมของหน้าแก้ซับ (vidframes.rs) ตัวเดียวกัน
/// เลือกภาพแรกที่ไม่ใช่รูปปก เดิมไม่ระบุ ไฟล์ MP4 ที่มีปกใหญ่กว่าภาพหนัง ffmpeg หยิบปกมาแทนภาพหนัง
pub(crate) fn frame_jpg(tools: &Path, movie: &Path, t: f64, h: u32) -> Result<Vec<u8>, String> {
    crate::video::vidframes::frames_jpg(tools, movie, t, 1, h)?
        .into_iter()
        .next()
        .ok_or_else(|| "ดึงภาพหนังไม่ได้".into())
}

/// เวลาที่จะดึงภาพ · อยู่ช่วง 12% ถึง 87% ของเรื่อง เลี่ยงโลโก้ต้นเรื่องกับเครดิตท้ายเรื่อง · ลองรอบใหม่ได้เวลาใหม่
pub(crate) fn frame_time(duration: f64, seed: u64, attempt: u64) -> f64 {
    if duration <= 0.0 {
        return 1.0;
    }
    let n = seed.wrapping_add(attempt.wrapping_mul(37)) % 76;
    duration * (0.12 + n as f64 / 100.0)
}

/// ภาพมืดหรือภาพเรียบมาก JPEG จะเล็กผิดปกติ ลองเวลาใหม่ได้ภาพที่ดูรู้เรื่องกว่า
pub(crate) const FRAME_MIN_BYTES: usize = 9000;

/// ภาพที่ดูรู้เรื่องที่สุดจากสามเวลาที่สุ่ม · ไม่ได้เลยสักภาพคือเสียงหรือซับยาวกว่าภาพ เวลาที่สุ่มจากความยาวไฟล์
/// จึงเลยภาพสุดท้ายไปแล้ว ถอยมาเอาต้นเรื่อง (BUGS ข้อ 1161)
pub(crate) fn random_frame(
    tools: &Path,
    movie: &Path,
    duration: f64,
    seed: u64,
) -> Option<Vec<u8>> {
    let at = |t| frame_jpg(tools, movie, t, 540).ok();
    let mut best: Option<Vec<u8>> = None;
    for attempt in 0..3 {
        let Some(jpg) = at(frame_time(duration, seed, attempt)) else {
            continue;
        };
        let enough = jpg.len() >= FRAME_MIN_BYTES;
        if best.as_ref().is_none_or(|b| jpg.len() > b.len()) {
            best = Some(jpg);
        }
        if enough {
            break;
        }
    }
    best.or_else(|| at(1.0)).or_else(|| at(0.0))
}

#[cfg(test)]
#[path = "frame_tests.rs"]
mod frame_tests;
