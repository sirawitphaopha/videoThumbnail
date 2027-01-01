//! ไฟล์แท็กทุกเรื่องในโฟลเดอร์ scene-tags อ่านขึ้นมาครั้งเดียวแล้วจำไว้ แก้เรื่องไหนเขียนเฉพาะไฟล์ของเรื่องนั้น (BUGS ข้อ 1229)
//! 🔴 ไฟล์ที่อ่านไม่ได้ทั้งตัวหลักและตัวสำรองไม่ถือว่าว่าง จดไว้ว่าเสีย ไม่เขียนทับ · ลองอ่านใหม่ทุกครั้งที่เปิดเรื่องนั้น
//! แก้บนสำเนาแล้วค่อยสลับเข้า เขียนไม่สำเร็จ ในหน่วยความจำกับในไฟล์ยังตรงกัน
use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;
use std::sync::Mutex;

use sha2::{Digest, Sha256};

use super::body::Body;
use super::book::Book;
use super::same::{book_of, follow, note_place, settle};
use crate::app::actlog;
use crate::app::javmeta::jsonfile;
use crate::app::library::Movie;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;
use crate::media::probe::hex;
use crate::scene::Film;

/// หน้าอื่นบันทึกไปก่อนแล้ว หน้าจอต้องเปิดใหม่
pub const STALE: &str = "stale";

/// เล่มหนึ่งในหน่วยความจำ
struct Kept {
    book: Book,
    /// ใช้ไฟล์สำรองตั้งแต่เปิดโปรแกรม บอกจนปิด
    old: bool,
    /// ไฟล์หลักอ่านได้ คัดลอกเป็นไฟล์สำรองได้
    main_ok: bool,
}

#[derive(Default)]
struct Shelf {
    read: bool,
    books: BTreeMap<String, Kept>,
    /// ชื่อเล่มที่อ่านไม่ได้ กับเหตุผล
    broken: BTreeMap<String, String>,
}

pub struct Keep {
    dir: PathBuf,
    shelf: Mutex<Shelf>,
}

/// ชื่อเล่มของเรื่องที่เพิ่งติดครั้งแรก · เลขเรื่องบางแบบมีอักขระที่ตั้งชื่อไฟล์ไม่ได้
fn name_for(film: &Film) -> String {
    let who = film
        .id
        .clone()
        .unwrap_or_else(|| crate::scene::key(&film.path));
    hex(&Sha256::digest(who))[..24].to_string()
}

impl Shelf {
    fn put(&mut self, keep: &Keep, name: &str) {
        match jsonfile::load::<Book>(&keep.file(name)) {
            Ok(read) if read.data.key == name => {
                if !read.ok {
                    actlog::note("กู้แท็กของเรื่องจากไฟล์สำรอง", &read.data.title);
                }
                self.broken.remove(name);
                let (book, main_ok) = (read.data, read.ok);
                let old = !main_ok;
                self.books
                    .insert(name.to_string(), Kept { book, old, main_ok });
            }
            Ok(_) => self.fail(name, "ชื่อไฟล์ไม่ตรงกับเนื้อข้างใน".into()),
            Err(why) => self.fail(name, why),
        }
    }

    fn fail(&mut self, name: &str, why: String) {
        if self.broken.get(name) != Some(&why) {
            actlog::note("อ่านไฟล์แท็กไม่ได้", &format!("{name} {why}"));
        }
        self.broken.insert(name.to_string(), why);
    }

    /// เล่มที่อ่านไม่ได้อาจเป็นของเรื่องนี้ไหม ดูจากตัวหนังสือในไฟล์ · เปิดอ่านไม่ได้เลยตอบว่าอาจใช่
    /// เดิมเรื่องที่ห่อไฟล์ใหม่แล้วขึ้นว่ายังไม่เคยติด ติดใหม่ได้เล่มที่สองของเรื่องเดียวกัน (BUGS ข้อ 1526)
    fn torn_of(&self, keep: &Keep, film: &Film) -> Option<String> {
        let said = |text: &str| serde_json::Value::from(text).to_string();
        let words: Vec<String> = [Some(&film.path), film.id.as_ref()]
            .into_iter()
            .flatten()
            .map(|word| said(word))
            .collect();
        let mine = |name: &&String| {
            let file = keep.file(name);
            [file.with_extension("json.bak"), file]
                .iter()
                .any(|file| match std::fs::read(file) {
                    Ok(bytes) => {
                        let text = String::from_utf8_lossy(&bytes);
                        words.iter().any(|word| text.contains(word.as_str()))
                    }
                    Err(e) => e.kind() != std::io::ErrorKind::NotFound,
                })
        };
        let own = name_for(film);
        let name = self
            .broken
            .keys()
            .find(|name| **name == own || mine(name))?;
        self.broken.get(name).cloned()
    }

