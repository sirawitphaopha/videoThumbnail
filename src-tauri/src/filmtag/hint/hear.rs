//! ถอดคำพูดของทั้งเรื่องด้วย whisper.cpp ทีละท่อน 15 วินาที (แผนใหญ่ข้อ 1.48 · รายงานลองโมเดลหาฉาก ข้อ 7.3)
//! ท่อนยาวกว่านี้โมเดลเขียนเสียงเดิมซ้ำไม่หยุด · ส่งหลายท่อนต่อการเปิดโปรแกรมหนึ่งครั้ง ไม่ต้องโหลดโมเดลใหม่ทุกท่อน ผลเท่าเดิม
//! เสียงแต่ละท่อนเป็นไฟล์ชั่วคราวในโฟลเดอร์งาน ฟังเสร็จท่อนไหนลบท่อนนั้น
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;

use super::Miss;
use super::pipe::Tied;
use super::sound::{For, RATE, listen};
use super::words::CHUNK;
use super::work::Pieces;
use crate::app::tools::{BELOW_NORMAL_PRIORITY_CLASS, CREATE_NO_WINDOW};
use crate::app::winutil::no_error_boxes;
use crate::scene::shots::drain;

/// ตัดท่อนที่ขอบของก้อนละเท่านี้ตัวอย่าง คลาดจากสิบห้าวินาทีไม่ถึงหนึ่งในสิบวินาที · ตอนลองโมเดล ffmpeg ตัดแบบนี้ ผลจึงเท่าที่วัดไว้
const GRAIN: usize = 1024;
/// เปิดโปรแกรมหนึ่งครั้งฟังกี่ท่อน ราวสิบห้านาทีของหนัง โหลดโมเดลหนึ่งรอบคิดเป็นราวหนึ่งในร้อยของเวลาฟัง
const BATCH: usize = 60;
/// ท่อนท้ายที่สั้นกว่าหนึ่งวินาทีไม่ฟัง ตัวถอดคำไม่รับ
const SHORTEST: usize = RATE * 2;
const LOOK: Duration = Duration::from_millis(200);
/// การ์ดจอไม่ขยับนานเท่านี้ถือว่าค้าง เครื่องที่ใช้ซีพียูฟังหนึ่งท่อนได้เป็นนาที
const STUCK: Duration = Duration::from_secs(900);

/// หัวไฟล์ wav ช่องเดียว 16 บิต ของข้อมูล len ไบต์
fn wav_head(len: usize) -> Vec<u8> {
    let len = u32::try_from(len).unwrap_or(u32::MAX - 36);
    let rate = RATE as u32;
    let mut head = b"RIFF".to_vec();
    head.extend((len + 36).to_le_bytes());
    head.extend(b"WAVEfmt ");
    head.extend(16u32.to_le_bytes());
    // PCM หนึ่งช่อง
    head.extend(1u16.to_le_bytes());
    head.extend(1u16.to_le_bytes());
    head.extend(rate.to_le_bytes());
    head.extend((rate * 2).to_le_bytes());
    head.extend(2u16.to_le_bytes());
    head.extend(16u16.to_le_bytes());
    head.extend(b"data");
    head.extend(len.to_le_bytes());
    head
}

/// ท่อนที่ n เริ่มที่ตัวอย่างที่เท่าไหร่
fn start_of(n: usize) -> usize {
    (n * RATE * CHUNK as usize).div_ceil(GRAIN) * GRAIN
}

/// ท่อนที่ n ยาวกี่ไบต์ ตัวอย่างละสองไบต์
fn bytes_of(n: usize) -> usize {
    (start_of(n + 1) - start_of(n)) * 2
}

fn wav_name(n: usize) -> String {
    format!("s{n:05}.wav")
}

pub struct Ears<'a> {
    pub tools: &'a Path,
    pub film: &'a Path,
    /// ที่อยู่ของ whisper-cli.exe
    pub engine: &'a Path,
    pub model: &'a Path,
    /// โฟลเดอร์ชั่วคราวของตัวเองเท่านั้น ลบทั้งโฟลเดอร์เมื่อจบ
    pub scratch: &'a Path,
    pub over: &'a dyn Fn() -> bool,
}

/// ลบโฟลเดอร์ชั่วคราวเองทุกทางออก
struct Scratch<'a>(&'a Path);

impl Drop for Scratch<'_> {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(self.0);
    }
}

