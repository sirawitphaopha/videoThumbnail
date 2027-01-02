//! ข้อมูลแทร็กเสียงของไฟล์ ชื่อช่องเสียงตามผัง กับการอ่านจาก ffprobe (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// ชื่อช่องตามลำดับที่ ffmpeg ถอดออกมา (ลำดับมาตรฐานของ ffmpeg ต่อแบบช่องเสียง)
pub fn layout_names(layout: &str, n: usize) -> Vec<String> {
    let v: &[&str] = match layout {
        "mono" => &["FC"],
        "stereo" => &["FL", "FR"],
        "2.1" => &["FL", "FR", "LFE"],
        "3.0" => &["FL", "FR", "FC"],
        "3.0(back)" => &["FL", "FR", "BC"],
        "3.1" => &["FL", "FR", "FC", "LFE"],
        "4.0" => &["FL", "FR", "FC", "BC"],
        "quad" => &["FL", "FR", "BL", "BR"],
        "quad(side)" => &["FL", "FR", "SL", "SR"],
        "4.1" => &["FL", "FR", "FC", "LFE", "BC"],
        "5.0" => &["FL", "FR", "FC", "BL", "BR"],
        "5.0(side)" => &["FL", "FR", "FC", "SL", "SR"],
        "5.1" => &["FL", "FR", "FC", "LFE", "BL", "BR"],
        "5.1(side)" => &["FL", "FR", "FC", "LFE", "SL", "SR"],
        "6.0" => &["FL", "FR", "FC", "BC", "SL", "SR"],
        "6.1" => &["FL", "FR", "FC", "LFE", "BC", "SL", "SR"],
        "6.1(back)" => &["FL", "FR", "FC", "LFE", "BL", "BR", "BC"],
        "7.0" => &["FL", "FR", "FC", "BL", "BR", "SL", "SR"],
        "7.1" => &["FL", "FR", "FC", "LFE", "BL", "BR", "SL", "SR"],
        "7.1(wide)" => &["FL", "FR", "FC", "LFE", "BL", "BR", "FLC", "FRC"],
        "7.1(wide-side)" => &["FL", "FR", "FC", "LFE", "FLC", "FRC", "SL", "SR"],
        _ => &[],
    };
    if v.len() == n {
        v.iter().map(ToString::to_string).collect()
    } else if n == 1 {
        vec!["FC".into()]
    } else if n == 2 {
        vec!["FL".into(), "FR".into()]
    } else {
        (1..=n).map(|i| format!("CH{i}")).collect()
    }
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GTrack {
    /// ลำดับในแทร็กเสียงด้วยกัน (0:a:index)
    pub index: usize,
    pub codec: String,
    /// แบบช่องเสียงที่คนเห็น เช่น 5.1 · 2.0
    pub layout: String,
    /// ชื่อช่องตามลำดับที่ถอดออกมา เช่น FL FR FC LFE SL SR
    pub names: Vec<String>,
    pub lang: Option<String>,
    pub title: Option<String>,
    pub rate: u32,
    pub bits: Option<u32>,
    pub bitrate: Option<u64>,
    /// เสียงเริ่มหลังต้นไฟล์กี่วินาที · กราฟทั้งเรื่อง กราฟตอนซูม และตัวเล่น นับเวลาจากต้นไฟล์เหมือนกัน (BUGS ข้อ 1526)
    pub start: f64,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GInfo {
    pub duration: f64,
    pub size: u64,
    /// ไม่มีภาพ (ไม่นับรูปปก) = ไฟล์เสียงอย่างเดียว
    pub audio_only: bool,
    pub tracks: Vec<GTrack>,
}

pub(super) fn num<T: std::str::FromStr>(v: &Value, k: &str) -> Option<T> {
    match &v[k] {
        Value::String(s) => s.parse().ok(),
        Value::Number(n) => n.to_string().parse().ok(),
        _ => None,
    }
}

/// อ่านผล ffprobe ของไฟล์ เป็นรายการแทร็กเสียง
pub fn parse_info(j: &Value) -> GInfo {
    let streams = j["streams"].as_array().cloned().unwrap_or_default();
    let mut tracks = Vec::new();
    let mut video = false;
    let zero = num::<f64>(&j["format"], "start_time").unwrap_or(0.0);
    let audio_only_rate = num::<u64>(&j["format"], "bit_rate");
    for st in &streams {
        match st["codec_type"].as_str() {
            Some("video") if st["disposition"]["attached_pic"].as_i64() != Some(1) => video = true,
            Some("audio") => {
                let ch = num::<usize>(st, "channels").unwrap_or(2).max(1);
                let lay = st["channel_layout"].as_str().unwrap_or("");
                // ไม่มีผังช่องมาด้วย ใช้ผังเดียวกับที่ ffmpeg ถอดให้ · เดิมช่องเบสถูกนับเข้าความดัง (BUGS ข้อ 1532)
                let named = match lay {
                    "" => crate::media::probe::usual_layout(ch as u64).unwrap_or(""),
                    told => told,
                };
                let short = match lay {
                    "mono" => "1.0".to_string(),
                    "stereo" => "2.0".to_string(),
                    "" => crate::media::probe::layout(ch as u64),
                    l => l.split('(').next().unwrap_or(l).to_string(),
                };
                let bits = num::<u32>(st, "bits_per_raw_sample")
                    .filter(|b| *b > 0)
                    .or(num::<u32>(st, "bits_per_sample").filter(|b| *b > 0));
                tracks.push(GTrack {
                    index: tracks.len(),
                    codec: crate::media::probe::audio_name(
                        st["codec_name"].as_str().unwrap_or(""),
                        st["profile"].as_str().unwrap_or(""),
                    ),
                    layout: short,
                    names: layout_names(named, ch),
                    lang: crate::media::probe::lang_th(
                        st["tags"]["language"].as_str().unwrap_or(""),
                    ),
                    title: st["tags"]["title"]
                        .as_str()
                        .map(ToString::to_string)
                        .filter(|s| !s.is_empty()),
                    rate: num::<u32>(st, "sample_rate").unwrap_or(48000),
                    bits,
                    bitrate: num::<u64>(st, "bit_rate"),
                    start: num::<f64>(st, "start_time").map_or(0.0, |at| (at - zero).max(0.0)),
                });
            }
            _ => {}
        }
    }
    let audio_only = !video;
    if audio_only && tracks.len() == 1 && tracks[0].bitrate.is_none() {
        tracks[0].bitrate = audio_only_rate;
    }
    GInfo {
        duration: num::<f64>(&j["format"], "duration").unwrap_or(0.0),
        size: num::<u64>(&j["format"], "size").unwrap_or(0),
        audio_only,
        tracks,
    }
}

/// ความยาวจากการอ่านทั้งไฟล์โดยไม่ถอด · ใช้เมื่อหัวไฟล์ไม่บอก หรือ ffprobe บอกเองว่าเดาจากบิตเรต
/// เดิมได้ความยาวเป็นศูนย์ กราฟทั้งเพลงกองอยู่คอลัมน์เดียว (BUGS ข้อ 1526)
fn measured(tools: &Path, path: &Path) -> Option<f64> {
    let mut args = crate::app::tools::words("-nostdin -v error -progress pipe:1 -i");
    args.push(path.into());
    args.extend(crate::app::tools::words("-map 0:a:0 -c copy -f null -"));
    let out = run_tool_timeout(tools, "ffmpeg", &args, Duration::from_secs(900)).ok()?;
    let said = String::from_utf8_lossy(&out.stdout);
    let last = said
        .lines()
        .rev()
        .find_map(|l| l.strip_prefix("out_time_us="))?;
    last.trim()
        .parse::<f64>()
        .ok()
        .map(|us| us / 1e6)
        .filter(|s| *s > 0.0)
}

pub fn info(tools: &Path, path: &Path) -> Result<GInfo, String> {
    let out = run_tool_timeout(
        tools,
        "ffprobe",
        [
            OsStr::new("-v"),
            OsStr::new("warning"),
            OsStr::new("-print_format"),
            OsStr::new("json"),
            OsStr::new("-show_format"),
            OsStr::new("-show_streams"),
            path.as_os_str(),
        ],
        Duration::from_secs(60),
    )?;
    if !tool_succeeded("ffprobe", &out.status) {
        // สาเหตุเป็นประโยคไทย ไม่ใช่แค่รหัส (BUGS ข้อ 150)
        return Err(format!(
            "อ่านไฟล์ไม่ได้ {}",
            crate::app::tools::output_fail("ffprobe", &out, true)
        ));
    }
    let j: Value =
        serde_json::from_slice(&out.stdout).map_err(|e| format!("อ่านผลของ ffprobe ไม่ได้: {e}"))?;
    let mut g = parse_info(&j);
    if g.tracks.is_empty() {
        return Err("ไฟล์นี้ไม่มีแทร็กเสียง".into());
    }
    let said = String::from_utf8_lossy(&out.stderr);
    if g.duration <= 0.0 || said.contains("Estimating duration from bitrate") {
        g.duration = measured(tools, path).unwrap_or(g.duration);
    }
    Ok(g)
}