    /// ชื่อของเล่มใหม่ ไม่ชนเล่มของเรื่องอื่นที่ได้ชื่อนี้ไปก่อน · เดิมชนแล้วบันทึกไม่ได้เลย (BUGS ข้อ 1526)
    fn free_name(&self, film: &Film) -> String {
        let own = name_for(film);
        let taken = |name: &String| self.books.contains_key(name) || self.broken.contains_key(name);
        let more = (2..).map(|n| format!("{own}-{n}"));
        let first = std::iter::once(own.clone());
        first.chain(more).find(|name| !taken(name)).unwrap_or(own)
    }

    fn open(&mut self, keep: &Keep) -> Result<(), String> {
        if self.read {
            return Ok(());
        }
        let entries = match std::fs::read_dir(&keep.dir) {
            Ok(entries) => entries,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                self.read = true;
                return Ok(());
            }
            Err(e) => return Err(format!("อ่านโฟลเดอร์แท็กไม่ได้ {e}")),
        };
        for entry in entries {
            let entry = entry.map_err(|e| format!("อ่านโฟลเดอร์แท็กไม่ได้ {e}"))?;
            let file = entry.file_name().to_string_lossy().to_string();
            // ไฟล์หลักหายเหลือแต่ไฟล์สำรอง ก็ยังเป็นเรื่องที่ติดไว้
            let name = file
                .strip_suffix(".json.bak")
                .or_else(|| file.strip_suffix(".json"));
            let Some(name) = name.filter(|name| !name.contains('.')) else {
                continue;
            };
            if !self.books.contains_key(name) && !self.broken.contains_key(name) {
                self.put(keep, name);
            }
        }
        self.read = true;
        Ok(())
    }

    fn all(&self) -> impl Iterator<Item = &Book> {
        self.books.values().map(|kept| &kept.book)
    }
}

/// เรื่องที่เปิด · broken คืออ่านไฟล์แท็กของเรื่องนี้ไม่ได้เพราะอะไร
pub struct Opened {
    pub book: Book,
    pub broken: Option<String>,
    /// ใช้ฉบับสำรองที่เก่ากว่าอยู่
    pub aged: Option<String>,
}

/// ทุกเรื่องที่ติดไว้ · lost เล่มที่อ่านไม่ได้กี่เล่ม เพราะอะไร จำนวนที่นับจึงไม่ครบ
pub struct Everything {
    pub books: Vec<Book>,
    pub lost: Option<String>,
}

