//! คำขอภาพที่ซ้อนกัน กับโฟลเดอร์ที่เก็บภาพไว้ (แผน encode ชั้น 4.1) · ไม่รู้จัก ffmpeg เทสใส่ตัวทำภาพปลอมได้
//! ไฟล์เดียวกันทำทีละภาพ คำขอใหม่ทำให้คำขอเก่าเลิกทันที ขอภาพเดิมซ้ำรอผลของตัวที่ทำอยู่ · คนละไฟล์ไม่ยุ่งกัน
//! แต่ละคำขออยู่คนละเธรด มาถึงสลับกันได้ จึงถือบัตรคิวที่หยิบตั้งแต่คำสั่งมาถึง คำขอเก่าที่มาช้าไม่ไล่คำขอใหม่
//! โฟลเดอร์มีเพดาน เต็มแล้วลบภาพที่ไม่ได้ใช้นานสุด ไม่ลบภาพที่อาจอยู่บนจอ · โปรแกรมล้างทั้งโฟลเดอร์ทุกครั้งที่เปิด (app/boot.rs)
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};

use sha2::{Digest, Sha256};

use super::CompareShot;
use super::tool::{Miss, Stop};
use crate::app::lock::LockExt;
use crate::media::probe::hex;

/// ภาพ 1080p ราวสามร้อยภาพ หรือ 4K ราวแปดสิบ
pub const ROOM: u64 = 1 << 30;
/// ภาพที่ใช้ล่าสุดเท่านี้ไม่ลบ บนจอมีได้สี่ไฟล์ ไฟล์ละภาพจริงกับภาพจุดต่าง บวกภาพที่ทำรอไว้อีกไฟล์ละภาพ
const SHOWN: usize = 12;

/// ภาพที่เพิ่งทำเสร็จ ยังไม่ได้วางลงโฟลเดอร์ · file ในก้อนนี้ยังว่าง
pub struct Fresh {
    pub png: Vec<u8>,
    pub shot: CompareShot,
}

struct Kept {
    key: String,
    path: PathBuf,
    bytes: u64,
    shot: CompareShot,
}

type Answer = Result<CompareShot, Miss>;

/// งานที่กำลังทำของไฟล์หนึ่ง
#[derive(Default)]
struct Job {
    key: String,
    turn: AtomicU64,
    stop: AtomicBool,
    answer: Mutex<Option<Answer>>,
    done: Condvar,
}

impl Job {
    fn finish(&self, answer: Answer) {
        *self.answer.lock_or_recover() = Some(answer);
        self.done.notify_all();
    }

    fn wait(&self) -> Answer {
        let mut answer = self.answer.lock_or_recover();
        loop {
            if let Some(answer) = &*answer {
                return answer.clone();
            }
            answer = self
                .done
                .wait(answer)
                .unwrap_or_else(std::sync::PoisonError::into_inner);
        }
    }
}

pub struct Shots {
    dir: PathBuf,
    room: u64,
    /// เรียงจากไม่ได้ใช้นานสุด
    kept: Mutex<Vec<Kept>>,
    /// งานของแต่ละไฟล์หนัง
    jobs: Mutex<HashMap<String, Arc<Job>>>,
    turns: AtomicU64,
}

/// ออกจากงานแล้วคืนที่เสมอ แม้ตัวทำภาพล้มกลางทาง คนที่รออยู่จะได้ไม่ค้าง
struct Working<'a> {
    shots: &'a Shots,
    film: &'a str,
    job: Arc<Job>,
}

impl Drop for Working<'_> {
    fn drop(&mut self) {
        let mut jobs = self.shots.jobs.lock_or_recover();
        if jobs
            .get(self.film)
            .is_some_and(|j| Arc::ptr_eq(j, &self.job))
        {
            jobs.remove(self.film);
        }
        drop(jobs);
        if self.job.answer.lock_or_recover().is_none() {
            self.job.finish(Err("ทำภาพไม่สำเร็จ".into()));
        }
    }
}

pub struct Ask<'a> {
    pub film: &'a str,
    /// ภาพเดียวกันกุญแจเดียวกัน
    pub key: &'a str,
    pub turn: u64,
}

pub type Make<'a> = &'a dyn Fn(Stop) -> Result<Fresh, Miss>;

impl Shots {
    pub fn new(dir: PathBuf, room: u64) -> Self {
        Self {
            dir,
            room,
            kept: Mutex::default(),
            jobs: Mutex::default(),
            turns: AtomicU64::new(1),
        }
    }

    /// บัตรคิวใบถัดไป
    pub fn turn(&self) -> u64 {
        self.turns.fetch_add(1, Ordering::SeqCst)
    }

