//! ถอดภาพทีละเฟรมจากท่อของ ffmpeg พร้อมเวลาของแต่ละเฟรม (แผน encode ชั้น 4.2)
//! 🔴 ในแรมมีไม่กี่เฟรมเสมอ ท่อเต็มแล้ว ffmpeg หยุดรอเอง หนังสองชั่วโมงกินแรมเท่าคลิปสี่วินาที · ทิ้งก้อนนี้เมื่อไหร่ ffmpeg ถูกปิดด้วย
use std::collections::VecDeque;
use std::ffi::OsString;
use std::io::{BufRead, BufReader, Read};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Child, Stdio};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use super::super::small::field;
use super::super::tool::Stop;
use super::Miss;
use super::side::time_of;
use crate::app::lock::LockExt;
use crate::app::tools::{CREATE_NO_WINDOW, explain_fail, tool_command, tool_lines, tool_succeeded};
use crate::vencode::proc::priority_class;

/// เฟรมที่ถอดรอไว้ล่วงหน้า
const AHEAD: usize = 2;
/// ข้อความท้ายสุดที่เก็บไว้บอกเหตุที่ล้ม ไฟล์เสียทั้งเรื่องพิมพ์เป็นล้านบรรทัด
const LAST_WORDS: usize = 60;

pub struct Frame {
    /// เวลานับจากเฟรมแรกที่เทียบ
    pub at: f64,
    pub dots: Vec<u8>,
}

pub struct Feed {
    child: Child,
    frames: Option<Receiver<Frame>>,
    said: Arc<Mutex<VecDeque<String>>>,
    /// เคยได้เฟรมแล้ว ล้มหลังจากนั้นคือไฟล์เสียท้ายเรื่อง ส่วนที่ได้แล้วยังใช้ได้
    fed: bool,
}

impl Feed {
    /// args ต้องจบที่ภาพดิบทางช่องผลปกติ และมี showinfo เป็นตัวกรองท้ายสุด · bytes ขนาดของหนึ่งเฟรม
    /// priority ความสำคัญที่ผู้ใช้ตั้งไว้กับงานแปลง
    pub fn open(
        (tools, priority): (&Path, &str),
        cwd: &Path,
        args: &[OsString],
        bytes: usize,
    ) -> Result<Self, String> {
        let mut child = tool_command(tools, "ffmpeg", args)
            .current_dir(cwd)
            .creation_flags(CREATE_NO_WINDOW | priority_class(priority))
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("เรียก ffmpeg ไม่ได้ {e}"))?;
        crate::app::winutil::kill_with_app(&child);
        let (Some(dots), Some(log)) = (child.stdout.take(), child.stderr.take()) else {
            let _ = child.kill();
            let _ = child.wait();
            return Err("อ่านผลของ ffmpeg ไม่ได้".into());
        };
        let said = Arc::<Mutex<VecDeque<String>>>::default();
        let (tell, times) = mpsc::channel();
        let (send, frames) = mpsc::sync_channel(AHEAD);
        let kept = said.clone();
        std::thread::spawn(move || listen(log, &tell, &kept));
        std::thread::spawn(move || pour(dots, bytes, &times, &send));
        Ok(Self {
            child,
            frames: Some(frames),
            said,
            fed: false,
        })
    }

    /// เฟรมถัดไป · None คือหมดแล้ว
    pub fn next(&mut self, stop: Stop) -> Result<Option<Frame>, Miss> {
        let Some(frames) = &self.frames else {
            return Ok(None);
        };
        loop {
            if stop() {
                return Err(Miss::Stopped);
            }
            match frames.recv_timeout(Duration::from_millis(50)) {
                Ok(frame) => {
                    self.fed = true;
                    return Ok(Some(frame));
                }
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => break,
            }
        }
        self.frames = None;
        let status = self.child.wait().map_err(|e| e.to_string())?;
        if self.fed || tool_succeeded("ffmpeg", &status) {
            return Ok(None);
        }
        let said: Vec<String> = self.said.lock_or_recover().iter().cloned().collect();
        let why = explain_fail("ffmpeg", &tool_lines(&said.join("\n")), Some(&status));
        Err(Miss::Broken(format!("ถอดภาพไม่ได้ {}", why.line())))
    }
}

impl Drop for Feed {
    fn drop(&mut self) {
        // ปิดปลายท่อก่อน เธรดที่รอส่งเฟรมอยู่จะเลิกเอง
        self.frames = None;
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// showinfo พิมพ์เวลาก่อนเฟรมนั้นออกจากท่อเสมอ เฟรมที่ n จึงเป็นของเวลาที่ n · ข้อความอื่นเก็บไว้ไม่กี่บรรทัด
fn listen(log: impl Read, tell: &Sender<f64>, kept: &Mutex<VecDeque<String>>) {
    for raw in BufReader::new(log).split(b'\n').map_while(Result::ok) {
        let line = String::from_utf8_lossy(&raw);
        if line.contains("showinfo") {
            if let Some(pts) = field(&line, "pts:") {
                // เวลาที่อ่านไม่ออกต้องยังกินที่ของเฟรมนั้น ไม่งั้นเฟรมหลังจากนั้นเลื่อนหมด
                let _ = tell.send(time_of(pts).unwrap_or(f64::NAN));
            }
            continue;
        }
        let mut kept = kept.lock_or_recover();
        if kept.len() == LAST_WORDS {
            kept.pop_front();
        }
        kept.push_back(line.trim_end().to_string());
    }
}

fn pour(mut dots: impl Read, bytes: usize, times: &Receiver<f64>, send: &SyncSender<Frame>) {
    loop {
        let mut frame = vec![0; bytes];
        if dots.read_exact(&mut frame).is_err() {
            return;
        }
        let Ok(at) = times.recv() else {
            return;
        };
        if send.send(Frame { at, dots: frame }).is_err() {
            return;
        }
    }
}

#[cfg(test)]
#[path = "feed_tests.rs"]
mod tests;
