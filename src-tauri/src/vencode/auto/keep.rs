//! encode-auto.json โฟลเดอร์ที่เฝ้ากับคำสั่งหลังแปลงเสร็จ (แผน encode ชั้น 5.4 · BUGS ข้อ 1171)
//! ไฟล์เสียแล้วไม่ถือว่าว่าง ไม่เขียนทับ และไม่เฝ้าโฟลเดอร์ไหน (javmeta/jsonfile.rs)
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use super::command::AfterCommand;
use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;
use crate::vencode::spec::EncodeSpec;

/// หนึ่งโฟลเดอร์ที่เฝ้า
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub dir: String,
    /// รวมโฟลเดอร์ย่อย
    pub sub: bool,
    /// ที่เก็บไฟล์ใหม่ ว่างคือที่ตั้งไว้ของหน้า encode
    pub out: String,
    pub preset: String,
    pub preset_name: String,
    pub spec: EncodeSpec,
    /// เฝ้าอยู่
    pub on: bool,
    /// ใส่คิวแล้วเริ่มทำเอง ปิดคือใส่รอไว้
    pub start: bool,
    /// ใส่คิวไปแล้วกี่ไฟล์
    pub added: u32,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Saved {
    pub command: AfterCommand,
    pub folders: Vec<Folder>,
    /// ไฟล์ที่เคยเห็นแล้วของทุกโฟลเดอร์ (ripe::mark) ปิดเปิดโปรแกรมแล้วไม่ใส่คิวซ้ำ
    pub seen: HashSet<String>,
    /// เลขประจำไฟล์ของไฟล์ใน seen ตัวเฝ้าเติมเอง ใช้รู้ว่าไฟล์ชื่อใหม่คือไฟล์เดิมที่เปลี่ยนชื่อ (follow.rs)
    pub ids: HashMap<String, String>,
}

pub struct Keep {
    file: PathBuf,
    data: Mutex<Result<Saved, String>>,
    /// ค่าเปลี่ยน ปลุกตัวเฝ้า
    woken: Condvar,
}

impl Keep {
    pub fn open(folder: &Path) -> Self {
        let file = folder.join("encode-auto.json");
        let data = jsonfile::load(&file).map(|read| read.data);
        Self {
            file,
            data: Mutex::new(data),
            woken: Condvar::new(),
        }
    }

    pub fn read<T>(&self, look: impl FnOnce(&Saved) -> T) -> Result<T, String> {
        match &*self.data.lock_strict()? {
            Ok(saved) => Ok(look(saved)),
            Err(why) => Err(why.clone()),
        }
    }

    /// แก้แล้วบันทึก · บันทึกไม่ได้ ค่าในแรมคงเดิม
    pub fn edit<T>(
        &self,
        change: impl FnOnce(&mut Saved) -> Result<T, String>,
    ) -> Result<T, String> {
        let made = {
            let mut g = self.data.lock_strict()?;
            let mut next = g.clone()?;
            let made = change(&mut next)?;
            jsonfile::update::<Saved>(&self.file, |old| old.clone_from(&next))?;
            *g = Ok(next);
            made
        };
        self.woken.notify_all();
        Ok(made)
    }

    /// รอจนค่าเปลี่ยนหรือครบเวลา
    pub fn rest(&self, limit: Duration) {
        if let Ok(g) = self.data.lock() {
            drop(self.woken.wait_timeout(g, limit));
        }
    }
}

#[cfg(test)]
#[path = "keep_tests.rs"]
mod tests;
