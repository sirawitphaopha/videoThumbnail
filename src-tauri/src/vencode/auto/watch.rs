//! เฝ้าโฟลเดอร์ ไฟล์หนังที่เขียนเสร็จแล้วเข้าคิว encode เอง (แผน encode ชั้น 5.4 · BUGS ข้อ 1171)
//! ไล่ดูรายชื่อเป็นรอบ ไม่ใช้เหตุการณ์ของ Windows เพราะโฟลเดอร์บนเครือข่ายกับไดรฟ์ที่ถอดเสียบไม่ส่งมาให้ · ไม่มีโฟลเดอร์ที่เปิดเฝ้าก็ไม่แตะดิสก์เลย
//! ไฟล์ที่ยังมีช่องว่างยาว ๆ คือโหลดทอร์เรนต์ไม่ครบแล้วหยุดไว้ บอกแล้วไม่ใส่คิว (BUGS ข้อ 1271 · AUDIT encode ข้อ 88)
//! 🔴 ไฟล์ที่โปรแกรมแปลงเองห้ามวนกลับเข้าคิว ถามจากรายการไฟล์ที่แปลงแล้วก่อนใส่ทุกครั้ง
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::Arc;
use std::time::{Duration, Instant};

use super::keep::{Folder, Keep};
use super::ripe::{Shape, Waiting, mark};

/// มีไฟล์รอให้นิ่ง ดูถี่ · ไม่มีดูห่าง
const SOON: Duration = Duration::from_secs(2);
const LATER: Duration = Duration::from_secs(15);

/// ของนอกตัวเฝ้า ของจริงอยู่ real.rs
pub trait World: Send + 'static {
    /// ไฟล์หนังในโฟลเดอร์ เปิดโฟลเดอร์ไม่ได้คืนเหตุผล
    fn list(&self, dir: &str, sub: bool) -> Result<Vec<(String, Shape)>, String>;
    /// เปิดอ่านได้และไม่มีใครเขียนอยู่
    fn free(&self, file: &str) -> bool;
    /// ไฟล์ไหนในชุดนี้โปรแกรมแปลงเอง แม้ย้ายหรือเปลี่ยนชื่อแล้ว ถามทีเดียวทั้งชุด
    fn ours(&self, files: &[(String, Shape)]) -> Result<HashSet<String>, String>;
    /// โหลดมาครบ ไม่มีช่องที่จองที่ไว้แล้วยังว่าง
    fn whole(&self, file: &str) -> bool;
    /// เลขประจำไฟล์ ไดรฟ์ที่ไม่มีให้คืน None
    fn id(&self, file: &str) -> Option<String>;
    /// ผู้ใช้เปลี่ยนชื่อไฟล์ที่เคยใส่คิวไปแล้ว
    fn renamed(&self, from: &str, to: &str);
    /// ใส่คิวตามค่าของโฟลเดอร์ และเริ่มถ้าตั้งไว้ คืนจำนวนที่ใส่จริง
    fn queue(&self, folder: &Folder, files: &[String]) -> Result<u32, String>;
    fn closing(&self) -> bool;
    /// ที่ขึ้นบนจอเปลี่ยน · เหตุที่เฝ้าไม่ได้ของแต่ละโฟลเดอร์
    fn changed(&self, trouble: &HashMap<String, String>);
}

#[derive(Default)]
pub struct Rounds {
    waiting: HashMap<String, Waiting>,
    trouble: HashMap<String, String>,
    /// ไฟล์ที่ถามเลขประจำไฟล์แล้วไม่มีให้ ไม่ถามซ้ำทุกรอบ
    nameless: HashSet<String>,
    /// ไฟล์ที่ดูแล้วยังโหลดไม่ครบ ไม่อ่านซ้ำจนกว่าไฟล์จะเปลี่ยน
    halves: HashSet<String>,
    /// ใส่คิวหรือข้ามไปแล้วแต่จดไม่ลง ต่อโฟลเดอร์ · ยังจดไม่ได้ไม่ใส่คิวเพิ่ม ไม่งั้นเรื่องเดิมถูกแปลงซ้ำทุกครั้งที่รอบก่อนเสร็จ
    unsaved: HashMap<String, Done>,
}

/// ที่ทำไปแล้วหนึ่งรอบ รอจดลงไฟล์
#[derive(Default)]
struct Done {
    marks: Vec<String>,
    added: u32,
}

/// โฟลเดอร์หนึ่งหลังดูแล้ว
#[derive(Default)]
struct Look {
    added: bool,
    /// เรื่องที่ควรรู้แม้เฝ้าต่อได้
    note: Option<String>,
}

