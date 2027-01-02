//! คลื่นเสียงใต้แถบภาพของหน้าฉาก ยอดเสียงของแต่ละช่องจาก 0 ถึง 1 (BUGS ข้อ 1112 · แผนชั้น 2.2)
//! ช่วงที่ซูมอ่านเฉพาะช่วง ได้ในไม่ถึงวินาที คำขอใหม่แทนคำขอเก่า · ช่วงยาวอ่านทั้งเรื่องครั้งเดียวแล้วจำไว้ต่อไฟล์ ข้ามการปิดโปรแกรม
//! หนังใหญ่อ่านทั้งเรื่องเป็นนาที ระหว่างนั้นตอบเท่าที่อ่านถึง done เป็น false แล้วส่งเหตุการณ์ scene-wave ให้หน้าจอถามใหม่
//! ไม่ใช้ตัวอ่านของหน้ากราฟเสียง (audiograph::decode) เพราะมันส่งเสียงเต็มทุกช่องทุกตัวอย่าง หนัง 5.1 สามชั่วโมงผ่านท่อ 12 GB
//! และมันไม่เติมช่วงเงียบก่อนเสียงเริ่ม ไฟล์ที่เสียงเริ่มช้ากว่าภาพ คลื่นจะเลื่อนจากภาพ
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{RecvTimeoutError, sync_channel};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use super::head::{head_of, print_of};
use super::shots::{Miss, drain};
use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::tools::{
    CREATE_NO_WINDOW, explain_fail, tool_command, tool_lines, tool_succeeded, torn, words,
};
use crate::audio::audiograph::{b64, cache_file, prune, unb64};

/// ตัวอย่างเสียงต่อวินาทีที่ให้ ffmpeg ส่งมา
const RATE: f64 = 8000.0;
/// ของทั้งเรื่องจำไว้วินาทีละกี่ยอด หนังสามชั่วโมงราว 1 MB
const PER_SECOND: f64 = 100.0;
/// ช่วงไม่เกินนี้อ่านเฉพาะช่วง วินาที
const NEAR: f64 = 600.0;
const MOST_POINTS: usize = 8192;
/// เปลี่ยนวิธีคิดยอดเมื่อไหร่เพิ่มเลข ของเก่าไม่ถูกใช้
const VERSION: u32 = 1;
const CACHE: u64 = 40 << 20;
/// กี่เรื่องที่อยู่ในแรมพร้อมกัน
const HELD: usize = 4;
/// บอกหน้าจอว่าอ่านทั้งเรื่องถึงไหนแล้วทุกเท่านี้
const TELL: Duration = Duration::from_secs(1);
const PATIENCE: Duration = Duration::from_secs(30);

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Wave {
    /// ว่างคือหนังไม่มีเสียง
    pub peaks: Vec<f32>,
    /// ยังอ่านไม่ถึงท้ายช่วง ส่วนที่ยังไม่ถึงเป็น 0
    pub done: bool,
}

/// ช่วงที่หน้าจอขอ
#[derive(Clone, Copy, Debug)]
pub struct Reach {
    pub from: f64,
    pub to: f64,
    pub points: usize,
}

/// ของนอกที่ตัวอ่านใช้ เทสใส่ของปลอม
pub trait Ear: Send + Sync + 'static {
    fn tools(&self) -> &Path;
    fn closing(&self) -> bool;
    /// อ่านทั้งเรื่องได้เพิ่ม
    fn heard(&self, film: &Path);
}

/// ยอดเสียงของทั้งเรื่องเท่าที่อ่านแล้ว
#[derive(Default)]
struct Whole {
    peaks: Vec<u8>,
    /// None คือกำลังอ่าน
    end: Option<Result<(), String>>,
}

pub struct Waves {
    dir: PathBuf,
    /// คำขอช่วงซูมล่าสุด
    near: AtomicU64,
    /// เรื่องที่กำลังอ่านทั้งเรื่อง อ่านทีละเรื่อง เรื่องใหม่แทนเรื่องเก่า
    far: AtomicU64,
    whole: Mutex<Recent>,
}

