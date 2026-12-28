//! ffmpeg กับ exe ต่อท่อกัน เดินพร้อมกันจนจบทั้งคู่ (BUGS ข้อ 1154) · ใช้บันทึกข้อความ ความสำคัญ และผลของ proc.rs ชุดเดียวกับที่รัน ffmpeg ตัวเดียว
//! 🔴 ออกจากไฟล์นี้ทางไหนก็ไม่เหลือโปรเซส หยุด ล้ม หรือเปิดตัวที่สองไม่ได้ ฆ่าทั้งคู่แล้วรอจนตาย (Child ใน Running) · โปรแกรมพังหรือถูกปิด Windows ฆ่าให้ (kill_with_app)
//! 🔴 ตัวใดตัวหนึ่งล้ม อีกตัวล้มตามเสมอ ffmpeg บ่นว่าเขียนท่อไม่ได้ ตัวเข้ารหัสบ่นว่าไม่มีภาพ ที่บอกคนต้องเป็นของตัวที่ล้มก่อนจริง
use std::ffi::OsString;
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use super::super::Ctx;
use super::super::proc::{End, Failure, Log, Progress, priority_class};
use super::{EncoderExe, said};
use crate::app::tools::{CREATE_NO_WINDOW, ToolFail, exit_text, tool_command};
use crate::app::winutil::no_error_boxes;

/// คำสั่งสองฝั่ง
pub struct Pipe<'a> {
    pub exe: &'a EncoderExe,
    pub feed: &'a [String],
    pub encode: &'a [String],
}

/// โปรเซสที่กำลังเดิน หลุดจากขอบเขตเมื่อไหร่ถูกฆ่าเมื่อนั้น
struct Running(Child);

impl Running {
    fn start(command: &mut Command, name: &str) -> Result<Self, String> {
        let child = command.spawn().map_err(|e| cannot_open(name, &e))?;
        crate::app::winutil::kill_with_app(&child);
        Ok(Self(child))
    }

    fn wait(&mut self) -> Result<ExitStatus, String> {
        self.0.wait().map_err(|e| e.to_string())
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        // จบไปแล้วสองคำสั่งนี้ไม่ทำอะไร
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

/// เปิดโปรแกรมไม่ได้เพราะอะไร
pub(super) fn cannot_open(name: &str, e: &std::io::Error) -> String {
    match e.raw_os_error() {
        Some(193 | 216) => format!("{name} ทำมาสำหรับเครื่องอีกแบบ เปิดบน Windows เครื่องนี้ไม่ได้"),
        Some(n) => format!("เปิด {name} ไม่ได้ {}", crate::app::tools::win_reason(n)),
        None => format!("เปิด {name} ไม่ได้ {e}"),
    }
}

enum Heard {
    Feed(String),
    Encoder(String),
}

/// ไบต์ที่ยาวสุดของหนึ่งบรรทัด
const LONGEST: usize = 8192;

/// อ่านทีละบรรทัด · ตัวเข้ารหัสเขียนความคืบหน้าทับบรรทัดเดิมด้วย \r หรือถอยหลังด้วย \u{8} แยกตรงนั้นด้วย ไม่งั้นทั้งเรื่องเป็นบรรทัดเดียว
fn listen(
    mut from: impl Read + Send + 'static,
    to: Sender<Heard>,
    wrap: fn(String) -> Heard,
) -> JoinHandle<()> {
    std::thread::spawn(move || {
        let mut block = [0u8; 4096];
        let mut line: Vec<u8> = vec![];
        let send = |line: &mut Vec<u8>| {
            let text = String::from_utf8_lossy(line).trim_end().to_string();
            line.clear();
            text.is_empty() || to.send(wrap(text)).is_ok()
        };
        while let Ok(n @ 1..) = from.read(&mut block) {
            for byte in block.iter().take(n) {
                let ends = matches!(byte, b'\n' | b'\r' | 8);
                if !ends {
                    line.push(*byte);
                }
                // โปรแกรมที่พิมพ์ไม่ขึ้นบรรทัดเลย ต้องไม่กินแรมไปเรื่อย ๆ
                if (ends || line.len() >= LONGEST) && !send(&mut line) {
                    return;
                }
            }
        }
        send(&mut line);
    })
}

/// ที่ทำไปแล้ว รวมจากสองฝั่ง
#[derive(Default)]
struct Reached {
    fed: Progress,
    encoded: Option<u64>,
    /// เวลาที่บอกไปแล้ว ก่อนตัวเข้ารหัสพูดคำแรกใช้ของ ffmpeg ซึ่งนำหน้าอยู่ แถบต้องไม่ถอยหลัง
    told: f64,
}

impl Reached {
    /// เฟรมกับเวลาที่ตัวเข้ารหัสทำเสร็จจริง · ffmpeg ส่งล่วงหน้าไปเป็นร้อยเฟรม ท้ายเรื่องแถบจะค้างที่เต็มทั้งที่ยังทำอยู่
    fn shown(&mut self) -> Progress {
        let mut p = self.fed.clone();
        if let Some(done) = self.encoded.filter(|n| *n < p.frame) {
            p.secs *= done as f64 / p.frame as f64;
        }
        self.told = self.told.max(p.secs);
        p.secs = self.told;
        p
    }
}

/// บอกความคืบหน้าถี่สุดเท่านี้ บางตัวพิมพ์ทุกเฟรม
const EVERY: Duration = Duration::from_millis(200);

/// รันจนจบทั้งคู่ · จบสำเร็จคืนบันทึกของ ffmpeg ซึ่งมีจุดเสียของต้นฉบับ
pub fn run(
    cx: &Ctx,
    cwd: &Path,
    pipe: &Pipe,
    on_progress: &mut dyn FnMut(&Progress),
) -> Result<(End, Progress), String> {
    let name = &pipe.exe.name;
    let flags = CREATE_NO_WINDOW | priority_class(cx.priority);
    no_error_boxes();
    let (picture, into) = std::io::pipe().map_err(|e| format!("เปิดท่อส่งภาพไม่ได้ {e}"))?;
    // Command ถือปลายท่อไว้ ต้องทิ้งทันทีหลังเปิด ไม่งั้นตัวเข้ารหัสไม่รู้ว่าภาพหมดแล้ว
    let mut encoder = Running::start(
        Command::new(&pipe.exe.path)
            .args(pipe.encode)
            .current_dir(cwd)
            .creation_flags(flags)
            .stdin(picture)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped()),
        name,
    )?;
    let feed: Vec<OsString> = pipe.feed.iter().map(OsString::from).collect();
    let mut ffmpeg = Running::start(
        tool_command(cx.tools, "ffmpeg", feed)
            .current_dir(cwd)
            .creation_flags(flags)
            .stdout(into)
            .stderr(Stdio::piped()),
        "ffmpeg",
    )?;
    let (Some(out), Some(err), Some(log)) = (
        encoder.0.stdout.take(),
        encoder.0.stderr.take(),
        ffmpeg.0.stderr.take(),
    ) else {
        return Err(format!("อ่านผลของ {name} ไม่ได้"));
    };
    let (tx, rx) = mpsc::channel();
    let readers = [
        listen(out, tx.clone(), Heard::Encoder),
        listen(err, tx.clone(), Heard::Encoder),
        listen(log, tx, Heard::Feed),
    ];
    let mut both = Both::default();
    let finished = both.hear(cx, &rx, on_progress);
    if !finished {
        drop((encoder, ffmpeg));
    } else {
        both.ends = Some([ffmpeg.wait()?, encoder.wait()?]);
    }
    for r in readers {
        let _ = r.join();
    }
    let reached = both.reached.fed.clone();
    Ok((both.end(pipe.exe), reached))
}

/// ที่สองฝั่งพูดกับผลตอนจบ
#[derive(Default)]
struct Both {
    reached: Reached,
    feed: Log,
    encoder: Log,
    /// ffmpeg กับตัวเข้ารหัส ไม่มีคือถูกหยุด
    ends: Option<[ExitStatus; 2]>,
}

impl Both {
    /// ฟังจนทั้งคู่ปิดช่องของตัวเอง ซึ่งแปลว่าจบแล้ว · ถูกสั่งหยุดได้ false
    fn hear(
        &mut self,
        cx: &Ctx,
        rx: &Receiver<Heard>,
        on_progress: &mut dyn FnMut(&Progress),
    ) -> bool {
        let mut told = Instant::now();
        loop {
            if (cx.stop)() {
                return false;
            }
            let first = match rx.recv_timeout(Duration::from_millis(100)) {
                Ok(first) => first,
                Err(RecvTimeoutError::Timeout) => continue,
                Err(RecvTimeoutError::Disconnected) => return true,
            };
            // จำกัดจำนวนต่อรอบ ตัวที่พิมพ์ไม่หยุดต้องยังกดหยุดได้
            for heard in std::iter::once(first).chain(rx.try_iter().take(1000)) {
                self.note(heard);
            }
            if told.elapsed() >= EVERY {
                told = Instant::now();
                on_progress(&self.reached.shown());
            }
        }
    }

