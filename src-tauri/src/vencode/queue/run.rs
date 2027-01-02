//! เดินคิว (BUGS ข้อ 1069 · รายงานข้อ 18.2.7 18.7.4) · เธรดเดียวคอยหยิบ เรื่องละหนึ่งเธรดคอยทำ พร้อมกันตามค่าตั้ง
//! เรื่องที่พังไม่หยุดคิว · ปิดโปรแกรมกลางทาง เรื่องที่ทำอยู่กลับเป็นรอ · ผู้ใช้สั่งหยุดเองเป็นหยุด
use crate::app::finish::Trouble;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use super::host::Stop;
use super::parts::Home;
use super::space::drive_of;
use super::store::Inner;
use super::{EncodeItem, EncodeState, Finished, Queue, QueueProblem};
use crate::app::actlog;
use crate::app::finish::{ApplyProblem, fail};
use crate::scene::SceneJob;
use crate::vencode::EncodeSet;
use crate::vencode::codecs;
use crate::vencode::power::After;
use crate::vencode::spec::EncodeResult;
use crate::vencode::target::CrfFound;
use crate::vencode::{card_turn, history, segment};

/// ไม่มีอะไรเปลี่ยนก็ตื่นมาดูทุกเท่านี้ ค่าตั้งทำพร้อมกันกี่เรื่องอยู่นอกคิว เปลี่ยนแล้วไม่มีใครปลุก
const WAKE: Duration = Duration::from_millis(300);

/// ผลของหนึ่งก้าวของเธรดเดินคิว
enum Tick {
    Rest,
    Again,
    End(Option<Finished>),
}

/// สิ่งที่ควรทำต่อ ดูจากคิวตอนนี้
enum Next {
    /// เต็มจำนวนที่ทำพร้อมกัน หรือรอเรื่องที่ทำอยู่จบ
    Wait,
    End,
    Take(Pick),
}

struct Pick {
    id: String,
    folder: String,
    /// ที่ตั้งไว้ว่าให้ไปที่ไหน แม่แบบยังไม่เติม
    asked: String,
    /// ชื่อจากแม่แบบ ไม่มีคือใช้ชื่อที่ตั้งไว้กับเรื่องหรือชื่อเดิม
    name: Option<String>,
    /// ที่ว่างที่ต้องมี รวมเรื่องที่ทำอยู่บนไดรฟ์เดียวกัน · 0 คือไม่มีเรื่องอื่นทำอยู่ เครื่องยนต์เช็กที่ว่างเองตอนเริ่ม
    room: u64,
}

/// เรื่องที่หยิบมาทำ สำเนา ณ ตอนหยิบ
struct Picked {
    item: EncodeItem,
    stop: Arc<AtomicBool>,
}

impl EncodeItem {
    /// ใช้การ์ดที่ทำสองงานพร้อมกันไม่ได้
    fn needs_card_alone(&self) -> bool {
        codecs::find(&self.job.spec.video.encoder).is_some_and(card_turn::one_by_one)
    }
}

impl Inner {
    /// เรื่องที่รอทำในรอบนี้ ตามลำดับในคิว · เรื่องที่เพิ่งจบแล้วถูกสั่งทำใหม่ทันที รอเธรดเดิมเก็บงานเสร็จก่อน
    /// มีจุดพักอยู่ข้างหน้า หยิบได้ถึงเรื่องนั้น
    fn waiting(&self) -> impl Iterator<Item = &EncodeItem> {
        let ours = |i: &&EncodeItem| self.scope.as_ref().is_none_or(|ids| ids.contains(&i.id));
        let mut halted = false;
        self.items
            .iter()
            .filter(ours)
            .filter(|i| i.state == EncodeState::Wait || self.active.contains_key(&i.id))
            .take_while(move |i| {
                let reached = !halted;
                halted |= i.halt;
                reached
            })
            .filter(|i| !self.active.contains_key(&i.id))
    }

    fn next(&self, set: &EncodeSet, closing: bool) -> Next {
        let idle = if self.active.is_empty() {
            Next::End
        } else {
            Next::Wait
        };
        if self.pausing || self.stopping || closing {
            return idle;
        }
        let mut waiting = self.waiting().peekable();
        if waiting.peek().is_none() {
            return idle;
        }
        // ยังอ่านไฟล์ไม่เสร็จ แทร็กยังไม่ได้เลือกให้ ข้ามไปก่อน · การ์ดที่ทำได้ทีละงานกำลังทำอยู่ ให้เรื่องที่ใช้ตัวอื่นได้ทำก่อน
        let working = |i: &&EncodeItem| self.active.contains_key(&i.id);
        let card_busy = self
            .items
            .iter()
            .filter(working)
            .any(EncodeItem::needs_card_alone);
        let ready = waiting.find(|i| {
            !i.unread() && !self.clearing.contains(&i.id) && !(card_busy && i.needs_card_alone())
        });
        let (Some(item), true) = (ready, self.active.len() < usize::from(set.jobs)) else {
            return Next::Wait;
        };
        let folder = item.folder(set);
        let drive = drive_of(folder);
        let beside: u64 = self
            .items
            .iter()
            .filter(|i| self.active.contains_key(&i.id) && drive_of(i.folder(set)) == drive)
            .map(EncodeItem::room)
            .sum();
        let (folder, name) = item.destination(set);
        Next::Take(Pick {
            id: item.id.clone(),
            folder,
            asked: item.asked(set),
            name,
            room: if beside == 0 { 0 } else { beside + item.room() },
        })
    }

