//! ผลตรวจ ตรวจเร็วด้วย SHA-256 ตรวจละเอียดด้วย ffmpeg รอบหยาบแล้วรอบละเอียด
//! แยกจาก check/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;
use crate::app::lock::LockExt;

// ---------- ผลตรวจ ----------

/// ผลตรวจหนึ่งเรื่อง · sha256 = ค่าใหม่ที่จะจดลงคลัง · None = คงค่าเดิมไว้ (ไฟล์ถูกเปลี่ยนหรือเสีย ต้องเก็บค่าเดิมไว้เทียบ)
#[derive(Debug, Clone)]
pub struct Outcome {
    pub result: &'static str,
    pub summary: String,
    pub spans: Vec<Value>,
    pub sha256: Option<String>,
}

impl Outcome {
    /// ไฟล์ไม่เสียแต่นามสกุลไม่ตรงกับข้างใน บอกต่อท้ายผล
    pub(crate) fn naming(mut self, path: &Path) -> Self {
        if self.result != "bad"
            && let Some(why) = wrong_name(path)
        {
            self.summary.push_str(&why);
        }
        self
    }
}

fn bad(summary: String, spans: Vec<Value>) -> Outcome {
    Outcome {
        result: "bad",
        summary,
        spans,
        sha256: None,
    }
}

