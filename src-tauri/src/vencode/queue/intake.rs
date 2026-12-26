//! รับไฟล์เข้าคิว แตกโฟลเดอร์ แล้วอ่านข้อมูลไฟล์เบื้องหลังทีละสองไฟล์ (BUGS ข้อ 1069 · รายงานข้อ 18.2.1)
use std::collections::HashSet;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use serde::Deserialize;

use super::langs::auto_tracks;
use super::{EncodeItem, EncodeState, Queue, QueueProblem};
use crate::app::actlog;
use crate::app::library::{ACCEPTED, is_skipped_dir};
use crate::app::lock::LockExt;
use crate::cover::poster_image::unique;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::{EncodeJob, EncodeSpec};

/// อ่านพร้อมกันได้แค่นี้ ฮาร์ดดิสก์อ่านหลายไฟล์พร้อมกันแล้วช้าลงทุกไฟล์
const READERS: usize = 2;
/// ผลที่อ่านได้รวมส่งทีเดียว ใส่ทั้งโฟลเดอร์พันเรื่องไม่ต้องบันทึกคิวกับวาดจอพันรอบ
const GATHER: Duration = Duration::from_millis(250);

/// ไฟล์หรือโฟลเดอร์ที่หน้าจอส่งมา
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct AddFile {
    pub path: String,
    /// เลขเรื่องบนชั้น
    pub movie: Option<String>,
    pub adult: Option<bool>,
    pub title: Option<String>,
    pub cut: Option<[f64; 2]>,
}

/// ค่าที่ทุกไฟล์ที่ใส่พร้อมกันใช้
pub struct Recipe {
    pub spec: EncodeSpec,
    pub preset: String,
    pub preset_name: String,
    /// ที่เก็บไฟล์ใหม่ของเรื่องพวกนี้ ว่างคือที่ตั้งไว้
    pub out: String,
}

/// ผลอ่านของเรื่องหนึ่ง
pub(super) type Read = (String, Result<Arc<SourceInfo>, String>);

impl Queue {
    /// คืนเลขของเรื่องที่เพิ่มจริง · ไฟล์เดิมที่ยังไม่ได้ทำหรือกำลังทำ ไม่ใส่ซ้ำ ตัดคนละช่วงใส่ได้
    pub fn add(
        self: &Arc<Self>,
        files: Vec<AddFile>,
        recipe: &Recipe,
    ) -> Result<Vec<String>, QueueProblem> {
        let mut files = expand(files);
        for f in &mut files {
            // ลากมาเองไม่มีใครบอกว่ามาจากคลังไหน ดูจากโฟลเดอร์ · ถามก่อนถือล็อกของคิว
            f.adult = Some(f.adult.unwrap_or_else(|| self.host.adult(&f.path)));
        }
        let ids = self.edit(|items| {
            let mut have: HashSet<String> = items
                .iter()
                .filter(|i| i.unfinished() && i.job.scene.is_none())
                .map(|i| same_work(&i.job.src, i.job.cut))
                .collect();
            let mut ids = vec![];
            for f in files {
                if have.insert(same_work(&f.path, f.cut)) {
                    let item = new_item(f, recipe);
                    ids.push(item.id.clone());
                    items.push(item);
                }
            }
            Ok(ids)
        })?;
        self.read_missing();
        Ok(ids)
    }

    /// งานที่ตั้งค่ามาครบแล้วจากหน้าฉาก · about คือชื่อที่แสดง เลขเรื่องบนชั้น เป็นหนังผู้ใหญ่ไหม · กดซ้ำไม่ได้สองเรื่อง
    pub fn add_job(
        self: &Arc<Self>,
        job: EncodeJob,
        (title, movie, adult): (String, Option<String>, bool),
    ) -> Result<(), QueueProblem> {
        self.edit(|items| {
            if items.iter().any(|i| i.unfinished() && i.job == job) {
                return Ok(());
            }
            items.push(EncodeItem {
                id: format!("enc-{}", unique()),
                title,
                movie,
                adult,
                own_tracks: !job.tracks.is_empty(),
                added: crate::grab::now_ms(),
                job,
                ..EncodeItem::default()
            });
            Ok(())
        })?;
        self.read_missing();
        Ok(())
    }

