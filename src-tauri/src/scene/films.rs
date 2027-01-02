//! ฉากนี้เป็นของหนังไฟล์ไหนตอนนี้ (BUGS ข้อ 1112)
//! เลขเรื่องตรงก่อน แล้วที่อยู่ตรง แล้วชื่อไฟล์กับขนาดตรงกันทั้งคู่ ซึ่งคือไฟล์ที่ถูกย้าย · ไฟล์ยังอยู่ที่เดิมไม่ไปต่อกับไฟล์อื่น
//! ตรงกันสองไฟล์ขึ้นไปไม่เดา บอกหน้าจอว่ามีไฟล์ไหนบ้าง
//! 🔴 เรื่องที่หายจากชั้นย้ายไปอยู่ parked ของคลัง ที่นั่นรู้ที่อยู่ล่าสุดของเลขเรื่องนั้น ต้องดูทั้งสองที่
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::PathBuf;

use super::saved::Scene;
use super::{edit::file_name, key};
use crate::app::library::Movie;
use crate::app::store::Settings;
use crate::vencode::shelf::presence::{Ask, Away};

/// หนังหนึ่งไฟล์ เฉพาะที่ระบบฉากใช้
#[derive(Clone, Debug, PartialEq)]
pub struct Film {
    /// ไม่มีคือไฟล์ที่ไม่ได้อยู่บนชั้น
    pub id: Option<String>,
    pub path: String,
    pub size: u64,
    /// 0 คือไม่รู้
    pub duration: f64,
    pub title: String,
    pub adult: bool,
    /// อ่านโฟลเดอร์ครั้งล่าสุดแล้วไม่เจอ
    pub missing: bool,
}

/// ไฟล์ที่จำไว้ กำลังหาว่าเป็นของเรื่องไหนตอนนี้ · ฉากกับแท็กของเรื่อง (filmtag/) ใช้ทางเดียวกัน
pub struct Sought<'a> {
    pub movie: Option<&'a str>,
    pub path: &'a str,
    pub size: u64,
    /// 0 คือไม่รู้
    pub duration: f64,
}

impl<'a> From<&'a Scene> for Sought<'a> {
    fn from(scene: &'a Scene) -> Self {
        Self {
            movie: scene.movie.as_deref(),
            path: &scene.file.path,
            size: scene.file.size,
            duration: scene.file.duration,
        }
    }
}

/// เรื่องของฉากหนึ่งฉาก
#[derive(Debug, PartialEq)]
pub struct Home<'a> {
    pub film: Option<&'a Film>,
    /// ที่อยู่ล่าสุดที่รู้ แม้หาไฟล์ไม่เจอ
    pub path: String,
    pub unsure: Vec<String>,
}

/// เรื่องไหนอยู่คลังไหน กฎเดียวกับ src/lib/adultScope.ts
pub struct Sides {
    /// โฟลเดอร์ที่ลึกกว่ามาก่อน โฟลเดอร์ที่ตั้งไว้ทั้งสองคลังเป็นของคลังผู้ใหญ่
    roots: Vec<(String, bool)>,
    labels: BTreeMap<String, String>,
}

impl Sides {
    pub fn of(set: &Settings) -> Self {
        let clean = |folder: &String| key(folder).trim_end_matches('\\').to_string();
        let normal = set.folders.iter().map(|f| (clean(f), false));
        let adult = set.adult_folders.iter().map(|f| (clean(f), true));
        let mut roots: Vec<_> = normal.chain(adult).filter(|r| !r.0.is_empty()).collect();
        roots.sort_by_key(|(folder, adult)| std::cmp::Reverse((folder.len(), *adult)));
        Self {
            roots,
            labels: set.jav_scope_override.clone(),
        }
    }

    fn folder(&self, path: &str) -> Option<bool> {
        let path = key(path);
        let inside = |root: &str| path.strip_prefix(root).is_some_and(|p| p.starts_with('\\'));
        let found = self.roots.iter().find(|(root, _)| inside(root));
        found.map(|(_, adult)| *adult)
    }

