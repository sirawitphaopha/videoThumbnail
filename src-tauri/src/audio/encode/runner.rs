//! รันงานแปลงตามแผน ffmpeg กับตัวแปลงต่อท่อ · แยกจาก mod.rs ตอนเพิ่มรอบวัดความดัง (BUGS ข้อ 438.4 ไฟล์เดิม 542 บรรทัด เกินเพดาน 450)
use std::cell::Cell;
use std::ffi::OsStr;
use std::io::{BufRead, BufReader, Read};
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::mpsc;
use std::time::{Duration, Instant};

use super::Plan;
use crate::app::tools::{explain_fail, is_time_note, tool_command, tool_lines, torn};

pub enum Done {
    Ok,
    /// ได้ไฟล์แล้ว แต่ต้นฉบับมีช่วงที่ถอดไม่ได้ ffmpeg ข้ามช่วงนั้นแล้วทำต่อ
    Flawed(Flaws),
    Cancelled,
    Failed(String),
}

/// จุดเสียของเสียงต้นฉบับ
#[derive(Debug, PartialEq, Eq)]
pub struct Flaws {
    pub count: u64,
    /// ข้อความแรกของ ffmpeg
    pub first: String,
}

/// ffmpeg จบสำเร็จ said คือที่พิมพ์ไว้ · ถูกสั่งให้พิมพ์เฉพาะข้อผิดพลาด ทุกบรรทัดจึงเป็นจุดที่ถอดไม่ได้
pub(in crate::audio) fn finished(said: &str) -> Done {
    // ไดรฟ์หลุดกลางทาง ffmpeg จบว่าสำเร็จ ได้เสียงแค่ครึ่งเดียว (BUGS ข้อ 1526)
    if torn(said.lines()) {
        return Done::Failed("อ่านไฟล์ต้นฉบับต่อไม่ได้กลางทาง ไดรฟ์อาจหลุด".into());
    }
    let lines = said.lines().map(str::trim);
    let mut bad = lines
        .filter(|l| !l.is_empty() && !is_time_note(l))
        .peekable();
    let Some(first) = bad.peek().map(|l| plain(l).chars().take(160).collect()) else {
        return Done::Ok;
    };
    // บรรทัดที่ซ้ำกัน ffmpeg รวบเป็นบรรทัดเดียวบอกจำนวน
    let times = |l: &str| {
        let more = l.strip_prefix("Last message repeated ")?;
        more.split(' ').next()?.parse::<u64>().ok()
    };
    let count = bad.map(|l| times(l).unwrap_or(1)).sum();
    Done::Flawed(Flaws { count, first })
}

/// ffmpeg เขียนต่อไม่ได้เพราะปลายท่อปิดไปแล้ว ไม่ใช่เพราะอ่านต้นฉบับไม่ได้
fn lost_pipe(said: &str) -> bool {
    let wrote = [
        "Broken pipe",
        "Error writing",
        "Error muxing",
        "av_interleaved_write_frame",
    ];
    said.trim().is_empty() || wrote.iter().any(|w| said.contains(w))
}

/// ตัดป้ายหน้าบรรทัดแบบ [ac3 @ 0000015535b56800] ที่คนอ่านไม่ได้ใช้
fn plain(line: &str) -> &str {
    let tagged = line.strip_prefix('[').and_then(|l| l.split_once("] "));
    match tagged {
        Some((tag, rest)) if tag.contains(" @ ") => plain(rest),
        _ => line,
    }
}

/// รันงานแปลง · dir_of = โฟลเดอร์ของตัวแปลงแต่ละตัว (ตัวที่แนบมา หรือโฟลเดอร์ตัวแปลงที่ใส่เอง) · progress รับเปอร์เซ็นต์ (ต้องรู้ความยาวต้นทาง)
/// stop = กดหยุด · ไฟล์ปลายทางที่ทำค้าง คนเรียกลบเอง
pub fn run(
    dir_of: &dyn Fn(&str) -> PathBuf,
    plan: &Plan,
    total_secs: Option<f64>,
    stop: &dyn Fn() -> bool,
    progress: &mut dyn FnMut(f64),
) -> Result<Done, String> {
    run_heard(dir_of, plan, (total_secs, &Cell::new(0.0)), stop, progress)
}

