//! ผลของ AI เรื่องละหนึ่งไฟล์ scene-tags/ai/<คีย์เดียวกับไฟล์แท็ก>.json (BUGS ข้อ 1231) · แยกจากแท็กของผู้ใช้ ลบทิ้งได้โดยแท็กไม่หาย
//! 🔴 ไฟล์ที่อ่านไม่ได้ทั้งตัวหลักและตัวสำรองไม่ถือว่าว่าง บอกหน้าจอ · ให้ AI ดูใหม่แล้วไฟล์เดิมถูกเก็บไว้ชื่ออื่น ไม่ทับหาย
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::gone::{Gone, Spot};
use super::kinds::{FilmHints, Hear, HintMark, HintSet, HintSound, HintSpan, HintsOpen};
use super::sounds::Sounded;
use super::spans::Seen;
use super::tags::{NAMES, Shot};
use super::words;
use crate::app::actlog;
use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;
use crate::filmtag::book::Place;
use crate::scene;

/// คะแนนของทุกภาพ ภาพที่ n อยู่กลางช่วงที่ n ยาวช่วงละ every วินาที
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Looked {
    pub model: String,
    pub every: u32,
    /// ชื่อแท็กของแต่ละช่อง
    pub tags: Vec<String>,
    /// หนึ่งในพัน
    pub shots: Vec<Shot>,
}

impl Looked {
    pub fn new(model: &str, every: u32, shots: Vec<Shot>) -> Self {
        Self {
            model: model.into(),
            every,
            tags: NAMES.map(String::from).to_vec(),
            shots,
        }
    }
}

/// บทพูดที่ถอดได้ทั้งเรื่องของโมเดลหนึ่งตัว ท่อนที่ n เริ่มวินาทีที่ n คูณ every · เก็บครบไว้ให้ระบบซับอัตโนมัติ (BUGS ข้อ 1079)
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Heard {
    pub model: String,
    pub every: f64,
    pub texts: Vec<String>,
}