    fn note(&mut self, heard: Heard) {
        match heard {
            Heard::Feed(line) => {
                // บันทึกของ ffmpeg มีป้ายระดับทุกบรรทัด ที่ไม่มีคือความคืบหน้า
                if line.contains('[') {
                    self.feed.add(line);
                } else {
                    self.reached.fed.read(&line);
                }
            }
            Heard::Encoder(line) => match said::frames(&line).filter(|_| !said::blames(&line)) {
                Some(n) => self.reached.encoded = Some(n),
                None => self.encoder.add(line),
            },
        }
    }

    fn end(self, exe: &EncoderExe) -> End {
        let Some([ffmpeg, encoder]) = self.ends else {
            return End::Cancelled;
        };
        if ffmpeg.success() && encoder.success() {
            return End::finished(self.feed);
        }
        // ffmpeg ล้มเองไม่เกี่ยวกับท่อ เช่น ตัวกรองไม่รับค่า ตัวเข้ารหัสแค่ไม่ได้ภาพ
        let cut_off = self.feed.errors.iter().any(|l| l.contains("yuv4mpegpipe"));
        if !ffmpeg.success() && !cut_off {
            return End::Failed(Failure::of("ffmpeg", &self.feed, &ffmpeg));
        }
        End::Failed(fell(exe, &self.encoder, encoder))
    }
}

/// ตัวเข้ารหัสล้ม บอกด้วยคำของมันเอง
fn fell(exe: &EncoderExe, log: &Log, status: ExitStatus) -> Failure {
    let name = &exe.name;
    let why = if let Some(line) = said::complaint(log.lines()) {
        format!("{name} บอกว่า {line}")
    } else if status.success() {
        format!("{name} หยุดรับภาพกลางทางโดยไม่บอกเหตุผล")
    } else {
        format!("{name} ล้มโดยไม่บอกเหตุผล ตอบรหัส {}", exit_text(&status))
    };
    Failure {
        why: ToolFail {
            why,
            detail: None,
            known: true,
        },
        lines: log.lines().cloned().collect(),
        warned: vec![],
        code: status.code(),
    }
}

#[cfg(test)]
#[path = "pipe_tests.rs"]
mod tests;
