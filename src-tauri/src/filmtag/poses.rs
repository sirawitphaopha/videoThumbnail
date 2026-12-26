//! เมนูท่า ชื่อที่ผู้ใช้ตั้งเอง ท่าที่เพิ่มเอง และภาพวาดของท่า (BUGS ข้อ 1232 · แผนขั้น 8 ข้อ 1.8 1.19 1.90)
//! ทะเบียนอยู่ pose-book.json ภาพอยู่โฟลเดอร์ pose-art ในที่เก็บข้อมูลของโปรแกรม ไม่ขึ้น git
//! 🔴 ชื่อที่ตั้งเองเป็นแค่ป้ายบนจอ แท็กในไฟล์ยังเก็บชื่อเดิม เปลี่ยนป้ายแล้วแท็กเก่าไม่หลุด
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;
use crate::media::probe::hex;
use crate::scene::{tidy, tidy_pose};

/// ภาพที่ใส่ใหญ่สุด
const HEAVIEST: u64 = 20 * 1024 * 1024;
const LONGEST: usize = 60;

/// ท่าที่เพิ่มเอง
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Extra {
    pub name: String,
    #[serde(default)]
    pub means: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct PoseBook {
    /// ป้ายที่ตั้งเอง ท่าหลัก แล้วชื่อที่ให้แสดง
    pub names: BTreeMap<String, String>,
    pub extra: Vec<Extra>,
    /// ภาพวาดของท่า ในไฟล์เป็นชื่อไฟล์ ส่งให้หน้าจอเป็นที่อยู่เต็ม
    pub art: BTreeMap<String, String>,
}

/// แก้หนึ่งอย่าง
#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PoseEdit {
    /// name ว่างคือกลับไปใช้ชื่อเดิม
    Name {
        pose: String,
        name: String,
    },
    Add {
        name: String,
        means: String,
    },
    /// เอาท่าที่เพิ่มเองออก แท็กที่ติดไว้แล้วยังอยู่
    Remove {
        name: String,
    },
    /// file ไม่มีคือเอาภาพออก
    Art {
        pose: String,
        file: Option<String>,
    },
}

pub struct Poses {
    file: PathBuf,
    art: PathBuf,
    lock: Mutex<()>,
}

impl Poses {
    pub fn new(data: &Path) -> Self {
        Self {
            file: data.join("pose-book.json"),
            art: data.join("pose-art"),
            lock: Mutex::default(),
        }
    }

    pub fn read(&self) -> Result<PoseBook, String> {
        let mut book = jsonfile::load::<PoseBook>(&self.file)?.data;
        // ภาพที่ถูกลบไปจากโฟลเดอร์ ถือว่ายังไม่ได้ใส่
        book.art.retain(|_, name| self.art.join(&*name).is_file());
        for name in book.art.values_mut() {
            *name = self.art.join(&*name).to_string_lossy().to_string();
        }
        Ok(book)
    }

    /// builtin ท่าที่มีในโปรแกรม ชื่อซ้ำเพิ่มไม่ได้
    pub fn edit(&self, edit: PoseEdit, builtin: &[String]) -> Result<PoseBook, String> {
        {
            let _one = self.lock.lock_or_recover();
            let read = jsonfile::load::<PoseBook>(&self.file)?;
            let old = read.data;
            let mut book = old.clone();
            self.apply(&mut book, edit, builtin)?;
            let bytes = serde_json::to_vec_pretty(&book).map_err(|e| e.to_string())?;
            write_atomic(&self.file, &bytes, read.ok).map_err(|e| format!("บันทึกเมนูท่าไม่ได้ {e}"))?;
            self.sweep(&old, &book);
        }
        self.read()
    }