    /// ไฟล์นี้อยู่ในโฟลเดอร์ของคลังผู้ใหญ่ไหม
    pub fn file(&self, path: &str) -> bool {
        self.folder(path).unwrap_or(false)
    }

    /// อยู่คลังผู้ใหญ่ไหม
    pub fn movie(&self, m: &Movie) -> bool {
        match self.labels.get(&m.id).map(String::as_str) {
            Some("adult") => return true,
            Some("regular") => return false,
            _ => {}
        }
        if let Some(made) = &m.encode {
            return made.adult;
        }
        let root = || self.folder(&format!("{}\\", m.root.trim_end_matches(['\\', '/'])));
        self.folder(&m.path).or_else(root).unwrap_or(false)
    }
}

pub struct Films {
    list: Vec<Film>,
    by_id: HashMap<String, usize>,
    by_path: HashMap<String, usize>,
    /// ชื่อไฟล์กับขนาด
    by_look: HashMap<(String, u64), Vec<usize>>,
    /// เลขเรื่องที่หายจากชั้น กับที่อยู่ล่าสุด
    gone: HashMap<String, String>,
    sides: Sides,
}

fn look_of(path: &str, size: u64) -> (String, u64) {
    (key(&file_name(path)), size)
}

impl Films {
    pub fn of(movies: &[Movie], set: &Settings) -> Self {
        let sides = Sides::of(set);
        let mut films = Self {
            list: Vec::with_capacity(movies.len() + 1),
            by_id: HashMap::new(),
            by_path: HashMap::new(),
            by_look: HashMap::new(),
            gone: HashMap::new(),
            sides,
        };
        for m in movies {
            films.put(Film {
                id: Some(m.id.clone()),
                path: m.path.clone(),
                size: m.size,
                duration: m.duration.unwrap_or(0.0),
                title: m.name.clone(),
                adult: films.sides.movie(m),
                missing: m.missing,
            });
        }
        films
    }

    /// เรื่องที่หายจากชั้นแล้ว รู้แค่ที่อยู่ล่าสุด
    pub fn with_gone(mut self, parked: &[Movie]) -> Self {
        self.gone = parked
            .iter()
            .map(|p| (p.id.clone(), p.path.clone()))
            .collect();
        self
    }

    fn put(&mut self, film: Film) {
        let at = self.list.len();
        if let Some(id) = &film.id {
            self.by_id.insert(id.clone(), at);
        }
        self.by_path.insert(key(&film.path), at);
        let look = look_of(&film.path, film.size);
        self.by_look.entry(look).or_default().push(at);
        self.list.push(film);
    }

    /// ไฟล์ที่กำลังดูอยู่แต่ไม่ได้อยู่บนชั้น
    pub fn with_guest(mut self, path: &str, size: u64) -> Self {
        self.welcome(path, size);
        self
    }

    /// ไฟล์ที่ไม่ได้อยู่บนชั้นเข้ามาอยู่ในตารางด้วย อยู่แล้วไม่ทำอะไร
    pub fn welcome(&mut self, path: &str, size: u64) {
        if !self.by_path.contains_key(&key(path)) {
            let name = file_name(path);
            let title = name
                .rsplit_once('.')
                .map_or(name.as_str(), |(stem, _)| stem);
            self.put(Film {
                id: None,
                path: path.to_string(),
                size,
                duration: 0.0,
                title: title.to_string(),
                adult: self.sides.folder(path).unwrap_or(false),
                missing: false,
            });
        }
    }

    /// ทุกเรื่องบนชั้น เรื่องที่เลขหรือที่อยู่ซ้ำกันเหลือตัวหลัง
    pub fn shelf(self) -> Vec<Film> {
        let kept = |(at, film): &(usize, Film)| {
            film.id.as_ref().and_then(|id| self.by_id.get(id)) == Some(at)
        };
        let all = self.list.into_iter().enumerate();
        all.filter(kept).map(|(_, film)| film).collect()
    }

