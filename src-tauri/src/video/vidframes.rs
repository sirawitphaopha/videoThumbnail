//! ภาพหนังทีละเฟรมของหน้าแก้ซับ (แผนหน้าแก้ซับ ขั้น 4 · BUGS ข้อ 109)
//! ① ตารางเวลาของทุกเฟรมกับป้าย keyframe อ่านครั้งเดียวต่อไฟล์จากแพ็กเก็ตของ ffprobe (ไม่ต้องถอดภาพ) เก็บไว้ในเครื่อง ไฟล์หนังเปลี่ยนแล้วอ่านใหม่
//!    เวลาเฟรมคิดแบบ Aegisub (video_provider_ffmpegsource.cpp ตัดเศษเป็นมิลลิวินาที · vfr.cpp ลบเวลาเฟรมแรกให้เฟรม 0 อยู่ที่ 0)
//! ② ภาพตรงเฟรม · หน้าจอส่งเวลาเฟรมลบครึ่งมิลลิวินาที ffmpeg ทิ้งเฟรมที่เวลาก่อนจุดนั้น เฟรมแรกที่ได้คือเฟรมที่ขอพอดี ขอทีละหลายเฟรมต่อกันได้ในการเปิดไฟล์ครั้งเดียว
//! ③ หาจุดเปลี่ยนฉากจริงด้วยตัวกรอง scdet ของ ffmpeg (ถอดภาพทั้งเรื่อง ช้า จึงเป็นปุ่มที่ผู้ใช้กดเอง หยุดได้)
//! ④ ไฟล์ keyframe 6 แบบที่ Aegisub เปิดได้ (keyframe.cpp) บันทึกแบบ Aegisub v1
//! ไม่แตะไฟล์หนัง · บันทึกไฟล์ keyframe ไม่ทับไฟล์อื่น ไฟล์เดิมที่ผู้ใช้เลือกทับลงถังขยะ
//!
//! วิธีอ่านไฟล์ keyframe กับการแปลงเวลาเฟรมแปลจากซอร์ส Aegisub
//! Copyright (c) 2010-2011, Thomas Goyne <plorkyeran@aegisub.org>
//!
//! Permission to use, copy, modify, and distribute this software for any
//! purpose with or without fee is hereby granted, provided that the above
//! copyright notice and this permission notice appear in all copies.
//!
//! THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
//! WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
//! MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
//! ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
//! WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
//! ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
//! OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

use crate::app::lock::LockExt;
use std::ffi::OsString;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager};

use crate::app::jobs::Jobs;
use crate::app::last_words::last_words;
use crate::app::tools::{
    explain_fail, output_fail, run_tool_timeout, tool_lines, tool_succeeded, tools_dir, torn,
};
use crate::video::seek::open_at;

// ---------------------------------------------------------------- เก็บตารางไว้ ไม่อ่านซ้ำ

static TABLE_GEN: AtomicU64 = AtomicU64::new(0);
static SCENE_GEN: AtomicU64 = AtomicU64::new(0);

fn need(p: &str) -> Result<PathBuf, String> {
    let pb = PathBuf::from(p);
    if pb.exists() {
        Ok(pb)
    } else {
        Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".into())
    }
}