/// เรื่องที่อยู่ในแรม เรียงจากไม่ได้ใช้นานสุด · เรื่องที่หลุดไปอ่านจากไฟล์ที่จำไว้ได้ทันที
#[derive(Default)]
struct Recent(Vec<(String, Arc<Mutex<Whole>>)>);

impl Recent {
    fn get(&mut self, print: &str) -> Option<Arc<Mutex<Whole>>> {
        let at = self.0.iter().position(|(p, _)| p == print)?;
        let used = self.0.remove(at);
        let whole = used.1.clone();
        self.0.push(used);
        Some(whole)
    }

    fn put(&mut self, print: &str, whole: &Arc<Mutex<Whole>>) {
        self.forget(print);
        self.0.push((print.to_string(), whole.clone()));
        let over = self.0.len().saturating_sub(HELD);
        self.0.drain(..over);
    }

    fn forget(&mut self, print: &str) {
        self.0.retain(|(p, _)| p != print);
    }

    /// เรื่องที่ยังอ่านไม่จบถูกแทน
    fn only_finished(&mut self) {
        self.0
            .retain(|(_, whole)| whole.lock_or_recover().end.is_some());
    }
}

#[derive(Serialize, Deserialize)]
struct Kept {
    version: u32,
    print: String,
    peaks: String,
}

impl Reach {
    /// วินาทีต่อช่อง
    fn step(&self) -> f64 {
        (self.to - self.from) / self.points as f64
    }
}

/// เก็บเป็นหนึ่งไบต์แบบรากที่สอง เสียงเบามากยังต่างจากเงียบ
fn pack(sample: i16) -> u8 {
    let loud = f64::from(sample.unsigned_abs()) / 32_768.0;
    (loud.sqrt() * 255.0).round() as u8
}

fn unpack(peak: u8) -> f32 {
    (f32::from(peak) / 255.0).powi(2)
}

/// รวมตัวอย่างเสียงเป็นยอดของแต่ละช่อง
struct Meter {
    /// กี่ช่องต่อหนึ่งตัวอย่าง
    ratio: f64,
    heard: u64,
}

impl Meter {
    fn hear(&mut self, samples: &[u8], peaks: &mut Vec<u8>) {
        for sample in samples.as_chunks::<2>().0 {
            let slot = (self.heard as f64 * self.ratio) as usize;
            if slot >= peaks.len() {
                peaks.resize(slot + 1, 0);
            }
            peaks[slot] = peaks[slot].max(pack(i16::from_le_bytes(*sample)));
            self.heard += 1;
        }
    }
}

/// ย่อยอดของทั้งเรื่องเป็นช่องที่ขอ
fn shrink(peaks: &[u8], reach: &Reach) -> Vec<f32> {
    let slot = |n: usize| ((reach.from + reach.step() * n as f64) * PER_SECOND) as usize;
    let loudest = |n: usize| {
        let (a, b) = (slot(n), slot(n + 1).max(slot(n) + 1));
        let heard = peaks.get(a..b.min(peaks.len())).unwrap_or_default();
        unpack(heard.iter().copied().max().unwrap_or(0))
    };
    (0..reach.points).map(loudest).collect()
}

