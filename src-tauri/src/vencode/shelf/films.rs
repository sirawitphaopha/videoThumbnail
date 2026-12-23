//! เรื่องต้นทางของไฟล์ที่แปลง หาจากคลังหนัง (BUGS ข้อ 1105) · เลขเรื่องก่อน แล้วที่อยู่ เรื่องที่ย้ายหรือเปลี่ยนชื่อไฟล์แล้วเลขยังเดิม
use std::collections::HashMap;

use super::super::history::Encoded;
use super::covers::Picture;
use super::key;
use crate::app::library::{Movie, ParkedCovers};
use crate::cover::link::LinkedCover;

/// หนึ่งเรื่องในคลัง เฉพาะที่ชั้นนี้ใช้
pub struct Film {
    pub id: String,
    /// โฟลเดอร์หนังที่เรื่องนี้อยู่
    pub root: String,
    /// ปกที่ชั้นวางแสดงอยู่
    pub cover: Option<Picture>,
}

#[derive(Default)]
pub struct Films {
    list: Vec<Film>,
    by_id: HashMap<String, usize>,
    by_path: HashMap<String, usize>,
    /// ปกจับคู่ของเรื่องที่หายจากชั้นแล้ว ค้นได้ทั้งเลขเรื่องและที่อยู่
    gone: HashMap<String, Picture>,
}

/// ปกตั้งก่อน
fn linked_cover(linked: &[LinkedCover]) -> Option<Picture> {
    let tall = linked.iter().find(|c| c.orient == "tall");
    tall.or(linked.first()).map(|c| Picture {
        path: c.thumb.clone(),
        aspect: Some(c.aspect),
    })
}

/// ปกตั้งก่อน ปกจับคู่ก่อนปกในไฟล์เว้นแต่ผู้ใช้เลือกปกในไฟล์ · กฎเดียวกับ withCover ของชั้นวาง (src/pages/shelf/ShelfGrid.tsx)
fn cover_of(m: &Movie) -> Option<Picture> {
    let own = m.thumb.as_ref().map(|path| Picture {
        path: path.clone(),
        aspect: m.cover_aspect,
    });
    if own.is_some() && m.cover_pick == "file" {
        return own;
    }
    linked_cover(&m.linked).or(own)
}

impl Films {
    pub fn of(movies: &[Movie]) -> Self {
        let mut films = Self::default();
        for (at, m) in movies.iter().enumerate() {
            films.by_id.insert(m.id.clone(), at);
            films.by_path.insert(key(&m.path), at);
            films.list.push(Film {
                id: m.id.clone(),
                root: m.root.clone(),
                cover: cover_of(m),
            });
        }
        films
    }

    /// ลบหนังแล้วคลังย้ายปกจับคู่ไปจำไว้อีกที่ รอคืนตอนหนังกลับมา (BUGS ข้อ 1111)
    pub fn with_gone(mut self, parked: &[ParkedCovers]) -> Self {
        for p in parked {
            if let Some(cover) = linked_cover(&p.linked) {
                self.gone.insert(p.id.clone(), cover.clone());
                self.gone.insert(key(&p.path), cover);
            }
        }
        self
    }

    pub fn source_of(&self, e: &Encoded) -> Option<&Film> {
        let by_id = e.movie.as_ref().and_then(|id| self.by_id.get(id));
        let at = by_id.or_else(|| self.by_path.get(&key(&e.src)))?;
        self.list.get(*at)
    }

    /// ปกที่คลังมีให้ เรื่องต้นทาง แล้วปกที่จำไว้ของเรื่องต้นทางที่ถูกลบ แล้วปกของไฟล์นี้เองตอนอยู่บนชั้น
    pub fn cover_for(&self, e: &Encoded) -> Option<Picture> {
        let source = self.source_of(e).and_then(|f| f.cover.clone());
        let gone = || {
            let by_id = e.movie.as_ref().and_then(|id| self.gone.get(id));
            by_id.or_else(|| self.gone.get(&key(&e.src))).cloned()
        };
        let own = || {
            self.list
                .get(*self.by_path.get(&key(&e.path))?)?
                .cover
                .clone()
        };
        source.or_else(gone).or_else(own)
    }
}
