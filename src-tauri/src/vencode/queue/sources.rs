//! ผลอ่านไฟล์ต้นทางที่จำไว้ในแรมระหว่างเปิดโปรแกรม (BUGS ข้อ 1069) · กดเริ่มคิวหลายร้อยเรื่องไม่ต้องอ่านทุกไฟล์ซ้ำ
//! ไฟล์ขนาดหรือเวลาแก้ไขเปลี่ยน อ่านใหม่ · ไม่ลงไฟล์ เพราะมีช่องที่บันทึกไม่ได้ (source.rs)
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use super::super::source::SourceInfo;
use super::host::Host;
use crate::app::lock::LockExt;

/// เกินนี้ล้างแล้วเริ่มจำใหม่ แรมไม่โตไม่มีที่สิ้นสุดเมื่อใส่คิวทั้งคลังหลายรอบ
const MOST: usize = 5000;

type Stamp = (u64, SystemTime);

#[derive(Default)]
pub struct Sources(Mutex<HashMap<String, (Stamp, Arc<SourceInfo>)>>);

impl Sources {
    pub fn read(&self, host: &dyn Host, path: &str) -> Result<Arc<SourceInfo>, String> {
        self.fetch(path, |p| host.source(p))
    }

    /// ผลที่จำไว้ หรืออ่านใหม่ด้วยตัวอ่านที่ให้มา
    pub fn fetch(
        &self,
        path: &str,
        read: impl FnOnce(&Path) -> Result<SourceInfo, String>,
    ) -> Result<Arc<SourceInfo>, String> {
        let now = stamp(path);
        let known = now.and_then(|now| {
            let all = self.0.lock_or_recover();
            let (then, info) = all.get(path)?;
            (*then == now).then(|| info.clone())
        });
        if let Some(info) = known {
            return Ok(info);
        }
        let info = Arc::new(read(Path::new(path))?);
        if let Some(now) = now {
            let mut all = self.0.lock_or_recover();
            if all.len() >= MOST {
                all.clear();
            }
            all.insert(path.into(), (now, info.clone()));
        }
        Ok(info)
    }
}

fn stamp(path: &str) -> Option<Stamp> {
    let meta = std::fs::metadata(path).ok()?;
    Some((meta.len(), meta.modified().ok()?))
}
