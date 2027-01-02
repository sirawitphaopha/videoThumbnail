//! อ่านข้อมูลไฟล์เสียง แท็กชื่อกลาง ชื่อแท็กของ APE กับ Vorbis ปกที่แนบ และตัวลองแปลงหาขนาดไฟล์
//! แยกจาก audio/convert/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R7 (BUGS ข้อ 977.7) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ชื่อกลางของข้อมูลเพลง กับชื่อที่ ffprobe อาจใช้ (ID3 MP4 Vorbis comment APE เรียกไม่เหมือนกัน)
pub(super) const CANON: [(&str, &[&str]); 14] = [
    ("title", &["title"]),
    ("artist", &["artist"]),
    ("album", &["album"]),
    (
        "album_artist",
        &["album_artist", "albumartist", "album artist"],
    ),
    ("date", &["date", "year"]),
    ("track", &["track", "tracknumber"]),
    ("disc", &["disc", "discnumber"]),
    ("genre", &["genre"]),
    ("composer", &["composer"]),
    ("comment", &["comment", "description"]),
    ("replaygain_track_gain", &["replaygain_track_gain"]),
    ("replaygain_track_peak", &["replaygain_track_peak"]),
    ("replaygain_album_gain", &["replaygain_album_gain"]),
    ("replaygain_album_peak", &["replaygain_album_peak"]),
];

/// ช่องที่ตัวเขียนไฟล์จดเรื่องของตัวมันเอง ไม่ใช่ข้อมูลเพลง ใส่ต่อแล้วโกหก
const OF_THE_BOX: [&str; 13] = [
    "encoder",
    "encoder_options",
    "major_brand",
    "minor_version",
    "compatible_brands",
    "creation_time",
    "handler_name",
    "vendor_id",
    "language",
    "duration",
    "bps",
    "number_of_frames",
    "number_of_bytes",
];

fn of_the_box(key: &str) -> bool {
    let plain = key.split('-').next().unwrap_or(key);
    OF_THE_BOX.contains(&plain) || key.starts_with("_statistics")
}

/// ช่องที่รู้จักใช้ชื่อกลาง ช่องอื่นใช้ชื่อเดิม เนื้อเพลง ISRC เลข MusicBrainz ต้องติดไปด้วย (BUGS ข้อ 1526)
pub fn canon_tags(obj: &Value) -> Vec<Tag> {
    let Some(map) = obj.as_object() else {
        return vec![];
    };
    let mut out = vec![];
    for (canon, alias) in CANON {
        if let Some(v) = map
            .iter()
            .find(|(k, _)| alias.contains(&k.to_lowercase().as_str()))
            .and_then(|(_, v)| v.as_str())
        {
            let v = v.trim();
            if !v.is_empty() {
                out.push(Tag {
                    key: canon.into(),
                    value: v.into(),
                });
            }
        }
    }
    let known = |key: &str| CANON.iter().any(|(_, alias)| alias.contains(&key));
    for (key, value) in map {
        let low = key.to_lowercase();
        let value = value.as_str().unwrap_or("").trim();
        if !value.is_empty() && !known(&low) && !of_the_box(&low) {
            out.push(Tag {
                key: key.clone(),
                value: value.into(),
            });
        }
    }
    out
}

/// ชื่อช่องในแท็ก APEv2 (WavPack Monkey's Audio TAK)
pub fn ape_key(canon: &str) -> String {
    match canon {
        "title" => "Title",
        "artist" => "Artist",
        "album" => "Album",
        "album_artist" => "Album Artist",
        "date" => "Year",
        "track" => "Track",
        "disc" => "Disc",
        "genre" => "Genre",
        "composer" => "Composer",
        "comment" => "Comment",
        other => return other.to_uppercase(),
    }
    .into()
}

/// ชื่อช่องของ Vorbis comment (Opus)
pub fn vorbis_key(canon: &str) -> String {
    match canon {
        "album_artist" => "ALBUMARTIST".into(),
        "track" => "TRACKNUMBER".into(),
        "disc" => "DISCNUMBER".into(),
        other => other.to_uppercase(),
    }
}

