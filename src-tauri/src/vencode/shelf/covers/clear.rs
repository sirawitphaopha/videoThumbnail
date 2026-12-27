//! ลบปกขนาดเต็มที่เก็บไว้ (BUGS ข้อ 1105 · รายงานข้อ 14.13.8) · ลงถังขยะของ Windows เท่านั้น บางรูปเหลืออยู่ที่นี่ที่เดียวเพราะหนังถูกลบไปแล้ว
//! ย้ายรูปที่จะลบกับรายการเดิมเข้าโฟลเดอร์เดียวแล้วส่งลงถังทีเดียว พันรูปไม่ต้องสั่งพันครั้ง กู้คืนได้ครบทั้งรูปและรายการ
use std::collections::HashSet;
use std::path::{Path, PathBuf};

use super::super::super::history::Encoded;
use super::super::key;
use super::super::presence::{Ask, Away};
use super::{Covers, Kept, KeptFilm, encoded_id};
use crate::app::library::Movie;
use crate::cover::poster_image::unique;

/// หนังกับรายการที่ยังใช้ปกอยู่
pub struct Alive {
    ids: HashSet<String>,
    paths: HashSet<String>,
}

impl Alive {
    pub fn of(movies: &[Movie], encoded: &[Encoded]) -> Self {
        let films = movies.iter().map(|m| (m.id.clone(), &m.path));
        let sources = encoded
            .iter()
            .map(|e| (e.movie.clone().unwrap_or_default(), &e.src));
        let made = encoded.iter().map(|e| (encoded_id(&e.id), &e.path));
        let (ids, paths): (HashSet<_>, HashSet<_>) = films
            .chain(sources)
            .chain(made)
            .map(|(id, path)| (id, key(path)))
            .unzip();
        Self { ids, paths }
    }

    fn uses(&self, film: &KeptFilm) -> bool {
        self.ids.contains(&film.id) || self.paths.contains(&key(&film.path))
    }
}

type Trash<'a> = &'a dyn Fn(&Path) -> Result<(), String>;

const DOOMED: &str = "ปกเต็มที่ลบ-";
const LISTS: [&str; 2] = ["index.json", "index.json.bak"];

impl Covers {
    /// ลบเฉพาะรูปที่ไม่มีทั้งหนังและรายการใช้ · เอาโฟลเดอร์ออกจากชั้นชั่วคราวหนังยังอยู่บนดิสก์ และไดรฟ์ที่ถอดอยู่ดูไม่ได้ว่าหนังยังอยู่ไหม จึงเก็บไว้ทั้งสองแบบ
    pub fn clear_unused(&self, alive: &Alive, ask: Ask, trash: Trash) -> Result<(), String> {
        let _held = self.hold();
        let kept = self.kept()?;
        let (mut stays, unsure): (Vec<_>, Vec<_>) =
            kept.films.into_iter().partition(|f| alive.uses(f));
        let made = encoded_id("");
        let films: Vec<KeptFilm> = unsure
            .into_iter()
            .filter(|f| !f.id.starts_with(&made))
            .collect();
        let seen = ask(films.iter().map(|f| PathBuf::from(&f.path)).collect());
        let gone = |f: &KeptFilm| seen.get(Path::new(&f.path)) == Some(&Away::Gone);
        stays.extend(films.into_iter().filter(|f| !gone(f)));
        let used: HashSet<&str> = stays
            .iter()
            .flat_map(|f| f.covers.iter().map(|c| c.file.as_str()))
            .collect();
        let mut unused: Vec<String> = self.pictures().into_keys().collect();
        unused.retain(|name| !used.contains(name.as_str()));
        if unused.is_empty() {
            return Ok(());
        }
        let left = Kept {
            off: kept.off,
            films: stays,
        };
        self.throw(unused, left, trash)
    }

    /// ลบทั้งหมดแล้วปิดการเก็บ ไม่งั้นเปิดโปรแกรมครั้งหน้าก็เก็บกลับมาเต็มที่เดิม · รายการที่อ่านไม่ได้ก็ลบได้ เป็นทางเริ่มใหม่
    pub fn clear_all(&self, trash: Trash) -> Result<(), String> {
        let _held = self.hold();
        let all = self.pictures().into_keys().collect();
        let left = Kept {
            off: true,
            films: vec![],
        };
        self.throw(all, left, trash)
    }

    /// ทำไม่สำเร็จขั้นไหน รูปกับรายการกลับที่เดิมทั้งหมด
    fn throw(&self, pictures: Vec<String>, left: Kept, trash: Trash) -> Result<(), String> {
        let bin = self.dir().join(format!("{DOOMED}{}", unique()));
        let cannot = |e: std::io::Error| format!("ย้ายปกที่จะลบไม่ได้ {e}");
        std::fs::create_dir_all(&bin).map_err(cannot)?;
        let lists = LISTS.map(String::from);
        let lists = lists.into_iter().filter(|n| self.dir().join(n).exists());
        let moved = pictures
            .into_iter()
            .chain(lists)
            .try_for_each(|name| std::fs::rename(self.dir().join(&name), bin.join(&name)))
            .map_err(cannot);
        let done = moved
            .and_then(|()| self.change(|kept| *kept = left))
            .and_then(|()| trash(&bin));
        if done.is_err() {
            self.bring_back();
        }
        done
    }

    /// เอาของในโฟลเดอร์ที่ยังไม่ลงถังขยะกลับที่เดิม รูปที่มีอยู่แล้วไม่ทับ
    /// รายการในโฟลเดอร์คือของก่อนลบ ยังลบไม่เสร็จจึงใช้ตัวนั้นแทนรายการใหม่ ไฟดับพอดีแล้วรูปยังรู้ว่าเป็นของเรื่องไหน (AUDIT encode ข้อ 87)
    pub(super) fn bring_back(&self) {
        let entries = std::fs::read_dir(self.dir())
            .into_iter()
            .flatten()
            .flatten();
        for bin in entries.filter(|e| e.file_name().to_string_lossy().starts_with(DOOMED)) {
            for item in std::fs::read_dir(bin.path())
                .into_iter()
                .flatten()
                .flatten()
            {
                let home = self.dir().join(item.file_name());
                let list = LISTS.iter().any(|name| item.file_name() == *name);
                if home.exists() && !list {
                    let _ = std::fs::remove_file(item.path());
                } else {
                    let _ = std::fs::rename(item.path(), home);
                }
            }
            // เหลือของที่ย้ายไม่ได้ โฟลเดอร์ลบไม่ออก รอบหน้าลองใหม่
            let _ = std::fs::remove_dir(bin.path());
        }
    }
}

#[cfg(test)]
#[path = "clear_tests.rs"]
mod tests;
