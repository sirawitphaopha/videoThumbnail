//! หาแทร็กในไฟล์ด้วย mkvmerge กับ ffprobe เลขแทร็ก เลขไฟล์แนบ และข้อโต้แย้งของ ffmpeg
//! แยกจาก media/extract/one.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ชนิดแทร็กของชิ้นนี้ video audio text · ชิ้นเวลาของแต่ละเฟรมดูที่ of ไม่บอกถือเป็นภาพ
pub(crate) fn track_kind(it: &Item) -> &str {
    if it.kind == "timestamps" {
        it.of.as_deref().unwrap_or("video")
    } else {
        &it.kind
    }
}

/// แทร็กลำดับที่ nth (เริ่ม 1) ของชนิดนั้นในผล mkvmerge -J · ที่เดียวของทั้งโมดูล · ชนิดอื่นที่ไม่ใช่ภาพ เสียง ซับ ได้ None
pub(crate) fn find_track<'a>(j: &'a Value, kind: &str, nth: usize) -> Option<&'a Value> {
    let want = match kind {
        "video" => "video",
        "audio" => "audio",
        "text" => "subtitles",
        _ => return None,
    };
    j["tracks"]
        .as_array()?
        .iter()
        .filter(|t| t["type"] == want)
        .nth(nth.checked_sub(1)?)
}

/// เลขแทร็กของ mkvmerge (เริ่ม 0) ของแทร็กลำดับที่ nth ในชนิดนั้น
pub(super) fn mkv_track_id(
    tools: &Path,
    file: &Path,
    kind: &str,
    nth: usize,
) -> Result<u64, String> {
    mkv_track(tools, file, kind, nth).map(|(id, _)| id)
}

/// เลขแทร็กของ mkvmerge กับ codec id ของ Matroska (ซับ VobSub คือ S_VOBSUB · BUGS ข้อ 150)
pub(super) fn mkv_track(
    tools: &Path,
    file: &Path,
    kind: &str,
    nth: usize,
) -> Result<(u64, String), String> {
    track_in(&mkv_json(tools, file)?, kind, nth).ok_or_else(|| format!("ไม่เจอแทร็กที่ {nth} ในไฟล์"))
}

pub(super) fn mkv_attachment_id(tools: &Path, file: &Path, nth: usize) -> Result<u64, String> {
    let j = mkv_json(tools, file)?;
    j["attachments"]
        .as_array()
        .and_then(|a| a.get(nth.checked_sub(1)?))
        .and_then(|x| x["id"].as_u64())
        .ok_or_else(|| "ไม่เจอไฟล์แนบ".into())
}

/// เลขสตรีมของ ffmpeg กับชนิดข้อมูล ของแทร็กลำดับที่ nth ในชนิดนั้น (ไม่นับรูปปก)
pub(super) fn ff_stream(
    tools: &Path,
    file: &Path,
    kind: &str,
    nth: usize,
) -> Result<Stream, String> {
    ff_pick(&ff_streams(tools, file)?, kind, nth)
}

/// ผล ffprobe -show_streams ของไฟล์ อ่านครั้งเดียวใช้ได้ทั้งกลุ่ม (BUGS ข้อ 601.9.2 ⑥)
pub(crate) fn ff_streams(tools: &Path, file: &Path) -> Result<Value, String> {
    let out = run_tool_timeout(
        tools,
        "ffprobe",
        [
            OsStr::new("-v"),
            OsStr::new("error"),
            OsStr::new("-print_format"),
            OsStr::new("json"),
            OsStr::new("-show_streams"),
            file.as_os_str(),
        ],
        Duration::from_secs(60),
    )?;
    tool_json("ffprobe", &out)
}

/// แทร็กหนึ่งในมุมของ ffmpeg
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Stream {
    pub index: u64,
    pub codec: String,
    /// บิตต่อตัวอย่างของเสียง ไม่รู้เป็นศูนย์
    pub bits: u64,
}

/// แทร็กเสียงแต่ละแทร็กเริ่มช้ากว่าภาพกี่มิลลิวินาที จากผล ffprobe · ไม่มีภาพหรือไม่บอกเวลาเริ่มได้ศูนย์ (BUGS ข้อ 1526)
pub(crate) fn ff_delays(j: &Value) -> Vec<i64> {
    let streams = || j["streams"].as_array().into_iter().flatten();
    let start = |s: &Value| -> Option<f64> { s["start_time"].as_str()?.parse().ok() };
    let picture = streams().find(|s| {
        s["codec_type"] == "video" && s["disposition"]["attached_pic"].as_i64() != Some(1)
    });
    let picture = picture.and_then(start);
    let late = |s| Some(((start(s)? - picture?) * 1000.0).round() as i64);
    streams()
        .filter(|s| s["codec_type"] == "audio")
        .map(|s| late(s).unwrap_or(0))
        .collect()
}