/// ตารางเฟรมของหนัง · ระหว่างอ่านส่ง vid-table-progress { movie, t: วินาทีที่อ่านถึง }
/// หยุดด้วย vid_table_stop หรือปิดโปรแกรม ตอบ "stopped"
#[tauri::command]
pub async fn vid_table(app: AppHandle, movie: String) -> Result<VidTable, String> {
    let tools = tools_dir(&app)?;
    let dir = cache_dir(&app);
    let jobs = app.state::<Arc<Jobs>>().inner().clone();
    let my_gen = TABLE_GEN.load(Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        let p = need(&movie)?;
        let stop = || TABLE_GEN.load(Ordering::SeqCst) != my_gen || jobs.cancelled();
        let mut on = |t: f64, dur: f64| {
            let _ = app.emit(
                "vid-table-progress",
                json!({ "movie": movie, "t": t, "dur": dur }),
            );
        };
        table_of(&tools, dir.as_deref(), &p, &stop, &mut on)?
            .map(|t| (*t).clone())
            .ok_or_else(|| "stopped".to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn vid_table_stop() {
    TABLE_GEN.fetch_add(1, Ordering::SeqCst);
}

// ---------------------------------------------------------------- ภาพตรงเฟรม

/// ตัวเลือกของ ffmpeg ที่เปิดไฟล์ตรงเวลา ss แล้วเอา count เฟรมต่อกัน · ใช้ร่วมกับเทสที่อ่านค่าสีจริง
/// -ss ก่อน -i ffmpeg กระโดดไป keyframe ก่อนหน้าแล้วถอดทิ้งจนถึง ss (เฟรมที่เวลาก่อน ss ไม่ออกมา) ไฟล์ที่ไม่มีดัชนีเริ่มก่อนเอง (seek.rs)
/// map 0:V:0 คือภาพแรกที่ไม่ใช่รูปปก (MP4 ที่มีปกใหญ่กว่าภาพหนัง ffmpeg เลือกปกเอง) · passthrough ไม่ให้เพิ่มหรือทิ้งเฟรมตามอัตราเฟรม
pub(crate) fn seek_args(tools: &Path, movie: &Path, ss: f64, count: u32) -> Vec<OsString> {
    let mut args: Vec<OsString> = vec!["-v".into(), "error".into(), "-nostdin".into()];
    args.extend(open_at(tools, movie, ss).into_iter().map(OsString::from));
    args.extend([
        "-i".into(),
        movie.into(),
        "-map".into(),
        "0:V:0".into(),
        "-frames:v".into(),
        count.to_string().into(),
        "-fps_mode".into(),
        "passthrough".into(),
    ]);
    args
}

/// แยกไฟล์ JPEG ที่ต่อกันมาจาก image2pipe ตามโครงของ JPEG (ข้ามข้อมูลภาพหลังส่วน SOS จนเจอเครื่องหมายจริง) ไม่เดาจากไบต์ FFD9
pub(crate) fn split_jpegs(b: &[u8]) -> Vec<&[u8]> {
    let mut out = Vec::new();
    let mut i = 0usize;
    'outer: while i + 1 < b.len() {
        if b[i] != 0xFF || b[i + 1] != 0xD8 {
            i += 1;
            continue;
        }
        let start = i;
        let mut j = i + 2;
        loop {
            while j < b.len() && b[j] != 0xFF {
                j += 1;
            }
            while j < b.len() && b[j] == 0xFF {
                j += 1;
            }
            if j >= b.len() {
                break 'outer;
            }
            let m = b[j];
            j += 1;
            match m {
                0xD9 => {
                    out.push(&b[start..j]);
                    i = j;
                    continue 'outer;
                }
                0x01 | 0xD0..=0xD7 => {}
                _ => {
                    if j + 1 >= b.len() {
                        break 'outer;
                    }
                    j += ((b[j] as usize) << 8) | b[j + 1] as usize;
                    if m == 0xDA {
                        // ข้อมูลภาพ ไบต์ FF ตามด้วย 00 หรือ RSTn ไม่ใช่เครื่องหมาย
                        loop {
                            while j < b.len() && b[j] != 0xFF {
                                j += 1;
                            }
                            if j + 1 >= b.len() {
                                break 'outer;
                            }
                            match b[j + 1] {
                                0x00 | 0xD0..=0xD7 => j += 2,
                                0xFF => j += 1,
                                _ => break,
                            }
                        }
                    }
                }
            }
        }
    }
    out
}

/// ภาพต่อกัน count เฟรมตั้งแต่เวลา ss สูง h จุด เป็นไบต์ JPEG
pub fn frames_jpg(
    tools: &Path,
    movie: &Path,
    ss: f64,
    count: u32,
    h: u32,
) -> Result<Vec<Vec<u8>>, String> {
    let mut args = seek_args(tools, movie, ss, count);
    args.extend([
        "-vf".into(),
        frames_filter(&crate::grab::hdr::color_of(tools, movie), h).into(),
        "-f".into(),
        "image2pipe".into(),
        "-c:v".into(),
        "mjpeg".into(),
        "-q:v".into(),
        "4".into(),
        "-".into(),
    ]);
    let o = run_tool_timeout(tools, "ffmpeg", &args, Duration::from_secs(60))?;
    let why = || output_fail("ffmpeg", &o, true);
    if !tool_succeeded("ffmpeg", &o.status) {
        return Err(format!("ดึงภาพหนังไม่ได้ {}", why()));
    }
    let v: Vec<Vec<u8>> = split_jpegs(&o.stdout)
        .into_iter()
        .map(<[u8]>::to_vec)
        .collect();
    if v.is_empty() {
        return Err(format!("ดึงภาพหนังไม่ได้ {}", why()));
    }
    Ok(v)
}

/// ตัวกรองของภาพตรงเฟรม · แปลงแสง HDR และเมทริกซ์สีชุดเดียวกับภาพเล็ก แก้สัดส่วนจุดภาพ (SAR) ก่อนย่อ
/// เดิมย่อตรง ๆ หนัง HDR สีซีด DVD anamorphic ภาพแคบ ต่างจากภาพเล็กในหน้าเดียวกัน (AUDIT-2026-12-12 ข้อ 17 · BUGS ข้อ 444.2)
pub fn frames_filter(c: &crate::grab::hdr::ColorInfo, h: u32) -> String {
    format!(
        "{}{},scale=-2:{h}",
        crate::grab::hdr::sdr_pre(c),
        crate::grab::calc::full_filter()
    )
}

/// ภาพตรงเฟรม · ss คือเวลาที่หน้าจอคิดจากตาราง (เวลาเฟรมลบครึ่งมิลลิวินาที) · ได้ภาพเฟรมนั้นกับเฟรมถัดไปรวม count ภาพ ใกล้ท้ายเรื่องได้น้อยกว่า
#[tauri::command]
pub async fn vid_frames(
    app: AppHandle,
    movie: String,
    ss: f64,
    count: u32,
    h: u32,
) -> Result<Vec<String>, String> {
    let tools = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let v = frames_jpg(
            &tools,
            &need(&movie)?,
            ss,
            count.clamp(1, 8),
            h.clamp(90, 2160),
        )?;
        Ok(v.iter()
            .map(|b| {
                format!(
                    "data:image/jpeg;base64,{}",
                    crate::audio::audiograph::b64(b)
                )
            })
            .collect())
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------- จุดเปลี่ยนฉาก

/// หาจุดเปลี่ยนฉาก · ส่ง vid-scenes-progress { movie, t } · หยุดด้วย vid_scenes_stop ตอบ "stopped"
#[tauri::command]
pub async fn vid_scenes(
    app: AppHandle,
    movie: String,
    threshold: Option<f64>,
) -> Result<Vec<u32>, String> {
    let tools = tools_dir(&app)?;
    let dir = cache_dir(&app);
    let jobs = app.state::<Arc<Jobs>>().inner().clone();
    let my_gen = SCENE_GEN.load(Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        let p = need(&movie)?;
        let stop = || SCENE_GEN.load(Ordering::SeqCst) != my_gen || jobs.cancelled();
        let t = table_of(&tools, dir.as_deref(), &p, &stop, &mut |_, _| {})?.ok_or("stopped")?;
        let dur = t.duration;
        let mut on = |s: f64| {
            let _ = app.emit(
                "vid-scenes-progress",
                json!({ "movie": movie, "t": s, "dur": dur }),
            );
        };
        scenes(
            &tools,
            &t,
            &p,
            threshold.unwrap_or(10.0).clamp(1.0, 100.0),
            &stop,
            &mut on,
        )?
        .ok_or_else(|| "stopped".to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn vid_scenes_stop() {
    SCENE_GEN.fetch_add(1, Ordering::SeqCst);
}

// ---------------------------------------------------------------- ไฟล์ keyframe (keyframe.cpp)

/// ไฟล์ keyframe ของหนังสามชั่วโมงราว 3 MB ใหญ่กว่านี้คือเลือกผิดไฟล์
const KEYS_MAX: u64 = 16 << 20;

/// เลือกไฟล์หนังผิดช่องได้ เดิมอ่านทั้งไฟล์เข้าแรมบนเธรดหน้าจอ (BUGS ข้อ 1534)
#[tauri::command(async)]
pub fn vid_keys_load(path: &str) -> Result<Vec<u32>, String> {
    use std::io::Read;
    let file = std::fs::File::open(path).map_err(|e| format!("เปิดไฟล์ไม่ได้ {e}"))?;
    let mut raw = vec![];
    let read = file.take(KEYS_MAX + 1).read_to_end(&mut raw);
    read.map_err(|e| format!("อ่านไฟล์ไม่ได้ {e}"))?;
    if raw.len() as u64 > KEYS_MAX {
        return Err("ไฟล์นี้ใหญ่เกินกว่าจะเป็นไฟล์ keyframe อาจเลือกผิดไฟล์".into());
    }
    load_keys(&String::from_utf8_lossy(&raw))
}

/// บันทึกไฟล์ keyframe · ผู้ใช้เลือกชื่อที่มีอยู่แล้ว (หน้าต่างเลือกที่บันทึกถามยืนยันทับแล้ว) ไฟล์เดิมลงถังขยะ ไม่ลบทิ้ง
#[tauri::command(async)]
pub fn vid_keys_save(path: &str, keys: Vec<u32>) -> Result<String, String> {
    use std::io::Write;
    let target = PathBuf::from(&path);
    // ไฟล์ keyframe เป็นไฟล์ข้อความ .txt เท่านั้น กันพิมพ์ชื่อหนังหรือไฟล์ซับในกล่องบันทึกแล้วไฟล์นั้นลงถังขยะ (ผู้ช่วยตรวจทาน R10)
    if !target
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("txt"))
    {
        return Err("ไฟล์ keyframe ต้องเป็นไฟล์ .txt".into());
    }
    let bytes = keys_text(&keys).into_bytes();
    let partial = crate::subtitle::subdoc::partial_of(&target);
    let kind = crate::app::inflight::Kind::Temp;
    let _noted = crate::app::inflight::track(&partial, Some(&target), kind)?;
    {
        let mut f = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&partial)
            .map_err(|e| format!("เขียนไฟล์ไม่ได้ {e}"))?;
        f.write_all(&bytes)
            .and_then(|_| f.sync_all())
            .map_err(|e| {
                let _ = std::fs::remove_file(&partial);
                format!("เขียนไฟล์ไม่ได้ {e}")
            })?;
    }
    crate::app::outfile::replace_with(&partial, &target)?;
    crate::app::actlog::note(
        "บันทึกไฟล์ keyframe",
        &format!("{} ({} เฟรม)", target.display(), keys.len()),
    );
    Ok(target.display().to_string())
}

// ---------------------------------------------------------------- ชนิดสีของหนัง (หน้าต่างคุณสมบัติสคริปต์ ปุ่มจากวิดีโอของ YCbCr Matrix · BUGS ข้อ 113)

/// ค่า YCbCr Matrix ของซับจากชนิดสีของหนัง แบบ Aegisub ycbcr::Header::to_best_practice
/// เฉพาะ BT.709 กับ BT.601 (smpte170m bt470bg) ที่รู้ช่วงสี ได้ TV หรือ PC ตามช่วง · นอกนั้นได้ None
pub(crate) fn ycbcr_header(space: &str, range: &str) -> String {
    let r = match range {
        "tv" | "mpeg" | "limited" => "TV",
        "pc" | "jpeg" | "full" => "PC",
        _ => return "None".into(),
    };
    match space {
        "bt709" => format!("{r}.709"),
        "smpte170m" | "bt470bg" => format!("{r}.601"),
        _ => "None".into(),
    }
}

/// ชนิดสีของภาพแรกของหนังจาก ffprobe แล้วแปลงเป็นค่า YCbCr Matrix
#[tauri::command]
pub async fn vid_colorspace(app: AppHandle, movie: String) -> Result<String, String> {
    let tools = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let m = need(&movie)?;
        let args: Vec<OsString> = vec![
            "-v".into(),
            "error".into(),
            "-select_streams".into(),
            "V:0".into(),
            "-show_entries".into(),
            "stream=color_space,color_range".into(),
            "-of".into(),
            "default=nw=1".into(),
            m.into_os_string(),
        ];
        let o = run_tool_timeout(&tools, "ffprobe", &args, Duration::from_secs(30))?;
        if !tool_succeeded("ffprobe", &o.status) {
            return Err("อ่านชนิดสีของหนังไม่ได้".into());
        }
        let text = String::from_utf8_lossy(&o.stdout);
        let val = |k: &str| {
            text.lines()
                .find_map(|l| l.strip_prefix(k))
                .map(|v| v.trim().to_lowercase())
                .unwrap_or_default()
        };
        Ok(ycbcr_header(&val("color_space="), &val("color_range=")))
    })
    .await
    .map_err(|e| e.to_string())?
}

mod table;
pub use table::*;

mod keyfile;
pub use keyfile::*;

mod scenes;
pub use scenes::*;

#[cfg(test)]
#[path = "vidframes_tests.rs"]
mod tests;