impl Waves {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            near: AtomicU64::default(),
            far: AtomicU64::default(),
            whole: Mutex::default(),
        }
    }

    pub fn ask(
        self: &Arc<Self>,
        ear: &Arc<dyn Ear>,
        film: &Path,
        reach: Reach,
    ) -> Result<Wave, Miss> {
        let turn = self.near.fetch_add(1, Ordering::SeqCst) + 1;
        let Reach { from, to, points } = reach;
        if !(from.is_finite() && to.is_finite() && from >= 0.0 && to > from) || points == 0 {
            return Err(Miss::Broken("ช่วงของคลื่นเสียงไม่ถูกต้อง".into()));
        }
        let points = points.min(MOST_POINTS);
        let reach = Reach { points, ..reach };
        if !head_of(ear.tools(), film, PATIENCE)?.sound {
            return Ok(Wave {
                peaks: vec![],
                done: true,
            });
        }
        let print = print_of(film);
        let coarse = reach.step() * PER_SECOND >= 1.0;
        if coarse && let Some(wave) = self.known(&print, &reach) {
            return Ok(wave);
        }
        if to - from <= NEAR {
            let over = || ear.closing() || self.near.load(Ordering::SeqCst) != turn;
            return part(ear.tools(), film, &reach, &over);
        }
        let whole = self.begin(ear, film, &print);
        let whole = whole.lock_or_recover();
        if let Some(Err(why)) = &whole.end {
            return Err(Miss::Broken(why.clone()));
        }
        Ok(Wave {
            peaks: shrink(&whole.peaks, &reach),
            done: whole.end.is_some(),
        })
    }

    /// ทั้งเรื่องที่อ่านถึงช่วงนี้แล้ว
    fn known(&self, print: &str, reach: &Reach) -> Option<Wave> {
        let whole = self.whole.lock_or_recover().get(print);
        let whole = whole.or_else(|| self.load(print))?;
        let whole = whole.lock_or_recover();
        let enough = whole.end == Some(Ok(()))
            || (whole.end.is_none() && whole.peaks.len() as f64 > reach.to * PER_SECOND);
        enough.then(|| Wave {
            peaks: shrink(&whole.peaks, reach),
            done: true,
        })
    }

    /// อ่านทั้งเรื่องเบื้องหลัง กำลังอ่านหรืออ่านแล้วได้ตัวเดิม
    fn begin(self: &Arc<Self>, ear: &Arc<dyn Ear>, film: &Path, print: &str) -> Arc<Mutex<Whole>> {
        let mut all = self.whole.lock_or_recover();
        if let Some(whole) = all.get(print) {
            return whole;
        }
        // เรื่องก่อนที่ยังอ่านไม่จบถูกแทน ขอใหม่เมื่อไหร่ค่อยเริ่มใหม่
        all.only_finished();
        let whole = Arc::<Mutex<Whole>>::default();
        all.put(print, &whole);
        let turn = self.far.fetch_add(1, Ordering::SeqCst) + 1;
        let (waves, ear, film) = (self.clone(), ear.clone(), film.to_path_buf());
        let (print, made) = (print.to_string(), whole.clone());
        std::thread::spawn(move || waves.read_whole(&*ear, &film, &print, &made, turn));
        whole
    }

    fn read_whole(&self, ear: &dyn Ear, film: &Path, print: &str, whole: &Mutex<Whole>, turn: u64) {
        let over = || ear.closing() || self.far.load(Ordering::SeqCst) != turn;
        let mut meter = Meter {
            ratio: PER_SECOND / RATE,
            heard: 0,
        };
        let mut told = Instant::now();
        let mut hear = |samples: &[u8]| {
            meter.hear(samples, &mut whole.lock_or_recover().peaks);
            if told.elapsed() >= TELL {
                told = Instant::now();
                ear.heard(film);
            }
        };
        let end = listen(ear.tools(), film, None, &mut hear, &over);
        let end = match end {
            Err(Miss::Stopped) => return,
            // อ่านต่อไม่ได้ชั่วคราว ลืมไปก่อน ถามครั้งหน้าค่อยอ่านใหม่
            Err(Miss::Slow) => {
                self.whole.lock_or_recover().forget(print);
                return;
            }
            Err(Miss::Broken(why)) => Err(why),
            Ok(Heard::All) => {
                self.save(print, &whole.lock_or_recover().peaks);
                Ok(())
            }
            // ใช้ได้จนปิดโปรแกรม ไม่เก็บลงดิสก์ เดิมครึ่งหลังเป็นเส้นเรียบตลอดไป (BUGS ข้อ 1534)
            Ok(Heard::Part) => {
                actlog::note("อ่านเสียงได้ไม่จบเรื่อง ไม่เก็บคลื่นไว้", &film.display().to_string());
                Ok(())
            }
        };
        // ล้มแล้วไม่บอกหน้าจอ บอกแล้วหน้าจอถามใหม่ ได้คำตอบเดิมวนไป
        let fine = end.is_ok();
        whole.lock_or_recover().end = Some(end);
        if fine {
            ear.heard(film);
        }
    }

    fn load(&self, print: &str) -> Option<Arc<Mutex<Whole>>> {
        let file = cache_file(&self.dir, print);
        let kept: Kept = serde_json::from_slice(&std::fs::read(&file).ok()?).ok()?;
        if kept.version != VERSION || kept.print != print {
            return None;
        }
        let whole = Arc::new(Mutex::new(Whole {
            peaks: unb64(&kept.peaks).ok()?,
            end: Some(Ok(())),
        }));
        // เต็มแล้วลบอันที่ไม่ได้ใช้นานสุดก่อน จึงจดว่าเพิ่งใช้
        let touched = std::fs::File::options().write(true).open(&file);
        let _ = touched.and_then(|file| file.set_modified(std::time::SystemTime::now()));
        self.whole.lock_or_recover().put(print, &whole);
        Some(whole)
    }

    /// เก็บไม่ได้ก็แค่อ่านใหม่ครั้งหน้า
    fn save(&self, print: &str, peaks: &[u8]) {
        let kept = serde_json::to_vec(&Kept {
            version: VERSION,
            print: print.to_string(),
            peaks: b64(peaks),
        });
        let file = cache_file(&self.dir, print);
        let part = file.with_extension("part");
        if let Ok(kept) = kept
            && std::fs::create_dir_all(&self.dir).is_ok()
            && std::fs::write(&part, kept).is_ok()
        {
            let _ = std::fs::rename(&part, &file);
            prune(&self.dir, CACHE);
        }
    }
}