    fn at(&self, path: &str) -> Option<&Film> {
        self.list.get(*self.by_path.get(&key(path))?)
    }

    /// ไฟล์ที่กำลังดู หน้าจอบอกเลขเรื่องมาด้วยถ้าเปิดจากชั้น · ลำดับเดียวกับ homes
    pub fn of_file(&self, id: Option<&str>, path: &str) -> Option<&Film> {
        self.known(id).or_else(|| self.at(path))
    }

    fn known(&self, id: Option<&str>) -> Option<&Film> {
        self.list.get(*self.by_id.get(id?)?)
    }

    /// เรื่องของทุกฉาก ลำดับตรงกับ scenes · ask ถามดิสก์เฉพาะฉากที่หาเรื่องบนชั้นไม่เจอ
    pub fn homes(&self, scenes: &[Scene], ask: Ask) -> Vec<Home<'_>> {
        self.find(&scenes.iter().map(Sought::from).collect::<Vec<_>>(), ask)
    }

    /// ลำดับตรงกับ sought
    pub fn find(&self, sought: &[Sought], ask: Ask) -> Vec<Home<'_>> {
        let last_seen = |s: &Sought| {
            let moved = s.movie.and_then(|id| self.gone.get(id));
            moved.map_or(s.path, String::as_str).to_string()
        };
        let on_shelf = |s: &Sought| {
            // ไดรฟ์ exFAT เอาเลขของไฟล์ที่ลบแล้วมาให้ไฟล์ใหม่ ต้องขนาด ความยาว หรือชื่อตรงด้วย (BUGS ข้อ 1526)
            let still = |film: &&Film| {
                let size = s.size == 0 || s.size == film.size;
                let long = s.duration > 0.0 && (s.duration - film.duration).abs() <= 0.5;
                size || long
                    || [s.path, &last_seen(s)]
                        .map(|p| key(&file_name(p)))
                        .contains(&key(&file_name(&film.path)))
            };
            let by_id = self.known(s.movie).filter(still);
            by_id
                .or_else(|| self.at(&last_seen(s)))
                .or_else(|| self.at(s.path))
        };
        let lost = sought.iter().filter(|s| on_shelf(s).is_none());
        let places: HashSet<PathBuf> = lost.map(|s| last_seen(s).into()).collect();
        let away = if places.is_empty() {
            HashMap::new()
        } else {
            ask(places)
        };
        let home = |s: &Sought| {
            let path = last_seen(s);
            if let Some(film) = on_shelf(s) {
                return Home::at(film);
            }
            // ไดรฟ์ที่ยังไม่ตอบอาจมีไฟล์อยู่ รอรู้ก่อนค่อยต่อกับไฟล์อื่น
            if matches!(
                away.get(&PathBuf::from(&path)),
                None | Some(Away::No | Away::Slow)
            ) {
                return Home::lost(path, vec![]);
            }
            match self.alike(&path, s.size)[..] {
                [film] => Home::at(film),
                ref many => {
                    let paths = many.iter().map(|f| f.path.clone()).collect();
                    Home::lost(path, paths)
                }
            }
        };
        sought.iter().map(home).collect()
    }

    fn alike(&self, path: &str, size: u64) -> Vec<&Film> {
        if size == 0 {
            return vec![];
        }
        let found = self.by_look.get(&look_of(path, size));
        let found = found.into_iter().flatten();
        found.filter_map(|at| self.list.get(*at)).collect()
    }
}

impl<'a> Home<'a> {
    pub fn at(film: &'a Film) -> Self {
        Self {
            film: Some(film),
            path: film.path.clone(),
            unsure: vec![],
        }
    }

    pub fn lost(path: String, unsure: Vec<String>) -> Self {
        Self {
            film: None,
            path,
            unsure,
        }
    }
}

#[cfg(test)]
#[path = "films_tests.rs"]
mod tests;