    /// เรื่องที่มีจุดพักจบแล้ว ใช้ครั้งเดียว · ไม่มีเรื่องต่อก็ไม่ใช่การพัก คิวจบตามปกติ
    fn halt_after(&mut self, id: &str) {
        let halted = self.item(id).is_some_and(|i| std::mem::take(&mut i.halt));
        if halted && self.waiting().next().is_some() {
            self.pausing = true;
        }
    }

    /// จบรอบ · None คือถูกพัก หยุด หรือปิดโปรแกรม ไม่นับว่าทำจนหมด
    fn close(&mut self, closing: bool) -> Option<Finished> {
        let natural = !(self.pausing || self.stopping || closing);
        self.running = false;
        self.pausing = false;
        self.stopping = false;
        self.scope = None;
        let end = std::mem::take(&mut self.tally);
        // ผู้ใช้หยุดเองทุกเรื่อง แปลว่ายังอยู่หน้าเครื่อง ไม่ปิดเครื่องใส่
        let worked = end.done + end.failed > 0;
        natural.then_some(Finished {
            after: if worked { self.after } else { After::Nothing },
            ..end
        })
    }
}

impl Queue {
    pub(super) fn launch(self: &Arc<Self>, ids: Option<&[String]>) -> Result<(), String> {
        let fresh = self.steer(|g| {
            let fresh = !g.running;
            if fresh {
                g.tally = Finished::default();
                g.scope = ids.map(|ids| ids.iter().cloned().collect());
            } else if let (Some(scope), Some(ids)) = (&mut g.scope, ids) {
                scope.extend(ids.iter().cloned());
            } else {
                g.scope = None;
            }
            g.running = true;
            g.start_at = None;
            g.missed = None;
            g.pausing = false;
            g.stopping = false;
            fresh
        })?;
        if fresh {
            let queue = self.clone();
            std::thread::spawn(move || queue.walk());
        }
        Ok(())
    }

    fn walk(self: Arc<Self>) {
        let hold = self.host.hold();
        let end = loop {
            match self.step() {
                Ok(Tick::Rest) => self.rest(WAKE),
                Ok(Tick::Again) => {}
                Ok(Tick::End(end)) => break end,
                Err(why) => {
                    actlog::note("คิว encode หยุดเดิน", &why);
                    break None;
                }
            }
        };
        // ปล่อยก่อนบอกว่าจบ หน้าจอสั่งปิดเครื่องต่อได้เลย
        drop(hold);
        if let Some(end) = end {
            if let Err(why) = self.host.after_all(&end) {
                self.host.said("คำสั่งเมื่อหมดคิวไม่สำเร็จ", &why);
            }
            self.host.finished(end);
        }
        // เรื่องที่ค้างไว้ตอนเริ่มเข้ารหัส หาต่อ
        self.look_missing();
    }

    fn step(self: &Arc<Self>) -> Result<Tick, String> {
        let set = self.host.settings();
        let closing = self.host.closing();
        let mut pick = match self.look(|g| g.next(&set, closing))? {
            // ใครเริ่มก่อนทำจนเสร็จก่อน พักหรือหยุดคิวนี้ระหว่างรอได้ตามปกติ
            Next::Take(_) if self.host.ai_busy() => return Ok(Tick::Rest),
            Next::Take(pick) => pick,
            Next::Wait => return Ok(Tick::Rest),
            Next::End => return self.end(&set, closing),
        };
        if let Some((dir, _)) = self.unfinished(&pick.id, &pick.asked) {
            pick.folder = dir;
        }
        // ที่ว่างไม่พอทำพร้อมกัน รอเรื่องที่ทำอยู่จบก่อน ไม่ปล่อยให้ล้มทั้งคู่
        if pick.room > 0 && self.host.free(&pick.folder) < pick.room {
            return Ok(Tick::Rest);
        }
        if set.jobs > 1 && !self.has_memory(&pick.id)? {
            return Ok(Tick::Rest);
        }
        if let Some(picked) = self.take(&pick)? {
            let queue = self.clone();
            std::thread::spawn(move || queue.work(picked));
        }
        Ok(Tick::Again)
    }

