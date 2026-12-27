//! ของจริงของตัวเฝ้าโฟลเดอร์ ดิสก์ คิว และหน้าจอ (BUGS ข้อ 1171) · คู่กับของปลอมใน watch_tests.rs
use std::collections::{HashMap, HashSet};
use std::io::{Read, Seek, SeekFrom};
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
use crate::vencode::spec::EncodeResult;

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

/// ช่องที่ดู กับจำนวนจุดที่ดูทั่วไฟล์ · อ่านรวม 16 MB ต่อไฟล์ ครั้งเดียว
const GAP: usize = 64 << 10;
const SPOTS: u64 = 256;

/// มีช่องที่เป็นศูนย์ล้วน · โปรแกรมโหลดทอร์เรนต์จองที่เต็มขนาดไว้ก่อน ชิ้นที่ยังไม่โหลดเป็นศูนย์ยาวตั้งแต่ร้อยกว่า KB
/// ภาพกับเสียงที่บีบแล้วไม่มีศูนย์ติดกันยาวขนาดนี้
fn has_gap(film: &mut (impl Read + Seek)) -> std::io::Result<bool> {
    let size = film.seek(SeekFrom::End(0))?;
    let Some(last) = size.checked_sub(GAP as u64) else {
        return Ok(false);
    };
    let mut block = vec![0; GAP];
    for spot in 0..SPOTS {
        film.seek(SeekFrom::Start(last / (SPOTS - 1) * spot))?;
        film.read_exact(&mut block)?;
        if block.iter().all(|b| *b == 0) {
            return Ok(true);
        }
    }
    Ok(false)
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

    fn ours(&self, files: &[(String, Shape)]) -> Result<HashSet<String>, String> {
        let queue = self.queue();
        let items = queue.view().items;
        let all = history::all(&queue.history())?;
        let now = items.iter().filter_map(|i| i.result.as_ref());
        let now = now.flat_map(EncodeResult::files);
        let then = all.iter().flat_map(|e| {
            let main = (Path::new(&e.path), e.result.size);
            std::iter::once(main).chain(e.result.files())
        });
        let made: Vec<(&Path, u64)> = now.chain(then).collect();
        let is_ours =
            |(file, shape): &&(String, Shape)| made.iter().any(|m| is_made(file, shape.size, *m));
        let known = files.iter().filter(is_ours);
        Ok(known.map(|(file, _)| file.clone()).collect())
    }

    fn whole(&self, file: &str) -> bool {
        // อ่านไม่ได้ ให้คิวเป็นคนบอกเหตุ
        std::fs::File::open(file)
            .and_then(|mut f| has_gap(&mut f))
            .map_or(true, |gap| !gap)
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
