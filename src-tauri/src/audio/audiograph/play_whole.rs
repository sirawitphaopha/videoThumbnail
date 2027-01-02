//! ถอดทั้งไฟล์เป็น WAV ชั่วคราวสำหรับตัวถอดที่เลื่อนเวลาเองไม่ได้ (lame Tak) เก็บไว้ใช้ซ้ำ และล้างไฟล์เก่า
//! แยกจาก audio/audiograph/play.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R7 (BUGS ข้อ 977.7) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด · เป็นไฟล์พี่น้อง ไม่อยู่ใต้ป้าย unsafe ของ play.rs
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;

use super::play::*;
use crate::subtitle::subaudio::{file_start, pcm_ch};

// ---------------------------------------------------------------- lame กับ Takc ถอดทั้งไฟล์ครั้งเดียว

/// ชื่อไฟล์ WAV ชั่วคราวของไฟล์นี้กับตัวถอดนี้ · ไฟล์ต้นทางเปลี่ยน (ขนาดหรือเวลาแก้) ได้ชื่อใหม่
pub(super) fn temp_of(work: &Path, dec: &str, path: &Path) -> PathBuf {
    use std::hash::{Hash, Hasher};
    let md = std::fs::metadata(path).ok();
    let mut h = std::collections::hash_map::DefaultHasher::new();
    (
        path.display().to_string(),
        md.as_ref().map(std::fs::Metadata::len),
        md.and_then(|m| m.modified().ok()),
        dec,
    )
        .hash(&mut h);
    work.join(format!("play-{:016x}.wav", h.finish()))
}

/// ถอดทั้งไฟล์ทีละงาน คำขอที่สองของไฟล์เดียวกันรอให้ครั้งแรกเสร็จแล้วใช้ไฟล์ที่ได้
/// เดิมสองคำขอพร้อมกันลบและเขียนไฟล์ .partial.wav ชื่อเดียวกัน ชนกันบน Windows (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 19)
pub(super) static WHOLE: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// ไฟล์ WAV ที่ถอดทั้งไฟล์เก็บไว้ไม่เกินเท่านี้ (ไฟล์ที่ฟังอยู่กับไฟล์ก่อนหน้า) · เดิมไม่จำกัด ฟังทั้งอัลบั้มค้าง 1 ถึง 2 GB ในไดรฟ์ C จนปิดโปรแกรม (AUDIT 2026-12-12 ข้อ 58)
pub const PLAY_KEEP: usize = 2;

/// ที่ว่างที่ต้องมีก่อนถอดทั้งไฟล์ · WAV ใหญ่กว่า MP3 ราว 11 เท่าที่ 128 kbps เผื่อเป็น 12 · TAK ราวสองเท่า เผื่อเป็น 3 · บวกเผื่อ 64 MB
pub fn whole_need(dec: &str, src_bytes: u64) -> u64 {
    src_bytes
        .saturating_mul(if dec == "lame" { 12 } else { 3 })
        .saturating_add(64 * 1024 * 1024)
}

/// ลบไฟล์ play-*.wav เก่าในโฟลเดอร์ชั่วคราว เหลือไฟล์ keep กับไฟล์ที่ใช้ล่าสุดรวม PLAY_KEEP ไฟล์ · ไฟล์ที่ยังเปิดอ่านอยู่ Windows ไม่ให้ลบ ข้ามไป · คืนจำนวนที่ลบ
pub fn prune_play(work: &Path, keep: &Path) -> usize {
    let mut old: Vec<(std::time::SystemTime, PathBuf)> = std::fs::read_dir(work)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| {
            let n = e.file_name().to_string_lossy().to_string();
            n.starts_with("play-") && n.ends_with(".wav") && !n.ends_with(".partial.wav")
        })
        .map(|e| e.path())
        .filter(|p| p != keep)
        .map(|p| {
            (
                std::fs::metadata(&p)
                    .and_then(|m| m.modified())
                    .unwrap_or(std::time::UNIX_EPOCH),
                p,
            )
        })
        .collect();
    old.sort_by_key(|x| std::cmp::Reverse(x.0));
    old.into_iter()
        .skip(PLAY_KEEP.saturating_sub(1))
        .filter(|(_, p)| std::fs::remove_file(p).is_ok())
        .count()
}

