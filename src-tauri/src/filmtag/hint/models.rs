//! โมเดลกับโปรแกรมฟังเสียงที่ AI แนะนำช่วงใช้ (แผนใหญ่ข้อ 1.70 1.74 · BUGS ข้อ 1231)
//! JoyTag แนบมากับโปรแกรม ที่เหลือกดโหลดเอง · ที่อยู่ล็อกรุ่นไว้ทุกไฟล์ ตรวจ SHA-256 ก่อนใช้ (fetch.rs)
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use serde::{Deserialize, Serialize};

use super::fetch::{self, Net};
use crate::app::lock::LockExt;
use crate::app::outfile::free_space;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ModelId {
    Joytag,
    Whisper,
    WhisperCpu,
    Anime,
    Kotoba,
    Sounds,
}

pub struct Part {
    pub name: &'static str,
    pub url: &'static str,
    pub sha256: &'static str,
    pub size: u64,
}

pub struct Model {
    pub id: ModelId,
    pub parts: &'static [Part],
    /// ไฟล์ zip ที่ต้องแตก กับขนาดหลังแตก
    pub unpacked: Option<u64>,
    /// ไฟล์ที่ต้องมีถึงนับว่าใช้ได้
    pub main: &'static str,
    /// รุ่นที่จดคู่กับผล
    pub version: &'static str,
    pub home: &'static str,
    pub license: &'static str,
}

pub static MODELS: [Model; 6] = [
    Model {
        id: ModelId::Joytag,
        parts: &[
            Part {
                name: "top_tags.txt",
                url: "https://huggingface.co/fancyfeast/joytag/resolve/6b7f16331a6ccf0fdce37d5a9564715f6e772b22/top_tags.txt",
                sha256: "32b1963a234af848643b2bbf47d8eff1f1c7889406810c57b980f41b2b9e01d0",
                size: 76_752,
            },
            Part {
                name: "model.onnx",
                url: "https://huggingface.co/fancyfeast/joytag/resolve/6b7f16331a6ccf0fdce37d5a9564715f6e772b22/model.onnx",
                sha256: "f85b7130e6e549b5b0822537007b7482e8c4c8e754c8d9a5bee08e27050e1097",
                size: 366_116_154,
            },
        ],
        unpacked: None,
        main: "model.onnx",
        version: "joytag 6b7f1633",
        home: "https://huggingface.co/fancyfeast/joytag",
        license: "Apache-2.0",
    },
    Model {
        id: ModelId::Whisper,
        parts: &[Part {
            name: "engine.zip",
            url: "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-win-cuda-12.4.0-x64.zip",
            sha256: "34f872ce724ca1ff0a4afca481853e5ee74250f8cb22153e499f953562846039",
            size: 735_571_214,
        }],
        unpacked: Some(1_270_000_000),
        main: "whisper-cli.exe",
        version: "whisper.cpp b5907 cuda",
        home: "https://github.com/ggml-org/whisper.cpp",
        license: "MIT",
    },
    Model {
        id: ModelId::WhisperCpu,
        parts: &[Part {
            name: "engine.zip",
            url: "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip",
            sha256: "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b",
            size: 9_168_428,
        }],
        unpacked: Some(30_000_000),
        main: "whisper-cli.exe",
        version: "whisper.cpp b5907 cpu",
        home: "https://github.com/ggml-org/whisper.cpp",
        license: "MIT",
    },
    Model {
        id: ModelId::Anime,
        parts: &[Part {
            name: "model.bin",
            url: "https://huggingface.co/Aratako/anime-whisper-ggml/resolve/35b467f144c62a3ab2d84bfbb517d6af5135444a/ggml-anime-whisper-q5_0.bin",
            sha256: "d5b6111bc84107bc641413516a9af083820014ea175ae3a42be05499b86d155c",
            size: 537_819_875,
        }],
        unpacked: None,
        main: "model.bin",
        version: "anime-whisper q5_0 35b467f1",
        home: "https://huggingface.co/Aratako/anime-whisper-ggml",
        license: "MIT",
    },
    Model {
        id: ModelId::Kotoba,
        parts: &[Part {
            name: "model.bin",
            url: "https://huggingface.co/kotoba-tech/kotoba-whisper-v2.0-ggml/resolve/e3a0cf6a62b95911703cfb97d819292e058f12c3/ggml-kotoba-whisper-v2.0-q5_0.bin",
            sha256: "4a3b92192b5d3578ff854a5876213e2e27af0c2d357492c2d14271e82c303658",
            size: 537_819_875,
        }],
        unpacked: None,
        main: "model.bin",
        version: "kotoba-whisper v2.0 q5_0 e3a0cf6a",
        home: "https://huggingface.co/kotoba-tech/kotoba-whisper-v2.0-ggml",
        license: "Apache-2.0",
    },
    Model {
        id: ModelId::Sounds,
        parts: &[Part {
            name: "model.onnx",
            url: "https://huggingface.co/Xenova/ast-finetuned-audioset-10-10-0.4593/resolve/249a1fbf0286b40e7f1ed687a8ae396997bf7dc6/onnx/model_quantized.onnx",
            sha256: "807d244b58a30eaa89f0a721fb841619c696857aabe4eac93769bd0b61497f61",
            size: 90_807_386,
        }],
        unpacked: None,
        main: "model.onnx",
        version: "ast 249a1fbf",
        home: "https://huggingface.co/Xenova/ast-finetuned-audioset-10-10-0.4593",
        license: "BSD-3-Clause",
    },
];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Has {
    /// แนบมากับโปรแกรม
    Attached,
    Have,
    None,
    Getting,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct HintModel {
    pub id: ModelId,
    pub size: u64,
    pub state: Has,
    /// โหลดไปแล้ว 0 ถึง 1
    pub share: f64,
    pub home: String,
    pub license: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct HintModels {
    pub models: Vec<HintModel>,
    /// มีการ์ดจอ NVIDIA ไหม
    pub nvidia: bool,
}

impl ModelId {
    pub fn model(self) -> &'static Model {
        let [joytag, whisper, whisper_cpu, anime, kotoba, sounds] = &MODELS;
        match self {
            Self::Joytag => joytag,
            Self::Whisper => whisper,
            Self::WhisperCpu => whisper_cpu,
            Self::Anime => anime,
            Self::Kotoba => kotoba,
            Self::Sounds => sounds,
        }
    }

    /// ชื่อโฟลเดอร์
    fn folder(self) -> &'static str {
        match self {
            Self::Joytag => "joytag",
            Self::Whisper => "whisper",
            Self::WhisperCpu => "whisper-cpu",
            Self::Anime => "anime",
            Self::Kotoba => "kotoba",
            Self::Sounds => "sounds",
        }
    }

    /// ชื่อที่คนอ่านรู้เรื่อง
    pub fn title(self) -> &'static str {
        match self {
            Self::Joytag => "JoyTag",
            Self::Whisper => "whisper.cpp สำหรับการ์ดจอ NVIDIA",
            Self::WhisperCpu => "whisper.cpp",
            Self::Anime => "anime-whisper",
            Self::Kotoba => "kotoba-whisper",
            Self::Sounds => "ตัวฟังชนิดเสียง",
        }
    }
}

