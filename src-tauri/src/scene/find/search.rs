//! ตอบคำค้นจากดัชนี ไม่เปิดไฟล์หนัง (BUGS ข้อ 1112 แผน encode ชั้น 2.6 · รูปคำตอบตรงกับ src/lib/api/scene.ts)
//! ในแรมมีแค่ข้อความแบบที่ใช้เทียบ ประโยคเดิมอ่านจากไฟล์ดัชนีเฉพาะเรื่องที่ขึ้นจอ คลังพันเรื่องจึงใช้แรมไม่มากและตอบทันที
//! แบ่งหนังให้ทุกคอร์ช่วยกันค้น
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Instant;

use serde::{Deserialize, Serialize};

use super::fold::{Part, cut, needle, rows};
use super::index::Index;
use super::page::{self, Head};
use super::read::{Kind, Line};
use super::shelf::{Entry, Shelf, Side};
use super::source::beside_path;
use crate::app::lock::LockExt;
use crate::scene::films::Film;
use crate::scene::key;

#[derive(Clone, Debug, Deserialize)]
pub struct Ask {
    pub q: String,
    /// ที่อยู่หนังคือเรื่องนั้น ไม่มีคือทุกเรื่องของคลัง
    pub scope: Option<String>,
    pub adult: bool,
    pub limit: usize,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Hit {
    #[serde(flatten)]
    pub film: Brief,
    pub track: u64,
    pub file: Option<String>,
    pub lang: String,
    pub from: f64,
    pub to: f64,
    pub parts: Vec<Part>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Standing {
    #[default]
    Ready,
    /// ยังอ่านไม่ครบขอบเขต ผลที่ได้คือเท่าที่อ่านแล้ว
    Waiting,
    Image,
    None,
    Failed,
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Found {
    pub state: Standing,
    pub waiting: usize,
    pub why: String,
    pub total: usize,
    pub hits: Vec<Hit>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Brief {
    pub path: String,
    pub movie: Option<String>,
    pub title: String,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Unread {
    #[serde(flatten)]
    pub film: Brief,
    pub why: String,
}

/// อ่านแล้วกี่เรื่องของคลังหนึ่ง กับเรื่องที่ค้นไม่ได้
#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Sum {
    pub done: usize,
    pub total: usize,
    pub image: Vec<Brief>,
    pub none: usize,
    pub failed: Vec<Unread>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Both {
    pub regular: Sum,
    pub adult: Sum,
}

impl Brief {
    fn of(film: &Film) -> Self {
        Self {
            path: film.path.clone(),
            movie: film.id.clone(),
            title: film.title.clone(),
        }
    }
}

/// เรื่องหนึ่งที่ค้นได้
struct Book {
    side: Side,
    name: String,
    film: Film,
    head: Arc<Head>,
    file: PathBuf,
    folded: Option<Arc<str>>,
}

/// ผลของเรื่องหนึ่ง
struct Seen<'a> {
    book: &'a Book,
    /// ไม่มีคือไฟล์ดัชนีเสีย
    folded: Option<Arc<str>>,
    rows: Vec<usize>,
}

impl Book {
    fn of(side: Side, shelf: &Shelf, name: &str, entry: &Entry) -> Option<Self> {
        let head = entry.head.clone().filter(|head| head.kind == Kind::Lines)?;
        Some(Self {
            side,
            name: name.into(),
            film: entry.film.clone(),
            head,
            file: shelf.file(name),
            folded: entry.folded.clone(),
        })
    }

    fn search(&self, needle: &str) -> Seen<'_> {
        let load = || page::folded(&self.file, &self.head).map(Arc::from);
        let folded = self.folded.clone().or_else(load);
        let rows = folded.as_ref().map(|all| rows(all, needle));
        Seen {
            book: self,
            rows: rows.unwrap_or_default(),
            folded,
        }
    }

    /// ไฟล์ดัชนีเสียได้ None
    fn hits(&self, rows: &[usize], needle: &str) -> Option<Vec<Hit>> {
        let lines = page::lines(&self.file, &self.head)?;
        let hit = |line: &Line| {
            let origin = self.head.origins.get(line.origin)?;
            let file = origin.beside.as_ref().map(|tail| {
                let file = beside_path(Path::new(&self.film.path), tail);
                file.to_string_lossy().to_string()
            });
            Some(Hit {
                film: Brief::of(&self.film),
                track: origin.track,
                file,
                lang: origin.lang.clone(),
                from: line.from,
                to: line.to,
                parts: cut(&line.text, needle),
            })
        };
        let found = rows.iter().filter_map(|row| lines.get(*row));
        Some(found.filter_map(hit).collect())
    }
}

/// ให้ทุกคอร์ช่วยกันทำ ผลลำดับเดียวกับของที่ให้
fn share<'a, T: Sync, R: Send>(all: &'a [T], work: impl Fn(&'a T) -> R + Sync) -> Vec<R> {
    let hands = std::thread::available_parallelism().map_or(4, usize::from);
    let each = all.len().div_ceil(hands).max(1);
    let work = &work;
    std::thread::scope(|scope| {
        let hand = |part: &'a [T]| scope.spawn(move || part.iter().map(work).collect::<Vec<R>>());
        let hands: Vec<_> = all.chunks(each).map(hand).collect();
        let done = hands.into_iter().map(|hand| match hand.join() {
            Ok(done) => done,
            Err(broken) => std::panic::resume_unwind(broken),
        });
        done.flatten().collect()
    })
}

impl Index {
    pub fn find(&self, ask: &Ask) -> Found {
        self.sync();
        let (books, answer) = match &ask.scope {
            Some(path) => self.one(path, ask.adult),
            None => self.every(ask.adult),
        };
        let needle = needle(&ask.q);
        if needle.is_empty() {
            return answer;
        }
        let seen = share(&books, |book| book.search(&needle));
        self.remember(&seen);
        let mut left = ask.limit;
        let mut shown = vec![];
        for seen in seen.iter().filter(|seen| !seen.rows.is_empty()) {
            let rows = &seen.rows[..seen.rows.len().min(left)];
            left -= rows.len();
            if !rows.is_empty() {
                shown.push((seen.book, rows));
            }
        }
        let hits = share(&shown, |(book, rows)| book.hits(rows, &needle));
        for ((book, _), hits) in shown.iter().zip(&hits) {
            if hits.is_none() {
                self.forget(book.side, &book.name, &book.head);
            }
        }
        Found {
            total: seen.iter().map(|seen| seen.rows.len()).sum(),
            hits: hits.into_iter().flatten().flatten().collect(),
            ..answer
        }
    }

    /// เรื่องเดียว บอกได้ว่าค้นไม่ได้เพราะอะไร
    fn one(&self, path: &str, adult: bool) -> (Vec<Book>, Found) {
        let same = key(path);
        self.check(|film| key(&film.path) == same);
        let Some((side, name)) = self.ask(path, adult) else {
            return (vec![], Found::default());
        };
        let mut state = self.state.lock_or_recover();
        state.used = Instant::now();
        let shelf = state.shelf(side);
        let Some(entry) = shelf.all().find(|(n, _)| **n == name).map(|(_, e)| e) else {
            return (vec![], Found::default());
        };
        let standing = match entry.kind() {
            None => Standing::Waiting,
            Some(Kind::Lines) => Standing::Ready,
            Some(Kind::Image) => Standing::Image,
            Some(Kind::None) => Standing::None,
            Some(Kind::Failed) => Standing::Failed,
        };
        let answer = Found {
            state: standing,
            waiting: usize::from(standing == Standing::Waiting),
            why: entry.why(),
            ..Found::default()
        };
        let book = Book::of(side, shelf, &name, entry);
        (book.into_iter().collect(), answer)
    }

    /// ทุกเรื่องของคลัง เรียงตามชื่อเรื่อง
    fn every(&self, adult: bool) -> (Vec<Book>, Found) {
        self.look_around();
        let mut state = self.state.lock_or_recover();
        state.used = Instant::now();
        let side = Side::of(adult);
        let shelf = state.shelf(side);
        let here = shelf.all().filter(|(_, entry)| !entry.film.missing);
        let books = here.filter_map(|(name, entry)| Book::of(side, shelf, name, entry));
        let mut books: Vec<Book> = books.collect();
        books.sort_by_cached_key(|book| (book.film.title.to_lowercase(), key(&book.film.path)));
        let (done, total) = shelf.count();
        let answer = Found {
            state: if done < total {
                Standing::Waiting
            } else {
                Standing::Ready
            },
            waiting: total - done,
            ..Found::default()
        };
        (books, answer)
    }

    /// ข้อความที่เพิ่งอ่านจากไฟล์เก็บไว้ในแรม ค้นคำถัดไปไม่ต้องอ่านอีก · ไฟล์ดัชนีที่เสียอ่านซับใหม่
    fn remember(&self, all: &[Seen]) {
        for seen in all.iter().filter(|seen| seen.folded.is_none()) {
            self.forget(seen.book.side, &seen.book.name, &seen.book.head);
        }
        let mut state = self.state.lock_or_recover();
        for seen in all.iter().filter(|seen| seen.book.folded.is_none()) {
            let entry = state.shelf(seen.book.side).get(&seen.book.name);
            let same = |head: &Arc<Head>| Arc::ptr_eq(head, &seen.book.head);
            if let Some(entry) = entry.filter(|entry| entry.head.as_ref().is_some_and(same)) {
                entry.folded.clone_from(&seen.folded);
            }
        }
    }

    pub fn sums(&self) -> Both {
        self.sync();
        self.look_around();
        let mut state = self.state.lock_or_recover();
        let mut sum = |adult| {
            let shelf = state.shelf(Side::of(adult));
            let (done, total) = shelf.count();
            let mut sum = Sum {
                done,
                total,
                ..Sum::default()
            };
            for (_, entry) in shelf.all().filter(|(_, entry)| !entry.film.missing) {
                match entry.kind() {
                    Some(Kind::Image) => sum.image.push(Brief::of(&entry.film)),
                    Some(Kind::None) => sum.none += 1,
                    Some(Kind::Failed) => sum.failed.push(Unread {
                        film: Brief::of(&entry.film),
                        why: entry.why(),
                    }),
                    Some(Kind::Lines) | None => {}
                }
            }
            sum
        };
        Both {
            regular: sum(false),
            adult: sum(true),
        }
    }
}

#[cfg(test)]
#[path = "search_tests.rs"]
mod tests;