/// คิด SHA-256 ทั้งไฟล์ · None = กดหยุด · on ได้ 0–100
fn sha256(
    path: &Path,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<String>, String> {
    let algos = vec!["sha256".to_string()];
    let pct = |d: u64, t: u64| {
        on(if t > 0 {
            d as f64 / t as f64 * 100.0
        } else {
            100.0
        })
    };
    Ok(
        match crate::app::hashes::compute(path, &algos, &pct, stop)? {
            crate::app::hashes::Outcome::Cancelled => None,
            crate::app::hashes::Outcome::Done(h) => h.sha256,
        },
    )
}

/// ตรวจแบบเร็ว · โครงไฟล์ แล้วเทียบ SHA-256 กับที่จดไว้ · None = กดหยุด
/// full_ok = ครั้งก่อนตรวจละเอียดแล้วสมบูรณ์ (หรือผลสมบูรณ์ที่ต่อมาจากครั้งนั้น) · ไฟล์ที่ตรวจโครงไม่ได้ ค่า hash ตรงจึงยังนับว่าสมบูรณ์
/// ไฟล์ที่ตรวจโครงไม่ได้และไม่เคยตรวจละเอียดว่าสมบูรณ์ ได้ผล partial (ตรวจได้บางส่วน) ไม่ใช่ ok
/// เดิมได้ ok สีเขียวพร้อมข้อความ "โครงไฟล์ครบ" ทั้งที่ไม่ได้ตรวจโครงเลย (AUDIT 12 พ.ย. 2569 ข้อ 28)
#[cfg(test)]
pub fn quick(
    path: &Path,
    stored: Option<&str>,
    full_ok: bool,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Outcome>, String> {
    quick_with(path, stored, full_ok, Opts::default(), on, stop)
}

/// ตรวจแบบเร็วตามสวิตช์ในหน้าตั้งค่า (opts)
pub fn quick_with(
    path: &Path,
    stored: Option<&str>,
    full_ok: bool,
    opts: Opts,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Outcome>, String> {
    Ok(quick_core(path, stored, full_ok, opts, on, stop)?.map(|o| o.naming(path)))
}

fn quick_core(
    path: &Path,
    stored: Option<&str>,
    full_ok: bool,
    opts: Opts,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Outcome>, String> {
    let Some(s) = structure_with(path, opts.mkv, &|p| on(p * 0.1), stop)? else {
        return Ok(None);
    };
    match &s {
        Structure::Truncated(m) => return Ok(Some(bad(truncated_text(*m), vec![]))),
        Structure::Broken(why) => return Ok(Some(bad(format!("โครงไฟล์เสีย {why}"), vec![]))),
        _ => {}
    }
    let Some(h) = sha256(path, &|p| on(10.0 + p * 0.9), stop)? else {
        return Ok(None);
    };
    let same = stored.map(|old| old.eq_ignore_ascii_case(&h));
    if same == Some(false) {
        return Ok(Some(Outcome {
            result: "changed",
            summary: "ค่า hash ไม่ตรงกับตอนตรวจครั้งก่อน ไฟล์อาจเสียระหว่างย้ายไดรฟ์ ควรตรวจละเอียด".into(),
            spans: vec![],
            sha256: None,
        }));
    }
    Ok(Some(match (&s, same) {
        (Structure::Unknown(_), Some(true)) if full_ok => Outcome {
            result: "ok",
            summary: "ตรวจแบบเร็ว ค่า hash ตรงกับครั้งก่อน ไฟล์จึงเหมือนตอนที่ตรวจละเอียดว่าสมบูรณ์".into(),
            spans: vec![],
            sha256: Some(h),
        },
        // ข้อความสั้นสองวลี ช่องผลในตารางตัดบรรทัดตรงรอยต่อพอดี (เดิมใส่เหตุผลกับคำว่าจดค่า hash แล้ว ตัดกลางวลีทั้งในตารางและหน้าต่างผลตรวจ)
        (Structure::Unknown(_), _) => Outcome {
            result: "partial",
            summary: "ตรวจแบบเร็วบอกไม่ได้ว่าไฟล์ครบไหม ควรตรวจละเอียด".into(),
            spans: vec![],
            sha256: Some(h),
        },
        (_, Some(true)) => Outcome {
            result: "ok",
            summary: "ตรวจแบบเร็ว โครงไฟล์ครบ ค่า hash ตรงกับครั้งก่อน".into(),
            spans: vec![],
            sha256: Some(h),
        },
        _ => Outcome {
            result: "ok",
            summary: "ตรวจแบบเร็ว โครงไฟล์ครบ จดค่า hash ไว้เทียบครั้งหน้า".into(),
            spans: vec![],
            sha256: Some(h),
        },
    }))
}

/// ครั้งก่อนสมบูรณ์จากตรวจละเอียด หรือจากตรวจแบบเร็วที่ต่อมาจากตรวจละเอียด (basis full)
pub fn prev_full_ok(prev: Option<&Value>) -> bool {
    let Some(p) = prev else { return false };
    p["result"].as_str() == Some("ok")
        && (p["mode"].as_str() == Some("full") || p["basis"].as_str() == Some("full"))
}

/// สิ่งที่อ่านได้จากผล ffprobe หนึ่งบรรทัด · (เป็นบรรทัดของภาพหรือเสียงไหม, เวลา, เป็นภาพไหม, จำนวนข้อความผิดพลาดระดับ error ที่แปะมา)
/// ข้อความผิดพลาดอันที่สองของภาพเดียวกัน บางทีขึ้นบรรทัดใหม่ที่ไม่มี media_type ให้นับเป็นของภาพก่อนหน้า
pub(crate) fn parse_frame(line: &str) -> (bool, Option<f64>, bool, usize) {
    let mut kind = None;
    let mut t = None;
    let mut errs = 0;
    for part in line.split('|') {
        if let Some(v) = part.strip_prefix("media_type=") {
            kind = Some(v.trim());
        } else if let Some(v) = part.strip_prefix("best_effort_timestamp_time=") {
            t = v.trim().parse::<f64>().ok();
        }
        // ข้อความผิดพลาดหลายอันต่อกันในช่องเดียวโดยไม่มีตัวคั่น นับจากคำว่า level= ทุกที่
        for (i, _) in part.match_indices("level=") {
            let num: String = part[i + 6..]
                .chars()
                .take_while(char::is_ascii_digit)
                .collect();
            if num.parse::<i32>().is_ok_and(|n| n <= 16) {
                errs += 1;
            }
        }
    }
    (kind.is_some(), t, kind == Some("video"), errs)
}

/// ตัวถอดรหัสเสียงที่ ffmpeg ใช้ · ชื่อในวงเล็บหน้าข้อความผิดพลาดตรงกับรายการนี้ = เสียที่เสียง
const AUDIO_DECODERS: [&str; 34] = [
    "aac",
    "aac_fixed",
    "ac3",
    "ac3_fixed",
    "eac3",
    "dca",
    "truehd",
    "mlp",
    "mp3",
    "mp3float",
    "mp2",
    "mp2float",
    "mp1",
    "opus",
    "libopus",
    "vorbis",
    "libvorbis",
    "flac",
    "alac",
    "wmav2",
    "wmapro",
    "amrnb",
    "wmav1",
    "wmalossless",
    "wavpack",
    "tta",
    "ape",
    "tak",
    "aac_latm",
    "cook",
    "atrac3",
    "sipr",
    "dolby_e",
    "nellymoser",
];

/// ตัวถอดรหัสภาพ ดูจากต้นชื่อ รุ่นที่ใช้การ์ดจอต่อท้ายด้วยชื่ออื่น เช่น h264_cuvid
const VIDEO_DECODERS: [&str; 28] = [
    "h261",
    "h263",
    "h264",
    "hevc",
    "vvc",
    "av1",
    "libdav1d",
    "libaom",
    "vp6",
    "vp7",
    "vp8",
    "vp9",
    "libvpx",
    "mpeg1",
    "mpeg2",
    "mpeg4",
    "mpegvideo",
    "msmpeg4",
    "vc1",
    "wmv",
    "mjpeg",
    "prores",
    "dv",
    "dnxhd",
    "ffv1",
    "theora",
    "flv",
    "rv",
];

/// ข้อความผิดพลาดของ ffmpeg หนึ่งบรรทัด เสียที่ไหน · (ภาพ, เสียง) · None = ไม่ใช่ข้อความผิดพลาด (บรรทัดความคืบหน้า key=value)
pub(crate) fn error_kind(line: &str) -> Option<(bool, bool)> {
    let l = line.trim();
    // ffmpeg ย่อข้อความซ้ำเป็น Last message repeated N times ไม่มีป้ายตัวถอด เดิมนับเป็นเสียทั้งภาพและเสียง
    // ตรวจ CRC แล้วบรรทัดนี้ขึ้นบ่อย ข้อความแรกนับไปแล้ว จุดใกล้กันรวมเป็นจุดเดียวอยู่แล้ว (BUGS ข้อ 482.8)
    if l.starts_with("Last message repeated") || is_time_note(l) {
        return None;
    }
    // บรรทัดความคืบหน้าเป็น ชื่อ=ค่า ชื่อเป็นตัวเล็ก ตัวเลข ขีดล่าง · ค่ามีช่องว่างได้ เช่น speed= 100x (เคยนับเป็นข้อความผิดพลาด)
    let key = l.split('=').next().unwrap_or("");
    if l.is_empty()
        || (l.contains('=')
            && !key.is_empty()
            && key
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_'))
    {
        return None;
    }
    let Some(ctx) = l.strip_prefix('[').and_then(|r| r.split(" @").next()) else {
        return Some((true, true));
    };
    // [in#0/matroska,webm @ …] ตัวแยกไฟล์ · [vist#0:0/h264 @ …] [aist#0:1/aac @ …] บอกชนิดตรง ๆ · [h264 @ …] ตัวถอดรหัส
    let name = ctx.rsplit('/').next().unwrap_or(ctx);
    // ตัวเขียนทดสอบ (-f null) บ่นเรื่องลำดับเวลาของหนังที่เฟรมเรตไม่คงที่ ภาพถอดออกมาครบ ไม่ใช่ไฟล์เสีย (BUGS ข้อ 1525)
    if name == "null" {
        return None;
    }
    if ctx.starts_with("aist#") {
        return Some((false, true));
    }
    if ctx.starts_with("vist#") {
        return Some((true, false));
    }
    if ctx.starts_with("in#") || name.contains(',') {
        return Some((true, true));
    }
    if AUDIO_DECODERS.contains(&name) || name.starts_with("pcm_") || name.starts_with("adpcm_") {
        return Some((false, true));
    }
    // ชื่อที่ไม่รู้จักบอกไม่ได้ว่าเสียที่ไหน เดิมเดาว่าภาพ เสียง WavPack เสียขึ้นว่าภาพแตก (BUGS ข้อ 1534)
    let video = VIDEO_DECODERS.iter().any(|v| name.starts_with(v));
    Some((true, !video))
}

/// ตรวจ CRC กับโครงข้อมูลตอนถอด ทั้งรอบหยาบ (ffmpeg) และรอบหาเวลาแม่น (ffprobe) (AUDIT-2026-12-12 ข้อ 83 · BUGS ข้อ 482.8)
/// ค่าตั้งต้นของ ffmpeg ไม่ตรวจ CRC ของตัวถอดหลายตัว FLAC ที่บิตเพี้ยนกลางเฟรมถอดผ่านเงียบ ต้นแบบ foobar2000 Verify Integrity กับ ffmpeg -err_detect
/// ลองบนเครื่องคลาวด์ FLAC ใน MKV พลิกบิต 5 จุด เดิมไม่ขึ้นสักบรรทัด ใส่แล้วขึ้น CRC error ทุกจุด AC-3 ขึ้น frame CRC mismatch
/// ไฟล์ดี FLAC AC-3 H.264 MP3 HEVC AAC DTS ไม่มีข้อความเลย · ไม่ใส่ explode ถอดต่อหลังเจอที่เสีย
pub(crate) const ERR_DETECT: [&str; 2] = ["-err_detect", "crccheck+bitstream"];

/// สวิตช์ในหน้าตั้งค่า ตรวจไฟล์ (BUGS ข้อ 485.3) ตั้งต้นเปิดทั้งคู่
/// ส่งเข้าฟังก์ชันตรง ๆ (BUGS ข้อ 601.8 · เดิมเป็นตัวแปรรวมทั้งโปรแกรม CRC_ON MKV_ON ตั้งก่อนเริ่มชุด เทสหลายเธรดพร้อมกันตีกันได้)
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Opts {
    /// ตรวจ CRC ของเสียงภาพ (-err_detect crccheck+bitstream)
    pub crc: bool,
    /// ตรวจโครง MKV แบบ mkvalidator
    pub mkv: bool,
}
impl Default for Opts {
    fn default() -> Self {
        Opts {
            crc: true,
            mkv: true,
        }
    }
}

/// ปิดตรวจ CRC ในหน้าตั้งค่า เอาตัวเลือก -err_detect ออกจากคำสั่ง
pub(crate) fn drop_err_detect(args: &mut Vec<OsString>, crc: bool) {
    if !crc {
        args.retain(|a| a.to_str() != Some(ERR_DETECT[0]) && a.to_str() != Some(ERR_DETECT[1]));
    }
}

/// ข้อความที่บอกว่าอ่านไฟล์จากดิสก์ไม่ได้ (ไดรฟ์หลุด สายหลวม ไฟล์ถูกย้าย) ไม่ใช่ภาพแตกหรือเสียงหาย
/// เดิมนับเป็นจุดเสียทั้งภาพและเสียง ไฟล์ดีขึ้นว่าเสียหาย (AUDIT 12 พ.ย. 2569 ข้อ 29)
pub(crate) fn io_error(line: &str) -> bool {
    let l = line.to_ascii_lowercase();
    [
        "input/output error",
        "i/o error",
        "error number -5",
        "permission denied",
        "no such file or directory",
        "device not ready",
        "the device is not ready",
        "network path was not found",
    ]
    .iter()
    .any(|k| l.contains(k))
}

/// ผลรอบแรก · จุดเสียแบบคร่าว (เวลาตามความคืบหน้าล่าสุด) · ภาพเสียงถอดได้ถึงวินาทีไหน · ffmpeg ส่งความคืบหน้ามาไหม · อ่านดิสก์ไม่ได้ (ข้อความแรก)
#[derive(Default)]
struct Rough {
    hits: Vec<Hit>,
    last: f64,
    progressed: bool,
    io: Option<String>,
    /// จุดเสียที่ออกก่อนบรรทัดความคืบหน้าแรก ไม่รู้เวลาจริง อยู่ที่ไหนก็ได้ตั้งแต่ 0 ถึงเวลาของความคืบหน้าแรกนี้
    /// ไฟล์สั้นหรือภาพเล็ก ffmpeg ถอดผ่านจุดเสียไปก่อนรายงานครั้งแรก (0.2 วินาที) เดิมนับเวลาเป็น 0 แล้วรอบสองค้นแค่ 0 ถึง 15 วินาที
    /// TS M2TS ทดสอบเสียที่วินาทีที่ 30 ขึ้นว่าเสียที่ 0:00 (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.7.6)
    early_until: Option<f64>,
    /// ffmpeg จบแบบล้ม (รหัสจบไม่ปกติ) หลังถอดไปได้บ้างแล้ว · เหตุผลเป็นประโยคไทย
    died: Option<String>,
}

/// ตรวจรอบแรกแบบคร่าว (แยกไฟล์ BUGS ข้อ 977.5)
#[path = "scan_rough.rs"]
mod rough;
pub(crate) use rough::*;

/// ตรวจละเอียด (แยกไฟล์ BUGS ข้อ 977.5)
#[path = "scan_deep.rs"]
mod deep;
pub use deep::*;
