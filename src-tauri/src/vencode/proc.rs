//! เรียกเครื่องมือของงาน encode ในโฟลเดอร์ชั่วคราวของงาน ด้วยความสำคัญที่ผู้ใช้ตั้ง (BUGS ข้อ 1068 · รายงานข้อ 18.2.7)
//! ต่างจาก run_live ของ app/outfile.rs สามเรื่อง ตั้งโฟลเดอร์ทำงานได้ ตั้งความสำคัญได้ และจำข้อความไว้จำกัด
//! ไฟล์เสียทั้งเรื่องทำให้ ffmpeg พิมพ์ข้อผิดพลาดเป็นล้านบรรทัด เก็บทั้งหมดแล้วแรมหมด
use std::collections::VecDeque;
use std::ffi::OsStr;
use std::io::{BufRead, BufReader, Read};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{ExitStatus, Stdio};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::time::Duration;

use super::{Ctx, why};
use crate::app::tools::{
    BELOW_NORMAL_PRIORITY_CLASS, CREATE_NO_WINDOW, ToolFail, explain_fail, is_time_note,
    tool_command, tool_lines, tool_succeeded,
};

const IDLE_PRIORITY_CLASS: u32 = 0x0000_0040;
const HEAD_LINES: usize = 300;
const TAIL_LINES: usize = 60;
/// ไบต์ที่ยาวสุดของหนึ่งบรรทัด ยาวกว่านี้ตัดเป็นหลายบรรทัด โปรแกรมที่พิมพ์ไม่ขึ้นบรรทัดเลยต้องไม่กินแรมไปเรื่อย ๆ
const LONGEST: u64 = 1 << 20;

/// ข้อความที่เครื่องมือพิมพ์ เก็บช่วงต้น ช่วงท้าย และข้อผิดพลาด
#[derive(Default, Debug)]
pub struct Log {
    pub head: Vec<String>,
    pub tail: VecDeque<String>,
    /// ข้อผิดพลาดชุดแรก ๆ
    pub errors: Vec<String>,
    pub error_count: u64,
    /// ข้อผิดพลาดที่บ่นว่าหาภาพอ้างอิงไม่เจอ นับอยู่ใน error_count ด้วย
    pub lost_refs: u64,
    /// ข้อผิดพลาดของตัวถอดเสียง นับอยู่ใน error_count ด้วย
    pub of_sound: u64,
    /// แรมสูงสุดที่ ffmpeg จองไว้ตลอดงาน ไบต์ · ศูนย์คือไม่ได้บอก
    pub ram: u64,
}

/// ให้ ffmpeg บอกแรมสูงสุดของตัวเองตอนจบ ถาม Windows เองต้องใช้โค้ด unsafe (AUDIT encode ข้อ 107)
/// ไม่มีผลกับไฟล์ จึงไม่อยู่ในคำสั่งที่บอกผู้ใช้
const TELL_RAM: &str = "-benchmark";

/// บรรทัดที่ได้จาก TELL_RAM · ไม่ใช่เรื่องของงาน ไม่เก็บในบันทึก
fn bench(line: &str) -> Option<&str> {
    line.strip_prefix("[info] ")
        .unwrap_or(line)
        .strip_prefix("bench: ")
}

/// ไบต์จาก maxrss=311364KiB
fn most_ram(said: &str) -> Option<u64> {
    let kib = said.trim().strip_prefix("maxrss=")?.strip_suffix("KiB")?;
    kib.parse::<u64>().ok()?.checked_mul(1024)
}

/// หนังจากแผ่นเข้ารหัสแบบ open GOP เริ่มถอดกลางเรื่องแล้วภาพก่อนจุดเริ่มอ้างถึงภาพที่ไม่ได้อ่าน ภาพพวกนั้นถูกทิ้งอยู่แล้ว
/// ลองกับ H.264 และ HEVC ทั้ง MKV กับ TS ภาพที่ได้ตรงกับถอดจากต้นเรื่องทุกจุด (BUGS ข้อ 1217 · 26 ธ.ค. 2569)
fn lost_ref(line: &str) -> bool {
    [
        "mmco: unref short failure",
        "Missing reference picture",
        "reference picture missing during reorder",
        "number of reference frames",
        "Could not find ref with POC",
        "Error constructing the frame RPS",
    ]
    .iter()
    .any(|said| line.contains(said))
}