    /// ดูซ้ำในล็อกเดียวกับที่ปิดรอบ เรื่องที่ใส่หรือกดเริ่มเข้ามาพอดีไม่ตกค้าง
    fn end(&self, set: &EncodeSet, closing: bool) -> Result<Tick, String> {
        self.steer(|g| match g.next(set, closing) {
            Next::End => Tick::End(g.close(closing)),
            _ => Tick::Again,
        })
    }

    /// ระหว่างดูที่ว่าง ผู้ใช้อาจพัก หยุด หรือเอาเรื่องนี้ออกไปแล้ว จึงดูซ้ำก่อนหยิบ
    fn take(&self, pick: &Pick) -> Result<Option<Picked>, String> {
        self.record(|g| {
            if g.pausing || g.stopping || g.clearing.contains(&pick.id) {
                return None;
            }
            let item = g.item(&pick.id).filter(|i| i.state == EncodeState::Wait)?;
            item.state = EncodeState::Work;
            item.problem = None;
            item.segments = None;
            // มีผลแล้วแปลว่าเสร็จแล้ว (file.rs) ผลของรอบก่อนจึงค้างไว้ไม่ได้
            item.result = None;
            let mut item = item.clone();
            // ใส่ในสำเนาเท่านั้น แปลงซ้ำวันหลังใช้โฟลเดอร์ที่ตั้งไว้ตอนนั้น
            item.job.out_dir.clone_from(&pick.folder);
            if let Some(name) = &pick.name {
                item.job.name.clone_from(name);
            }
            let stop = Arc::new(AtomicBool::new(false));
            g.active.insert(pick.id.clone(), stop.clone());
            // จดก่อนลงมือ ไฟดับกลางเรื่องแล้วยังรู้ว่าท่อนอยู่ไหน
            g.remember_parts(Home {
                id: pick.id.clone(),
                dir: pick.folder.clone(),
                asked: pick.asked.clone(),
                job: Some(item.job.clone()),
            });
            Some(Picked { item, stop })
        })
    }

    fn work(&self, picked: Picked) {
        let Picked { mut item, stop } = picked;
        let stopped = || stop.load(Ordering::SeqCst);
        let made = catch_unwind(AssertUnwindSafe(|| {
            let before = self.aim_first(&mut item, &stopped)?;
            self.host.encode(&item.id, &item.job, before, &stopped)
        }))
        .unwrap_or_else(|_| {
            Err(fail(
                Trouble::Other,
                "โปรแกรมทำงานผิดพลาดระหว่างแปลงเรื่องนี้",
                vec!["ไฟล์ต้นฉบับไม่ถูกแตะ กดลองใหม่ได้".into()],
            ))
        });
        let noted = catch_unwind(AssertUnwindSafe(|| match made {
            Ok(made) => {
                self.done(&mut item, made, &stopped);
                self.drop_parts(std::slice::from_ref(&item.id));
            }
            Err(why) => self.not_done(&item, why, stopped()),
        }));
        if noted.is_err() {
            self.fell_after(&item.id);
        }
        // เอาออกหลังแจ้งเตือนแล้ว คิวจึงไม่บอกว่าจบก่อนแจ้งเตือนของเรื่องสุดท้าย · ล็อกเป็นพิษ เธรดเดินคิวหยุดเองแล้ว
        let _ = self.steer(|g| g.active.remove(&item.id));
    }