/// ชนิดที่ไม่เสียคุณภาพและเก็บตัวอย่างเป็นทศนิยม · ชนิดที่เสียคุณภาพถอดออกมาเป็นทศนิยมเสมอ ไม่นับ
fn is_float(stream: &Value) -> bool {
    let text = |key: &str| stream[key].as_str().unwrap_or("");
    let codec = text("codec_name");
    let dotted = ["flt", "dbl"]
        .iter()
        .any(|f| text("sample_fmt").starts_with(f));
    codec.starts_with("pcm_f") || (is_lossless(codec) && dotted)
}

/// ชนิดของ ffprobe ที่ถอดแล้วได้เสียงเดิมทุกตัวอย่าง
pub(super) fn is_lossless(codec: &str) -> bool {
    matches!(
        codec,
        "flac" | "alac" | "wavpack" | "ape" | "tak" | "tta" | "truehd" | "mlp"
    ) || codec.starts_with("pcm_")
}

fn late_of(streams: &[Value], audio: &Value) -> f64 {
    let start = |s: &Value| s["start_time"].as_str()?.parse::<f64>().ok();
    let picture = streams.iter().find(|s| {
        s["codec_type"] == "video" && s["disposition"]["attached_pic"].as_i64() != Some(1)
    });
    let late = picture.and_then(|picture| Some(start(audio)? - start(picture)?));
    late.unwrap_or(0.0)
}

/// track ลำดับแทร็กเสียงนับจาก 0 · เดิมเลือกแทร็กเสียงแรกเสมอ ดูเสียง 2 ในหน้ากราฟแล้วกดแปลงเสียง ได้เสียง 1 (AUDIT 12 พ.ย. 2569 ข้อ 22)
pub fn parse_file(path: &Path, j: &Value, track: usize) -> Result<AudioFile, String> {
    let g = crate::audio::audiograph::parse_info(j);
    let streams = j["streams"].as_array().cloned().unwrap_or_default();
    let audio: Vec<&Value> = streams
        .iter()
        .filter(|s| s["codec_type"] == "audio")
        .collect();
    if audio.is_empty() {
        return Err("ไฟล์นี้ไม่มีแทร็กเสียง".into());
    }
    let st = *audio
        .get(track)
        .ok_or_else(|| format!("ไฟล์นี้มีแทร็กเสียง {} แทร็ก ไม่มีแทร็กที่ {}", audio.len(), track + 1))?;
    let t = g.tracks.get(track).ok_or("ไฟล์นี้ไม่มีแทร็กเสียง")?;
    let mut tags = canon_tags(&j["format"]["tags"]);
    let mut in_stream = false;
    if tags.is_empty() {
        tags = canon_tags(&st["tags"]);
        in_stream = !tags.is_empty();
    }
    let cover = streams
        .iter()
        .find(|s| {
            s["codec_type"] == "video" && s["disposition"]["attached_pic"].as_i64() == Some(1)
        })
        .map(|s| CoverInfo {
            codec: s["codec_name"].as_str().unwrap_or("").into(),
            width: s["width"].as_u64().unwrap_or(0) as u32,
            height: s["height"].as_u64().unwrap_or(0) as u32,
            stream: s["index"].as_u64().unwrap_or(0),
        });
    Ok(AudioFile {
        path: path.to_string_lossy().into(),
        name: path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
        size: g.size,
        duration: g.duration,
        audio_only: g.audio_only,
        stream: st["index"].as_u64().unwrap_or(0),
        codec: st["codec_name"].as_str().unwrap_or("").into(),
        profile: st["profile"].as_str().unwrap_or("").into(),
        layout: t.layout.clone(),
        channels: t.names.len().max(1) as u32,
        rate: t.rate,
        bits: t.bits,
        float: is_float(st),
        late: late_of(&streams, st),
        bitrate: t.bitrate,
        tags,
        tags_in_stream: in_stream,
        cover,
        track,
        tracks: audio.len(),
    })
}

pub fn probe(tools: &Path, path: &Path) -> Result<AudioFile, String> {
    probe_track(tools, path, 0)
}

/// อ่านไฟล์โดยเลือกแทร็กเสียงลำดับ track (นับจาก 0)
pub fn probe_track(tools: &Path, path: &Path, track: usize) -> Result<AudioFile, String> {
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
            path.as_os_str(),
        ],
        Duration::from_secs(60),
    )?;
    if !tool_succeeded("ffprobe", &out.status) {
        let msg = String::from_utf8_lossy(&out.stderr);
        return Err(format!(
            "อ่านไฟล์ไม่ได้ {}",
            msg.lines().last().unwrap_or("").trim()
        ));
    }
    let j: Value =
        serde_json::from_slice(&out.stdout).map_err(|e| format!("อ่านผลของ ffprobe ไม่ได้: {e}"))?;
    parse_file(path, &j, track)
}

