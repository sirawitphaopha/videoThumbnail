//! ตัวเลือกของ ffmpeg ที่เปิดหนังตรงเวลาหนึ่ง ใส่ก่อน -i · เฟรมแรกที่ได้คือเฟรมที่ขอทุกชนิดไฟล์ (BUGS ข้อ 1124)
//! ไฟล์ .ts กับแผ่นไม่มีดัชนี กระโดดไปแล้ว ffmpeg เริ่มถอดที่คีย์เฟรมถัดไป ภาพจึงช้าไปหลายวินาทีโดยไม่บอก
//! จึงเริ่มอ่านก่อนคีย์เฟรมที่อยู่หน้าเวลานั้น แล้วเลื่อนเวลาของไฟล์กลับเท่ากัน ffmpeg ทิ้งส่วนเกินให้เองทั้งภาพและเสียง ตัวกรองนับเวลาจากจุดที่ขอเหมือนเดิม
//! ใช้กับงานที่ถอดภาพอย่างเดียว ส่วนเกินของแทร็กที่คัดลอกมาทั้งก้อนไม่ถูกทิ้ง เสียงไม่มีคีย์เฟรมจึงไม่ต้องถอย
use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;

use serde_json::Value;

use super::vidframes::{key_before, key_of};
use crate::app::lock::LockExt;
use crate::app::tools::{run_tool_timeout, tool_succeeded};

/// ไฟล์ที่ส่งต่อกันเป็นสาย ไม่มีดัชนีบอกว่าคีย์เฟรมอยู่ไหน
const STREAMS: [&str; 6] = ["ts", "m2ts", "mts", "m2t", "tp", "trp"];
/// แผ่น VCD กับ DVD ไม่มีดัชนีเหมือนกัน และไม่บอกเวลาของทุกเฟรม
const DISCS: [&str; 4] = ["mpg", "mpeg", "vob", "evo"];
/// เวลาของเฟรมแรก ๆ หลังกระโดดในแผ่นเป็นเวลาที่ ffmpeg เดา ผิดได้หลายเฟรม ถอดก่อนอย่างน้อยเท่านี้เวลาจึงตรง
const SETTLE: f64 = 1.0;
/// เริ่มก่อนคีย์เฟรมเท่านี้ ข้อมูลของเฟรมในไฟล์มาก่อนเวลาที่ขึ้นจอได้หลายเฟรม
const EARLY: f64 = 0.5;
/// ไม่รู้ว่าคีย์เฟรมอยู่ไหน ถอยเท่านี้ · x264 กับ x265 เว้นคีย์เฟรมไกลสุด 250 เฟรม ราวสิบวินาทีครึ่ง
const BLIND: f64 = 12.0;
/// เวลากระโดดเกินที่ถอยไปอีกเท่านี้ ffmpeg จึงถือว่าไฟล์เวลาเพี้ยน · ค่าเดิมของมันคือสิบวินาทีโดยไม่นับที่ถอย
const JUMP: f64 = 10.0;
/// เริ่มหลังภาพแรกเท่านี้ เมื่อเสียงมาก่อนภาพ
const AFTER: f64 = 0.001;

/// ถอยไปอ่านก่อนจุดที่ต้องการเท่านี้ รอบถัดไปเมื่อรอบก่อนเริ่มเลยจุดนั้น · ไฟล์ .ts กระโดดแล้วไปโผล่หลังคีย์เฟรมที่ต้องใช้
pub const EARLIER: [f64; 4] = [0.0, 2.5, 12.0, 40.0];

/// ภาพมาหลังต้นไฟล์กี่วินาที ในไฟล์แบบสายเสียงมักมาก่อนภาพ · อ่านไฟล์ครั้งเดียวต่อเรื่อง อ่านไม่ได้ถือว่ามาพร้อมกัน
fn lead(tools: &Path, film: &Path) -> f64 {
    static KNOWN: Mutex<Vec<(String, f64)>> = Mutex::new(Vec::new());
    let key = key_of(film);
    let seen = KNOWN
        .lock_or_recover()
        .iter()
        .find(|k| k.0 == key)
        .map(|k| k.1);
    if let Some(seen) = seen {
        return seen;
    }
    let Some(found) = read_lead(tools, film) else {
        return 0.0;
    };
    let mut known = KNOWN.lock_or_recover();
    if known.len() >= 64 {
        known.remove(0);
    }
    known.push((key, found));
    found
}

fn read_lead(tools: &Path, film: &Path) -> Option<f64> {
    let mut args: Vec<std::ffi::OsString> =
        "-v error -select_streams V:0 -show_entries format=start_time:stream=start_time -of json"
            .split(' ')
            .map(Into::into)
            .collect();
    args.push(film.into());
    let out = run_tool_timeout(tools, "ffprobe", &args, Duration::from_secs(60)).ok()?;
    if !tool_succeeded("ffprobe", &out.status) {
        return None;
    }
    let j: Value = serde_json::from_slice(&out.stdout).ok()?;
    let secs = |v: &Value| v["start_time"].as_str()?.parse::<f64>().ok();
    Some((secs(&j["streams"][0])? - secs(&j["format"])?).max(0.0))
}