impl Rounds {
    /// หนึ่งรอบ คืนเวลาที่ควรพักก่อนรอบหน้า
    pub fn once(&mut self, keep: &Keep, world: &dyn World, now: Instant) -> Duration {
        let folders = keep
            .read(|s| {
                s.folders
                    .iter()
                    .filter(|f| f.on)
                    .cloned()
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();
        self.waiting
            .retain(|id, _| folders.iter().any(|f| &f.id == id));
        let before = std::mem::take(&mut self.trouble);
        let mut added = false;
        for folder in &folders {
            match self.look(folder, keep, world, now) {
                Ok(look) => {
                    added |= look.added;
                    if let Some(note) = look.note {
                        self.trouble.insert(folder.id.clone(), note);
                    }
                }
                Err(why) => {
                    self.trouble.insert(folder.id.clone(), why);
                }
            }
        }
        if added || before != self.trouble {
            world.changed(&self.trouble);
        }
        if self.waiting.values().all(Waiting::is_empty) {
            LATER
        } else {
            SOON
        }
    }

    fn look(
        &mut self,
        folder: &Folder,
        keep: &Keep,
        world: &dyn World,
        now: Instant,
    ) -> Result<Look, String> {
        self.remember(folder, keep)?;
        let mut files = world.list(&folder.dir, folder.sub)?;
        let half = |(file, shape): &(String, Shape)| self.halves.contains(&mark(file, *shape));
        let mut halves: Vec<_> = files.extract_if(.., |f| half(f)).collect();
        self.learn(&files, keep, world)?;
        let waiting = self.waiting.entry(folder.id.clone()).or_default();
        let ripe = keep.read(|s| waiting.ripe(&files, &s.seen, now, &|f| world.free(f)))?;
        let ours = if ripe.is_empty() {
            HashSet::new()
        } else {
            world.ours(&ripe)?
        };
        let (mut new, mut done) = (vec![], Done::default());
        for (file, shape) in &ripe {
            let id = world.id(file);
            let old = keep.read(|s| {
                let old = s.old_name(&folder.dir, file, *shape, id.as_deref()?);
                old.map(str::to_string)
            })?;
            if let Some(old) = old {
                world.renamed(&old, file);
            } else if !ours.contains(file) {
                if !world.whole(file) {
                    self.halves.insert(mark(file, *shape));
                    halves.push((file.clone(), *shape));
                    continue;
                }
                new.push(file.clone());
            }
            done.marks.push(mark(file, *shape));
        }
        if !new.is_empty() {
            done.added = world.queue(folder, &new)?;
        }
        let look = Look {
            added: done.added > 0,
            note: unfinished(&halves),
        };
        // จำหลังใส่คิวได้แล้ว ใส่ไม่ได้รอบหน้าลองใหม่
        self.unsaved.insert(folder.id.clone(), done);
        self.remember(folder, keep)?;
        Ok(look)
    }

    /// จดที่ทำไปแล้วลงไฟล์ จดไม่ได้เก็บไว้ลองรอบหน้า
    fn remember(&mut self, folder: &Folder, keep: &Keep) -> Result<(), String> {
        let Some(done) = self.unsaved.get(&folder.id) else {
            return Ok(());
        };
        if !done.marks.is_empty() {
            keep.edit(|s| {
                s.saw(&done.marks);
                if let Some(kept) = s.folders.iter_mut().find(|f| f.id == folder.id) {
                    kept.added = kept.added.saturating_add(done.added);
                }
                Ok(())
            })?;
        }
        self.unsaved.remove(&folder.id);
        Ok(())
    }

    /// จำเลขประจำไฟล์ของไฟล์ที่เห็นแล้ว เปลี่ยนชื่อเมื่อไหร่จะได้รู้ว่าเป็นไฟล์เดิม
    fn learn(
        &mut self,
        files: &[(String, Shape)],
        keep: &Keep,
        world: &dyn World,
    ) -> Result<(), String> {
        let unknown: Vec<(&String, String)> = keep.read(|s| {
            let marks = files.iter().map(|(file, shape)| (file, mark(file, *shape)));
            let missing = |m: &String| s.seen.contains(m) && !s.ids.contains_key(m);
            marks
                .filter(|(_, m)| missing(m) && !self.nameless.contains(m))
                .collect()
        })?;
        let mut ids = HashMap::new();
        for (file, mark) in unknown {
            if let Some(id) = world.id(file) {
                ids.insert(mark, id);
            } else {
                self.nameless.insert(mark);
            }
        }
        if ids.is_empty() {
            return Ok(());
        }
        keep.edit(|s| {
            s.ids.extend(ids);
            Ok(())
        })
    }
}

fn unfinished(halves: &[(String, Shape)]) -> Option<String> {
    let (first, _) = halves.first()?;
    let name = Path::new(first).file_name()?.to_string_lossy();
    let more = match halves.len() - 1 {
        0 => String::new(),
        n => format!(" กับอีก {n} ไฟล์"),
    };
    Some(format!(
        "ยังไม่ใส่คิว {name}{more} เพราะข้างในมีช่องว่าง น่าจะยังโหลดไม่ครบ โหลดครบแล้วใส่คิวให้เอง"
    ))
}

pub fn walk(keep: &Arc<Keep>, world: &dyn World) {
    let mut rounds = Rounds::default();
    while !world.closing() {
        let rest = rounds.once(keep, world, Instant::now());
        keep.rest(rest);
    }
}

#[cfg(test)]
#[path = "watch_tests.rs"]
mod tests;