/// ตัวถอดเสียงของ ffmpeg ชื่อขึ้นต้นด้วยคำพวกนี้
const SOUND_DECODERS: [&str; 15] = [
    "aac", "ac3", "eac3", "dca", "truehd", "mlp", "flac", "mp1", "mp2", "mp3", "opus", "vorbis",
    "pcm_", "wma", "alac",
];

/// บรรทัดนี้ตัวถอดเสียงเป็นคนพูด · ffmpeg ลองถอดเสียงตอนเปิดไฟล์แม้สั่งดูแค่ภาพ
/// เดิมนับเป็นภาพเสีย เสียงที่คัดลอกมาเสียต้นเรื่องแล้วไฟล์ใหม่ทั้งเรื่องถูกทิ้ง (BUGS ข้อ 1271.4)
pub(super) fn is_sound(line: &str) -> bool {
    let who = line.strip_prefix('[').and_then(|l| l.split_once(" @"));
    who.is_some_and(|(name, _)| SOUND_DECODERS.iter().any(|d| name.starts_with(d)))
}

impl Log {
    pub(super) fn add(&mut self, line: String) {
        if let Some(said) = bench(&line) {
            self.ram = self.ram.max(most_ram(said).unwrap_or(0));
            return;
        }
        let bad = line.contains("[error]") || line.contains("[fatal]");
        if bad && !is_time_note(&line) {
            self.error_count += 1;
            self.lost_refs += u64::from(lost_ref(&line));
            self.of_sound += u64::from(is_sound(&line));
            if self.errors.len() < TAIL_LINES {
                self.errors.push(line.clone());
            }
        }
        if self.head.len() < HEAD_LINES {
            self.head.push(line);
            return;
        }
        if self.tail.len() == TAIL_LINES {
            self.tail.pop_front();
        }
        self.tail.push_back(line);
    }

    /// จุดเสียของภาพ · jumped คือเริ่มถอดกลางเรื่อง
    pub fn flaws(&self, jumped: bool) -> u64 {
        let noise = if jumped { self.lost_refs } else { 0 };
        self.error_count - self.of_sound - noise
    }

    pub fn lines(&self) -> impl Iterator<Item = &String> {
        self.head.iter().chain(&self.tail)
    }

    /// ข้อผิดพลาดที่ตัดป้ายหน้าบรรทัดกับบรรทัดซ้ำความออก · ไม่มีเลยใช้ทุกบรรทัด
    pub(super) fn causes(&self) -> Vec<String> {
        let real: Vec<String> = self
            .errors
            .iter()
            .filter(|l| !why::is_echo(l))
            .map(|l| without_level(l))
            .collect();
        if real.is_empty() {
            self.lines().map(|l| without_level(l)).collect()
        } else {
            real
        }
    }
}

/// เครื่องมือที่ล้ม พร้อมเหตุผลและข้อผิดพลาดดิบ
pub struct Failure {
    pub why: ToolFail,
    pub lines: Vec<String>,
    /// คำเตือนช่วงต้น การ์ดจอบอกค่าที่ใช้ไม่ได้ไว้ตรงนี้ก่อนล้ม
    pub warned: Vec<String>,
    /// รหัสจบของเครื่องมือ
    pub code: Option<i32>,
}

impl Failure {
    pub(super) fn of(tool: &str, log: &Log, status: &ExitStatus) -> Self {
        let lines = log.causes();
        Self {
            why: explain_fail(tool, &tool_lines(&lines.join("\n")), Some(status)),
            lines,
            warned: log
                .head
                .iter()
                .filter(|l| l.contains("[warning]"))
                .map(|l| without_level(l))
                .collect(),
            code: status.code(),
        }
    }
    pub fn line(&self) -> String {
        self.why.line()
    }
}

/// ตัดป้ายที่ ffmpeg ใส่หน้าบรรทัด เหลือข้อความให้คนอ่าน
fn without_level(line: &str) -> String {
    ["[error] ", "[fatal] ", "[warning] ", "[info] "]
        .iter()
        .find_map(|tag| line.split_once(tag).map(|(_, rest)| rest))
        .unwrap_or(line)
        .to_string()
}

/// 🔴 สำเร็จแยกเป็นสองแบบ เครื่องมือจบรหัสสำเร็จทั้งที่บ่นไว้ได้ ลืมตัดสินแบบที่สองคอมไพเลอร์ไม่ให้ผ่าน (AUDIT encode ข้อ 109)
/// ข้ามได้ แต่ต้องเขียนให้เห็นว่าตั้งใจและเพราะอะไร
pub enum End {
    Clean(Log),
    /// จบสำเร็จแต่มีข้อผิดพลาดระหว่างทาง ดู error_count กับ errors
    Flawed(Log),
    Failed(Failure),
    Cancelled,
}