/// อ่านเฉพาะช่วง
fn part(tools: &Path, film: &Path, reach: &Reach, over: &dyn Fn() -> bool) -> Result<Wave, Miss> {
    let samples = (reach.to - reach.from) * RATE;
    // ซูมจนช่องมากกว่าตัวอย่างเสียง ช่องที่ติดกันใช้ยอดเดียวกัน ไม่เป็นซี่หวี
    let slots = reach.points.min(samples as usize).max(1);
    let mut meter = Meter {
        ratio: slots as f64 / samples,
        heard: 0,
    };
    let mut peaks = vec![0; slots];
    let mut hear = |samples: &[u8]| meter.hear(samples, &mut peaks);
    listen(tools, film, Some((reach.from, reach.to)), &mut hear, over)?;
    let peak = |n: usize| unpack(peaks[n * slots / reach.points]);
    Ok(Wave {
        peaks: (0..reach.points).map(peak).collect(),
        done: true,
    })
}

/// ถอดแทร็กเสียงแรกเป็นช่องเดียว ช่วงที่ไม่มีเสียงเติมเงียบ ตัวอย่างแรกตรงกับต้นช่วงเสมอ
fn listen(
    tools: &Path,
    film: &Path,
    span: Option<(f64, f64)>,
    hear: &mut dyn FnMut(&[u8]),
    over: &dyn Fn() -> bool,
) -> Result<Heard, Miss> {
    let zero = head_of(tools, film, PATIENCE)?.start;
    let mut args = words("-nostdin -v error -copyts");
    let (mut first, mut cut) = (zero, String::new());
    if let Some((from, to)) = span {
        args.extend(words(&format!("-ss {from:.6}")));
        first += from;
        cut = format!("atrim=end={:.6},", zero + to);
    }
    let first = (first * RATE).round() as i64;
    let chain = format!(
        "{cut}aformat=sample_rates={RATE}:channel_layouts=mono,aresample=async=1:first_pts={first}"
    );
    args.extend(["-i".into(), film.into(), "-map".into(), "0:a:0".into()]);
    args.extend(["-af".into(), chain.into()]);
    args.extend(words("-f s16le -"));

    let broken = |why: String| Miss::Broken(why);
    let mut command = tool_command(tools, "ffmpeg", &args);
    if span.is_some() {
        // มีคนรอดูช่วงที่ซูมอยู่ อ่านทั้งเรื่องเป็นงานเบื้องหลัง
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = command
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| broken(format!("เรียก ffmpeg ไม่ได้ {e}")))?;
    crate::app::winutil::kill_with_app(&child);
    let (Some(sound), Some(log)) = (child.stdout.take(), child.stderr.take()) else {
        let _ = child.kill();
        return Err(broken("อ่านผลของ ffmpeg ไม่ได้".into()));
    };
    let log = drain(log);
    let heard = follow(sound, hear, over, PATIENCE);
    if heard.is_err() {
        let _ = child.kill();
        let _ = child.wait();
    }
    let any = heard?;
    let status = child.wait().map_err(|e| broken(e.to_string()))?;
    let log = log.join().unwrap_or_default();
    let log = String::from_utf8_lossy(&log);
    if torn(log.lines()) {
        return Err(Miss::Slow);
    }
    Heard::of(any, tool_succeeded("ffmpeg", &status))
        .ok_or_else(|| broken(explain_fail("ffmpeg", &tool_lines(&log), Some(&status)).line()))
}