impl Model {
    pub fn size(&self) -> u64 {
        self.parts.iter().map(|part| part.size).sum()
    }

    /// ที่ว่างที่ต้องมีตอนโหลด ไฟล์ zip กับของที่แตกอยู่พร้อมกันชั่วครู่
    fn room(&self) -> u64 {
        self.size() + self.unpacked.unwrap_or(0)
    }
}

/// ไดรเวอร์ของการ์ดจอ NVIDIA ลงไฟล์นี้ไว้เสมอ
fn has_nvidia() -> bool {
    fetch::system().join("nvcuda.dll").is_file()
}

/// งานโหลดที่ทำอยู่ เรียงตามที่สั่ง
#[derive(Default)]
struct Getting {
    ids: Vec<ModelId>,
    /// ของตัวแรก
    share: f64,
}

pub struct Models {
    /// โฟลเดอร์เครื่องมือของโปรแกรม
    tools: PathBuf,
    folder: PathBuf,
    getting: Mutex<Getting>,
    stop: AtomicBool,
}

impl Models {
    pub fn new(tools: PathBuf, folder: PathBuf) -> Self {
        Self {
            tools,
            folder,
            getting: Mutex::default(),
            stop: AtomicBool::new(false),
        }
    }

    fn attached(&self, id: ModelId) -> PathBuf {
        self.tools.join(id.folder())
    }

    fn own(&self, id: ModelId) -> PathBuf {
        self.folder.join(id.folder())
    }

    /// โฟลเดอร์ของโมเดลที่พร้อมใช้
    pub fn find(&self, id: ModelId) -> Option<PathBuf> {
        let main = id.model().main;
        [self.attached(id), self.own(id)]
            .into_iter()
            .find(|folder| folder.join(main).is_file())
    }

    pub fn need(&self, id: ModelId) -> Result<PathBuf, String> {
        self.find(id)
            .ok_or_else(|| format!("ยังไม่ได้โหลด {} กดโหลดก่อนแล้วลองใหม่", id.title()))
    }

    /// ตัวถอดคำที่เร็วสุดที่เครื่องนี้มี · มีการ์ดจอ NVIDIA ใช้การ์ดจอก่อน
    pub fn engine(&self) -> Result<(PathBuf, ModelId), String> {
        let order = if has_nvidia() {
            [ModelId::Whisper, ModelId::WhisperCpu]
        } else {
            [ModelId::WhisperCpu, ModelId::Whisper]
        };
        let found = order.iter().find_map(|id| Some((self.find(*id)?, *id)));
        found.ok_or_else(|| {
            let [best, _] = order;
            format!("ยังไม่ได้โหลด {} กดโหลดก่อนแล้วลองใหม่", best.title())
        })
    }

