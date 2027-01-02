//! หน้าปกของฉาก โฟลเดอร์ scene-covers (BUGS ข้อ 1112) · ทำทีละฉากเบื้องหลัง ฉากที่จำล่าสุดได้ก่อน
//! 🔴 ไม่รอให้คิว encode ว่าง คิวเดินได้ทั้งคืน · หมดเวลาเพราะเครื่องแน่นหรือไดรฟ์หลับไม่ใช่ทำไม่ได้ ลองใหม่เอง
//! ฉากไหนยังไม่มีหน้าปกดูจากรายการเอง ไม่มีคิวแยก ปิดโปรแกรมกลางทางเปิดใหม่ทำต่อ
//! pick.rs เลือกเฟรม · รูปที่ไม่มีฉากไหนใช้ลบตอนเปิดโปรแกรมรอบหน้า ลบฉากแล้วเลิกทำได้จนกว่าจะปิดโปรแกรม
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex};
use std::time::{Duration, Instant, SystemTime};

use super::saved::{Cover, Scene, Span};
use super::shots::{Miss, Shot};
use super::store::Scenes;
use crate::app::actlog;
use crate::app::lock::LockExt;

pub mod pick;

const PART: &str = "part";
/// ไฟล์หนังไม่อยู่ เว้นเท่านี้ค่อยถามดิสก์อีก คลังเปลี่ยนหรือมีฉากใหม่ถามทันที
const AWAY: Duration = Duration::from_secs(600);

/// ฉากที่ต้องมีหน้าปกใหม่
#[derive(Clone, Debug, PartialEq)]
pub struct Job {
    pub scene: String,
    pub film: PathBuf,
    pub span: Span,
    /// ยังไม่รู้ว่าไฟล์ยาวเท่าไหร่ ไฟล์ที่ไม่ได้อยู่บนชั้นอ่านพร้อมหน้าปก ตอนจำฉากต้องตอบทันที
    pub measure: bool,
    /// เฟรมที่ผู้ใช้เลือกเอง รูปหายไปถ่ายเฟรมเดิม · ไม่มีคือโปรแกรมเลือกให้
    pub at: Option<f64>,
}

pub struct Taken {
    pub shot: Shot,
    /// ความยาวไฟล์ เฉพาะงานที่ขอ measure
    pub duration: Option<f64>,
}

impl Job {
    /// ฉากยังต้องการหน้าปกจากช่วงนี้อยู่
    fn fits(&self, scene: &Scene) -> bool {
        scene.id == self.scene && scene.span == self.span && needs(scene)
    }
}

/// ของนอกที่ตัวทำหน้าปกต้องใช้ เทสใส่ของปลอม
pub trait World: Send + Sync + 'static {
    /// ที่อยู่ล่าสุดของไฟล์หนังของฉากพวกนี้ ลำดับเดียวกัน
    fn films(&self, scenes: &[Scene]) -> Vec<PathBuf>;
    fn shoot(&self, job: &Job, stop: &dyn Fn() -> bool) -> Result<Taken, Miss>;
    /// กำลังย้ายที่เก็บข้อมูล เขียนตอนนี้แล้วรูปหาย
    fn paused(&self) -> bool;
    fn closing(&self) -> bool;
    /// ก่อนเริ่มไล่ทำแต่ละรอบ
    fn before_round(&self);
    /// รายการเปลี่ยนแล้ว บอกหน้าจอ
    fn changed(&self);
}

/// ฉากที่รอบนี้ยังไม่ทำ
struct Held {
    span: Span,
    until: Until,
}

/// ฉากที่พักไว้ลองใหม่เมื่อไหร่
enum Until {
    /// เครื่องแน่นหรือไดรฟ์ช้า
    Time(Instant),
    /// ไฟล์หนังไม่อยู่ ถามดิสก์ซ้ำทุกนาทีทำให้ฮาร์ดดิสก์ที่ตั้งให้หลับไม่ได้หลับ (BUGS ข้อ 1534)
    News(Instant),
    /// ถอดภาพช่วงนี้ไม่ได้เพราะอะไร ไม่ลองซ้ำจนกว่าช่วงเปลี่ยน ผู้ใช้สั่ง หรือเปิดโปรแกรมใหม่
    Asked(String),
}

pub struct Covers {
    dir: PathBuf,
    /// เริ่มใช้เมื่อไหร่ รูปที่ใหม่กว่านี้อาจเพิ่งวางและยังไม่ได้จดลงรายการ
    born: SystemTime,
    /// เครื่องแน่นหรือไฟล์ไม่อยู่ เว้นเท่านี้ก่อนลองใหม่
    pause: Duration,
    held: Mutex<HashMap<String, Held>>,
    rung: Mutex<bool>,
    bell: Condvar,
}

