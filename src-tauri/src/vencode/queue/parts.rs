//! ท่อนที่เก็บไว้ทำต่อของแต่ละเรื่อง (BUGS ข้อ 1164) · ตัวแบ่งท่อนอยู่ segment/ ที่นี่จำว่าโฟลเดอร์ไหนอาจมีท่อนค้างอยู่
//! จดลงไฟล์คิวก่อนเริ่มทุกเรื่อง ไฟดับกลางทางก็ยังรู้ · เรื่องที่แปลงเสร็จ แก้ภาพ หรือเอาออกจากคิว ลบให้
//! 🔴 ลบไม่ได้เพราะไดรฟ์ถอดออกอยู่ ยังจำไว้ ลองใหม่ทุกครั้งที่เปิดโปรแกรม ไม่ถือว่าท่อนหายและไม่ปล่อยให้ค้างโดยไม่มีใครรู้
use std::path::Path;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use super::store::Inner;
use super::{EncodeState, Queue};
use crate::app::actlog;
use crate::vencode::segment::{self, Known};
use crate::vencode::spec::EncodeJob;

/// โฟลเดอร์ปลายทางที่เรื่องนี้เคยเริ่มทำ
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Home {
    pub id: String,
    pub dir: String,
}

/// ทำยังไงกับท่อนในโฟลเดอร์หนึ่งตอนเปิดโปรแกรม
enum Fate {
    /// กำลังทำอยู่ หรือเป็นโฟลเดอร์เก่าของเรื่องที่ตอนนี้ตั้งปลายทางไว้ที่อื่น
    Leave,
    /// เรื่องยังไม่เสร็จ ทำต่อได้
    Count,
    /// เรื่องเสร็จหรือเอาออกไปแล้ว
    Drop,
}

impl Inner {
    pub fn remember_parts(&mut self, id: &str, dir: &str) {
        let home = Home {
            id: id.into(),
            dir: dir.into(),
        };
        if !self.parts.contains(&home) {
            self.parts.push(home);
        }
    }
}

impl Queue {
    /// ที่รู้อยู่แล้วของงานชุดนี้ จากเรื่องในคิวที่ค่าตรงกัน
    pub fn known_of(&self, job: &EncodeJob) -> Known {
        let known = self.look(|g| {
            let item = g.items.iter().find(|i| i.job.same_work(job))?;
            Some(Known {
                seconds: item.estimate.as_ref().map(|e| e.seconds),
                kept: item.segments.is_some(),
            })
        });
        known.ok().flatten().unwrap_or_default()
    }

    /// ลบท่อนของเรื่องพวกนี้ทุกโฟลเดอร์ที่จดไว้ คืนเหตุผลของที่ยังลบไม่ได้
    pub(super) fn drop_parts(&self, ids: &[String]) -> Vec<String> {
        let ours = |home: &Home| ids.contains(&home.id);
        // ล็อกเป็นพิษแล้วคำสั่งถัดไปของผู้ใช้บอกเอง ท่อนที่จดไว้ยังอยู่ในไฟล์คิว
        let homes = self.look(|g| g.parts.iter().filter(|h| ours(h)).cloned().collect());
        self.drop_homes(homes.unwrap_or_default())
    }

    fn drop_homes(&self, homes: Vec<Home>) -> Vec<String> {
        let mut left = vec![];
        let mut gone = vec![];
        for home in homes {
            match segment::discard(Path::new(&home.dir), &home.id) {
                Ok(()) => gone.push(home),
                Err(why) => left.push(why),
            }
        }
        if !gone.is_empty() {
            let _ = self.record(|g| {
                g.parts.retain(|h| !gone.contains(h));
                for item in &mut g.items {
                    if gone.iter().any(|h| h.id == item.id) {
                        item.segments = None;
                    }
                }
            });
        }
        left
    }

    /// ตอนเปิดโปรแกรม ดูเบื้องหลังว่าท่อนที่จดไว้ยังอยู่ไหม · ไดรฟ์ที่หลับหรือเครื่องที่แชร์โฟลเดอร์ปิดอยู่ตอบช้าได้เป็นนาที
    pub(super) fn find_parts(self: &Arc<Self>) {
        let queue = self.clone();
        std::thread::spawn(move || {
            let homes = queue.look(|g| g.parts.clone()).unwrap_or_default();
            for home in homes {
                for why in queue.visit(home) {
                    actlog::note("ท่อนที่เก็บไว้ทำต่อยังลบไม่ได้", &why);
                }
            }
        });
    }

    fn visit(&self, home: Home) -> Vec<String> {
        let dir = Path::new(&home.dir);
        match self.fate(&home) {
            Fate::Leave => vec![],
            Fate::Drop => self.drop_homes(vec![home]),
            Fate::Count => {
                let kept = segment::kept(dir, &home.id);
                if kept.is_some() || !segment::is_away(dir) {
                    let _ = self.record(|g| {
                        let idle = |i: &&mut super::EncodeItem| i.state != EncodeState::Work;
                        if let Some(item) = g.item(&home.id).filter(idle) {
                            item.segments = kept;
                        }
                    });
                }
                vec![]
            }
        }
    }

    fn fate(&self, home: &Home) -> Fate {
        let set = self.host.settings();
        let fate = self.look(|g| {
            let item = g.items.iter().find(|i| i.id == home.id);
            match item {
                _ if g.active.contains_key(&home.id) => Fate::Leave,
                Some(i) if i.state == EncodeState::Done => Fate::Drop,
                Some(i) if i.folder(&set) == home.dir => Fate::Count,
                Some(_) => Fate::Leave,
                None => Fate::Drop,
            }
        });
        fate.unwrap_or(Fate::Leave)
    }
}

#[cfg(test)]
#[path = "parts_tests.rs"]
mod tests;