    pub fn shown(&self) -> HintModels {
        let getting = self.getting.lock_or_recover();
        let one = |model: &Model| {
            let id = model.id;
            let has = |folder: PathBuf| folder.join(model.main).is_file();
            let state = if has(self.attached(id)) {
                Has::Attached
            } else if has(self.own(id)) {
                Has::Have
            } else if getting.ids.contains(&id) {
                Has::Getting
            } else {
                Has::None
            };
            let share = match state {
                Has::Attached | Has::Have => 1.0,
                Has::Getting if getting.ids.first() == Some(&id) => getting.share,
                Has::Getting | Has::None => 0.0,
            };
            HintModel {
                id,
                size: model.size(),
                state,
                share,
                home: model.home.into(),
                license: model.license.into(),
            }
        };
        HintModels {
            models: MODELS.iter().map(one).collect(),
            nvidia: has_nvidia(),
        }
    }

    /// ต่อท้ายรายการที่จะโหลด · true คือยังไม่มีงานโหลดเดินอยู่ ผู้เรียกต้องเรียก run
    pub fn line_up(&self, ids: &[ModelId]) -> Result<bool, String> {
        let mut getting = self.getting.lock_or_recover();
        let new = |id: &&ModelId| self.find(**id).is_none() && !getting.ids.contains(id);
        let mut wanted: Vec<ModelId> = vec![];
        for id in ids.iter().filter(new) {
            if !wanted.contains(id) {
                wanted.push(*id);
            }
        }
        let need: u64 = getting
            .ids
            .iter()
            .chain(&wanted)
            .map(|id| id.model().room())
            .sum();
        std::fs::create_dir_all(&self.folder).map_err(|e| format!("สร้างโฟลเดอร์โมเดลไม่ได้ {e}"))?;
        let free = free_space(&self.folder);
        if !wanted.is_empty() && free < need {
            let gb = |bytes: u64| bytes as f64 / 1e9;
            return Err(format!(
                "ที่ว่างไม่พอโหลดโมเดล ต้องมี {:.1} GB เหลือ {:.1} GB ในไดรฟ์ของ {}",
                gb(need),
                gb(free),
                self.folder.display()
            ));
        }
        let idle = getting.ids.is_empty();
        getting.ids.extend(wanted);
        if idle {
            self.stop.store(false, Ordering::SeqCst);
        }
        Ok(idle && !getting.ids.is_empty())
    }

    /// โหลดจนหมดรายการ · ตัวไหนล้มเลิกทั้งรายการ ที่เหลือมักล้มด้วยเหตุเดียวกัน ส่วนที่โหลดมาแล้วเก็บไว้โหลดต่อ
    pub fn run(
        &self,
        net: &Net,
        closing: &dyn Fn() -> bool,
        moved: &dyn Fn(),
    ) -> Result<(), String> {
        let over = || self.stop.load(Ordering::SeqCst) || closing();
        loop {
            let next = self.getting.lock_or_recover().ids.first().copied();
            let Some(id) = next else {
                return Ok(());
            };
            moved();
            let share = |share: f64| {
                self.getting.lock_or_recover().share = share;
                moved();
            };
            let got = fetch::get(id.model(), &self.own(id), net, &over, &share);
            {
                let mut getting = self.getting.lock_or_recover();
                getting.share = 0.0;
                if got.is_ok() {
                    getting.ids.retain(|other| *other != id);
                } else {
                    getting.ids.clear();
                }
            }
            moved();
            if let Err(why) = got {
                return if over() {
                    Ok(())
                } else {
                    Err(format!("โหลด {} ไม่สำเร็จ {why}", id.title()))
                };
            }
        }
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::SeqCst);
    }

    /// ลบที่โหลดมารวมส่วนที่โหลดค้าง · ที่แนบมากับโปรแกรมลบไม่ได้
    pub fn forget(&self, id: ModelId) -> Result<(), String> {
        if self.getting.lock_or_recover().ids.contains(&id) {
            return Err("กำลังโหลดอยู่ หยุดโหลดก่อนแล้วค่อยลบ".into());
        }
        let own = self.own(id);
        if !own.exists() && self.attached(id).exists() {
            return Err(format!("{} แนบมากับโปรแกรม ลบแยกไม่ได้", id.title()));
        }
        for folder in [fetch::partial(&own), own] {
            remove(&folder)?;
        }
        Ok(())
    }
}

fn remove(folder: &Path) -> Result<(), String> {
    match std::fs::remove_dir_all(folder) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
            Err(format!("ลบโมเดลไม่ได้ อาจใช้อยู่ {e}"))
        }
        _ => Ok(()),
    }
}

#[cfg(test)]
#[path = "models_tests.rs"]
mod tests;
