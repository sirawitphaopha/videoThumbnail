//! ไฟล์พวกนี้ยังอยู่ไหม ถามทุกไดรฟ์พร้อมกันและมีเวลาตัด (BUGS ข้อ 1105)
//! ฮาร์ดดิสก์ที่หลับใช้เวลาหมุนหลายวินาที ไดรฟ์เครือข่ายที่หลุดค้างได้เป็นนาที เธรดที่รอไดรฟ์จึงปล่อยไว้เบื้องหลัง ไม่ถือทั้งหน้าไว้
//! ไดรฟ์ที่ยังไม่ตอบใช้คำตอบครั้งก่อน ไม่เคยถามเลยบอกว่ายังไม่รู้ ไม่เดาว่าหาย · ตอบทีหลังแล้วต่างจากที่บอกไป เรียก late ให้ถามใหม่
use std::collections::hash_map::Entry;
use std::collections::{HashMap, HashSet};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;

use crate::app::lock::LockExt;

/// ไฟล์ไม่อยู่เพราะอะไร
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Away {
    /// อยู่
    #[serde(rename = "")]
    No,
    /// ไดรฟ์ต่ออยู่แต่ไฟล์ไม่อยู่ตรงนั้น
    Gone,
    /// ไดรฟ์ไม่ได้ต่ออยู่
    Drive,
    /// ไดรฟ์ยังไม่ตอบ
    Slow,
}

/// ถามว่าไฟล์พวกนี้ยังอยู่ไหม · เทสใส่คำตอบเอง
pub type Ask<'a> = &'a dyn Fn(HashSet<PathBuf>) -> HashMap<PathBuf, Away>;

/// คำถามที่ถามดิสก์ เทสใส่ดิสก์ปลอมที่ตอบช้า
pub trait Disk: Send + Sync + 'static {
    fn drive(&self, root: &Path) -> bool;
    fn file(&self, path: &Path) -> bool;
}

pub struct RealDisk;

impl Disk for RealDisk {
    fn drive(&self, root: &Path) -> bool {
        root.exists()
    }
    fn file(&self, path: &Path) -> bool {
        path.is_file()
    }
}

/// ถามไดรฟ์เดียวกันพร้อมกันกี่ไฟล์
const HANDS: usize = 8;

#[derive(Default)]
struct Memory {
    seen: HashMap<PathBuf, Away>,
    /// บอกหน้าจอไปแล้วโดยที่ไดรฟ์ยังไม่ตอบ
    guessed: HashMap<PathBuf, Away>,
}

pub struct Presence {
    disk: Box<dyn Disk>,
    memory: Mutex<Memory>,
    /// ไดรฟ์ที่ยังถามค้างอยู่ กับคำถามที่มาทีหลัง ไม่ถามซ้อน เรียกหลายครั้งแล้วเธรดไม่กอง
    asking: Mutex<HashMap<PathBuf, Question>>,
    late: Box<dyn Fn() + Send + Sync>,
}

/// ไฟล์ที่ถาม กับคนที่รอคำตอบ
#[derive(Default)]
struct Question {
    files: HashSet<PathBuf>,
    told: Vec<Sender<(PathBuf, Away)>>,
}

impl Question {
    fn join(&mut self, other: Self) {
        self.files.extend(other.files);
        self.told.extend(other.told);
    }
}

/// ไดรฟ์ที่เธรดหนึ่งรับหน้าที่ถามอยู่
struct Asking {
    of: Arc<Presence>,
    root: PathBuf,
    /// ไม่มีคำถามรอแล้ว เอาชื่อออกไปแล้ว คนอื่นอาจเริ่มถามไดรฟ์นี้ใหม่
    over: bool,
}

impl Asking {
    /// ตอบคำถามแรก แล้วตอบคำถามที่มาต่อระหว่างนั้นจนหมด · เดิมข้ามไปเฉย ๆ
    /// สลับหน้าทั่วไปกับผู้ใหญ่ตอนไดรฟ์เพิ่งตื่น เรื่องของหน้าที่สองค้างว่าไดรฟ์ยังไม่ตอบ (AUDIT encode ข้อ 41)
    fn serve(mut self, first: Question) {
        let mut next = Some(first);
        while let Some(question) = next {
            self.of.ask(&self.root, &question);
            let mut asking = self.of.asking.lock_or_recover();
            next = asking
                .get_mut(&self.root)
                .map(std::mem::take)
                .filter(|q| !q.told.is_empty());
            if next.is_none() {
                asking.remove(&self.root);
                self.over = true;
            }
        }
    }
}

