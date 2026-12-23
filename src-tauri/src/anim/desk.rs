//! โต๊ะทำงานของภาพเคลื่อนไหว ม้วนพักกับไฟล์ลองที่จำไว้ระหว่างเปิดหน้าต่าง (BUGS ข้อ 1113) · ไม่รู้จัก Tauri เทสสร้างเองได้
//! ปรับคุณภาพแล้วลองใหม่ใช้ม้วนเดิม ไม่ต้องถอดหนัง · ลองครบทั้งช่วงแล้วกดบันทึก ก็ใช้ม้วนนั้นต่อ
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde::Serialize;

use super::Miss;
use super::make::{Order, Piece, make, remarks};
use super::makers::Maker;
use super::plan::Plan;
use super::roll::{self, Roll};
use super::spec::{AnimSpec, Play};
use crate::app::finish::free_name;
use crate::app::lock::LockExt;
use crate::cover::poster_image::unique;
use crate::cover::rename::{check_name, move_no_replace};
use crate::vencode::Ctx;
use crate::vencode::queue::Sources;
use crate::vencode::scratch::Scratch;
use crate::vencode::source::{self, SourceInfo};

/// ไฟล์ลองที่เก็บไว้ต่อหน้าต่าง หน้าจอยังแสดงตัวก่อนอยู่จนตัวใหม่โหลดเสร็จ
const KEEP: usize = 3;
/// ลองบางส่วน อย่างน้อยเท่านี้เฟรม อย่างมากเท่านี้วินาที
const FEW: f64 = 8.0;
const LONG: f64 = 3.0;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Tried {
    pub file: String,
    pub bytes: u64,
    pub frames: u64,
    pub seconds: f64,
    pub whole: Whole,
}

/// ขนาดที่คาดของทั้งช่วง ลองทั้งช่วงแล้วสามเลขเท่ากัน
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Whole {
    pub bytes: u64,
    pub low: u64,
    pub high: u64,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Made {
    pub file: String,
    pub bytes: u64,
    pub frames: u64,
    pub seconds: f64,
    pub notes: Vec<String>,
}

struct Kept {
    /// หน้าต่างที่ขอไว้
    id: String,
    key: String,
    roll: Arc<Roll>,
}

#[derive(Default)]
pub struct Desk {
    seen: Sources,
    /// ม้วนเดียวพอ ม้วนหนึ่งใหญ่ได้หลายร้อย MB
    roll: Mutex<Option<Kept>>,
    tries: Mutex<HashMap<String, Vec<PathBuf>>>,
}

/// งานที่หน้าจอสั่ง
pub struct Ask<'a> {
    pub id: &'a str,
    pub path: &'a str,
    pub spec: &'a AnimSpec,
}

impl Desk {
    /// ข้อมูลหนัง จำไว้จนไฟล์เปลี่ยน
    pub fn source(&self, path: &str, tools: &Path) -> Result<Arc<SourceInfo>, String> {
        self.seen.fetch(path, |p| source::read(tools, p))
    }

    /// ลองทำไว้เล่นบนจอ · shelf โฟลเดอร์ที่หน้าจอเปิดไฟล์ได้
    pub fn attempt(&self, ask: &Ask, shelf: &Path, cx: &Ctx) -> Result<Tried, Miss> {
        let src = self.source(ask.path, cx.tools)?;
        let all = Plan::new(ask.spec, src.clone())?;
        let frames = ask.spec.play.frames(all.frames);
        let part = part_of(ask.spec, &all, Maker::of(ask.spec, cx.tools));
        let spec = part.as_ref().unwrap_or(ask.spec);
        let plan = if part.is_some() {
            Plan::new(spec, src)?
        } else {
            all
        };
        std::fs::create_dir_all(shelf).map_err(|e| format!("สร้างโฟลเดอร์ภาพที่ลองไม่ได้ {e}"))?;
        let roll = self.keep_roll(ask.id, &plan, shelf, cx)?;
        let scale = if part.is_some() {
            frames as f64 / spec.play.frames(roll.frames) as f64
        } else {
            1.0
        };
        let scratch = Scratch::new(shelf, "try", cx.work)?;
        let order = Order {
            spec,
            roll: &roll,
            limit: spec.limit().map(|limit| (limit as f64 / scale) as u64),
            scale,
        };
        let piece = make(&order, cx, &scratch, &|_| {})?;
        let file = shelf.join(format!("try-{}.{}", unique(), spec.kind.ext()));
        settle(&piece, || file.clone())?;
        self.show(ask.id, &file, cx)?;
        Ok(Tried {
            file: file.to_string_lossy().into(),
            bytes: piece.bytes,
            frames: piece.found.frames,
            seconds: piece.found.seconds,
            whole: Whole::of(piece.bytes, scale),
        })
    }