    /// ภาพของไฟล์นี้ตามกุญแจ ทำไว้แล้วได้ทันที
    pub fn ask(&self, ask: &Ask, make: Make) -> Answer {
        let Ask { film, key, turn } = *ask;
        if let Some(shot) = self.known(key) {
            return Ok(shot);
        }
        let job = {
            let mut jobs = self.jobs.lock_or_recover();
            match jobs.get(film) {
                Some(job) if job.key == key && !job.stop.load(Ordering::SeqCst) => {
                    let job = job.clone();
                    drop(jobs);
                    job.turn.fetch_max(turn, Ordering::SeqCst);
                    return job.wait();
                }
                Some(newer) if newer.turn.load(Ordering::SeqCst) > turn => {
                    return Err(Miss::Stopped);
                }
                Some(old) => old.stop.store(true, Ordering::SeqCst),
                None => {}
            }
            Self::begin(&mut jobs, ask)
        };
        self.work(film, job, make)
    }

    /// ทำรอไว้ เฉพาะตอนไม่มีใครรอภาพของไฟล์นี้ · คำขอจริงที่มาทีหลังแทนที่ได้เสมอ
    pub fn ahead(&self, film: &str, key: &str, make: Make) {
        if self.has(key) {
            return;
        }
        let job = {
            let mut jobs = self.jobs.lock_or_recover();
            if jobs.contains_key(film) {
                return;
            }
            Self::begin(&mut jobs, &Ask { film, key, turn: 0 })
        };
        // ทำรอไว้ไม่สำเร็จก็ไม่เป็นไร ถึงเวลาขอจริงค่อยรู้เหตุผล
        let _ = self.work(film, job, make);
    }

    fn begin(jobs: &mut HashMap<String, Arc<Job>>, ask: &Ask) -> Arc<Job> {
        let job = Arc::new(Job {
            key: ask.key.into(),
            turn: AtomicU64::new(ask.turn),
            ..Job::default()
        });
        jobs.insert(ask.film.into(), job.clone());
        job
    }

    fn work(&self, film: &str, job: Arc<Job>, make: Make) -> Answer {
        let working = Working {
            shots: self,
            film,
            job,
        };
        let job = &working.job;
        let stop = || job.stop.load(Ordering::SeqCst);
        let answer = make(&stop).and_then(|fresh| {
            // ทำเสร็จพอดีกับที่ถูกแทน ภาพยังถูกอยู่ เก็บไว้ใช้ตอนกดกลับ
            Ok(self.keep(&job.key, fresh)?)
        });
        job.finish(answer.clone());
        answer
    }

    fn has(&self, key: &str) -> bool {
        let kept = self.kept.lock_or_recover();
        kept.iter().any(|k| k.key == key && k.path.is_file())
    }

    fn known(&self, key: &str) -> Option<CompareShot> {
        let mut kept = self.kept.lock_or_recover();
        let at = kept.iter().position(|k| k.key == key)?;
        let one = kept.remove(at);
        if !one.path.is_file() {
            return None;
        }
        let shot = one.shot.clone();
        kept.push(one);
        Some(shot)
    }

    /// ไฟล์นี้เป็นภาพที่โปรแกรมทำไว้ไหม หน้าจอส่งที่อยู่กลับมาให้หาจุดต่าง ห้ามเปิดไฟล์อื่นตามที่ส่งมา
    pub fn ours(&self, file: &str) -> Option<PathBuf> {
        let kept = self.kept.lock_or_recover();
        let mut paths = kept.iter().map(|k| &k.path);
        paths
            .find(|p| p.as_path() == Path::new(file) && p.is_file())
            .cloned()
    }

    fn keep(&self, key: &str, fresh: Fresh) -> Result<CompareShot, String> {
        let failed = |e: std::io::Error| format!("เก็บภาพที่ถอดไว้ไม่ได้ {e}");
        std::fs::create_dir_all(&self.dir).map_err(failed)?;
        let name = &hex(&Sha256::digest(key))[..24];
        let path = self.dir.join(format!("{name}.png"));
        // เขียนชื่ออื่นก่อน หน้าจอไม่เห็นไฟล์ครึ่งรูป
        let part = path.with_extension(format!("{:?}", std::thread::current().id()));
        std::fs::write(&part, &fresh.png)
            .and_then(|()| std::fs::rename(&part, &path))
            .map_err(|e| {
                let _ = std::fs::remove_file(&part);
                failed(e)
            })?;
        let mut shot = fresh.shot;
        shot.file = path.to_string_lossy().into();
        let mut kept = self.kept.lock_or_recover();
        kept.retain(|k| k.path != path);
        kept.push(Kept {
            key: key.into(),
            path,
            bytes: fresh.png.len() as u64,
            shot: shot.clone(),
        });
        self.sweep(&mut kept);
        Ok(shot)
    }

    fn sweep(&self, kept: &mut Vec<Kept>) {
        let mut total: u64 = kept.iter().map(|k| k.bytes).sum();
        let mut old = kept.len().saturating_sub(SHOWN);
        kept.retain(|k| {
            if total <= self.room || old == 0 {
                return true;
            }
            old -= 1;
            let gone = std::fs::remove_file(&k.path).is_ok() || !k.path.exists();
            if gone {
                total -= k.bytes;
            }
            !gone
        });
    }
}

#[cfg(test)]
#[path = "shots_tests.rs"]
mod tests;