/// ไฟล์ที่ถอดไว้แล้วถูกใช้อีก ขยับเวลาแก้เป็นตอนนี้ ตัวลบของเก่าจะได้เก็บไว้
pub(super) fn touch(p: &Path) {
    let _ = std::fs::File::options()
        .write(true)
        .open(p)
        .and_then(|f| f.set_modified(std::time::SystemTime::now()));
}

pub(super) fn whole(
    tools: &Path,
    user: &Path,
    work: &Path,
    dec: &str,
    path: &Path,
) -> Result<PathBuf, String> {
    let _one = crate::app::lock::LockExt::lock_or_recover(&WHOLE);
    let out = temp_of(work, dec, path);
    if out.exists() {
        touch(&out);
        return Ok(out);
    }
    std::fs::create_dir_all(work).map_err(|e| format!("DECODER: {e}"))?;
    // ถอดไฟล์ใหม่ ลบของเก่าก่อน แล้วเช็กที่ว่าง · ไม่พอคืน DECODER: หน้าจอเล่นด้วย ffmpeg ที่ถอดทีละก้อนแทน ไม่ต้องใช้ไฟล์ชั่วคราว
    prune_play(work, &out);
    let need = whole_need(dec, std::fs::metadata(path).map_or(0, |m| m.len()));
    let free = crate::app::outfile::free_space(work);
    if free < need {
        return Err(format!(
            "DECODER: ที่ว่างในโฟลเดอร์ชั่วคราวไม่พอถอดทั้งไฟล์ ต้องใช้ราว {} MB มีว่าง {} MB",
            need / 1_048_576,
            free / 1_048_576
        ));
    }
    let part = out.with_extension("partial.wav");
    let _ = std::fs::remove_file(&part);
    let (dir, name, args): (PathBuf, &str, Vec<OsString>) = if dec == "lame" {
        (
            tools.to_path_buf(),
            "lame",
            vec![
                "--decode".into(),
                "--quiet".into(),
                path.as_os_str().to_owned(),
                part.as_os_str().to_owned(),
            ],
        )
    } else {
        let tak = crate::audio::encode::tak_dir(user);
        crate::audio::encode::ensure_tak(tools, &tak)
            .map_err(|e| format!("DECODER: แตก Takc.exe ไม่ได้ {e}"))?;
        (
            tak,
            "Takc",
            vec![
                "-d".into(),
                "-silent".into(),
                "-overwrite".into(),
                path.as_os_str().to_owned(),
                part.as_os_str().to_owned(),
            ],
        )
    };
    let o = crate::app::tools::run_tool_timeout(&dir, name, &args, Duration::from_secs(1800))?;
    if !o.status.success() || !part.exists() {
        let _ = std::fs::remove_file(&part);
        let why = String::from_utf8_lossy(&o.stderr)
            .lines()
            .rev()
            .find(|l| !l.trim().is_empty())
            .unwrap_or("")
            .trim()
            .to_string();
        return Err(format!("DECODER: {name} ถอดไม่ได้  {why}"));
    }
    std::fs::rename(&part, &out).map_err(|e| format!("DECODER: {e}"))?;
    prune_play(work, &out);
    Ok(out)
}

/// เสียงช่วงหนึ่งด้วยตัวถอดที่เลือก · ตัวถอดใช้กับไฟล์นี้ไม่ได้ใช้ ffmpeg
pub fn pcm_with(
    tools: &Path,
    user: &Path,
    work: &Path,
    (path, track): (&Path, usize),
    (t0, dur): (f64, f64),
    ch: u32,
    dec: &str,
) -> Result<Vec<u8>, String> {
    let ch = ch.clamp(1, 8);
    // เสียงที่เริ่มช้ากว่าไฟล์ต้องได้เงียบนำหน้า ก้อนสั้นกว่าที่ขอแปลว่าถึงท้ายไฟล์ หน้าจอหยุดเล่น (BUGS ข้อ 1526)
    let by_ffmpeg = || {
        let map = format!("0:a:{track}");
        let zero = file_start(tools, path, &map);
        pcm_ch(tools, path, &map, t0, dur, zero, ch)
    };
    if !fits(dec, path, track) {
        return by_ffmpeg();
    }
    match dec {
        "flac" | "wvunpack" => stream(tools, dec, path, t0, dur, ch),
        "mac" => ape(tools, path, t0, dur, ch),
        "lame" | "takc" => {
            let w = whole(tools, user, work, dec, path)?;
            pcm_ch(tools, &w, "0:a:0", t0, dur, None, ch)
        }
        _ => by_ffmpeg(),
    }
}