impl Ears<'_> {
    /// มีกี่ท่อนทั้งเรื่อง
    pub fn total(duration: f64) -> usize {
        (duration / CHUNK).ceil().max(1.0) as usize
    }

    /// ฟังต่อจากท่อนที่ค้างไว้จนจบเรื่อง · heard บอกว่าฟังแล้วกี่ท่อน
    pub fn run(&self, work: &mut Pieces<String>, heard: &dyn Fn(usize)) -> Result<(), Miss> {
        let _ = std::fs::remove_dir_all(self.scratch);
        std::fs::create_dir_all(self.scratch)
            .map_err(|e| Miss::Broken(format!("สร้างโฟลเดอร์ชั่วคราวไม่ได้ {e}")))?;
        let _clean = Scratch(self.scratch);
        let begin = work.done.len();
        let from = start_of(begin) as f64 / RATE as f64;
        let mut sound = listen(self.tools, self.film, from, For::Words, move |n| {
            bytes_of(begin + n)
        })?;
        loop {
            let first = work.done.len();
            let mut count = 0;
            while count < BATCH
                && let Some(chunk) = sound.next(self.over)?
            {
                if chunk.len() < SHORTEST {
                    break;
                }
                let mut wav = wav_head(chunk.len());
                wav.extend(&chunk);
                std::fs::write(self.scratch.join(wav_name(first + count)), wav)
                    .map_err(|e| Miss::Broken(format!("เขียนเสียงชั่วคราวไม่ได้ {e}")))?;
                count += 1;
            }
            if count > 0 {
                self.batch(first, count, work, heard)?;
            }
            if count < BATCH {
                return Ok(());
            }
        }
    }

    fn command(&self, first: usize, count: usize) -> Command {
        no_error_boxes();
        let mut command = Command::new(self.engine);
        // ชื่อไฟล์แบบสั้นจากโฟลเดอร์งาน ตัวถอดคำอ่านที่อยู่ภาษาไทยไม่ได้ทุกเครื่อง
        command
            .current_dir(self.scratch)
            .arg("-m")
            .arg(beside(self.scratch, self.model))
            .args("-l ja -bs 1 -bo 1 -mc 0 -nf -nt -otxt".split(' '))
            .args((first..first + count).map(wav_name))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS);
        command
    }

    fn text_of(&self, n: usize) -> PathBuf {
        self.scratch.join(format!("{}.txt", wav_name(n)))
    }

    fn batch(
        &self,
        first: usize,
        count: usize,
        work: &mut Pieces<String>,
        heard: &dyn Fn(usize),
    ) -> Result<(), Miss> {
        let mut child = Tied::start(&mut self.command(first, count)).map_err(Miss::Broken)?;
        let log = child.0.stderr.take().map(drain);
        let end = first + count;
        let mut moved = std::time::Instant::now();
        loop {
            let status = child
                .0
                .try_wait()
                .map_err(|e| Miss::Broken(e.to_string()))?;
            if (self.over)() {
                return Err(Miss::Stopped);
            }
            // ท่อนถัดไปมีผลแล้ว แปลว่าท่อนนี้เขียนจบแล้ว
            while work.done.len() < end
                && (status.is_some_and(|s| s.success())
                    || self.text_of(work.done.len() + 1).is_file())
            {
                self.keep(work)?;
                heard(work.done.len());
                moved = std::time::Instant::now();
            }
            if let Some(status) = status {
                if status.success() {
                    return Ok(());
                }
                let log = log.and_then(|log| log.join().ok()).unwrap_or_default();
                return Err(Miss::Broken(why(&String::from_utf8_lossy(&log), &status)));
            }
            if moved.elapsed() > STUCK {
                return Err(Miss::Slow);
            }
            std::thread::sleep(LOOK);
        }
    }

    /// จดผลของท่อนถัดไปแล้วลบไฟล์ชั่วคราวของมัน
    fn keep(&self, work: &mut Pieces<String>) -> Result<(), Miss> {
        let n = work.done.len();
        let text = self.text_of(n);
        let said = std::fs::read(&text)
            .map_err(|e| Miss::Broken(format!("ตัวถอดคำพูดไม่ได้ให้ผลของท่อนที่ {} {e}", n + 1)))?;
        let said = String::from_utf8_lossy(&said);
        let lines = said.lines().map(str::trim).filter(|line| !line.is_empty());
        work.push(lines.collect::<Vec<_>>().join(" "))
            .map_err(Miss::Broken)?;
        let _ = std::fs::remove_file(text);
        let _ = std::fs::remove_file(self.scratch.join(wav_name(n)));
        Ok(())
    }
}

/// ที่อยู่ของ file นับจากโฟลเดอร์ from · คนละไดรฟ์ใช้ที่อยู่เต็ม
fn beside(from: &Path, file: &Path) -> PathBuf {
    let shared = from.components().zip(file.components());
    let shared = shared.take_while(|(a, b)| a == b).count();
    if shared == 0 {
        return file.to_path_buf();
    }
    let up = from.components().skip(shared).map(|_| "..");
    up.map(PathBuf::from)
        .chain(
            file.components()
                .skip(shared)
                .map(|part| PathBuf::from(part.as_os_str())),
        )
        .collect()
}

/// เหตุที่ล้มจากบรรทัดท้ายของตัวถอดคำ
fn why(log: &str, status: &std::process::ExitStatus) -> String {
    let short = |word: &str| log.to_lowercase().contains(word);
    if short("out of memory") || short("failed to allocate") {
        return "แรมหรือแรมการ์ดจอไม่พอให้ฟังเสียง ปิดโปรแกรมอื่นที่ใช้การ์ดจอแล้วลองใหม่".into();
    }
    if short("failed to load model") || short("failed to initialize whisper") {
        return "เปิดโมเดลฟังเสียงไม่ได้ ไฟล์อาจเสีย ลบแล้วโหลดใหม่".into();
    }
    let last = log.lines().map(str::trim).rfind(|line| !line.is_empty());
    format!("ตัวถอดคำพูดหยุดกลางทาง {status} {}", last.unwrap_or_default())
}

#[cfg(test)]
#[path = "hear_tests.rs"]
mod tests;
