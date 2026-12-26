//! ของจริงของตัวเฝ้าโฟลเดอร์ ดิสก์ คิว และหน้าจอ (BUGS ข้อ 1171) · คู่กับของปลอมใน watch_tests.rs
use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;
use std::time::UNIX_EPOCH;

use tauri::{AppHandle, Manager};

use super::keep::Folder;
use super::ripe::Shape;
use super::watch::World;
use crate::app::jobs::Jobs;
use crate::app::outfile::no_writer;
use crate::app::winutil::file_id;
use crate::vencode::history;
use crate::vencode::queue::{self, AddFile, Queue, Recipe, videos_in};
use crate::vencode::shelf::key;

pub struct Real(pub AppHandle);

pub(super) fn shape_of(file: &str) -> Option<Shape> {
    let about = std::fs::metadata(file).ok()?;
    let time = about.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    Some(Shape {
        size: about.len(),
        time: i64::try_from(time.as_millis()).ok()?,
    })
}

/// ไฟล์นี้คือไฟล์ที่แปลงแล้วไฟล์นั้น · ที่อยู่เดิมไม่มีไฟล์แล้วและขนาดเท่ากันทุกไบต์ คือไฟล์เดิมที่ผู้ใช้ย้ายหรือเปลี่ยนชื่อ
fn is_made(file: &str, size: u64, (made, made_size): (&Path, u64)) -> bool {
    key(&made.to_string_lossy()) == key(file) || (size == made_size && size > 0 && !made.exists())
}

impl Real {
    fn queue(&self) -> Arc<Queue> {
        self.0.state::<Arc<Queue>>().inner().clone()
    }
}

impl World for Real {
    fn list(&self, dir: &str, sub: bool) -> Result<Vec<(String, Shape)>, String> {
        let root = Path::new(dir);
        std::fs::read_dir(root).map_err(|_| "ไม่เจอโฟลเดอร์นี้ หรือเปิดไม่ได้".to_string())?;
        let mut files = vec![];
        videos_in(root, sub, &mut files);
        let shape = |file: String| shape_of(&file).map(|shape| (file, shape));
        Ok(files.into_iter().filter_map(shape).collect())
    }

    fn free(&self, file: &str) -> bool {
        no_writer(Path::new(file))
    }

    fn ours(&self, file: &str, size: u64) -> Result<bool, String> {
        let queue = self.queue();
        let items = queue.view().items;
        let mut now = items.iter().filter_map(|i| i.result.as_ref());
        if now.any(|r| r.files().any(|made| is_made(file, size, made))) {
            return Ok(true);
        }
        let all = history::all(&queue.history())?;
        Ok(all.iter().any(|e| {
            let main = (Path::new(&e.path), e.result.size);
            let mut made = std::iter::once(main).chain(e.result.files());
            made.any(|made| is_made(file, size, made))
        }))
    }

    fn id(&self, file: &str) -> Option<String> {
        file_id(Path::new(file))
    }

    fn renamed(&self, from: &str, to: &str) {
        queue::followed(&self.0, &[(from.to_string(), to.to_string())]);
    }

    fn queue(&self, folder: &Folder, files: &[String]) -> Result<u32, String> {
        let recipe = Recipe {
            spec: folder.spec.clone(),
            preset: folder.preset.clone(),
            preset_name: folder.preset_name.clone(),
            out: folder.out.clone(),
        };
        let add = |path: &String| AddFile {
            path: path.clone(),
            ..AddFile::default()
        };
        let queue = self.queue();
        let ids = queue
            .add(files.iter().map(add).collect(), &recipe)
            .map_err(|why| why.title)?;
        if folder.start && !ids.is_empty() {
            queue.start_quietly(&ids);
        }
        Ok(u32::try_from(ids.len()).unwrap_or(u32::MAX))
    }

    fn closing(&self) -> bool {
        self.0.state::<Arc<Jobs>>().cancelled()
    }

    fn changed(&self, trouble: &HashMap<String, String>) {
        super::cmds::told(&self.0, trouble);
    }
}

#[cfg(test)]
#[path = "real_tests.rs"]
mod tests;