/// คืนไดรฟ์ให้ถามใหม่ได้ แม้เธรดล้มกลางทาง
impl Drop for Asking {
    fn drop(&mut self) {
        if !self.over {
            self.of.asking.lock_or_recover().remove(&self.root);
        }
    }
}

/// D:\ หรือ \\เครื่อง\โฟลเดอร์\
fn root_of(path: &Path) -> PathBuf {
    let is_root = |c: &Component| matches!(c, Component::Prefix(_) | Component::RootDir);
    path.components().take_while(is_root).collect()
}

impl Presence {
    pub fn new(disk: Box<dyn Disk>, late: Box<dyn Fn() + Send + Sync>) -> Arc<Self> {
        Arc::new(Self {
            disk,
            memory: Mutex::default(),
            asking: Mutex::default(),
            late,
        })
    }

    /// ตอบทุกไฟล์ภายในเวลา wait
    pub fn look(
        self: &Arc<Self>,
        paths: HashSet<PathBuf>,
        wait: Duration,
    ) -> HashMap<PathBuf, Away> {
        let until = Instant::now() + wait;
        let mut drives: HashMap<PathBuf, Question> = HashMap::new();
        for path in &paths {
            let question = drives.entry(root_of(path)).or_default();
            question.files.insert(path.clone());
        }
        let (told, answers) = mpsc::channel();
        for (root, mut question) in drives {
            question.told.push(told.clone());
            match self.asking.lock_or_recover().entry(root.clone()) {
                Entry::Occupied(mut busy) => {
                    busy.get_mut().join(question);
                    continue;
                }
                Entry::Vacant(free) => {
                    free.insert(Question::default());
                }
            }
            let turn = Asking {
                of: self.clone(),
                root,
                over: false,
            };
            std::thread::spawn(move || turn.serve(question));
        }
        drop(told);
        let mut found = HashMap::with_capacity(paths.len());
        while let Ok((path, away)) =
            answers.recv_timeout(until.saturating_duration_since(Instant::now()))
        {
            found.insert(path, away);
        }
        if found.len() < paths.len() {
            let mut memory = self.memory.lock_or_recover();
            for path in paths {
                let Entry::Vacant(silent) = found.entry(path) else {
                    continue;
                };
                let path = silent.key().clone();
                let guess = memory.seen.get(&path).copied().unwrap_or(Away::Slow);
                memory.guessed.insert(path, guess);
                silent.insert(guess);
            }
        }
        found
    }

    fn ask(&self, root: &Path, question: &Question) {
        let files: Vec<&PathBuf> = question.files.iter().collect();
        let tell = |path: &PathBuf, away: Away| {
            let mut memory = self.memory.lock_or_recover();
            memory.seen.insert(path.clone(), away);
            // หมดเวลาแล้วไม่มีคนรับ ยังจำไว้ใช้ครั้งหน้า
            for told in &question.told {
                let _ = told.send((path.clone(), away));
            }
        };
        // ที่อยู่ที่ไม่มีไดรฟ์ดูไม่ได้ว่าไดรฟ์ต่ออยู่ไหม ดูที่ไฟล์เลย
        if !root.as_os_str().is_empty() && !self.disk.drive(root) {
            for path in &files {
                tell(path, Away::Drive);
            }
        } else {
            let next = AtomicUsize::new(0);
            let work = || {
                while let Some(path) = files.get(next.fetch_add(1, Ordering::Relaxed)) {
                    let here = self.disk.file(path);
                    tell(path, if here { Away::No } else { Away::Gone });
                }
            };
            std::thread::scope(|s| {
                for _ in 0..HANDS.min(files.len()) {
                    s.spawn(work);
                }
            });
        }
        if self.guessed_wrong(&files) {
            (self.late)();
        }
    }

    /// คำตอบจริงต่างจากที่บอกหน้าจอไปก่อนหน้า · เหมือนเดิมไม่ปลุก ไม่งั้นไดรฟ์ที่ช้าตลอดทำให้หน้าจอถามวนไม่จบ
    fn guessed_wrong(&self, files: &[&PathBuf]) -> bool {
        let mut memory = self.memory.lock_or_recover();
        let mut wrong = false;
        for path in files {
            if let Some(guess) = memory.guessed.remove(*path) {
                wrong |= memory.seen.get(*path) != Some(&guess);
            }
        }
        wrong
    }
}

#[cfg(test)]
#[path = "presence_tests.rs"]
mod tests;
