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
use crate::vencode::history;
use crate::vencode::queue::{AddFile, Queue, Recipe, videos_in};

pub struct Real(pub AppHandle);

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
        let shape = |file: String| {
            let about = std::fs::metadata(&file).ok()?;
            let time = about.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
            let shape = Shape {
                size: about.len(),
                time: i64::try_from(time.as_millis()).ok()?,
            };
            Some((file, shape))
        };
        Ok(files.into_iter().filter_map(shape).collect())
    }

    fn free(&self, file: &str) -> bool {
        no_writer(Path::new(file))
    }

    fn ours(&self, file: &str) -> Result<bool, String> {
        let same = |made: &Path| {
            made.to_string_lossy().eq_ignore_ascii_case(file)
                || made.to_string_lossy().to_lowercase() == file.to_lowercase()
        };
        let queue = self.queue();
        let made_now = queue.view().items.iter().any(|i| {
            let made = i.result.as_ref();
            made.is_some_and(|r| r.files().any(|(f, _)| same(f)))
        });
        if made_now {
            return Ok(true);
        }
        let all = history::all(&queue.history())?;
        Ok(all
            .iter()
            .any(|e| same(Path::new(&e.path)) || e.result.files().any(|(f, _)| same(f))))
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
