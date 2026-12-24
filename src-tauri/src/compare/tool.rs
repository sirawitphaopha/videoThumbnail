//! เรียก ffmpeg แล้วรับผลเป็นก้อนเดียว หยุดกลางทางได้ (แผน encode ชั้น 4.1)
//! ไม่ใช้ run_tool_timeout เพราะตัวนั้นหยุดเองไม่ได้ กดเปลี่ยนเฟรมเร็ว ๆ แล้วตัวเก่าต้องเลิกทันที ไม่งั้นค้างแย่งเครื่องกัน
use std::ffi::OsString;
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::Stdio;
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use crate::app::lock::LockExt;
use crate::app::tools::{CREATE_NO_WINDOW, explain_fail, tool_command, tool_lines, tool_succeeded};
use crate::video::seek::open_at;

/// ถอดภาพรอบเดียวไม่มีทางนานกว่านี้ เผื่อเครื่องที่ encode เต็มทุกคอร์กับไดรฟ์ที่เพิ่งตื่น
const PATIENCE: Duration = Duration::from_secs(180);

/// ภาพใหญ่สุดคือ PNG ของหนัง 8K หนึ่งภาพ
const DATA_ROOM: u64 = 512 << 20;
/// ไฟล์เสียทั้งเรื่องทำให้ ffmpeg พิมพ์ข้อผิดพลาดเป็นล้านบรรทัด
const LOG_ROOM: u64 = 64 << 20;

/// ไม่ได้ผลเพราะอะไร
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Miss {
    Stopped,
    Broken(String),
}

impl From<String> for Miss {
    fn from(why: String) -> Self {
        Self::Broken(why)
    }
}

impl From<&str> for Miss {
    fn from(why: &str) -> Self {
        Self::Broken(why.into())
    }
}

pub type Stop<'a> = &'a (dyn Fn() -> bool + Sync);

#[derive(Clone, Copy)]
pub struct Tool<'a> {
    pub dir: &'a Path,
    pub stop: Stop<'a>,
    /// มีคนรอดูอยู่ ได้ซีพียูเท่าโปรแกรมอื่น · งานทำรอไว้ต่ำกว่าปกติ
    pub hurry: bool,
}

/// ที่ ffmpeg เขียนออกมา
pub struct Output {
    pub data: Vec<u8>,
    pub log: String,
}

impl Tool<'_> {
    /// ล้มทั้งที่ได้ภาพมาแล้วบางส่วนไม่นับว่าล้ม ไฟล์เสียท้ายช่วงยังใช้ช่วงต้นได้
    pub fn ffmpeg(&self, args: &[OsString]) -> Result<Output, Miss> {
        let mut command = tool_command(self.dir, "ffmpeg", args);
        if self.hurry {
            command.creation_flags(CREATE_NO_WINDOW);
        }
        let mut child = command
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("เรียก ffmpeg ไม่ได้ {e}"))?;
        crate::app::winutil::kill_with_app(&child);
        let (Some(data), Some(log)) = (child.stdout.take(), child.stderr.take()) else {
            let _ = child.kill();
            return Err("อ่านผลของ ffmpeg ไม่ได้".into());
        };
        let (data, log) = (drain(data, DATA_ROOM), drain(log, LOG_ROOM));
        let started = Instant::now();
        let ended = loop {
            match child.try_wait() {
                Ok(Some(status)) => break Ok(status),
                Err(e) => break Err(Miss::Broken(e.to_string())),
                Ok(None) if (self.stop)() => break Err(Miss::Stopped),
                Ok(None) if started.elapsed() > PATIENCE => {
                    break Err("ถอดภาพไม่ทัน เครื่องทำงานหนักหรือไดรฟ์ไม่ตอบ ลองใหม่อีกครั้ง".into());
                }
                Ok(None) => std::thread::sleep(Duration::from_millis(5)),
            }
        };
        if ended.is_err() {
            let _ = child.kill();
            let _ = child.wait();
        }
        let data = data.join().unwrap_or_default();
        let log = String::from_utf8_lossy(&log.join().unwrap_or_default()).to_string();
        let status = ended?;
        if data.is_empty() && !tool_succeeded("ffmpeg", &status) {
            let why = explain_fail("ffmpeg", &tool_lines(&log), Some(&status));
            return Err(Miss::Broken(format!("ถอดภาพไม่ได้ {}", why.line())));
        }
        Ok(Output { data, log })
    }
}

/// อ่านท่อในเธรดของตัวเอง ท่อเต็มแล้วเครื่องมือค้าง · เกิน room อ่านทิ้งไม่เก็บ
fn drain(mut pipe: impl Read + Send + 'static, room: u64) -> JoinHandle<Vec<u8>> {
    std::thread::spawn(move || {
        let mut all = vec![];
        let _ = pipe.by_ref().take(room).read_to_end(&mut all);
        let _ = std::io::copy(&mut pipe, &mut std::io::sink());
        all
    })
}

/// ทำงานย่อย count ชิ้นพร้อมกันหลายมือ ผลเรียงตามลำดับ · ชิ้นที่ล้มข้ามไป ล้มทุกชิ้นจึงล้มทั้งงาน
pub fn many<T: Send>(
    count: usize,
    one: impl Fn(usize) -> Result<T, Miss> + Sync,
) -> Result<Vec<T>, Miss> {
    let next = AtomicUsize::new(0);
    let made: Mutex<Vec<(usize, T)>> = Mutex::default();
    let failed: Mutex<Option<Miss>> = Mutex::default();
    let work = || {
        loop {
            let n = next.fetch_add(1, Ordering::SeqCst);
            if n >= count || *failed.lock_or_recover() == Some(Miss::Stopped) {
                return;
            }
            match one(n) {
                Ok(done) => made.lock_or_recover().push((n, done)),
                Err(miss) => {
                    // ชิ้นอื่นที่ล้มทีหลังต้องไม่กลบว่าถูกสั่งหยุดแล้ว
                    let mut failed = failed.lock_or_recover();
                    if *failed != Some(Miss::Stopped) {
                        *failed = Some(miss);
                    }
                }
            }
        }
    };
    std::thread::scope(|s| {
        for _ in 0..hands().min(count) {
            s.spawn(work);
        }
    });
    let mut made = std::mem::take(&mut *made.lock_or_recover());
    match failed.lock_or_recover().take() {
        Some(miss) if made.is_empty() || miss == Miss::Stopped => return Err(miss),
        _ => {}
    }
    made.sort_by_key(|(n, _)| *n);
    Ok(made.into_iter().map(|(_, done)| done).collect())
}

/// เครื่องเล็กทำพร้อมกันน้อยลง ฮาร์ดดิสก์กระโดดไปมาหลายที่พร้อมกันแล้วช้า
fn hands() -> usize {
    let cores = std::thread::available_parallelism().map_or(4, usize::from);
    (cores / 2).clamp(2, 6)
}

/// ตัวเลือกของ ffmpeg ตั้งแต่เปิดหนังตรงเวลาจนเลือกแทร็กภาพ เฟรมแรกที่ได้คือเฟรมแรกตั้งแต่เวลานั้น
pub fn from(dir: &Path, film: &Path, at: f64) -> Vec<OsString> {
    let mut args: Vec<OsString> = open_at(dir, film, at).into_iter().map(Into::into).collect();
    args.extend(["-i".into(), film.into()]);
    args.extend(words("-map 0:V:0"));
    args
}

pub fn words(text: &str) -> impl Iterator<Item = OsString> + '_ {
    text.split_whitespace().map(OsString::from)
}

#[cfg(test)]
#[path = "tool_tests.rs"]
mod tests;