impl End {
    /// จบรหัสสำเร็จ
    pub(super) fn finished(log: Log) -> Self {
        if log.error_count == 0 {
            Self::Clean(log)
        } else {
            Self::Flawed(log)
        }
    }
}

/// สูงสุดเท่าเครื่องมืออื่นของโปรแกรม ห้ามสูงกว่า · ตัวเข้ารหัสกินทุกคอร์ ถ้าสูงกว่าแล้วตัวอื่นไม่ได้คิวซีพียูเลย
/// วัดตอนเข้ารหัสสี่เรื่อง ffprobe ที่ใช้ซีพียู 0.3 วินาทีรอ 58 วินาทีจนหมดเวลา งานล้มทั้งที่ภาพเข้ารหัสเสร็จแล้ว
pub(crate) fn priority_class(name: &str) -> u32 {
    match name {
        "normal" => BELOW_NORMAL_PRIORITY_CLASS,
        _ => IDLE_PRIORITY_CLASS,
    }
}

enum Line {
    Out(String),
    Err(String),
}

fn pump(
    pipe: impl Read + Send + 'static,
    tx: mpsc::Sender<Line>,
    wrap: fn(String) -> Line,
) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        let mut pipe = BufReader::new(pipe);
        let mut raw = vec![];
        while let Ok(1..) = pipe.by_ref().take(LONGEST).read_until(b'\n', &mut raw) {
            let text = String::from_utf8_lossy(&raw);
            let text = text.strip_suffix('\n').unwrap_or(&text);
            let text = text.trim_end_matches('\r').to_string();
            raw.clear();
            if tx.send(wrap(text)).is_err() {
                break;
            }
        }
    })
}

/// รันจนจบ on_line ได้ทุกบรรทัดของช่องผลปกติ · กดหยุดแล้วฆ่าเครื่องมือภายในหนึ่งในสิบวินาที
pub fn run(
    cx: &Ctx,
    cwd: &Path,
    tool: &str,
    args: &[impl AsRef<OsStr>],
    on_line: &mut dyn FnMut(&str),
) -> Result<End, String> {
    let args: Vec<&OsStr> = args.iter().map(AsRef::as_ref).collect();
    let end = once(cx, cwd, tool, &args, on_line)?;
    match &end {
        End::Clean(log) | End::Flawed(log) if came_out_empty(&args, log) => {
            clear_empty(cwd, &args);
            once(cx, cwd, tool, &one_thread(&args), on_line)
        }
        _ => Ok(end),
    }
}

/// vvenc ใน ffmpeg 9.1 เครื่องเต็มแล้วงานที่สั้นกว่าราว 80 เฟรมไม่คืนเฟรมออกมาเลย ทั้งที่รับไปครบและจบรหัสสำเร็จ (BUGS ข้อ 1164)
/// 48 เฟรม ทำพร้อมกันสามงาน ว่าง 7 ใน 9 ครั้ง ทำซ้ำแบบเดิมจึงว่างซ้ำได้ · เธรดเดียว ทำพร้อมกันหกงาน ว่าง 0 ใน 30 ครั้ง (BUGS ข้อ 1291 · 28 ธ.ค. 2569)
fn came_out_empty(args: &[impl AsRef<OsStr>], log: &Log) -> bool {
    args.iter().any(|a| a.as_ref() == "libvvenc")
        && log.lines().any(|l| l.contains("nothing was encoded"))
}

/// งานที่ว่างได้สั้นมาก เธรดเดียวจึงไม่ช้า · ไฟล์ปลายทางเป็นคำสุดท้ายเสมอ ตัวเลือกต้องอยู่ก่อน
fn one_thread<'a>(args: &[&'a OsStr]) -> Vec<&'a OsStr> {
    let (out, rest) = args
        .split_last()
        .map_or((None, args), |(o, r)| (Some(*o), r));
    let one = ["-threads", "1"].map(OsStr::new);
    rest.iter().copied().chain(one).chain(out).collect()
}

/// คำสั่งไม่เขียนทับไฟล์ใด ไฟล์ที่มีแต่หัวต้องเอาออกก่อนทำใหม่ · ffmpeg เพิ่งสร้างเองรอบนี้ ถ้ามีอยู่ก่อนมันไม่เริ่ม
fn clear_empty(cwd: &Path, args: &[impl AsRef<OsStr>]) {
    if args.iter().any(|a| a.as_ref() == "-n")
        && let Some(file) = args.last().map(|a| cwd.join(a.as_ref()))
        && std::fs::metadata(&file).is_ok_and(|m| m.is_file() && m.len() < 4096)
    {
        let _ = std::fs::remove_file(file);
    }
}