/// ของที่โมเดลบอกมา ยังไม่ได้ตีความ · เปลี่ยนวิธีคิดวันหลังไม่ต้องให้โมเดลดูใหม่
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Raw {
    pub look: Option<Looked>,
    /// ตัวหลักมาก่อน
    pub hear: Vec<Heard>,
    pub sounds: Option<Sounded>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Note {
    pub key: String,
    pub file: Place,
    /// รุ่นของโปรแกรมที่ทำ
    pub app: String,
    pub made: i64,
    pub set: HintSet,
    pub spans: Vec<HintSpan>,
    pub marks: Vec<HintMark>,
    pub sounds: Vec<HintSound>,
    pub bare: Option<Vec<(f64, f64)>>,
    pub gone: Vec<Gone>,
    pub raw: Raw,
    /// ช่องของรุ่นที่ใหม่กว่า
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// ขาดไม่เกินเท่านี้ชิ้นถือว่าครบ หัวไฟล์ปัดเศษและเสียงจบก่อนภาพได้นิดหน่อย
const LOOSE: f64 = 3.0;

impl Raw {
    /// งานที่ทำแล้วแต่ละอย่างไปถึงวินาทีไหน กับหนึ่งชิ้นยาวกี่วินาที
    fn reached(&self) -> impl Iterator<Item = (f64, f64)> {
        let look = self.look.as_ref();
        let look = look.map(|l| (l.shots.len(), f64::from(l.every)));
        let hear = self.hear.iter().map(|h| (h.texts.len(), h.every));
        let sounds = self.sounds.as_ref().map(|s| (s.mixes.len(), s.every));
        let all = look.into_iter().chain(hear).chain(sounds);
        all.map(|(done, every)| (done as f64 * every, every))
    }

    /// ไฟล์ที่ขาดหรือเสียกลางเรื่อง ffmpeg จบว่าสำเร็จ · คืนวินาทีที่ไปถึงของงานที่สั้นที่สุด (BUGS ข้อ 1526)
    pub fn cut(&self, duration: f64) -> Option<f64> {
        let short = |(to, every): &(f64, f64)| duration - to > every * LOOSE;
        let ends = self.reached().filter(short).map(|(to, _)| to);
        ends.min_by(f64::total_cmp)
    }
}

impl Note {
    /// ตีความของที่โมเดลบอกมา · cuts เส้นแบ่งซีน
    pub fn think(&mut self, cuts: &[f64]) {
        let texts: Vec<&[String]> = self.raw.hear.iter().map(|h| h.texts.as_slice()).collect();
        self.marks = words::marks(&texts);
        let listened = (!texts.is_empty()).then_some(self.marks.as_slice());
        (self.spans, self.bare) = match &self.raw.look {
            Some(look) => {
                let seen = Seen {
                    every: f64::from(look.every),
                    shots: &look.shots,
                    cuts,
                    duration: self.file.duration,
                };
                (seen.spans(listened), Some(seen.bare()))
            }
            None => (vec![], None),
        };
        self.sounds = self
            .raw
            .sounds
            .as_ref()
            .map(Sounded::groups)
            .unwrap_or_default();
        self.set = HintSet {
            look: self.raw.look.as_ref().map(|look| look.every),
            hear: match self.raw.hear.len() {
                0 => None,
                1 => Some(Hear::One),
                _ => Some(Hear::Two),
            },
            sounds: self.raw.sounds.is_some(),
        };
    }

    fn shown(&self) -> FilmHints {
        let spans = self
            .spans
            .iter()
            .filter(|s| Spot::from(*s).settled(&self.gone));
        let marks = self
            .marks
            .iter()
            .filter(|m| Spot::from(*m).settled(&self.gone));
        let gone = spans.map(|s| &s.id).chain(marks.map(|m| &m.id));
        FilmHints {
            key: self.key.clone(),
            set: self.set,
            made: self.made,
            gone: gone.cloned().collect(),
            spans: self.spans.clone(),
            marks: self.marks.clone(),
            sounds: self.sounds.clone(),
            bare: self.bare.clone(),
            cut: self
                .raw
                .cut(self.file.duration)
                .map(|to| (to, self.file.duration)),
        }
    }
}

pub struct Notes {
    dir: PathBuf,
    /// เขียนทีละคน กดทิ้งพร้อมกับที่คิวเขียนผลใหม่แล้วไม่ทับกัน
    turn: Mutex<()>,
}

impl Notes {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            turn: Mutex::default(),
        }
    }

    fn file(&self, key: &str) -> PathBuf {
        self.dir.join(format!("{key}.json"))
    }

    /// ไม่มีไฟล์ได้ None
    pub fn read(&self, key: &str) -> Result<Option<Note>, String> {
        let read = jsonfile::load::<Note>(&self.file(key))?;
        if !read.ok {
            actlog::note("กู้ผลของ AI จากไฟล์สำรอง", key);
        }
        Ok(Some(read.data).filter(|note| !note.key.is_empty()))
    }

    /// ผลของเรื่องนี้ · เลขไฟล์ซ้ำได้ ผลของไฟล์อื่นที่ได้คีย์เดียวกันไม่ใช่ของเรื่องนี้ (BUGS ข้อ 1526)
    pub fn open(&self, key: &str, film: &Place) -> HintsOpen {
        let mine = |note: &Note| {
            let (was, now) = (&note.file, film);
            crate::scene::key(&was.path) == crate::scene::key(&now.path)
                || (was.size > 0 && was.size == now.size)
                || (was.duration > 0.0 && (was.duration - now.duration).abs() <= 0.5)
        };
        match self.read(key).map(|note| note.filter(mine)) {
            Ok(note) => HintsOpen {
                hints: note.map(|note| {
                    Note {
                        key: key.into(),
                        ..note
                    }
                    .shown()
                }),
                broken: None,
            },
            Err(why) => HintsOpen {
                hints: None,
                broken: Some(why),
            },
        }
    }

    fn write(&self, note: &Note) -> Result<(), String> {
        let file = self.file(&note.key);
        // ไฟล์หลักเสียอยู่ อย่าคัดลอกไปทับไฟล์สำรองที่ดี
        let main_ok =
            std::fs::read(&file).is_ok_and(|bytes| serde_json::from_slice::<Note>(&bytes).is_ok());
        let bytes = serde_json::to_vec(note).map_err(|e| e.to_string())?;
        write_atomic(&file, &bytes, main_ok).map_err(|e| format!("บันทึกผลของ AI ไม่ได้ {e}"))
    }

    /// ผลรอบใหม่แทนรอบเก่า ที่กดทิ้งหรือกดรับไว้ยังจำอยู่
    pub fn save(&self, mut note: Note) -> Result<(), String> {
        let _turn = self.turn.lock_or_recover();
        match self.read(&note.key) {
            Ok(old) => note.gone = old.map(|old| old.gone).unwrap_or_default(),
            Err(why) => {
                actlog::note("เก็บไฟล์ผลของ AI ที่อ่านไม่ได้ไว้ชื่ออื่น", &why);
                self.set_aside(&note.key)?;
            }
        }
        self.write(&note)
    }

    fn set_aside(&self, key: &str) -> Result<(), String> {
        let file = self.file(key);
        let at = crate::grab::now_ms();
        for (from, tail) in [
            (file.clone(), "json"),
            (file.with_extension("json.bak"), "bak"),
        ] {
            let to = file.with_extension(format!("broken-{at}.{tail}.txt"));
            match std::fs::rename(&from, to) {
                Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                    return Err(format!("เก็บไฟล์เดิมไว้ชื่ออื่นไม่ได้ {e}"));
                }
                _ => {}
            }
        }
        Ok(())
    }

    /// กดทิ้งหรือกดรับ · back เอากลับมา
    pub fn settle(&self, key: &str, ids: &[String], back: bool) -> Result<(), String> {
        let _turn = self.turn.lock_or_recover();
        let Some(mut note) = self.read(key)? else {
            return Err("ยังไม่มีผลของ AI สำหรับเรื่องนี้".into());
        };
        let spans = note.spans.iter().filter(|s| ids.contains(&s.id));
        let marks = note.marks.iter().filter(|m| ids.contains(&m.id));
        for spot in spans.map(Spot::from).chain(marks.map(Spot::from)) {
            note.gone.retain(|gone| !spot.replaces(gone));
            if !back {
                note.gone.push(spot.into());
            }
        }
        self.write(&Note {
            key: key.into(),
            ..note
        })
    }

    /// ไฟล์หนังย้ายจากในโปรแกรม · key_of คีย์ของไฟล์แท็กตามที่อยู่ใหม่ · คืนว่ามีเรื่องไหนตามไปไหม
    /// อ่านโฟลเดอร์รอบเดียว เดิมอ่านทุกไฟล์ซ้ำทุกเรื่องที่ย้าย ย้ายทั้งคลังแล้วกดรับช่วงไม่ไปเป็นชั่วโมง (BUGS ข้อ 1526)
    /// เรื่องที่ตามไม่ได้ไม่ทำให้เรื่องอื่นค้าง
    pub fn moved(
        &self,
        pairs: &[(String, String)],
        key_of: &dyn Fn(&Place, &str) -> Result<String, String>,
    ) -> Result<bool, String> {
        let mut homes = self.homes();
        let (mut any, mut bad) = (false, vec![]);
        for (from, to) in pairs {
            for key in homes.remove(&scene::key(from)).unwrap_or_default() {
                match self.follow(&key, (from, to), key_of) {
                    Ok(Some(new)) => {
                        homes.entry(scene::key(to)).or_default().push(new);
                        any = true;
                    }
                    Ok(None) => {}
                    Err(why) => bad.push(format!("{to} {why}")),
                }
            }
        }
        if !bad.is_empty() {
            actlog::note("ผลของ AI บางเรื่องไม่ตามไฟล์ที่ย้าย", &bad.join(" · "));
        }
        Ok(any)
    }

    /// ผลของเรื่องเดียวตามไป คืนคีย์ใหม่ · ถือล็อกเฉพาะเรื่องนี้ ระหว่างย้ายทั้งคลังยังกดรับและบันทึกผลได้
    fn follow(
        &self,
        key: &str,
        (from, to): (&str, &str),
        key_of: &dyn Fn(&Place, &str) -> Result<String, String>,
    ) -> Result<Option<String>, String> {
        let _turn = self.turn.lock_or_recover();
        let Some(mut note) = self.read(key)? else {
            return Ok(None);
        };
        if scene::key(&note.file.path) != scene::key(from) {
            return Ok(None);
        }
        note.key = key_of(&note.file, to)?;
        note.file.path = to.into();
        note.file.movie = note
            .file
            .movie
            .map(|_| crate::app::library::id_of(Path::new(to)));
        // เรื่องปลายทางมีผลของตัวเองอยู่แล้ว ไม่ทับ
        if note.key != key && self.file(&note.key).exists() {
            return Ok(None);
        }
        self.write(&note)?;
        if note.key != key {
            let old = self.file(key);
            for old in [old.with_extension("json.bak"), old] {
                let _ = std::fs::remove_file(old);
            }
        }
        Ok(Some(note.key))
    }

    /// ที่อยู่หนังไปหาคีย์ของผลที่เก็บไว้ · แกะเฉพาะช่องที่อยู่ ไฟล์มีคะแนนทุกภาพ แปลงทั้งไฟล์ช้า
    fn homes(&self) -> HashMap<String, Vec<String>> {
        #[derive(Deserialize)]
        struct Where {
            file: Place,
        }
        let mut homes: HashMap<String, Vec<String>> = HashMap::new();
        let files = std::fs::read_dir(&self.dir).into_iter().flatten().flatten();
        for entry in files {
            let name = entry.file_name().to_string_lossy().to_string();
            let Some(key) = name.strip_suffix(".json").filter(|key| !key.contains('.')) else {
                continue;
            };
            let bytes = std::fs::read(entry.path()).unwrap_or_default();
            let path = match serde_json::from_slice::<Where>(&bytes) {
                Ok(found) => found.file.path,
                // ไฟล์หลักเสีย ตัวอ่านปกติใช้ไฟล์สำรองให้
                Err(_) => match self.read(key) {
                    Ok(Some(note)) => note.file.path,
                    _ => continue,
                },
            };
            homes.entry(scene::key(&path)).or_default().push(key.into());
        }
        homes
    }
}

#[cfg(test)]
#[path = "notes_tests.rs"]
mod tests;