/// เหมือน run · heard ได้ความยาวเสียงที่ ffmpeg ส่งออกจริง วินาที หลังตัวกรองแล้ว · หัวไฟล์บางแบบบอกความยาวผิด (BUGS ข้อ 1526)
pub fn run_heard(
    dir_of: &dyn Fn(&str) -> PathBuf,
    plan: &Plan,
    (total_secs, heard): (Option<f64>, &Cell<f64>),
    stop: &dyn Fn() -> bool,
    progress: &mut dyn FnMut(f64),
) -> Result<Done, String> {
    // Monkey's Audio ไม่ใช่โปรแกรม เป็น DLL ที่โปรแกรมป้อนเสียงให้เอง (ape.rs)
    if plan.piped && plan.steps.get(1).is_some_and(|s| s.tool == "MACDll64") {
        return crate::audio::ape::run(
            &dir_of("MACDll64"),
            &dir_of(&plan.steps[0].tool),
            plan,
            (total_secs, heard),
            stop,
            progress,
        );
    }
    let mut ff = tool_command(
        &dir_of(&plan.steps[0].tool),
        &plan.steps[0].tool,
        plan.steps[0].args.iter().map(OsStr::new),
    )
    .stdout(if plan.piped {
        Stdio::piped()
    } else {
        Stdio::null()
    })
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| format!("เรียก {} ไม่ได้: {e}", plan.steps[0].tool))?;
    crate::app::winutil::kill_with_app(&ff);
    let mut enc = if plan.piped {
        let pipe = ff.stdout.take().ok_or("ต่อท่อเสียงไม่ได้")?;
        let s = &plan.steps[1];
        let child = match tool_command(&dir_of(&s.tool), &s.tool, s.args.iter().map(OsStr::new))
            .stdin(Stdio::from(pipe))
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
        {
            Ok(c) => c,
            Err(e) => {
                let _ = ff.kill();
                let _ = ff.wait();
                return Err(format!("เรียก {} ไม่ได้: {e}", s.tool));
            }
        };
        crate::app::winutil::kill_with_app(&child);
        Some(child)
    } else {
        None
    };
    // ffmpeg เขียนความคืบหน้าลงช่องข้อผิดพลาด (-progress pipe:2) · อ่านทีละบรรทัดอีกเส้นทาง
    let Some(err) = ff.stderr.take() else {
        let _ = ff.kill();
        let _ = ff.wait();
        if let Some(e) = enc.as_mut() {
            let _ = e.kill();
            let _ = e.wait();
        }
        return Err("อ่านผลของ ffmpeg ไม่ได้".into());
    };
    let (reader, rx) = hear(err);
    let enc_err = enc.as_mut().and_then(|c| c.stderr.take()).map(|mut e| {
        std::thread::spawn(move || {
            let mut s = vec![];
            let _ = e.read_to_end(&mut s);
            String::from_utf8_lossy(&s).into_owned()
        })
    });
    let mut last = Instant::now() - Duration::from_secs(1);
    let mut killed = false;
    let status = loop {
        while let Ok(us) = rx.try_recv() {
            heard.set(us / 1e6);
            if let Some(total) = total_secs
                && total > 0.0
                && last.elapsed() >= Duration::from_millis(100)
            {
                last = Instant::now();
                progress((us / 1e6 / total * 100.0).clamp(0.0, 100.0));
            }
        }
        if stop() {
            let _ = ff.kill();
            if let Some(e) = enc.as_mut() {
                let _ = e.kill();
            }
            let _ = ff.wait();
            if let Some(e) = enc.as_mut() {
                let _ = e.wait();
            }
            return Ok(Done::Cancelled);
        }
        let ff_done = ff.try_wait().map_err(|e| e.to_string())?;
        let enc_done = match enc.as_mut() {
            Some(e) => e.try_wait().map_err(|e| e.to_string())?.map(Some),
            None => Some(None),
        };
        match (ff_done, enc_done) {
            (Some(a), Some(b)) => break (a, b),
            // ตัวแปลงตายก่อน ffmpeg จะค้างเขียนลงท่อที่ไม่มีคนอ่าน · ฆ่า ffmpeg ด้วย
            (None, Some(Some(b))) if !b.success() => {
                killed = true;
                let _ = ff.kill();
                let a = ff.wait().map_err(|e| e.to_string())?;
                break (a, Some(b));
            }
            _ => std::thread::sleep(Duration::from_millis(40)),
        }
    };
    let ff_msg = reader.join().unwrap_or_default();
    if let Some(us) = rx.try_iter().last() {
        heard.set(us / 1e6);
    }
    let enc_msg = enc_err.and_then(|h| h.join().ok()).unwrap_or_default();
    let (a, b) = status;
    // ตัวแปลงล้มก่อน ffmpeg ล้มตามเพราะท่อขาด เหตุจริงอยู่ที่ตัวแปลง (BUGS ข้อ 1526)
    if let Some(b) = b.filter(|b| !b.success())
        && (killed || a.success() || lost_pipe(&ff_msg))
    {
        let tool = &plan.steps[1].tool;
        let why = explain_fail(tool, &tool_lines(&enc_msg), Some(&b)).line();
        return Ok(Done::Failed(format!("{tool} บีบเสียงไม่สำเร็จ {why}")));
    }
    if !a.success() {
        return Ok(Done::Failed(format!(
            "ffmpeg ถอดเสียงไม่สำเร็จ {}",
            ff_msg
                .lines()
                .find(|l| !l.trim().is_empty())
                .unwrap_or("")
                .chars()
                .take(160)
                .collect::<String>()
        )));
    }
    progress(100.0);
    Ok(finished(&ff_msg))
}

/// เก็บข้อความของเครื่องมือไว้ราวเท่านี้ ที่เกินทิ้งจากต้น
const SAID_MAX: usize = 64 << 10;

/// อ่านช่องข้อผิดพลาดของ ffmpeg ที่มีความคืบหน้าปนมา (-progress pipe:2) · ได้ข้อความท้าย ๆ กับไมโครวินาทีที่ทำถึง
/// ใช้ร่วมกับตัวเขียน .ape เดิมเขียนซ้ำสองที่และเก็บข้อความไม่จำกัด (BUGS ข้อ 1534)
pub(in crate::audio) fn hear(
    pipe: impl Read + Send + 'static,
) -> (std::thread::JoinHandle<String>, mpsc::Receiver<f64>) {
    let (tx, rx) = mpsc::channel::<f64>();
    let reader = std::thread::spawn(move || {
        let mut other = String::new();
        for line in BufReader::new(pipe).split(b'\n').map_while(Result::ok) {
            let line = String::from_utf8_lossy(&line);
            let line = line.trim_end_matches('\r');
            if let Some(us) = line.strip_prefix("out_time_us=") {
                let _ = us.parse().map(|us: f64| tx.send(us));
            } else if !line.contains('=') || line.starts_with('[') {
                other.push_str(line);
                other.push('\n');
                if other.len() > SAID_MAX {
                    other.drain(..other.ceil_char_boundary(SAID_MAX / 2));
                }
            }
        }
        other
    });
    (reader, rx)
}

#[cfg(test)]
#[path = "runner_tests.rs"]
mod tests;