    /// ทำจริงลงโฟลเดอร์ปลายทาง ชื่อซ้ำต่อเลขให้เอง · done ได้ 0 ถึง 1
    pub fn save(
        &self,
        ask: &Ask,
        (dir, name): (&Path, &str),
        cx: &Ctx,
        done: &dyn Fn(f64),
    ) -> Result<Made, Miss> {
        let fresh = !dir.exists();
        let name = name.trim();
        // ชื่อซ้ำไม่นับเป็นข้อผิด เทียบกับชื่อที่ไม่มีจริง
        check_name(&dir.join("partial-none.partial-none"), name).map_err(|p| {
            let all = [Some(p.title), p.detail];
            all.into_iter().flatten().collect::<Vec<_>>().join(" ")
        })?;
        let plan = Plan::new(ask.spec, self.source(ask.path, cx.tools)?)?;
        std::fs::create_dir_all(dir)
            .map_err(|e| format!("สร้างโฟลเดอร์เก็บภาพ {} ไม่ได้ {e}", dir.display()))?;
        let made = self.save_in(ask.spec, &plan, (dir, name), cx, done);
        if made.is_err() && fresh {
            // ไม่ได้ไฟล์ โฟลเดอร์ว่างที่เพิ่งสร้างไม่ค้างไว้ · ลบได้เฉพาะโฟลเดอร์ว่าง
            let _ = std::fs::remove_dir(dir);
        }
        made
    }

    fn save_in(
        &self,
        spec: &AnimSpec,
        plan: &Plan,
        (dir, name): (&Path, &str),
        cx: &Ctx,
        done: &dyn Fn(f64),
    ) -> Result<Made, Miss> {
        /// ถ่ายลงม้วนเป็นส่วนเท่านี้ของงาน
        const FILMING: f64 = 0.4;
        let (roll, from) = if let Some(roll) = self.known(&plan.key()) {
            (roll, 0.0)
        } else {
            let roll = roll::shoot(plan, cx, dir, &|v| done(v * FILMING))?;
            (Arc::new(roll), FILMING)
        };
        let scratch = Scratch::new(dir, name, cx.work)?;
        let order = Order {
            spec,
            roll: &roll,
            limit: spec.limit(),
            scale: 1.0,
        };
        let piece = make(&order, cx, &scratch, &|v| done(from + v * (1.0 - from)))?;
        let wanted = PathBuf::from(format!("{name}.{}", spec.kind.ext()));
        let file = settle(&piece, || free_name(dir, &wanted))?;
        let mut notes = remarks(spec, plan.size, cx);
        notes.extend(piece.notes.iter().cloned());
        done(1.0);
        Ok(Made {
            file: file.to_string_lossy().into(),
            bytes: piece.bytes,
            frames: piece.found.frames,
            seconds: piece.found.seconds,
            notes,
        })
    }

    /// ปิดหน้าต่างแล้ว ของที่พักไว้ให้หน้าต่างนั้นไม่มีใครใช้
    pub fn forget(&self, id: &str) {
        let mut kept = self.roll.lock_or_recover();
        if kept.as_ref().is_some_and(|k| k.id == id) {
            *kept = None;
        }
        drop(kept);
        let files = self.tries.lock_or_recover().remove(id);
        for file in files.into_iter().flatten() {
            let _ = std::fs::remove_file(file);
        }
    }

