//! เฝ้าโฟลเดอร์ ไฟล์หนังที่เขียนเสร็จแล้วเข้าคิว encode เอง (แผน encode ชั้น 5.4 · BUGS ข้อ 1171)
//! ไล่ดูรายชื่อเป็นรอบ ไม่ใช้เหตุการณ์ของ Windows เพราะโฟลเดอร์บนเครือข่ายกับไดรฟ์ที่ถอดเสียบไม่ส่งมาให้ · ไม่มีโฟลเดอร์ที่เปิดเฝ้าก็ไม่แตะดิสก์เลย
//! 🔴 ไฟล์ที่โปรแกรมแปลงเองห้ามวนกลับเข้าคิว ถามจากรายการไฟล์ที่แปลงแล้วก่อนใส่ทุกครั้ง
use std::collections::HashMap;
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
    /// ไฟล์นี้โปรแกรมแปลงเอง
    fn ours(&self, file: &str) -> Result<bool, String>;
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
                Ok(some) => added |= some,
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
    ) -> Result<bool, String> {
        let files = world.list(&folder.dir, folder.sub)?;
        let waiting = self.waiting.entry(folder.id.clone()).or_default();
        let ripe = keep.read(|s| waiting.ripe(&files, &s.seen, now, &|f| world.free(f)))?;
        if ripe.is_empty() {
            return Ok(false);
        }
        let mut new = vec![];
        for (file, _) in &ripe {
            if !world.ours(file)? {
                new.push(file.clone());
            }
        }
        let count = if new.is_empty() {
            0
        } else {
            world.queue(folder, &new)?
        };
        // จำหลังใส่คิวได้แล้ว ใส่ไม่ได้รอบหน้าลองใหม่
        keep.edit(|s| {
            s.seen.extend(ripe.iter().map(|(f, shape)| mark(f, *shape)));
            if let Some(kept) = s.folders.iter_mut().find(|f| f.id == folder.id) {
                kept.added = kept.added.saturating_add(count);
            }
            Ok(())
        })?;
        Ok(count > 0)
    }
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