    /// อ่านเรื่องที่ยังไม่ได้อ่าน เบื้องหลัง · ใส่ไฟล์เพิ่มระหว่างอ่าน รอบใหม่ต่อคิวรอบเก่า แล้วค่อยถามว่าเหลืออะไรยังไม่ได้อ่าน
    pub(super) fn read_missing(self: &Arc<Self>) {
        let queue = self.clone();
        std::thread::spawn(move || {
            let _turn = queue.reading.lock_or_recover();
            let read = queue.unread().and_then(|todo| {
                queue.read_many(&todo, &|| queue.host.closing(), |batch| queue.keep(&batch))
            });
            if let Err(why) = read.and_then(|()| queue.settle()) {
                actlog::note("อ่านไฟล์ในคิว encode ไม่ได้", &why);
            }
            queue.look_missing();
        });
    }

    /// เลขเรื่องกับที่อยู่ไฟล์ของเรื่องที่ยังไม่ได้อ่าน
    pub(super) fn unread(&self) -> Result<Vec<(String, String)>, String> {
        self.look(|g| {
            let waiting = g.items.iter().filter(|i| i.unread());
            waiting.map(|i| (i.id.clone(), i.job.src.clone())).collect()
        })
    }

    /// อ่านทุกไฟล์ในรายการ ส่งผลเป็นชุด · on คืนข้อผิดพลาดหรือสั่งหยุด เลิกอ่านไฟล์ที่เหลือ
    pub(super) fn read_many(
        &self,
        todo: &[(String, String)],
        stop: &(dyn Fn() -> bool + Sync),
        mut on: impl FnMut(Vec<Read>) -> Result<(), String>,
    ) -> Result<(), String> {
        let next = AtomicUsize::new(0);
        let (tx, rx) = mpsc::channel::<Read>();
        std::thread::scope(|s| {
            for _ in 0..READERS.min(todo.len()) {
                let (tx, next) = (tx.clone(), &next);
                s.spawn(move || {
                    while let Some((id, path)) = todo.get(next.fetch_add(1, Ordering::SeqCst)) {
                        let read = self.read_one(path);
                        if stop() || tx.send((id.clone(), read)).is_err() {
                            return;
                        }
                    }
                });
            }
            drop(tx);
            // ไฟล์แรกขึ้นจอทันที ที่ตามมาค่อยรวมเป็นชุด
            let mut wait = Duration::ZERO;
            while let Ok(first) = rx.recv() {
                let mut batch = vec![first];
                let until = Instant::now() + wait;
                while let Ok(more) =
                    rx.recv_timeout(until.saturating_duration_since(Instant::now()))
                {
                    batch.push(more);
                }
                wait = GATHER;
                if let Err(why) = on(batch) {
                    next.store(todo.len(), Ordering::SeqCst);
                    return Err(why);
                }
            }
            Ok(())
        })
    }

    /// อ่านไฟล์แปลกแล้วโค้ดล้ม นับเป็นอ่านไม่ได้ ไฟล์อื่นอ่านต่อ
    fn read_one(&self, path: &str) -> Result<Arc<SourceInfo>, String> {
        let read = || self.sources.read(&*self.host, path);
        catch_unwind(AssertUnwindSafe(read))
            .unwrap_or_else(|_| Err("โปรแกรมทำงานผิดพลาดตอนอ่านไฟล์นี้".into()))
    }

    pub(super) fn keep(&self, batch: &[Read]) -> Result<(), String> {
        self.learn(|g| {
            let mut known = HashSet::new();
            for (id, read) in batch {
                if let Some(item) = g.item(id) {
                    item.learn(read);
                    known.insert(id.clone());
                }
            }
            known
        })
    }
}

impl EncodeItem {
    fn unfinished(&self) -> bool {
        matches!(self.state, EncodeState::Wait | EncodeState::Work)
    }

    pub(super) fn unread(&self) -> bool {
        self.source.is_none() && self.bad.is_none()
    }

    fn learn(&mut self, read: &Result<Arc<SourceInfo>, String>) {
        match read {
            Ok(info) => {
                self.source = serde_json::to_value(&**info).ok();
                self.bad = None;
            }
            Err(why) => {
                self.source = None;
                self.bad = Some(why.clone());
            }
        }
        // แทร็กของเรื่องที่เริ่มทำไปแล้วต้องตรงกับที่ทำอยู่จริง
        if self.state != EncodeState::Work {
            auto_tracks(self);
        }
    }
}

