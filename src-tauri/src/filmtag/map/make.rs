//! ถอดคีย์เฟรมทั้งเรื่องลงแผ่นภาพด้วย ffmpeg ตัวเดียว (BUGS ข้อ 1229) · อ่านไฟล์หนังอย่างเดียว
//! ffmpeg เขียนแผ่นเป็นไฟล์ชื่อชั่วคราวแล้วเปลี่ยนชื่อเอง หน้าจอไม่เห็นไฟล์ครึ่งรูป · เวลาของทุกช่องอ่านจาก showinfo
use std::ffi::OsString;
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use super::cuts::{DARK, divide};
use super::sheets::{COLS, PER, ROWS, Sheets, file_of, read, write};
use crate::app::lock::LockExt;
use crate::app::tools::{explain_fail, tool_command, tool_lines, tool_succeeded};
use crate::grab::calc::full_filter;
use crate::grab::hdr::{color_of, sdr_pre};
use crate::scene::head::head_of;
use crate::scene::shots::Miss;

/// ไฟล์ที่ทุกเฟรมเป็นคีย์เฟรม เอาภาพห่างกันอย่างน้อยเท่านี้
const SPARSE: f64 = 4.0;
/// ทำต่อจากที่ค้าง เริ่มอ่านก่อนภาพสุดท้ายเท่านี้ ไฟล์ .ts กระโดดแล้วเลยจุดที่ขอได้หลายวินาที
const BACK: f64 = 15.0;
const WIDE: u32 = 160;
/// ชื่อตัวพิมพ์ความสว่างในข้อความของ ffmpeg
const LIGHT: &str = "metadata@light";
const LOOK: Duration = Duration::from_millis(120);
const PATIENCE: Duration = Duration::from_secs(60);
/// บรรทัดท้ายที่เก็บไว้บอกเหตุผล
const LOG_LINES: usize = 40;

/// สิ่งที่อ่านได้จากท่อข้อความของ ffmpeg
#[derive(Default)]
struct Said {
    times: Vec<f64>,
    /// เวลาของคีย์เฟรมที่เพิ่งอ่าน รอความสว่างในบรรทัดถัดไป
    key: Option<f64>,
    dark: Vec<f64>,
    log: std::collections::VecDeque<String>,
}