impl Keep {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            shelf: Mutex::default(),
        }
    }

    fn file(&self, name: &str) -> PathBuf {
        self.dir.join(format!("{name}.json"))
    }

    /// ยังไม่เคยติด ได้เล่มว่าง ไม่เขียนไฟล์
    pub fn open(&self, film: &Film) -> Result<Opened, String> {
        let mut shelf = self.shelf.lock_peek();
        shelf.open(self)?;
        let mut found = book_of(shelf.all(), film).cloned();
        if found.is_none() && !shelf.broken.is_empty() {
            // โปรแกรมอื่นจับไฟล์ไว้ชั่วคราว รอบนี้อาจอ่านได้แล้ว
            for name in shelf.broken.keys().cloned().collect::<Vec<_>>() {
                shelf.put(self, &name);
            }
            found = book_of(shelf.all(), film).cloned();
        }
        let broken = match found {
            Some(_) => None,
            None => shelf.torn_of(self, film),
        };
        let mut book = found.unwrap_or_else(|| Book {
            key: shelf.free_name(film),
            ..Book::default()
        });
        note_place(&mut book, film);
        let old = shelf.books.get(&book.key).is_some_and(|kept| kept.old);
        let aged = old.then(|| jsonfile::say_old("แท็กของเรื่องนี้", &self.dir));
        Ok(Opened { book, broken, aged })
    }

    /// ทุกเรื่องที่มีอะไรติดไว้
    pub fn all(&self) -> Result<Everything, String> {
        let mut shelf = self.shelf.lock_peek();
        shelf.open(self)?;
        let some = shelf.all().filter(|book| !book.is_bare());
        let why = shelf.broken.values().next();
        let n = shelf.broken.len();
        Ok(Everything {
            books: some.cloned().collect(),
            lost: why.map(|why| {
                format!("อ่านไฟล์แท็กไม่ได้ {n} เรื่อง รายการและจำนวนที่นับจึงไม่ครบ ไฟล์เดิมยังอยู่ {why}")
            }),
        })
    }

    /// คืนเล่มหลังบันทึก กับว่ามีอะไรเปลี่ยนไหม
    pub fn save(&self, film: &Film, rev: u64, body: Body) -> Result<(Book, bool), String> {
        let now = self.open(film)?;
        if let Some(why) = now.broken {
            return Err(format!("อ่านแท็กเดิมของเรื่องนี้ไม่ได้ จึงไม่บันทึกทับ {why}"));
        }
        let mut shelf = self.shelf.lock_strict()?;
        let old = shelf.books.get(&now.book.key);
        let (last, main_ok) = old.map_or((0, true), |kept| (kept.book.rev, kept.main_ok));
        if last != rev {
            return Err(STALE.into());
        }
        let mut next = body.onto(&now.book, film.duration)?;
        if old.map_or(next.is_bare(), |kept| kept.book == next) {
            return Ok((next, false));
        }
        next.rev = rev + 1;
        self.write(&next, main_ok)?;
        let kept = Kept {
            book: next.clone(),
            old: old.is_some_and(|kept| kept.old),
            main_ok: true,
        };
        shelf.books.insert(next.key.clone(), kept);
        Ok((next, true))
    }

    /// ไฟล์หนังย้ายจากในโปรแกรม · คืนว่ามีเรื่องไหนตามไปไหม
    pub fn moved(
        &self,
        pairs: &[(String, String)],
        id_of: impl Fn(&str) -> String,
    ) -> Result<bool, String> {
        self.retell(|book| follow(book, pairs, &id_of))
    }

    /// คลังอ่านโฟลเดอร์เสร็จ · ไฟล์ที่ผู้ใช้เปลี่ยนชื่อเองได้ที่อยู่ตอนนี้ ก่อนที่ไฟล์ใหม่ในชื่อเดิมจะมาเปิดแท็ก (BUGS ข้อ 1525)
    pub fn settled(&self, movies: &[Movie]) -> Result<bool, String> {
        let now: HashMap<&str, &Movie> = movies
            .iter()
            .filter(|m| !m.missing)
            .map(|m| (m.id.as_str(), m))
            .collect();
        self.retell(|book| settle(book, &|id| now.get(id).copied()))
    }

    /// แก้ที่จดไฟล์ของทุกเล่ม เขียนเฉพาะเล่มที่เปลี่ยน · เล่มหนึ่งเขียนไม่ได้เล่มอื่นยังได้ แล้วบอกเหตุแรก
    fn retell(&self, change: impl Fn(&mut Book) -> bool) -> Result<bool, String> {
        let mut shelf = self.shelf.lock_strict()?;
        shelf.open(self)?;
        let (mut any, mut failed) = (false, None);
        for kept in shelf.books.values_mut() {
            let mut next = kept.book.clone();
            if !change(&mut next) {
                continue;
            }
            match self.write(&next, kept.main_ok) {
                Ok(()) => (kept.book, kept.main_ok, any) = (next, true, true),
                Err(why) => failed = failed.or(Some(why)),
            }
        }
        failed.map_or(Ok(any), Err)
    }

    fn write(&self, book: &Book, main_ok: bool) -> Result<(), String> {
        let failed = |e: String| format!("บันทึกแท็กไม่ได้ {e}");
        std::fs::create_dir_all(&self.dir).map_err(|e| failed(e.to_string()))?;
        let file = self.file(&book.key);
        if !main_ok && file.exists() {
            // กู้จากไฟล์สำรองมา ไฟล์หลักที่อ่านไม่ได้เก็บไว้ชื่ออื่น วันหลังยังแกะได้
            let aside = format!("broken-{}.txt", crate::grab::now_ms());
            std::fs::copy(&file, file.with_extension(aside)).map_err(|e| failed(e.to_string()))?;
        }
        let bytes = serde_json::to_vec(book).map_err(|e| failed(e.to_string()))?;
        write_atomic(&file, &bytes, main_ok).map_err(|e| failed(e.to_string()))
    }
}

#[cfg(test)]
#[path = "keep_tests.rs"]
mod tests;
