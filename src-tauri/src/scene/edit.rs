//! แก้รายการฉาก จำ เปลี่ยน ลบ คืน ต่อกับไฟล์ที่ย้าย (BUGS ข้อ 1112) · ทำกับรายการในหน่วยความจำ store.rs เป็นคนเขียนไฟล์
use std::collections::HashSet;

use serde::{Deserialize, Deserializer};

use super::films::Home;
use super::key;
use super::saved::{Cover, FilmFile, Num, SavedScene, Scene, Span, tidy, tidy_pose, words};

/// ฉากที่จะจำ ตรวจช่วงและหาเรื่องแล้ว
pub struct Draft {
    pub movie: Option<String>,
    pub adult: bool,
    pub title: String,
    pub file: FilmFile,
    pub span: Span,
    /// มิลลิวินาที
    pub now: i64,
}

/// ช่องที่ไม่ส่งคงเดิม · ช่องที่เป็นตัวเลขแยกว่าไม่ส่งกับส่ง null
#[derive(Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Change {
    #[serde(deserialize_with = "sent")]
    pub from: Option<Num>,
    #[serde(deserialize_with = "sent")]
    pub to: Option<Num>,
    #[serde(deserialize_with = "sent")]
    pub frames: Option<[Num; 2]>,
    pub name: Option<String>,
    pub note: Option<String>,
    pub tags: Option<Vec<String>>,
    pub poses: Option<Vec<String>>,
    pub liked: Option<bool>,
    /// null คือให้โปรแกรมเลือกหน้าปกใหม่
    #[serde(deserialize_with = "sent")]
    pub cover_at: Option<Num>,
}

fn sent<'de, D: Deserializer<'de>, T: Deserialize<'de>>(from: D) -> Result<Option<T>, D::Error> {
    T::deserialize(from).map(Some)
}

fn same_film(scene: &Scene, movie: Option<&str>, path: &str) -> bool {
    (movie.is_some() && scene.movie.as_deref() == movie) || key(&scene.file.path) == key(path)
}

/// ช่วงเดิมของเรื่องเดิมไม่จำซ้ำ ได้ตัวเดิม
pub fn add(scenes: &mut Vec<Scene>, draft: Draft) -> Scene {
    let same = scenes.iter().find(|s| {
        same_film(s, draft.movie.as_deref(), &draft.file.path) && s.span.same_as(&draft.span)
    });
    if let Some(same) = same {
        return same.clone();
    }
    let mut names = (1..).map(|n| format!("{:x}-{n}", draft.now));
    let taken = |id: &String| scenes.iter().any(|s| s.id == *id);
    let id = names.find(|id| !taken(id)).unwrap_or_default();
    let scene = Scene {
        id,
        made: draft.now,
        movie: draft.movie,
        adult: draft.adult,
        title: draft.title,
        file: draft.file,
        span: draft.span,
        name: String::new(),
        note: String::new(),
        tags: vec![],
        poses: vec![],
        liked: false,
        cover: None,
        files: vec![],
        rest: serde_json::Map::new(),
    };
    scenes.push(scene.clone());
    scene
}

pub fn find<'a>(scenes: &'a mut [Scene], id: &str) -> Result<&'a mut Scene, String> {
    let found = scenes.iter_mut().find(|s| s.id == id);
    found.ok_or_else(|| "หาฉากนี้ไม่เจอ อาจถูกลบไปแล้ว".into())
}

impl Change {
    /// ช่วงหลังแก้
    pub fn span(&self, scene: &Scene) -> Result<Span, String> {
        let now = scene.span;
        if self.from.is_none() && self.to.is_none() && self.frames.is_none() {
            return Ok(now);
        }
        let frames = now.frames.map(|n| Some(f64::from(n)));
        Span::check(
            self.from.unwrap_or(Some(now.from)),
            self.to.unwrap_or(Some(now.to)),
            self.frames.unwrap_or(frames),
            scene.file.duration,
        )
    }

    /// ผู้ใช้สั่งให้โปรแกรมเลือกหน้าปกใหม่
    pub fn new_cover(&self) -> bool {
        self.cover_at == Some(None)
    }

    /// cover คือหน้าปกที่ผู้ใช้เลือกเฟรมเอง ถ่ายเสร็จแล้ว
    pub fn apply(&self, scene: &mut Scene, cover: Option<Cover>) -> Result<(), String> {
        let span = self.span(scene)?;
        let moved = span != scene.span;
        scene.span = span;
        if let Some(name) = &self.name {
            scene.name = tidy(name);
        }
        if let Some(note) = &self.note {
            scene.note = note.trim().to_string();
        }
        if let Some(tags) = &self.tags {
            scene.tags = words(tags, tidy);
        }
        if let Some(poses) = &self.poses {
            scene.poses = words(poses, tidy_pose);
        }
        if let Some(liked) = self.liked {
            scene.liked = liked;
        }
        if cover.is_some() {
            scene.cover = cover;
        }
        let again = self.new_cover();
        if let Some(cover) = &mut scene.cover {
            // หน้าปกที่ผู้ใช้เลือกอยู่ต่อถ้ายังอยู่ในช่วง
            // ให้โปรแกรมเลือกแทน ไม่ถ่ายเฟรมเดิมซ้ำ
            cover.auto |= again;
            cover.stale |= again || (moved && (cover.auto || !span.holds(cover.at)));
        }
        Ok(())
    }
}

