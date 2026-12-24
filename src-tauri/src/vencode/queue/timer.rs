//! ตั้งเวลาเริ่ม กับจุดพักในคิว (แผน encode ชั้น 5.4 · BUGS ข้อ 1171)
//! เวลาที่ตั้งไม่จำข้ามการปิดโปรแกรม เครื่องที่เพิ่งเปิดตอนเช้าไม่เริ่มงานของเมื่อคืนเองโดยไม่มีใครสั่ง
use std::sync::Arc;
use std::time::Duration;

use super::{Queue, QueueProblem};
use crate::app::actlog;

/// นาฬิกาของเครื่องเปลี่ยนได้ระหว่างรอ จึงดูเวลาใหม่ทุกครั้ง ไม่หลับรวดเดียวถึงเวลา
const LOOK: Duration = Duration::from_secs(1);

impl Queue {
    /// at มิลลิวินาทีนับจาก 1970 ไม่มีคือยกเลิก · ตั้งใหม่แทนของเดิม · กดเริ่มเองก่อนถึงเวลา เวลาที่ตั้งไว้หายไป (launch)
    pub fn start_at(self: &Arc<Self>, at: Option<i64>) -> Result<(), QueueProblem> {
        let Some(at) = at else {
            self.steer(|g| g.start_at = None)?;
            return Ok(());
        };
        if at <= self.host.now() {
            return Err(QueueProblem::new("time", "เวลานี้ผ่านไปแล้ว", vec![]));
        }
        if self.look(|g| g.running)? {
            let why = "คิวกำลังทำอยู่ ตั้งเวลาเริ่มไม่ได้";
            return Err(QueueProblem::new("busy", why, vec![]));
        }
        self.steer(|g| {
            g.start_at = Some(at);
            g.missed = None;
        })?;
        let queue = self.clone();
        std::thread::spawn(move || queue.wait_for(at));
        Ok(())
    }

    fn wait_for(self: Arc<Self>, at: i64) {
        // เครื่องหลับไปก่อนก็ไม่ได้เริ่ม · ถือตัวถามก่อนปิดโปรแกรมไว้ด้วย
        let hold = self.host.hold();
        loop {
            let still = self.look(|g| g.start_at == Some(at));
            if self.host.closing() || still != Ok(true) {
                return;
            }
            if self.host.now() >= at {
                break;
            }
            self.rest(LOOK);
        }
        let begun = self.start(None);
        drop(hold);
        // ไม่มีใครอยู่หน้าจอ เหตุที่เริ่มไม่ได้ต้องค้างไว้ให้เห็นตอนกลับมา
        let told = self.steer(|g| {
            if g.start_at == Some(at) {
                g.start_at = None;
            }
            if let Err(why) = &begun {
                g.missed = Some(why.clone());
            }
        });
        if let Err(why) = &begun {
            self.host.said("ถึงเวลาแล้วแต่เริ่มคิวไม่ได้", &why.title);
        }
        if let Err(why) = told {
            actlog::note("ตั้งเวลาเริ่มคิว encode", &why);
        }
    }

    /// เริ่มเองโดยไม่มีใครกด · ผู้ใช้สั่งพักหรือตั้งเวลาไว้ ไม่เริ่มทับ เรื่องที่ใส่รออยู่ในคิว
    pub fn start_quietly(self: &Arc<Self>, ids: &[String]) {
        if self.look(|g| g.pausing || g.stopping || g.start_at.is_some()) != Ok(false) {
            return;
        }
        if let Err(why) = self.start(Some(ids)) {
            self.host.said("เริ่มแปลงเองไม่ได้", &why.title);
            let _ = self.steer(|g| g.missed = Some(why));
        }
    }

    /// แจ้งเตือนของ Windows
    pub fn tell(&self, title: &str, body: &str) {
        self.host.said(title, body);
    }

    /// จุดพัก ทำเรื่องนี้จบแล้วไม่หยิบเรื่องถัดไป
    pub fn set_halt(&self, id: &str, on: bool) -> Result<(), QueueProblem> {
        self.edit(|items| {
            if let Some(item) = items.iter_mut().find(|i| i.id == id) {
                item.halt = on;
            }
            Ok(())
        })
    }

    /// ล้างเหตุที่เริ่มไม่ได้หลังผู้ใช้อ่านแล้ว
    pub fn forget_missed(&self) -> Result<(), QueueProblem> {
        Ok(self.steer(|g| g.missed = None)?)
    }
}

#[cfg(test)]
#[path = "timer_tests.rs"]
mod tests;