fn new_item(f: AddFile, recipe: &Recipe) -> EncodeItem {
    let title = f.title.filter(|t| !t.trim().is_empty());
    EncodeItem {
        id: format!("enc-{}", unique()),
        title: title.unwrap_or_else(|| stem(&f.path)),
        preset: recipe.preset.clone(),
        preset_name: recipe.preset_name.clone(),
        movie: f.movie,
        adult: f.adult.unwrap_or(false),
        added: crate::grab::now_ms(),
        job: EncodeJob {
            src: f.path,
            out_dir: recipe.out.clone(),
            spec: recipe.spec.clone(),
            cut: f.cut,
            ..EncodeJob::default()
        },
        ..EncodeItem::default()
    }
}

pub(super) fn stem(path: &str) -> String {
    let path = Path::new(path);
    let name = path.file_stem().or_else(|| path.file_name());
    name.unwrap_or_default().to_string_lossy().into()
}

/// ไฟล์เดียวกันช่วงเดียวกันได้ข้อความเดียวกัน · Windows ไม่แยกตัวใหญ่ตัวเล็กในที่อยู่
fn same_work(path: &str, cut: Option<[f64; 2]>) -> String {
    format!("{} {cut:?}", path.replace('/', "\\").to_lowercase())
}

/// โฟลเดอร์แตกเป็นไฟล์วิดีโอข้างในทุกชั้น · ไฟล์ที่ผู้ใช้เลือกเองรับทุกนามสกุล อ่านไม่ได้แถวนั้นบอกเหตุผลเอง
pub(super) fn expand(files: Vec<AddFile>) -> Vec<AddFile> {
    let mut out = vec![];
    for f in files {
        let path = Path::new(&f.path);
        if path.is_dir() {
            let mut inside = vec![];
            videos_in(path, true, &mut inside);
            out.extend(inside.into_iter().map(|path| AddFile {
                path,
                adult: f.adult,
                ..AddFile::default()
            }));
        } else if !unfinished(&path.file_name().unwrap_or_default().to_string_lossy()) {
            out.push(f);
        }
    }
    out
}

/// ไฟล์ก่อนโฟลเดอร์ย่อย เรียงตามชื่อ · ข้ามโฟลเดอร์ที่ชั้นวางข้าม (ไฟล์เดิม แยกไฟล์) และไม่ตามทางลัดของ Windows ที่วนกลับมาเองได้
/// deep เป็นเท็จคือไม่ลงโฟลเดอร์ย่อย
pub fn videos_in(dir: &Path, deep: bool, out: &mut Vec<String>) {
    let Ok(list) = std::fs::read_dir(dir) else {
        return;
    };
    let mut all: Vec<_> = list
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            Some((e.file_type().ok()?.is_dir(), name, e.path()))
        })
        .filter(|(_, name, _)| !unfinished(name))
        .collect();
    all.sort_by_key(|(is_dir, name, _)| (*is_dir, name.to_lowercase()));
    for (is_dir, name, path) in all {
        if is_dir {
            if deep && !is_skipped_dir(&name) {
                videos_in(&path, deep, out);
            }
        } else if path.extension().is_some_and(|e| {
            let e = e.to_string_lossy();
            ACCEPTED.iter().any(|a| a.eq_ignore_ascii_case(&e))
        }) {
            out.push(path.to_string_lossy().into());
        }
    }
}

/// ไฟล์หรือโฟลเดอร์ที่งานของโปรแกรมกำลังเขียนอยู่ ชื่อ.partial ชื่อ.partial.mkv หรือ ชื่อ.partial-เลข
/// ดูแค่ท้ายชื่อ หนังที่ชื่อมีคำว่า partial กลางชื่อยังใส่ได้
fn unfinished(name: &str) -> bool {
    name.rsplit_once(".partial").is_some_and(|(_, rest)| {
        let number = |r: &str| !r.is_empty() && r.bytes().all(|b| b.is_ascii_digit());
        rest.is_empty()
            || rest.strip_prefix('-').is_some_and(number)
            || rest.strip_prefix('.').is_some_and(|ext| !ext.contains('.'))
    })
}

#[cfg(test)]
#[path = "intake_tests.rs"]
mod tests;