/// คืนของที่ลบ เรียงตามรายการเดิม
pub fn remove(scenes: &mut Vec<Scene>, ids: &[String]) -> Vec<Scene> {
    scenes.extract_if(.., |s| ids.contains(&s.id)).collect()
}

/// ฉากที่ยังอยู่ไม่ทับ · here กับ unsure คิดใหม่ตอนถาม ไม่เก็บ
pub fn restore(scenes: &mut Vec<Scene>, back: Vec<SavedScene>) {
    for SavedScene {
        mut scene, known, ..
    } in back
    {
        scene.movie = scene.movie.or(known);
        // ช่วงที่กลับด้านทำให้ตัวตัดฉากลบเลขติดลบ ของที่แก้มือมาไม่รับเข้า (BUGS ข้อ 1534)
        let span = &scene.span;
        let ends = span.frames.map(|n| Some(f64::from(n)));
        if Span::check(Some(span.from), Some(span.to), ends, 0.0).is_err() {
            continue;
        }
        if scenes.iter().any(|s| s.id == scene.id) {
            continue;
        }
        if let Some(cover) = &mut scene.cover {
            cover.path = file_name(&cover.path);
        }
        scenes.push(scene);
    }
}

pub fn file_name(path: &str) -> String {
    let name = path.rsplit(['\\', '/']).next();
    name.unwrap_or_default().to_string()
}

/// จำที่อยู่ใหม่ของเรื่องที่ย้ายหรือเปลี่ยนชื่อไว้ ย้ายอีกครั้งจะได้ยังตามได้ · หาเรื่องไม่เจอคงของเดิม
pub fn follow(scene: &mut Scene, home: &Home) {
    if key(&scene.file.path) != key(&home.path) {
        scene.file.path.clone_from(&home.path);
    }
    let Some(film) = home.film else {
        return;
    };
    if film.id.is_some() {
        scene.movie.clone_from(&film.id);
        scene.adult = film.adult;
    }
    if film.size > 0 {
        scene.file.size = film.size;
    }
    if film.duration > 0.0 {
        scene.file.duration = film.duration;
    }
}

/// โปรแกรมเปลี่ยนชื่อหรือห่อไฟล์ใหม่เอง คู่ละ (ที่เดิม ที่ใหม่) ตามลำดับที่ทำ
/// ห่อ MP4 เป็น MKV แล้วทั้งเลขเรื่อง ชื่อ และขนาดเปลี่ยนพร้อมกัน ไม่บอกตรงนี้ฉากหลุดจากเรื่อง · ไฟล์ที่ตัดจากฉากก็ตามไปด้วย
/// 🔴 เลขเรื่องต้องเปลี่ยนตาม id_of ด้วย คลังยังจำเลขเดิมคู่กับที่อยู่เดิม follow จะเขียนที่อยู่เดิมกลับมา
/// ขนาดจดใหม่ด้วย ห่อใหม่แล้วขนาดเปลี่ยน ฉากของหนังนอกชั้นเคยหลุด และลบคลิปลงถังขยะไม่ได้ (AUDIT รอบ 3 ข้อ 82 · BUGS ข้อ 1533)
pub fn moved(
    scenes: &mut [Scene],
    pairs: &[(String, String)],
    id_of: impl Fn(&str) -> String,
    size_of: impl Fn(&str) -> Option<u64>,
) {
    for (from, to) in pairs {
        let from = key(from);
        for scene in &mut *scenes {
            if key(&scene.file.path) == from {
                scene.file.path.clone_from(to);
                scene.movie = scene.movie.take().map(|_| id_of(to));
            }
            for cut in scene.files.iter_mut().filter(|f| key(&f.path) == from) {
                cut.path.clone_from(to);
            }
        }
        if let Some(size) = size_of(to) {
            resized(scenes, to, size);
        }
    }
}

/// โปรแกรมแก้ไฟล์นี้เองโดยอยู่ที่เดิม เช่นใส่โปสเตอร์ · ไฟล์เดิมแต่ขนาดใหม่
pub fn resized(scenes: &mut [Scene], path: &str, size: u64) {
    let place = key(path);
    for scene in scenes {
        if key(&scene.file.path) == place {
            scene.file.size = size;
        }
        for cut in scene.files.iter_mut().filter(|f| key(&f.path) == place) {
            cut.bytes = size;
        }
    }
}

/// ไฟล์ที่ตัดไว้ลงถังขยะไปแล้ว gone คือที่อยู่แบบที่ใช้เทียบ
pub fn forget_files(scenes: &mut [Scene], gone: &HashSet<String>) {
    for scene in scenes {
        scene.files.retain(|file| !gone.contains(&key(&file.path)));
    }
}

#[cfg(test)]
#[path = "edit_tests.rs"]
mod tests;