    fn apply(&self, book: &mut PoseBook, edit: PoseEdit, builtin: &[String]) -> Result<(), String> {
        match edit {
            PoseEdit::Name { pose, name } => {
                let name = short(&tidy(&name))?;
                if name.is_empty() || name == pose {
                    book.names.remove(&pose);
                } else {
                    book.names.insert(pose, name);
                }
            }
            PoseEdit::Add { name, means } => {
                // เครื่องหมาย / แยกแบบย่อยกับชนิด ใช้ในชื่อท่าไม่ได้
                let name = short(&tidy_pose(&name.replace('/', " ")))?;
                if name.is_empty() {
                    return Err("ยังไม่ได้พิมพ์ชื่อท่า".into());
                }
                let same = |other: &str| other.to_lowercase() == name.to_lowercase();
                if builtin.iter().any(|b| same(b)) || book.extra.iter().any(|x| same(&x.name)) {
                    return Err(format!("มีท่าชื่อ {name} อยู่แล้ว"));
                }
                let means = tidy(&means);
                book.extra.push(Extra { name, means });
            }
            PoseEdit::Remove { name } => {
                book.extra.retain(|x| x.name != name);
                book.names.remove(&name);
                book.art.remove(&name);
            }
            PoseEdit::Art { pose, file: None } => {
                book.art.remove(&pose);
            }
            PoseEdit::Art {
                pose,
                file: Some(file),
            } => {
                let name = self.bring(Path::new(&file))?;
                book.art.insert(pose, name);
            }
        }
        Ok(())
    }

    /// คัดลอกภาพเข้ามา ไฟล์ต้นทางไม่ถูกแตะ · ชื่อมาจากเนื้อภาพ ใส่ภาพเดิมซ้ำไม่ได้สองไฟล์
    fn bring(&self, file: &Path) -> Result<String, String> {
        let failed = |e: std::io::Error| format!("อ่านภาพไม่ได้ {e}");
        if std::fs::metadata(file).map_err(failed)?.len() > HEAVIEST {
            return Err("ภาพใหญ่เกิน 20 MB เลือกภาพที่เล็กกว่านี้".into());
        }
        let bytes = std::fs::read(file).map_err(failed)?;
        let kind = image::guess_format(&bytes).ok();
        let ext = match kind {
            Some(image::ImageFormat::Jpeg) => "jpg",
            Some(image::ImageFormat::Png) => "png",
            Some(image::ImageFormat::WebP) => "webp",
            Some(image::ImageFormat::Gif) => "gif",
            _ => return Err("ใส่ได้เฉพาะภาพ JPG PNG WebP และ GIF".into()),
        };
        let name = format!("{}.{ext}", &hex(&Sha256::digest(&bytes))[..24]);
        let home = self.art.join(&name);
        if !home.is_file() {
            let part = home.with_extension("part");
            std::fs::create_dir_all(&self.art)
                .and_then(|()| std::fs::write(&part, &bytes))
                .and_then(|()| std::fs::rename(&part, &home))
                .map_err(|e| format!("เก็บภาพไม่ได้ {e}"))?;
        }
        Ok(name)
    }

    /// ลบภาพที่ไม่มีท่าไหนใช้แล้ว ทำหลังบันทึกทะเบียนสำเร็จเท่านั้น
    fn sweep(&self, old: &PoseBook, new: &PoseBook) {
        for name in old.art.values() {
            // ชื่อในทะเบียนต้องเป็นชื่อไฟล์เฉย ๆ ทะเบียนที่ถูกแก้ด้วยมือพาไปลบนอกโฟลเดอร์ไม่ได้
            let plain = Path::new(name)
                .file_name()
                .is_some_and(|file| file == name.as_str());
            if plain && !new.art.values().any(|used| used == name) {
                let _ = std::fs::remove_file(self.art.join(name));
            }
        }
    }
}

fn short(name: &str) -> Result<String, String> {
    if name.chars().count() > LONGEST {
        return Err(format!("ชื่อยาวเกิน {LONGEST} ตัวอักษร"));
    }
    Ok(name.to_string())
}

#[cfg(test)]
#[path = "poses_tests.rs"]
mod tests;