pub fn needs(scene: &Scene) -> bool {
    scene.cover.as_ref().is_none_or(|cover| cover.stale)
}

/// เฟรมที่ผู้ใช้เลือกเองและยังอยู่ในฉาก
fn picked(scene: &Scene) -> Option<f64> {
    let mine = scene.cover.as_ref().filter(|cover| !cover.auto)?;
    scene.span.holds(mine.at).then_some(mine.at)
}

/// ชื่อต่างกันทุกเฟรม หน้าจอที่จำรูปตามที่อยู่ไว้ไม่แสดงรูปเก่า
fn picture_name(scene: &str, at: f64) -> String {
    let plain = |c: &char| c.is_ascii_alphanumeric() || *c == '-';
    let scene: String = scene.chars().filter(plain).collect();
    format!("{scene}-{}.jpg", (at * 1000.0) as u64)
}

impl Covers {
    pub fn new(dir: PathBuf, pause: Duration) -> Self {
        Self {
            dir,
            born: SystemTime::now(),
            pause,
            held: Mutex::default(),
            rung: Mutex::default(),
            bell: Condvar::new(),
        }
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    /// มีฉากใหม่ ช่วงเปลี่ยน หรือคลังเปลี่ยน · ไฟล์ที่ไม่อยู่อาจกลับมาแล้ว
    pub fn ring(&self) {
        let waits = |held: &mut Held| !matches!(held.until, Until::News(_));
        self.held.lock_or_recover().retain(|_, held| waits(held));
        *self.rung.lock_or_recover() = true;
        self.bell.notify_all();
    }

    /// ผู้ใช้สั่งเลือกใหม่ ช่วงที่เคยทำไม่ได้ก็ลองอีก
    pub fn forgive(&self, scene: &str) {
        self.held.lock_or_recover().remove(scene);
        self.ring();
    }

    /// ทำหน้าปกของฉากนี้ไม่ได้เพราะอะไร
    pub fn flaw(&self, scene: &Scene) -> Option<String> {
        let held = self.held.lock_or_recover();
        let held = held.get(&scene.id).filter(|held| held.span == scene.span);
        match held.map(|held| &held.until) {
            Some(Until::Asked(why)) => Some(why.clone()),
            _ => None,
        }
    }

    /// ทำตลอดที่เปิดโปรแกรม เรียกในเธรดของตัวเอง
    pub fn run(&self, scenes: &Scenes, world: &dyn World) {
        while !world.closing() {
            world.before_round();
            self.round(scenes, world);
            let rung = self.rung.lock_or_recover();
            let woken = self
                .bell
                .wait_timeout_while(rung, self.pause, |rung| !*rung);
            if let Ok((mut rung, _)) = woken {
                *rung = false;
            }
        }
    }

    /// ทำจนไม่เหลือฉากที่ทำได้ตอนนี้
    pub fn round(&self, scenes: &Scenes, world: &dyn World) {
        while !world.closing() && !world.paused() {
            let Some(job) = self.next(scenes, world) else {
                return;
            };
            // ฉากถูกลบหรือเปลี่ยนช่วงระหว่างทำ ไม่ต้องทำต่อ
            let wanted = || scenes.read(|all| all.iter().any(|s| job.fits(s)));
            let stop = || world.closing() || !wanted().unwrap_or(false);
            match world.shoot(&job, &stop) {
                Ok(taken) => match self.keep(scenes, &job, &taken) {
                    Ok(true) => world.changed(),
                    Ok(false) => {}
                    Err(why) => {
                        actlog::note("เก็บหน้าปกของฉากไม่ได้", &why);
                        self.hold(&job, self.later());
                    }
                },
                Err(Miss::Stopped) => {}
                Err(Miss::Slow) => self.hold(&job, self.later()),
                // ไฟล์หายไประหว่างอ่านก็ขึ้นว่าอ่านไม่ได้เหมือนกัน
                Err(Miss::Broken(_)) if !job.film.is_file() => self.hold(&job, self.later()),
                Err(Miss::Broken(why)) => {
                    actlog::note("ทำหน้าปกของฉากไม่ได้", &why);
                    self.hold(&job, Until::Asked(why));
                    world.changed();
                }
            }
        }
    }

    fn later(&self) -> Until {
        Until::Time(Instant::now() + self.pause)
    }

    fn hold(&self, job: &Job, until: Until) {
        let held = Held {
            span: job.span,
            until,
        };
        self.held.lock_or_recover().insert(job.scene.clone(), held);
    }

    fn is_held(&self, scene: &Scene) -> bool {
        let held = self.held.lock_or_recover();
        let held = held.get(&scene.id).filter(|held| held.span == scene.span);
        held.is_some_and(|held| match &held.until {
            Until::Time(again) | Until::News(again) => Instant::now() < *again,
            Until::Asked(_) => true,
        })
    }

    fn next(&self, scenes: &Scenes, world: &dyn World) -> Option<Job> {
        let waiting = scenes.read(|all| {
            let waiting = all.iter().filter(|s| needs(s) && !self.is_held(s));
            waiting.cloned().collect::<Vec<Scene>>()
        });
        // ไม่มีฉากรอก็ไม่ต้องไล่คลังทั้งคลัง
        let mut waiting = waiting.ok().filter(|all| !all.is_empty())?;
        waiting.sort_by_key(|s| std::cmp::Reverse(s.made));
        let films = world.films(&waiting);
        // ถามดิสก์ทีละไฟล์จนเจอไฟล์ที่อยู่ ไม่ไล่ถามครบทุกฉากทุกรอบ
        for (scene, film) in waiting.into_iter().zip(films) {
            let job = Job {
                at: picked(&scene),
                scene: scene.id,
                film,
                span: scene.span,
                measure: scene.file.duration <= 0.0,
            };
            if job.film.is_file() {
                return Some(job);
            }
            self.hold(&job, Until::News(Instant::now() + AWAY));
        }
        None
    }

    /// วางรูปแล้วจดลงรายการ · คืนว่าจดแล้วไหม ช่วงเปลี่ยนไประหว่างถ่ายไม่ใช้ภาพนี้
    fn keep(&self, scenes: &Scenes, job: &Job, taken: &Taken) -> Result<bool, String> {
        let cover = self.save(&job.scene, &taken.shot, job.at.is_none())?;
        let edited = scenes.edit(|all| {
            if let Some(scene) = all.iter_mut().find(|s| job.fits(s)) {
                scene.cover = Some(cover);
                if let Some(duration) = taken.duration {
                    scene.file.duration = duration;
                }
            }
            Ok(())
        })?;
        Ok(edited.changed)
    }

    pub fn save(&self, scene: &str, shot: &Shot, auto: bool) -> Result<Cover, String> {
        let failed = |e: std::io::Error| format!("เขียนรูปหน้าปกไม่ได้ {e}");
        std::fs::create_dir_all(&self.dir).map_err(failed)?;
        let path = picture_name(scene, shot.at);
        let home = self.dir.join(&path);
        let part = home.with_extension(PART);
        std::fs::write(&part, &shot.jpg).map_err(failed)?;
        std::fs::rename(&part, &home).map_err(failed)?;
        Ok(Cover {
            at: shot.at,
            path,
            auto,
            stale: false,
            rest: serde_json::Map::new(),
        })
    }

    pub fn has(&self, cover: &Cover) -> bool {
        self.dir.join(&cover.path).is_file()
    }

    /// ให้รูปกับรายการตรงกัน เรียกครั้งเดียวตอนเปิดโปรแกรม · ลบรูปจากรอบก่อนที่ไม่มีฉากไหนใช้ รูปที่หายไปทำใหม่
    /// รายการที่กู้มาจากไฟล์สำรองไม่ลบ รูปที่ไม่รู้จักอาจเป็นของรายการที่ใหม่กว่า
    pub fn tidy(&self, scenes: &Scenes) {
        let unplugged = std::fs::symlink_metadata(&self.dir).is_ok() && !self.dir.is_dir();
        if unplugged || !scenes.sound() {
            return;
        }
        let mut again = 0;
        let used = scenes.edit(|all| {
            for scene in all.iter_mut() {
                let mine = picked(scene).is_some();
                match &mut scene.cover {
                    Some(cover) if !self.has(cover) => {
                        again += 1;
                        // ที่เลือกเองจำเฟรมไว้ถ่ายใหม่ ย้ายเครื่องแล้วโฟลเดอร์รูปไม่ได้มาด้วย (BUGS ข้อ 1526)
                        cover.stale = true;
                        if !mine {
                            scene.cover = None;
                        }
                    }
                    _ => {}
                }
            }
            let covers = all.iter().filter_map(|s| s.cover.as_ref());
            Ok(covers.map(|c| c.path.clone()).collect::<HashSet<_>>())
        });
        if again > 0 {
            actlog::note("รูปหน้าปกของฉากหายไป ทำใหม่", &format!("{again} รูป"));
        }
        let Ok(used) = used else {
            return;
        };
        for entry in std::fs::read_dir(&self.dir).into_iter().flatten().flatten() {
            let (name, path) = (entry.file_name(), entry.path());
            let ours = path.extension().is_some_and(|e| e == "jpg" || e == PART);
            let made = entry.metadata().and_then(|facts| facts.modified());
            let old = made.is_ok_and(|made| made < self.born);
            if ours && old && !used.made.contains(&*name.to_string_lossy()) {
                let _ = std::fs::remove_file(path);
            }
        }
    }
}

#[cfg(test)]
mod tests;