fn once(
    cx: &Ctx,
    cwd: &Path,
    tool: &str,
    args: &[impl AsRef<OsStr>],
    on_line: &mut dyn FnMut(&str),
) -> Result<End, String> {
    let own = (tool == "ffmpeg").then_some(OsStr::new(TELL_RAM));
    let args = own.into_iter().chain(args.iter().map(AsRef::as_ref));
    let mut child = tool_command(cx.tools, tool, args)
        .current_dir(cwd)
        .creation_flags(CREATE_NO_WINDOW | priority_class(cx.priority))
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เรียก {tool} ไม่ได้ {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let (Some(out), Some(err)) = (child.stdout.take(), child.stderr.take()) else {
        let _ = child.kill();
        let _ = child.wait();
        return Err(format!("อ่านผลของ {tool} ไม่ได้"));
    };
    let (tx, rx) = mpsc::channel();
    let readers = [pump(out, tx.clone(), Line::Out), pump(err, tx, Line::Err)];
    let mut log = Log::default();
    let mut take = |line: Line, log: &mut Log| match line {
        Line::Out(l) => {
            on_line(&l);
            // mkvmerge เขียนข้อผิดพลาดทางช่องผลปกติ
            if l.starts_with("#GUI#error") || l.starts_with("Error:") {
                log.errors.push(l);
                log.error_count += 1;
            }
        }
        Line::Err(l) => log.add(l),
    };
    // ท่อปิดทั้งสองช่องแปลว่าเครื่องมือจบแล้ว
    loop {
        if (cx.stop)() {
            let _ = child.kill();
            let _ = child.wait();
            for r in readers {
                let _ = r.join();
            }
            return Ok(End::Cancelled);
        }
        match rx.recv_timeout(Duration::from_millis(100)) {
            Ok(line) => {
                take(line, &mut log);
                // จำกัดจำนวนต่อรอบ เครื่องมือที่พิมพ์ไม่หยุดต้องยังกดหยุดได้
                for more in rx.try_iter().take(1000) {
                    take(more, &mut log);
                }
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => break,
        }
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    Ok(if tool_succeeded(tool, &status) {
        End::finished(log)
    } else {
        End::Failed(Failure::of(tool, &log, &status))
    })
}

/// ถอดทิ้งเพื่อนับเฟรม args ต้องจบที่ -f null - · ได้เลขของ ffmpeg เอง
pub fn decoded(cx: &Ctx, cwd: &Path, args: &[String]) -> Result<(u64, End), String> {
    let mut got = Progress::default();
    let end = run(cx, cwd, "ffmpeg", args, &mut |line| {
        got.read(line);
    })?;
    Ok((got.frame, end))
}

/// ความคืบหน้าจาก -progress ของ ffmpeg สะสมทีละบรรทัด
#[derive(Default, Clone, Debug, PartialEq)]
pub struct Progress {
    /// กำลังห่อภาพที่เข้ารหัสเสร็จแล้วเป็นกล่องไฟล์ เสร็จไปเท่าไหร่ 0 ถึง 1 (exe/stage.rs)
    pub boxing: Option<f64>,
    pub frame: u64,
    pub fps: f64,
    pub bytes: u64,
    pub secs: f64,
    pub dropped: u64,
    pub repeated: u64,
}

impl Progress {
    /// จริงเมื่อครบหนึ่งชุด
    pub fn read(&mut self, line: &str) -> bool {
        let Some((key, value)) = line.split_once('=') else {
            return false;
        };
        let value = value.trim();
        match key {
            "frame" => self.frame = value.parse().unwrap_or(self.frame),
            "fps" => self.fps = value.parse().unwrap_or(self.fps),
            "total_size" => self.bytes = value.parse().unwrap_or(self.bytes),
            "out_time_us" => {
                if let Ok(us) = value.parse::<f64>() {
                    self.secs = us / 1e6;
                }
            }
            "drop_frames" => self.dropped = value.parse().unwrap_or(self.dropped),
            "dup_frames" => self.repeated = value.parse().unwrap_or(self.repeated),
            "progress" => return true,
            _ => {}
        }
        false
    }
}

#[cfg(test)]
#[path = "proc_tests.rs"]
mod tests;
