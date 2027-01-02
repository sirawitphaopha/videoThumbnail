//! ระยะที่โปรแกรมรู้เองเพราะเป็นคนทำไฟล์นั้น ไม่ต้องหาจากภาพ (แผน encode ชั้น 4.1 · รายงานข้อ 14.10.4 17.3)
//! ไฟล์ที่แปลงมาจาก encodes.json ไฟล์ที่ตัดจากฉากมาจากช่อง files ใน scenes.json · อ่านอย่างเดียวทั้งสองไฟล์
//! ไฟล์ลองของห้องลองค่ามาจากทะเบียนในแรม (vencode/lab/home.rs)
//! 🔴 ไฟล์ขนาดไม่ตรงกับที่จดไว้คือคนละไฟล์ที่ชื่อซ้ำกัน ไม่ใช้ของที่จด ให้หาจากภาพแทน
use std::collections::HashMap;
use std::path::Path;

use serde::Deserialize;

use super::film::Film;
use super::{Kind, key};
use crate::app::javmeta::jsonfile;
use crate::vencode::history::{self, Encoded};
use crate::vencode::lab::{self, TrialFile};
use crate::vencode::spec::EncodeSpec;
use crate::vencode::timing::{cut_start, shown_between};

/// เฟรมแรกของไฟล์คือเฟรมไหนของต้นทาง
#[derive(Clone, Copy, Debug, PartialEq)]
enum Start {
    /// เฟรมแรกเหมือนกัน
    Whole,
    /// เฟรมแรกตั้งแต่วินาทีนี้ของต้นทาง
    Since(f64),
    /// เฟรมที่เวลานี้พอดี วัดหลังตัดแล้ว
    At(f64),
    /// รวมจากหลายฉาก ไม่มีระยะเดียวที่ใช้ได้ทั้งไฟล์ · เดิมถือว่าเริ่มที่ต้นเรื่อง เอาฉากกลางเรื่องไปเทียบกับโลโก้ (AUDIT encode ข้อ 47)
    Many,
}

#[derive(Clone, Debug)]
pub struct Origin {
    src: String,
    pub kind: Kind,
    start: Start,
    bytes: u64,
    /// ค่าที่ใช้แปลง ไฟล์ที่ตัดมาตรง ๆ ไม่มี
    pub spec: Option<EncodeSpec>,
    /// ชื่อที่ขึ้นแทนชื่อไฟล์ เช่น crf 18 · มีเฉพาะไฟล์ลองของห้องลองค่า
    pub label: Option<String>,
}

#[derive(Default)]
pub struct Origins(HashMap<String, Origin>);

/// เท่าที่ต้องใช้จาก scenes.json
#[derive(Default, Deserialize)]
struct Scenes {
    #[serde(default)]
    scenes: Vec<Scene>,
}

#[derive(Deserialize)]
struct Scene {
    file: Place,
    #[serde(default)]
    files: Vec<Clip>,
}

#[derive(Deserialize)]
struct Place {
    path: String,
}

#[derive(Deserialize)]
struct Clip {
    path: String,
    from: f64,
    #[serde(default)]
    bytes: u64,
}

impl Origins {
    /// อ่านไม่ได้ถือว่าไม่รู้ หาจากภาพได้อยู่แล้ว
    pub fn read(encodes: &Path, scenes: &Path) -> Self {
        let encoded = history::all(encodes).unwrap_or_default();
        Self::of(&encoded, jsonfile::read_or_default(scenes)).with_trials(lab::trials())
    }

    /// ไฟล์ลองเริ่มที่เฟรมแรกของฉากพอดี ระยะจึงรู้แน่
    pub fn with_trials(mut self, trials: Vec<TrialFile>) -> Self {
        for trial in trials {
            let origin = Origin {
                src: trial.src,
                kind: Kind::Encoded,
                start: Start::At(trial.from),
                bytes: 0,
                spec: None,
                label: Some(trial.label),
            };
            self.0.insert(key(&trial.path.to_string_lossy()), origin);
        }
        self
    }