pub fn run(
    tools: &Path,
    film: &Path,
    home: &Path,
    over: &dyn Fn() -> bool,
    drawn: &dyn Fn(),
) -> Result<(), Miss> {
    let broken = |what: String| Miss::Broken(what);
    std::fs::create_dir_all(home).map_err(|e| broken(format!("สร้างที่เก็บแผนที่ภาพไม่ได้ {e}")))?;
    let mut have = read(home);
    // แผ่นท้ายที่ยังไม่เต็มทำใหม่
    let sheets = have.times.len() / PER;
    have.times.truncate(sheets * PER);
    have.done = false;
    have.cuts = None;
    // แผ่นที่ค้างจากรอบก่อนแต่ยังไม่ได้จดเวลา ลบก่อน ไม่งั้นนึกว่าเป็นของรอบนี้
    for n in sheets.. {
        if std::fs::remove_file(file_of(home, n)).is_err() {
            break;
        }
    }
    let head = head_of(tools, film, PATIENCE)?;
    let (zero, long) = (head.start, head.duration);
    let light = sdr_pre(&color_of(tools, film));
    let after = have.times.last().copied();
    have.dark
        .retain(|at| after.is_some_and(|after| *at <= after));
    let mut child = tool_command(
        tools,
        "ffmpeg",
        args(film, home, zero, after, &light, sheets),
    )
    .stdout(Stdio::null())
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| broken(format!("เรียก ffmpeg ไม่ได้ {e}")))?;
    crate::app::winutil::kill_with_app(&child);
    let said = Arc::new(Mutex::new(Said::default()));
    let ear = child.stderr.take().map(|pipe| {
        let said = said.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(pipe).split(b'\n').map_while(Result::ok) {
                hear(
                    &mut said.lock_or_recover(),
                    &String::from_utf8_lossy(&line),
                    zero,
                );
            }
        })
    });
    let ended = loop {
        let status = child.try_wait();
        if over() {
            break Err(Miss::Stopped);
        }
        let mut more = false;
        // แผ่นถัดไปขึ้นชื่อจริงแล้ว และรู้เวลาครบทั้งแผ่น
        while file_of(home, have.times.len() / PER).is_file() {
            let from = have.times.len() - sheets * PER;
            let said = said.lock_or_recover();
            let Some(times) = said.times.get(from..from + PER) else {
                break;
            };
            have.times.extend_from_slice(times);
            more = true;
        }
        if more {
            size(&mut have, home);
            write(home, &have).map_err(Miss::Broken)?;
            drawn();
        }
        match status {
            Ok(Some(status)) => break Ok(status),
            Ok(None) => std::thread::sleep(LOOK),
            Err(e) => break Err(broken(e.to_string())),
        }
    };
    if ended.is_err() {
        let _ = child.kill();
        let _ = child.wait();
    }
    if let Some(ear) = ear {
        let _ = ear.join();
    }
    let status = ended?;
    let said = said.lock_or_recover();
    // แผ่นที่ขึ้นระหว่างรอบสุดท้าย กับแผ่นท้ายที่ไม่เต็ม
    let rest = said.times.get(have.times.len() - sheets * PER..);
    for times in rest.unwrap_or_default().chunks(PER) {
        if !file_of(home, have.times.len() / PER).is_file() {
            break;
        }
        have.times.extend_from_slice(times);
    }
    if have.times.is_empty() {
        let log = said.log.iter().cloned().collect::<Vec<_>>().join("\n");
        let why = if tool_succeeded("ffmpeg", &status) {
            "ไฟล์นี้ไม่มีภาพให้ถอด".to_string()
        } else {
            explain_fail("ffmpeg", &tool_lines(&log), Some(&status)).line()
        };
        return Err(Miss::Broken(why));
    }
    let fresh = |at: &&f64| after.is_none_or(|after| **at > after);
    have.dark.extend(said.dark.iter().filter(fresh));
    // หยุดกลางเรื่องเพราะเหตุข้างนอก ไม่จำว่าครบ เปิดใหม่ทำต่อจากที่ค้าง (BUGS ข้อ 1526)
    let last = have.times.last().copied().unwrap_or(0.0);
    if long - last > SHORT
        && let Some(why) = outside(film, home, &said.log)
    {
        size(&mut have, home);
        write(home, &have).map_err(Miss::Broken)?;
        return Err(Miss::Broken(why));
    }
    // ไฟล์เสียกลางเรื่อง ภาพก่อนจุดเสียยังใช้ได้ จึงนับว่าจบ
    have.done = true;
    size(&mut have, home);
    have.cuts = Some(divide(home, &have));
    write(home, &have).map_err(Miss::Broken)
}

/// ภาพสุดท้ายห่างจากท้ายเรื่องเกินเท่านี้คือทำไม่จบ วินาที
const SHORT: f64 = 60.0;
/// ที่เก็บเหลือน้อยกว่านี้ถือว่าเต็ม
const FULL: u64 = 32 << 20;

/// ทำไม่จบเพราะไดรฟ์ ไม่ใช่เพราะไฟล์หนังเสีย
fn outside(film: &Path, home: &Path, log: &std::collections::VecDeque<String>) -> Option<String> {
    use std::io::{Read, Seek, SeekFrom};
    let tail = || -> std::io::Result<()> {
        let mut f = std::fs::File::open(film)?;
        f.seek(SeekFrom::End(-1))?;
        f.read_exact(&mut [0])
    };
    if crate::app::tools::torn(log.iter().map(String::as_str)) || tail().is_err() {
        return Some(
            "อ่านไฟล์หนังไม่จบ ไดรฟ์อาจหลุดหรือหลับไป เสียบไดรฟ์ให้แน่นแล้วลองใหม่ จะทำต่อจากที่ค้าง".into(),
        );
    }
    let free = crate::app::drives::drive_free(&home.to_string_lossy()).free;
    (free < FULL).then(|| "ที่เก็บแผนที่ภาพเต็ม ทำที่ว่างแล้วลองใหม่ จะทำต่อจากที่ค้าง".into())
}