/// แทร็กลำดับที่ nth จากผล ffprobe ที่อ่านไว้แล้ว
pub(crate) fn ff_pick(j: &Value, kind: &str, nth: usize) -> Result<Stream, String> {
    // ชนิดอื่น (บท ไฟล์แนบ) ไม่ใช่สตรีมของ ffmpeg · เดิมนับเป็นซับ ติ๊กบทของ MP4 ได้ซับแทร็กแรกใต้ชื่อ .chapters.xml (AUDIT 12 พ.ย. 2569 ข้อ 17)
    let want = match kind {
        "video" => "video",
        "audio" => "audio",
        "text" => "subtitle",
        k => return Err(format!("แยก {k} จากไฟล์ที่ไม่ใช่ MKV ด้วยวิธีนี้ไม่ได้")),
    };
    j["streams"]
        .as_array()
        .and_then(|s| {
            s.iter()
                .filter(|x| {
                    x["codec_type"] == want && x["disposition"]["attached_pic"].as_i64() != Some(1)
                })
                .nth(nth.checked_sub(1)?)
        })
        .and_then(|x| {
            let bits = |key: &str| match &x[key] {
                Value::String(text) => text.parse().unwrap_or(0),
                plain => plain.as_u64().unwrap_or(0),
            };
            Some(Stream {
                index: x["index"].as_u64()?,
                codec: x["codec_name"].as_str().unwrap_or("").to_string(),
                bits: bits("bits_per_raw_sample").max(bits("bits_per_sample")),
            })
        })
        .ok_or_else(|| format!("ไม่เจอแทร็กที่ {nth} ในไฟล์"))
}

/// PCM ที่ไฟล์ wav เก็บไม่ได้ (ของบลูเรย์ ดีวีดี และ QuickTime) เรียงไบต์ใหม่เป็นแบบที่เก็บได้ ค่าเสียงเท่าเดิมทุกตัว (BUGS ข้อ 1526)
fn wav_codec(stream: &Stream) -> &'static str {
    match stream.codec.as_str() {
        "pcm_bluray" | "pcm_dvd" if (1..=16).contains(&stream.bits) => "pcm_s16le",
        "pcm_bluray" | "pcm_dvd" | "pcm_s24be" => "pcm_s24le",
        "pcm_s16be" | "pcm_s8" => "pcm_s16le",
        "pcm_s32be" => "pcm_s32le",
        "pcm_f32be" => "pcm_f32le",
        "pcm_f64be" => "pcm_f64le",
        _ => "copy",
    }
}

/// อาร์กิวเมนต์ ffmpeg ของหนึ่งไฟล์ปลายทาง · ซับตัวหนังสือของ MP4 (mov_text) ตัวเขียน srt ของ ffmpeg รับแบบ copy ไม่ได้ ต้องแปลงตัวหนังสือเป็น SRT (ไม่ใช่ภาพหรือเสียง ไม่เสียคุณภาพ)
pub(crate) fn ff_out_args(stream: &Stream, ext: &str, out: &Path) -> Vec<OsString> {
    let fmt = ff_format(ext).unwrap_or("matroska");
    let codec_arg = match fmt {
        "srt" if !matches!(stream.codec.as_str(), "subrip" | "text") => "srt",
        "wav" => wav_codec(stream),
        _ => "copy",
    };
    let mut a: Vec<OsString> = vec![
        "-map".into(),
        format!("0:{}", stream.index).into(),
        "-c".into(),
        codec_arg.into(),
    ];
    if fmt == "wav" {
        // เกิน 4 GB หัว wav แบบเดิมนับไม่ได้ ffmpeg ไม่เปลี่ยนให้เองถ้าไม่สั่ง
        a.extend(["-rf64".into(), "auto".into()]);
    }
    a.extend(["-f".into(), fmt.into(), out.into()]);
    a
}

/// หัวคำสั่ง ffmpeg ที่แยกไฟล์ · ความคืบหน้าทาง -progress pipe:1
pub(crate) fn ff_head(file: &Path) -> Vec<OsString> {
    vec![
        "-hide_banner".into(),
        "-nostdin".into(),
        "-n".into(),
        "-v".into(),
        "error".into(),
        "-nostats".into(),
        "-progress".into(),
        "pipe:1".into(),
        "-i".into(),
        file.into(),
    ]
}