/// ไบต์ของรูปปก (ดึงด้วย ffmpeg ไม่แปลง)
pub fn cover_bytes(tools: &Path, path: &Path, stream: u64) -> Result<Vec<u8>, String> {
    let map = format!("0:{stream}");
    let out = run_tool_timeout(
        tools,
        "ffmpeg",
        [
            OsStr::new("-hide_banner"),
            OsStr::new("-nostdin"),
            OsStr::new("-v"),
            OsStr::new("error"),
            OsStr::new("-i"),
            path.as_os_str(),
            OsStr::new("-map"),
            OsStr::new(&map),
            OsStr::new("-c"),
            OsStr::new("copy"),
            OsStr::new("-frames:v"),
            OsStr::new("1"),
            OsStr::new("-f"),
            OsStr::new("image2pipe"),
            OsStr::new("-"),
        ],
        Duration::from_secs(60),
    )?;
    if !tool_succeeded("ffmpeg", &out.status) || out.stdout.is_empty() {
        return Err(format!(
            "ดึงรูปปกไม่ได้ {}",
            String::from_utf8_lossy(&out.stderr)
                .lines()
                .last()
                .unwrap_or("")
                .trim()
        ));
    }
    Ok(out.stdout)
}

pub(super) fn cover_ext(codec: &str) -> &'static str {
    match codec {
        "png" => "png",
        "bmp" => "bmp",
        _ => "jpg",
    }
}

/// ตัวลองแปลงของ convert_size_probe · แยกไว้ให้เทสเรียกตรง · คืน (ขนาดเสียงที่คาดทั้งเพลง ไบต์, แปลงทั้งเพลงไหม)
pub fn size_probe(
    work: &Path,
    dir_of: &dyn Fn(&str) -> PathBuf,
    req: &SizeReq,
) -> Result<(f64, bool), String> {
    let SizeReq {
        ref path,
        stream,
        ref spec,
        channels,
        bits,
        rate,
        duration,
        ..
    } = *req;
    {
        let mut spec_r = spec.clone();
        if spec_r.src_rate.is_none() {
            spec_r.src_rate = rate;
        }
        let whole = duration <= 60.0;
        let segs: Vec<(f64, f64)> = if whole {
            vec![(0.0, duration.max(0.1))]
        } else {
            (0..4)
                .map(|i| ((duration * (i as f64 + 0.5) / 4.0 - 5.0).max(0.0), 10.0))
                .collect()
        };
        let (mut bytes, mut secs) = (0u64, 0.0f64);
        for (at, len) in &segs {
            let out = work.join(format!(
                "sizeprobe-{}.{}",
                crate::cover::poster_image::unique(),
                spec.ext()
            ));
            let _g = scopeguard(out.clone());
            let mut plan = encode::build(
                &spec_r,
                path,
                stream,
                &out.to_string_lossy(),
                channels,
                bits,
            )?;
            if !whole {
                insert_before(
                    &mut plan.steps[0].args,
                    "-i",
                    vec![
                        "-ss".into(),
                        format!("{at:.3}"),
                        "-t".into(),
                        format!("{len:.3}"),
                    ],
                );
            }
            insert_before(
                &mut plan.steps[0].args,
                "-vn",
                vec!["-map_metadata".into(), "-1".into()],
            );
            match encode::run(dir_of, &plan, Some(*len), &|| false, &mut |_| {})? {
                encode::Done::Ok | encode::Done::Flawed(_) => {}
                encode::Done::Cancelled => return Err("หยุดแล้ว".into()),
                encode::Done::Failed(m) => return Err(m),
            }
            let made = std::fs::metadata(&out);
            bytes += made
                .map_err(|e| format!("อ่านขนาดไฟล์ลองแปลงไม่ได้ {e}"))?
                .len();
            secs += len;
        }
        let est = if whole || secs <= 0.0 {
            bytes as f64
        } else {
            bytes as f64 * duration / secs
        };
        Ok((est, whole))
    }
}
