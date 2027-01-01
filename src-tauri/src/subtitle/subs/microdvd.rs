//! ซับ MicroDVD (.sub นับเป็นเฟรม) ที่ไม่บอกเฟรมเรต · ffmpeg ถือว่า 23.976 หนัง 25 เฟรมนาทีที่ 60 ช้าไปราวสองนาทีครึ่ง (BUGS ข้อ 1526)
//! ไม่มีบรรทัดบอกเฟรมเรต หาหนังชื่อเดียวกันข้าง ๆ ใช้เฟรมเรตของหนัง · บอกบนจอเสมอว่าใช้ค่าไหน
use std::path::{Path, PathBuf};

use super::decode_text;
use crate::app::library::ACCEPTED;

/// เฟรมเรตที่ใช้ กับที่มา
#[derive(Debug, PartialEq)]
pub struct Rate {
    /// ส่งให้ ffmpeg ด้วย -subfps · ไม่มีคือใช้ค่าตั้งต้นของมัน
    pub fps: Option<String>,
    pub note: String,
}

/// {120}{180}ข้อความ · คืนเลขสองช่องกับข้อความ
fn line(l: &str) -> Option<(u64, u64, &str)> {
    let (a, rest) = l.trim_start().strip_prefix('{')?.split_once('}')?;
    let (b, text) = rest.strip_prefix('{')?.split_once('}')?;
    Some((a.trim().parse().ok()?, b.trim().parse().unwrap_or(0), text))
}

/// ไฟล์เป็น MicroDVD และไม่มีบรรทัด {1}{1}25 บอกเฟรมเรต
pub(super) fn lacks_rate(raw: &[u8]) -> bool {
    let (text, _) = decode_text(raw);
    let first = text
        .trim_start_matches('\u{feff}')
        .lines()
        .find(|l| !l.trim().is_empty());
    first.and_then(line).is_some_and(|(a, b, said)| {
        let rate = said.trim().replace(',', ".").parse::<f64>();
        !(a <= 1 && b <= 1 && rate.is_ok_and(|r| r > 1.0))
    })
}

/// หนังข้าง ๆ ที่ชื่อตรงกัน · หนัง.th.sub ตรงกับ หนัง.mkv
fn film_beside(sub: &Path) -> Option<PathBuf> {
    let mut stem = sub.file_stem()?.to_str()?;
    loop {
        for ext in ACCEPTED {
            let film = sub.with_file_name(format!("{stem}.{ext}"));
            if film.is_file() {
                return Some(film);
            }
        }
        stem = stem.rsplit_once('.')?.0;
    }
}

/// เฟรมเรตของภาพในหนัง เป็นเศษส่วนตามที่ ffprobe บอก เช่น 24000/1001
fn film_rate(tools: &Path, film: &Path) -> Option<String> {
    let probe = crate::app::streams::ffprobe_json(tools, film).ok()?;
    let streams = probe["streams"].as_array()?;
    let video = streams.iter().find(|s| {
        s["codec_type"] == "video" && s["disposition"]["attached_pic"].as_i64() != Some(1)
    })?;
    let rate = video["avg_frame_rate"].as_str()?;
    let (n, d) = rate.split_once('/')?;
    let fps = n.parse::<f64>().ok()? / d.parse::<f64>().ok()?;
    (fps.is_finite() && fps > 1.0).then(|| rate.to_string())
}

/// 24000/1001 เป็น 23.976 · 25/1 เป็น 25
fn shown(rate: &str) -> String {
    let fps = rate
        .split_once('/')
        .and_then(|(n, d)| Some(n.parse::<f64>().ok()? / d.parse::<f64>().ok()?));
    let text = format!("{:.3}", fps.unwrap_or_default());
    text.trim_end_matches('0').trim_end_matches('.').to_string()
}

/// ไฟล์นี้ต้องเลือกเฟรมเรตให้ไหม · ไม่ใช่ MicroDVD หรือบอกไว้ในไฟล์แล้วได้ None
pub fn rate_for(tools: &Path, sub: &Path, raw: &[u8]) -> Option<Rate> {
    let ext = sub.extension()?.to_str()?;
    if !ext.eq_ignore_ascii_case("sub") || !lacks_rate(raw) {
        return None;
    }
    let found = film_beside(sub).and_then(|film| Some((film_rate(tools, &film)?, film)));
    Some(match found {
        Some((rate, film)) => Rate {
            note: format!(
                "ซับนี้นับเป็นเฟรมและไม่บอกเฟรมเรต ใช้ {} ตามหนัง {}",
                shown(&rate),
                film.file_name().unwrap_or_default().to_string_lossy()
            ),
            fps: Some(rate),
        },
        None => Rate {
            fps: None,
            note: "ซับนี้นับเป็นเฟรมและไม่บอกเฟรมเรต หาหนังชื่อเดียวกันข้าง ๆ ไม่เจอ จึงใช้ 23.976 ถ้าหนังเป็นเฟรมเรตอื่น เวลาจะเพี้ยนขึ้นเรื่อย ๆ วางไฟล์ซับข้างหนังชื่อเดียวกันแล้วเปิดใหม่".into(),
        },
    })
}

#[cfg(test)]
#[path = "microdvd_tests.rs"]
mod tests;