    fn of(encoded: &[Encoded], scenes: Scenes) -> Self {
        let mut all = HashMap::new();
        for scene in scenes.scenes {
            for clip in scene.files {
                let origin = Origin {
                    src: scene.file.path.clone(),
                    kind: Kind::Cut,
                    start: Start::At(clip.from),
                    bytes: clip.bytes,
                    spec: None,
                    label: None,
                };
                all.insert(key(&clip.path), origin);
            }
        }
        // แปลงทับชื่อเดิม รายการหลังคือไฟล์ที่อยู่ตอนนี้
        for e in encoded {
            let origin = Origin {
                src: e.src.clone(),
                kind: if e.cut.is_some() {
                    Kind::Cut
                } else {
                    Kind::Encoded
                },
                start: match e.cut {
                    _ if e.joined => Start::Many,
                    Some([from, _]) => Start::Since(from),
                    None => Start::Whole,
                },
                bytes: e.result.size,
                spec: Some(e.spec.clone()),
                label: None,
            };
            all.insert(key(&e.path), origin);
        }
        Self(all)
    }

    pub fn of_film(&self, film: &Film) -> Option<&Origin> {
        let origin = self.0.get(&key(&film.info.path))?;
        (origin.bytes == 0 || origin.bytes == film.info.size).then_some(origin)
    }

    /// มีไฟล์ที่ทำมาจากหนังเรื่องนี้
    pub fn is_source(&self, film: &Film) -> bool {
        let own = key(&film.info.path);
        self.0.values().any(|o| key(&o.src) == own)
    }

    /// เวลาใน film + ค่านี้ = เวลาใน base · None คือไม่รู้
    pub fn between(&self, tools: &Path, base: &Film, film: &Film) -> Option<f64> {
        let (own, theirs) = (self.of_film(film), self.of_film(base));
        let from = |origin: Option<&Origin>, other: &Film| {
            origin.is_some_and(|o| key(&o.src) == key(&other.info.path))
        };
        if from(own, base) {
            return Some(own?.start_in(tools, Some(base))? - film.first());
        }
        if from(theirs, film) {
            return Some(base.first() - theirs?.start_in(tools, Some(film))?);
        }
        // ทำมาจากไฟล์เดียวกันทั้งคู่ ต้นทางไม่ได้เปิดอยู่
        let (own, theirs) = (own?, theirs?);
        if key(&own.src) != key(&theirs.src) {
            return None;
        }
        let place =
            |origin: &Origin, film: &Film| Some(origin.start_in(tools, None)? - film.first());
        Some(place(own, film)? - place(theirs, base)?)
    }
}

impl Origin {
    /// เวลาในต้นทางของเฟรมแรก · ต้นทางไม่ได้เปิดอยู่ใช้เวลาที่จดไว้ · None คือไม่มีระยะเดียวหรืออ่านเวลาเฟรมไม่ได้
    fn start_in(&self, tools: &Path, src: Option<&Film>) -> Option<f64> {
        Some(match (self.start, src) {
            (Start::Many, _) => return None,
            (Start::At(from), _) | (Start::Since(from), None) => from,
            (Start::Whole, None) => 0.0,
            (Start::Whole, Some(src)) => src.first(),
            (Start::Since(from), Some(src)) => {
                let zero = src.info.start;
                let least = cut_start(from, src.fps());
                // อ่านเวลาเฟรมไม่ได้คือไม่รู้ ให้หาจากภาพ เดิมใช้เวลาที่ตั้งแล้วขึ้นป้ายว่ารู้แน่ (BUGS ข้อ 1534)
                let times = shown_between(tools, &src.path, zero + least - 0.1, zero + from + 2.0);
                let mut first = times.ok()?.into_iter().map(|t| t - zero);
                first.find(|t| *t >= least)?
            }
        })
    }
}

#[cfg(test)]
#[path = "known_tests.rs"]
mod tests;
