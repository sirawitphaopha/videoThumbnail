//! ชั้นหนังปลอมของเทสดัชนีบทพูด (BUGS ข้อ 1112 แผน encode ชั้น 2.6) · ไฟล์อยู่บนดิสก์จริง ตัวอ่านซับเป็นของปลอม
//! เนื้อไฟล์หนังบอกว่าอ่านแล้วได้อะไร image ซับภาพ fail เสีย later เครื่องแน่น boom ตัวแกะล้ม นอกนั้นใช้ซับข้างหนัง
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use super::index::{Index, News, World};
use super::read::{Kind, Line, Origin, Told};
use super::search::{Ask, Found};
use super::source::{Print, beside_path};
use crate::app::testkit::TempDir;
use crate::scene::films::Film;

pub struct Fake {
    pub dir: TempDir,
    pub films: Mutex<Vec<Film>>,
    pub news: Mutex<Vec<News>>,
    /// ชื่อเรื่องที่ถูกอ่านตามลำดับ
    pub reads: Mutex<Vec<String>>,
    pub slow: Mutex<Option<(String, Duration)>>,
    pub closing: AtomicBool,
}

pub struct Room {
    pub fake: Arc<Fake>,
    pub index: Arc<Index>,
}

impl World for Arc<Fake> {
    fn films(&self) -> Vec<Film> {
        self.films.lock().unwrap().clone()
    }

    fn read(&self, film: &Path, print: &Print) -> Result<Told, String> {
        let name = film.file_stem().unwrap().to_string_lossy().to_string();
        let slow = self.slow.lock().unwrap().clone();
        if let Some((_, wait)) = slow.filter(|slow| slow.0 == name) {
            std::thread::sleep(wait);
        }
        if self.closing() {
            return Err("เทสจบแล้ว".into());
        }
        self.reads.lock().unwrap().push(name);
        let empty = |kind, why: &str| Told {
            kind,
            why: why.into(),
            origins: vec![],
            lines: vec![],
        };
        match std::fs::read_to_string(film).unwrap().as_str() {
            "image" => return Ok(empty(Kind::Image, "")),
            "fail" => return Ok(empty(Kind::Failed, "ไฟล์ซับเสีย")),
            "boom" => panic!("ซับแปลก"),
            "later" => return Err("ffprobe ไม่ตอบภายใน 60 วินาที".into()),
            _ if print.beside.is_empty() => return Ok(empty(Kind::None, "")),
            _ => {}
        }
        let mut told = empty(Kind::Lines, "");
        for (origin, beside) in print.beside.iter().enumerate() {
            told.origins.push(Origin {
                track: 0,
                beside: Some(beside.tail.clone()),
                lang: "tha".into(),
            });
            let text = std::fs::read_to_string(beside_path(film, &beside.tail)).unwrap();
            told.lines
                .extend(text.lines().enumerate().map(|(n, text)| Line {
                    origin,
                    from: n as f64 * 10.0,
                    to: n as f64 * 10.0 + 2.5,
                    text: text.into(),
                }));
        }
        told.lines.sort_by(|a, b| a.from.total_cmp(&b.from));
        Ok(told)
    }

    fn tell(&self, news: News) {
        self.news.lock().unwrap().push(news);
    }

    fn paused(&self) -> bool {
        false
    }

    fn closing(&self) -> bool {
        self.closing.load(Ordering::SeqCst)
    }
}

impl Room {
    pub fn new() -> Self {
        let fake = Arc::new(Fake {
            dir: TempDir::new("find-index"),
            films: Mutex::default(),
            news: Mutex::default(),
            reads: Mutex::default(),
            slow: Mutex::default(),
            closing: AtomicBool::new(false),
        });
        let index = Self::open(&fake);
        Self { fake, index }
    }

    /// เปิดโปรแกรมใหม่กับดัชนีเดิมบนดิสก์
    pub fn open(fake: &Arc<Fake>) -> Arc<Index> {
        let dir = fake.dir.path().join("scene-lines");
        Arc::new(Index::new(&dir, Box::new(fake.clone())))
    }

    pub fn path(&self, title: &str) -> PathBuf {
        self.fake.dir.path().join(format!("{title}.mkv"))
    }

    pub fn write(&self, title: &str, tail: &str, text: &str) {
        std::fs::write(beside_path(&self.path(title), tail), text).unwrap();
    }

    /// ขึ้นชั้นหนึ่งเรื่อง มีซับไทยข้างหนังถ้า lines ไม่ว่าง
    pub fn shelve(&self, title: &str, adult: bool, body: &str, lines: &str) -> String {
        let path = self.path(title);
        std::fs::write(&path, body).unwrap();
        if !lines.is_empty() {
            self.write(title, ".th.srt", lines);
        }
        let path = path.to_string_lossy().to_string();
        let mut films = self.fake.films.lock().unwrap();
        let id = format!("0000abcd-{:04}", films.len());
        films.push(Film {
            id: Some(id),
            path: path.clone(),
            size: 1,
            duration: 100.0,
            title: title.into(),
            adult,
            missing: false,
        });
        path
    }

    pub fn change(&self, title: &str, change: impl FnOnce(&mut Film)) {
        let mut films = self.fake.films.lock().unwrap();
        change(films.iter_mut().find(|f| f.title == title).unwrap());
    }

    pub fn find(&self, q: &str, scope: Option<&str>, adult: bool) -> Found {
        self.index.find(&Ask {
            q: q.into(),
            scope: scope.map(String::from),
            adult,
            limit: 200,
        })
    }

    pub fn news(&self) -> Vec<News> {
        std::mem::take(&mut self.fake.news.lock().unwrap())
    }

    pub fn reads(&self) -> Vec<String> {
        std::mem::take(&mut self.fake.reads.lock().unwrap())
    }

    /// ไฟล์ดัชนีของเรื่องที่ขึ้นชั้นเป็นลำดับที่ n
    pub fn kept_file(&self, side: &str, n: usize) -> PathBuf {
        let dir = self.fake.dir.path().join("scene-lines").join(side);
        dir.join(format!("0000abcd-{n:04}.jsonl"))
    }

    /// ชื่อไฟล์ดัชนีบนดิสก์ของคลังนี้
    pub fn kept(&self, side: &str) -> Vec<String> {
        let dir = self.fake.dir.path().join("scene-lines").join(side);
        let all = std::fs::read_dir(dir).into_iter().flatten().flatten();
        let mut all: Vec<String> = all
            .map(|e| e.file_name().to_string_lossy().to_string())
            .collect();
        all.sort();
        all
    }
}

/// ประโยคของทุกแถวที่เจอ
pub fn texts(found: &Found) -> Vec<String> {
    let text = |hit: &super::search::Hit| hit.parts.iter().map(|p| p.text.as_str()).collect();
    found.hits.iter().map(text).collect()
}