    fn done(&self, item: &mut EncodeItem, mut made: EncodeResult, stop: Stop) {
        let at = crate::grab::now_ms();
        made.found = item.found.as_ref().and_then(CrfFound::aimed);
        // คลิปฉากเดียวอยู่ในคลังภาพ จดไว้กับฉากแล้ว (real.rs) ไม่ขึ้นชั้นไฟล์ที่แปลง
        let clip = matches!(item.job.scene, Some(SceneJob::Clip { .. }));
        if !clip && let Err(why) = history::add(&self.history(), item, &made, at) {
            actlog::note("จดไฟล์ที่แปลงแล้วไม่ได้", &why);
            made.notes.push(format!("จดลงรายการไฟล์ที่แปลงแล้วไม่ได้ {why}"));
        }
        self.host.listed();
        // จดก่อนเรียกคำสั่งของผู้ใช้ ซึ่งนานได้ถึงหนึ่งชั่วโมง ปิดโปรแกรมระหว่างนั้นแล้วเรื่องนี้ต้องไม่ถูกแปลงซ้ำ
        let _ = self.record(|g| {
            if let Some(kept) = g.item(&item.id) {
                (kept.finished, kept.result) = (Some(at), Some(made.clone()));
            }
        });
        if let Err(why) = self.host.after_each(item, &made, stop) {
            actlog::note("คำสั่งเมื่อแปลงเสร็จไม่สำเร็จ", &why);
            made.notes.push(format!("คำสั่งเมื่อแปลงเสร็จไม่สำเร็จ {why}"));
        }
        item.result = Some(made.clone());
        let left = self.record(|g| {
            g.tally.done += 1;
            // ตัดมาแค่ช่วงเดียว เทียบกับทั้งเรื่องไม่ได้
            if item.job.whole_film() {
                g.tally.saved += made.src_size as i64 - made.total() as i64;
                g.tally.damaged += u32::from(made.damaged);
            }
            if let Some(kept) = g.item(&item.id) {
                kept.state = EncodeState::Done;
                kept.finished = Some(at);
                // จดผลไว้แล้วก่อนเรียกคำสั่ง ไฟล์อาจเปลี่ยนชื่อไประหว่างนั้น เติมแค่หมายเหตุ
                match &mut kept.result {
                    Some(noted) => noted.notes = made.notes,
                    none => *none = Some(made),
                }
            }
            g.halt_after(&item.id);
            // เรื่องนี้ยังนับอยู่ในเรื่องที่ทำ
            (g.waiting().count() + g.active.len()).saturating_sub(1)
        });
        if let Ok(left) = left {
            self.host.item_done(item, left);
        }
    }

    /// โค้ดของเราเองล้มหลังแปลงจบ เรื่องนี้ต้องไม่ค้างว่ากำลังทำ · จดผลไว้แล้วคือได้ไฟล์ใหม่แล้ว (AUDIT encode ข้อ 76)
    fn fell_after(&self, id: &str) {
        let title = "โปรแกรมทำงานผิดพลาดหลังแปลงเรื่องนี้จบ";
        let saved = self.record(|g| {
            let working = |i: &&mut EncodeItem| i.state == EncodeState::Work;
            let Some(kept) = g.item(id).filter(working) else {
                return;
            };
            if let Some(made) = &mut kept.result {
                kept.state = EncodeState::Done;
                made.notes.push(format!("{title} ไฟล์ใหม่ใช้ได้ตามปกติ"));
                g.tally.done += 1;
            } else {
                kept.state = EncodeState::Fail;
                kept.finished = Some(crate::grab::now_ms());
                let detail = vec!["ไฟล์ต้นฉบับไม่ถูกแตะ กดลองใหม่ได้".into()];
                kept.problem = Some(fail(Trouble::Other, title, detail).into());
                g.tally.failed += 1;
            }
            g.halt_after(id);
        });
        if let Err(why) = saved {
            actlog::note("จดผลของคิว encode ไม่ได้", &why);
        }
    }

    fn not_done(&self, item: &EncodeItem, why: ApplyProblem, asked: bool) {
        let cancelled = why.kind == Trouble::Cancelled;
        let closing = cancelled && !asked && self.host.closing();
        let state = match (closing, cancelled) {
            (true, _) => EncodeState::Wait,
            (_, true) => EncodeState::Stop,
            _ => EncodeState::Fail,
        };
        // งานที่ส่งให้ทำมีโฟลเดอร์จริงใส่มาแล้ว (take)
        let segments = segment::kept(Path::new(&item.job.out_dir), &item.id);
        let saved = self.record(|g| {
            if state == EncodeState::Fail {
                g.tally.failed += 1;
            }
            if let Some(kept) = g.item(&item.id) {
                kept.state = state;
                kept.segments = segments;
                if state != EncodeState::Wait {
                    kept.finished = Some(crate::grab::now_ms());
                    kept.problem = Some(why.into());
                }
            }
            if state != EncodeState::Wait {
                g.halt_after(&item.id);
            }
        });
        if let Err(why) = saved {
            actlog::note("จดผลของคิว encode ไม่ได้", &why);
        }
    }

    /// พักหลังจบเรื่องที่ทำอยู่ · on เป็นเท็จคือทำต่อ
    pub fn pause(&self, on: bool) -> Result<(), QueueProblem> {
        Ok(self.steer(|g| g.pausing = on && g.running)?)
    }

    /// หยุดทันที · ไม่มี id คือทั้งคิว เรื่องที่รออยู่ยังรอต่อ
    pub fn stop(&self, id: Option<&str>) -> Result<(), QueueProblem> {
        if id.is_none() {
            self.begin_stop.store(true, Ordering::SeqCst);
        }
        Ok(self.steer(|g| {
            for (work, stop) in &g.active {
                if id.is_none_or(|id| id == work) {
                    stop.store(true, Ordering::SeqCst);
                }
            }
            if id.is_none() {
                g.stopping = g.running;
            }
        })?)
    }
}