    fn known(&self, key: &str) -> Option<Arc<Roll>> {
        let kept = self.roll.lock_or_recover();
        let kept = kept.as_ref().filter(|k| k.key == key)?;
        Some(kept.roll.clone())
    }

    fn keep_roll(&self, id: &str, plan: &Plan, shelf: &Path, cx: &Ctx) -> Result<Arc<Roll>, Miss> {
        let key = plan.key();
        if let Some(roll) = self.known(&key) {
            return Ok(roll);
        }
        // คืนที่ว่างของม้วนเก่าก่อนถ่ายม้วนใหม่
        *self.roll.lock_or_recover() = None;
        let roll = Arc::new(roll::shoot(plan, cx, shelf, &|_| {})?);
        let mut kept = self.roll.lock_or_recover();
        // ถามในล็อกเดียวกับ forget หน้าต่างที่ปิดไปแล้วไม่ทิ้งม้วนไว้
        if (cx.stop)() {
            return Err(Miss::Stopped);
        }
        *kept = Some(Kept {
            id: id.into(),
            key,
            roll: roll.clone(),
        });
        Ok(roll)
    }

    fn show(&self, id: &str, file: &Path, cx: &Ctx) -> Result<(), Miss> {
        let mut all = self.tries.lock_or_recover();
        if (cx.stop)() {
            let _ = std::fs::remove_file(file);
            return Err(Miss::Stopped);
        }
        let mine = all.entry(id.into()).or_default();
        mine.push(file.into());
        while mine.len() > KEEP {
            let _ = std::fs::remove_file(mine.remove(0));
        }
        Ok(())
    }
}

impl Whole {
    /// ส่วนที่ลองอาจนิ่งหรือขยับมากกว่าส่วนที่เหลือ จึงบอกเป็นช่วง
    fn of(bytes: u64, scale: f64) -> Self {
        let all = bytes as f64 * scale;
        let (low, high) = if scale > 1.0 { (0.7, 1.4) } else { (1.0, 1.0) };
        let [low, bytes, high] = [low, 1.0, high].map(|by| (all * by).round() as u64);
        Self { bytes, low, high }
    }
}

/// ส่วนที่ลองแทนทั้งช่วง ไม่มีคือลองทั้งช่วงได้เลย · เริ่มจากฝั่งที่ไฟล์เล่นก่อน
fn part_of(spec: &AnimSpec, plan: &Plan, maker: Maker) -> Option<AnimSpec> {
    let dots = plan.size.dots() * spec.play.frames(plan.frames);
    let budget = maker.brisk();
    if dots <= budget {
        return None;
    }
    // นับเป็นเฟรมของไฟล์ ส่วนที่ลองจึงได้เฟรมชุดเดียวกับไฟล์เต็ม ไม่เลื่อนไปอยู่ระหว่างกลาง
    let fits = plan.frames as f64 * budget as f64 / dots as f64;
    let few = fits.min(LONG * plan.rate.fps()).max(FEW).round();
    let left = plan.frames as f64 - few;
    if left <= 0.0 {
        return None;
    }
    let each = spec.speed / plan.rate.fps();
    let mut part = spec.clone();
    if spec.play == Play::Back {
        part.from = spec.from + left * each;
    } else {
        part.to = spec.from + few * each;
    }
    Some(part)
}

/// ย้ายไฟล์ที่ตรวจแล้วออกจากโฟลเดอร์ชั่วคราวโดยไม่ทับของใคร · สองงานเสร็จพร้อมกันได้คนละชื่อ
fn settle(piece: &Piece, to: impl Fn() -> PathBuf) -> Result<PathBuf, String> {
    for _ in 0..20 {
        let to = to();
        match move_no_replace(&piece.file, &to) {
            Ok(()) => return Ok(to),
            Err(p) if p.kind == "duplicate" => {}
            Err(p) => return Err(format!("ตั้งชื่อไฟล์ใหม่ไม่ได้ {}", p.title)),
        }
    }
    Err("ตั้งชื่อไฟล์ใหม่ไม่ได้ มีไฟล์ชื่อนี้เกิดขึ้นตลอด".into())
}

#[cfg(test)]
#[path = "desk_tests.rs"]
mod tests;
