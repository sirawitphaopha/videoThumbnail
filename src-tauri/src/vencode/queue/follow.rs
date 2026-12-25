//! เรื่องในคิวตามไฟล์ที่เปลี่ยนชื่อ ย้าย ห่อใหม่ หรือถูกแก้จากในโปรแกรม (BUGS ข้อ 1212) · app/moved.rs เป็นคนบอก
//! ไม่ตามแล้วเรื่องที่รออยู่ขึ้นว่าหาไฟล์ไม่เจอ เรื่องที่เสร็จแล้วส่งต้นฉบับลงถังขยะไม่ได้
use std::collections::HashSet;
use std::path::Path;
use std::sync::Arc;

use tauri::{AppHandle, Manager};

use super::intake::stem;
use super::{EncodeItem, Queue};
use crate::app::actlog;
use crate::app::library::id_of;
use crate::app::moved::Pair;
use crate::vencode::shelf::key;
use crate::vencode::spec::EncodeResult;

pub fn followed(app: &AppHandle, pairs: &[Pair]) {
    if let Some(queue) = app.try_state::<Arc<Queue>>()
        && let Err(why) = queue.follow(pairs)
    {
        actlog::note("จดที่อยู่ใหม่ของไฟล์ในคิว encode ไม่ได้", &why);
    }
}

pub fn edited(app: &AppHandle, path: &Path) {
    let Some(queue) = app.try_state::<Arc<Queue>>() else {
        return;
    };
    let size = std::fs::metadata(path).map_err(|e| e.to_string());
    let noted = size.and_then(|m| queue.resized(&path.to_string_lossy(), m.len()));
    if let Err(why) = noted {
        actlog::note("จดขนาดใหม่ของไฟล์ในคิว encode ไม่ได้", &why);
    }
}

impl Queue {
    pub(super) fn follow(self: &Arc<Self>, pairs: &[Pair]) -> Result<(), String> {
        let from: HashSet<String> = pairs.iter().map(|(from, _)| key(from)).collect();
        let ours = |item: &EncodeItem| {
            let made = item.result.iter().flat_map(EncodeResult::files);
            let made = made.map(|(path, _)| path.to_string_lossy());
            let mut places = item.job.reads().map(key).chain(made.map(|p| key(&p)));
            places.any(|place| from.contains(&place))
        };
        if !self.look(|g| g.items.iter().any(ours))? {
            return Ok(());
        }
        self.record(|g| g.items.iter_mut().for_each(|item| item.follow(pairs)))?;
        self.read_missing();
        Ok(())
    }

    /// ไม่จดขนาดใหม่ ด่านก่อนลบต้นฉบับเห็นไฟล์ที่ใส่โปสเตอร์แล้วเป็นไฟล์เสีย
    pub(super) fn resized(&self, path: &str, size: u64) -> Result<(), String> {
        let place = key(path);
        let stale = |item: &EncodeItem| {
            let made = item.result.as_ref();
            made.is_some_and(|made| key(&made.path) == place && made.size != size)
        };
        if !self.look(|g| g.items.iter().any(stale))? {
            return Ok(());
        }
        self.record(|g| {
            for item in g.items.iter_mut().filter(|item| stale(item)) {
                if let Some(made) = &mut item.result {
                    made.size = size;
                }
            }
        })
    }
}

impl EncodeItem {
    fn follow(&mut self, pairs: &[Pair]) {
        for (from, to) in pairs {
            let place = key(from);
            if self.movie.is_some() && key(&self.job.src) == place {
                self.movie = Some(id_of(Path::new(to)));
            }
            let mut read = false;
            for src in self.job.reads_mut().filter(|src| key(src) == place) {
                // ชื่อที่โปรแกรมตั้งให้จากชื่อไฟล์เปลี่ยนตาม ชื่อที่ตั้งเองไม่เปลี่ยน
                if self.title == stem(src) {
                    self.title = stem(to);
                }
                src.clone_from(to);
                read = true;
            }
            if read {
                // ห่อใหม่แล้วแทร็กกับขนาดเปลี่ยนได้ อ่านไฟล์ใหม่
                (self.source, self.bad) = (None, None);
            }
            if let Some(made) = &mut self.result {
                let rest = made.rest.iter_mut().map(|file| &mut file.path);
                let files = std::iter::once(&mut made.path).chain(rest);
                for path in files.filter(|path| key(path) == place) {
                    path.clone_from(to);
                }
            }
        }
    }
}

#[cfg(test)]
#[path = "follow_tests.rs"]
mod tests;