/// ต้องถอดก่อนเวลาที่ขออย่างน้อยเท่านี้เวลาจึงตรง · ไฟล์ที่มีดัชนีได้ None ไม่ต้องถอย
fn settle(film: &Path) -> Option<f64> {
    let kind = film.extension().unwrap_or_default();
    let one_of = |kinds: &[&str]| kinds.iter().any(|k| kind.eq_ignore_ascii_case(k));
    if one_of(&DISCS) {
        Some(SETTLE)
    } else {
        one_of(&STREAMS).then_some(0.0)
    }
}

/// เริ่มอ่านตรงนี้แล้วเจอคีย์เฟรมที่ต้องใช้
fn before_key(film: &Path, at: f64, settle: f64) -> f64 {
    key_before(film, at - settle).map_or(at - BLIND, |key| key - EARLY)
}

/// ตัวเล่น mpv ต้องเริ่มอ่านก่อนเวลานี้กี่วินาที จึงไปตรงเฟรมที่ขอ ไม่เลยไปคีย์เฟรมถัดไป (BUGS ข้อ 1349)
pub fn player_runway(film: &Path, at: f64) -> f64 {
    settle(film).map_or(0.0, |settle| (at - before_key(film, at, settle)).max(0.0))
}

/// ต้องเริ่มอ่านก่อนเวลานี้กี่วินาที · ไฟล์ที่มีดัชนีได้ 0
/// เอาแค่ภาพแล้วเริ่มอ่านก่อนภาพแรก ffmpeg เลื่อนศูนย์ของเวลาไปที่ภาพแรกเอง ภาพทั้งช่วงจึงช้าไปเท่าที่เสียงมาก่อน
/// เริ่มหลังภาพแรกนิดเดียวแล้วไม่เลื่อน และยังอ่านตั้งแต่ต้นไฟล์ เพราะ ffmpeg เผื่อถอยให้เอง
pub fn runway(tools: &Path, film: &Path, at: f64) -> f64 {
    let Some(settle) = settle(film) else {
        return 0.0;
    };
    let near = before_key(film, at, settle);
    let first = lead(tools, film);
    let least = if first > 0.0 { first + AFTER } else { 0.0 };
    (at - near.max(least)).max(0.0)
}

/// เริ่มอ่านก่อนเวลานี้ back วินาที ได้ภาพกับเสียงตั้งแต่เวลานี้
pub fn opening(at: f64, back: f64) -> Vec<String> {
    let mut args = vec!["-ss".to_string(), format!("{:.6}", at - back)];
    if back > 0.0 {
        // ถอยเกินสิบวินาที ffmpeg เข้าใจว่าเวลาในไฟล์กระโดดแล้วเลื่อนเวลาเอง ได้เฟรมผิดไปหลายวินาที (BUGS ข้อ 1142)
        let jump = format!("{:.0}", back + JUMP);
        args.extend(["-dts_delta_threshold".to_string(), jump]);
        args.extend(["-itsoffset".to_string(), format!("{:.6}", -back)]);
    }
    args
}

/// คำสั่งสองชุดได้ภาพเดียวกันไหม ไม่นับว่าถอยไปเริ่มอ่านไกลแค่ไหน
/// ตารางเฟรมอยู่ในแรมก็ถอยไปที่คีย์เฟรมพอดี ไม่อยู่ก็ถอยเผื่อไว้ เวลาที่ขอเป็นเวลาเดิม
pub fn same_work(one: &str, other: &str) -> bool {
    let [(words, times), (others, their_times)] = [one, other].map(without_runway);
    let close = |(a, b): (&f64, &f64)| (a - b).abs() < 1e-4;
    words == others && times.len() == their_times.len() && times.iter().zip(&their_times).all(close)
}

/// คำที่เหลือเมื่อตัดตัวเลือกที่ opening ใส่ กับเวลาที่ขอจริง
fn without_runway(command: &str) -> (Vec<&str>, Vec<f64>) {
    let (mut words, mut times) = (vec![], vec![]);
    let mut left = command.split(' ');
    while let Some(word) = left.next() {
        let value = |left: &std::str::Split<char>| left.clone().next()?.parse::<f64>().ok();
        match (word, value(&left)) {
            ("-ss", Some(at)) => times.push(at),
            ("-itsoffset", Some(moved)) => {
                if let Some(at) = times.last_mut() {
                    *at -= moved;
                }
            }
            ("-dts_delta_threshold", Some(_)) => {}
            _ => {
                words.push(word);
                continue;
            }
        }
        left.next();
    }
    (words, times)
}

pub fn open_at(tools: &Path, film: &Path, at: f64) -> Vec<String> {
    let at = at.max(0.0);
    opening(at, runway(tools, film, at))
}

#[cfg(test)]
#[path = "seek_tests.rs"]
mod tests;
