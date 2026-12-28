//! ท่อนที่เก็บไว้ทำต่อของแต่ละเรื่อง (BUGS ข้อ 1164) · ตัวแบ่งท่อนอยู่ segment/ ที่นี่จำว่าโฟลเดอร์ไหนอาจมีท่อนค้างอยู่
//! จดลงไฟล์คิวก่อนเริ่มทุกเรื่อง ไฟดับกลางทางก็ยังรู้ · เรื่องที่แปลงเสร็จหรือเอาออกจากคิว ลบให้ · แก้ค่าของภาพยังเก็บไว้จนไฟล์ใหม่ผ่าน (AUDIT encode ข้อ 106)
//! 🔴 ลบไม่ได้เพราะไดรฟ์ถอดออกอยู่ ยังจำไว้ ลองใหม่ทุกครั้งที่เปิดโปรแกรม ไม่ถือว่าท่อนหายและไม่ปล่อยให้ค้างโดยไม่มีใครรู้
use std::path::Path;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use super::store::Inner;
use super::{EncodeState, Queue};
use crate::app::actlog;
use crate::app::outfile::is_away;
use crate::vencode::segment::{self, Known, SegmentsKept};
use crate::vencode::spec::EncodeJob;

/// คิวเป็นคนบอกเอง ไม่ได้จดไว้กับท่อน แก้ค่ากลับแล้วหายไป
const EDITED: &str = "แก้ค่าของภาพหลังทำค้างไว้";

/// โฟลเดอร์ปลายทางที่เรื่องนี้เคยเริ่มทำ
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Home {
    pub id: String,
    pub dir: String,
    /// ที่ตั้งไว้ตอนเริ่ม แม่แบบยังไม่เติม (space.rs asked) · ไฟล์คิวรุ่นก่อนไม่มี
    pub asked: String,
    /// งานตอนที่เริ่มทำ ผู้ใช้แก้ค่าแล้วบอกได้ว่าท่อนยังใช้ต่อได้ไหม และแก้กลับแล้วใช้ได้อีก · ไฟล์คิวรุ่นก่อนไม่มี
    pub job: Option<EncodeJob>,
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
    pub fn remember_parts(&mut self, home: Home) {
        self.parts
            .retain(|h| (&h.id, &h.dir) != (&home.id, &home.dir));
        self.parts.push(home);
    }

    /// แก้ค่าหลังทำค้างไว้ ท่อนอยู่ต่อแต่ต้องบอกว่าทำต่อไม่ได้ · แก้กลับเป็นค่าเดิมแล้วทำต่อได้อีก (AUDIT encode ข้อ 106)
    pub fn compare_parts(&mut self, id: &str) {
        let made = self.parts.iter().rev().find(|h| h.id == id);
        let Some(made) = made.and_then(|h| h.job.clone()) else {
            return;
        };
        let Some(item) = self.item(id) else { return };
        let same = item.job.same_picture(&made);
        let Some(kept) = &mut item.segments else {
            return;
        };
        // เหตุอื่นจดไว้กับท่อนเอง แก้ค่ากลับแล้วก็ยังทำต่อไม่ได้
        if kept.stale.as_deref().is_none_or(|why| why == EDITED) {
            kept.stale = (!same).then(|| EDITED.into());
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
                kept: item.segments.as_ref().is_some_and(SegmentsKept::goes_on),
            })
        });
        known.ok().flatten().unwrap_or_default()
    }

    /// ท่อนที่เรื่องนี้ทำค้างไว้ตอนตั้งปลายทางแบบเดียวกัน กับโฟลเดอร์ที่มันอยู่จริง
    /// แม่แบบแยกโฟลเดอร์ตามวัน ข้ามเที่ยงคืนแล้วเติมได้โฟลเดอร์ใหม่ ต้องกลับไปทำต่อที่เดิม (BUGS ข้อ 1217)
    pub(super) fn unfinished(&self, id: &str, asked: &str) -> Option<(String, SegmentsKept)> {
        let same = |h: &&Home| h.id == id && h.asked == asked;
        let homes: Vec<Home> = self
            .look(|g| g.parts.iter().filter(same).cloned().collect())
            .ok()?;
        homes.into_iter().rev().find_map(|home| {
            let kept = segment::kept(Path::new(&home.dir), id)?;
            Some((home.dir, kept))
        })
    }

    /// ลบท่อนของเรื่องพวกนี้ทุกโฟลเดอร์ที่จดไว้ คืนเหตุผลของที่ยังลบไม่ได้
    pub(super) fn drop_parts(&self, ids: &[String]) -> Vec<String> {
        let ours = |home: &Home| ids.contains(&home.id);
        // ล็อกเป็นพิษแล้วคำสั่งถัดไปของผู้ใช้บอกเอง ท่อนที่จดไว้ยังอยู่ในไฟล์คิว
        let homes = self.look(|g| g.parts.iter().filter(|h| ours(h)).cloned().collect());
        self.drop_homes(homes.unwrap_or_default())
    }

    /// ลบท่อนตามคำสั่งของผู้ใช้ · ระหว่างลบคิวยังไม่หยิบเรื่องนั้น เรื่องที่คิวหยิบไปก่อนแล้วไม่แตะ
    /// ท่อนในโฟลเดอร์อาจเป็นของรอบใหม่แล้ว ของเก่าที่ค่าไม่ตรงตัวแบ่งท่อนรู้เองและเริ่มใหม่ (AUDIT encode ข้อ 75)
    pub(super) fn clear_parts(&self, ids: &[String]) -> Vec<String> {
        let kept = |g: &Inner, id: &String| g.parts.iter().any(|h| h.id == *id);
        if !self
            .look(|g| ids.iter().any(|id| kept(g, id)))
            .unwrap_or(false)
        {
            return vec![];
        }
        let idle = self.steer(|g| {
            let mut idle = ids.to_vec();
            idle.retain(|id| !g.active.contains_key(id));
            g.clearing.extend(idle.iter().cloned());
            idle
        });
        let idle = idle.unwrap_or_default();
        let left = self.drop_parts(&idle);
        let _ = self.steer(|g| {
            for id in &idle {
                if let Some(at) = g.clearing.iter().position(|c| c == id) {
                    g.clearing.swap_remove(at);
                }
            }
        });
        left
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
                let kept = self.unfinished(&home.id, &home.asked).map(|(_, kept)| kept);
                if kept.is_some() || !is_away(dir) {
                    let _ = self.record(|g| {
                        let idle = |i: &&mut super::EncodeItem| i.state != EncodeState::Work;
                        if let Some(item) = g.item(&home.id).filter(idle) {
                            item.segments = kept;
                        }
                        g.compare_parts(&home.id);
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
                Some(i) if i.folder(&set) == home.dir || i.asked(&set) == home.asked => Fate::Count,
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