/// ขนาดช่องจริงอ่านจากแผ่นแรก หนังแต่ละเรื่องสัดส่วนไม่เท่ากัน
fn size(have: &mut Sheets, home: &Path) {
    if have.tile[0] == 0
        && let Ok((w, h)) = image::image_dimensions(file_of(home, 0))
    {
        have.tile = [w / COLS as u32, h / ROWS as u32];
    }
}

fn hear(said: &mut Said, line: &str, zero: f64) {
    if line.contains(LIGHT) {
        if let Some((_, light)) = line.split_once("YAVG=") {
            let light = light.trim().parse::<f64>().unwrap_or(f64::NAN);
            let at = said.key.take().filter(|_| light < DARK * 255.0);
            said.dark.extend(at);
        } else {
            said.key = time_in(line, zero);
        }
        return;
    }
    if line.contains(" pts_time:") {
        said.times.extend(time_in(line, zero));
        return;
    }
    if said.log.len() == LOG_LINES {
        said.log.pop_front();
    }
    said.log.push_back(line.trim_end().to_string());
}

fn time_in(line: &str, zero: f64) -> Option<f64> {
    let (_, rest) = line.split_once("pts_time:")?;
    let time: f64 = rest.split_whitespace().next()?.parse().ok()?;
    time.is_finite().then(|| (time - zero).max(0.0))
}

fn args(
    film: &Path,
    home: &Path,
    zero: f64,
    after: Option<f64>,
    light: &str,
    first: usize,
) -> Vec<OsString> {
    let words = |text: String| text.split(' ').map(OsString::from).collect::<Vec<_>>();
    let mut args =
        words("-nostdin -hide_banner -nostats -v info -y -copyts -skip_frame nokey".into());
    let mut pick = format!("(isnan(prev_selected_t)+gte(t-prev_selected_t\\,{SPARSE}))");
    if let Some(after) = after {
        let start = (after - BACK).max(0.0);
        args.extend(words(format!("-noaccurate_seek -ss {start:.3}")));
        pick = format!("{pick}*gte(t\\,{:.3})", zero + after + SPARSE);
    }
    args.push("-i".into());
    args.push(film.into());
    args.extend(words("-map 0:V:0 -an -sn -vf".into()));
    // ย่อก่อนแปลงแสง หนัง 4K HDR จะได้ไม่ช้า · วัดความสว่างของคีย์เฟรมทุกภาพก่อนคัด
    args.push(
        format!(
            "{},scale={WIDE}:-2:flags=area,{light}format=yuvj420p,signalstats,{LIGHT}=print:key=lavfi.signalstats.YAVG,select='{pick}',showinfo=checksum=0,tile={COLS}x{ROWS}",
            full_filter()
        )
        .into(),
    );
    args.extend(words(format!(
        "-fps_mode passthrough -f image2 -atomic_writing 1 -c:v mjpeg -q:v 5 -start_number {first}"
    )));
    // ชื่อไฟล์ของ image2 อ่าน % เป็นรูปแบบ โฟลเดอร์ของเราเป็นเลขฐานสิบหก ส่วนที่อยู่ก่อนหน้านั้นอาจมี %
    let folder = home.to_string_lossy().replace('%', "%%");
    args.push(format!("{folder}\\s%03d.jpg").into());
    args
}

#[cfg(test)]
#[path = "make_tests.rs"]
mod tests;