/// ได้เสียงมาแค่ไหน
#[derive(Debug, PartialEq)]
enum Heard {
    All,
    /// ตัวถอดล้มกลางทาง เช่นถูกปิดจาก Task Manager
    Part,
}

impl Heard {
    /// any ได้เสียงมาบ้าง · ไม่ได้เลยและล้มได้ None
    fn of(any: bool, succeeded: bool) -> Option<Self> {
        match (succeeded, any) {
            (true, _) => Some(Self::All),
            (false, true) => Some(Self::Part),
            (false, false) => None,
        }
    }
}

/// รับเสียงจากท่อจนหมด คืนว่าได้เสียงมาไหม · ท่อเงียบนานเกิน patience คือไดรฟ์ไม่ตอบ
/// อ่านในเธรดแยก ท่อที่ไม่มีอะไรมาไม่คืนเลย กดเลิกหรือซูมใหม่แล้วต้องไม่ค้างรอมัน (AUDIT encode ข้อ 100)
fn follow(
    mut sound: impl Read + Send + 'static,
    hear: &mut dyn FnMut(&[u8]),
    over: &dyn Fn() -> bool,
    patience: Duration,
) -> Result<bool, Miss> {
    let (send, blocks) = sync_channel::<Vec<u8>>(4);
    std::thread::spawn(move || {
        let mut block = vec![0u8; 1 << 16];
        while let Ok(read @ 1..) = sound.read(&mut block) {
            if send.send(block[..read].to_vec()).is_err() {
                return;
            }
        }
    });
    let (mut waiting, mut any) = (Instant::now(), false);
    let mut rest: Vec<u8> = vec![];
    loop {
        if over() {
            return Err(Miss::Stopped);
        }
        match blocks.recv_timeout(Duration::from_millis(20)) {
            Ok(block) => {
                (waiting, any) = (Instant::now(), true);
                rest.extend(block);
                // ตัวอย่างละสองไบต์ ท่อตัดกลางตัวอย่างได้
                let whole = rest.len() / 2 * 2;
                hear(&rest[..whole]);
                rest.drain(..whole);
            }
            Err(RecvTimeoutError::Timeout) if waiting.elapsed() > patience => {
                return Err(Miss::Slow);
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return Ok(any),
        }
    }
}

#[cfg(test)]
#[path = "wave_tests.rs"]
mod tests;
