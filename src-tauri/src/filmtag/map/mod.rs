//! แผนที่ภาพทั้งเรื่อง ภาพเล็กจากคีย์เฟรมเรียงเป็นแผ่น (BUGS ข้อ 1229 · แผนขั้น 3)
//! ถอดเฉพาะคีย์เฟรม หนังสองชั่วโมงใช้ราวครึ่งนาที แผ่นไหนเสร็จหน้าจอเห็นก่อน · ภาพตรงเฟรมตอนซูมใช้ scene_strip
//! เลิกกลางทางได้ แผ่นที่เสร็จแล้วเก็บไว้ทำต่อ · เปิดเกินจำนวนที่เก็บ ลบของเรื่องที่ไม่ได้เปิดนานสุด ไม่ใช่ข้อมูลของผู้ใช้
mod cuts;
mod make;
mod sheets;

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use sha2::{Digest, Sha256};

pub use cuts::Cut;
pub use sheets::Shown;

use crate::app::lock::LockExt;
use crate::media::probe::hex;
use crate::scene::head::print_of;
use crate::scene::shots::Miss;

/// เก็บไว้กี่เรื่อง เรื่องละราวสามเมกะไบต์
const KEPT: usize = 100;
/// มีคนทำแผนที่เรื่องอื่นอยู่ รอเท่านี้แล้วดูใหม่
const WAIT: Duration = Duration::from_millis(300);

/// งานของเรื่องหนึ่ง
#[derive(Default)]
struct Making {
    stop: Arc<AtomicBool>,
    /// สั่งเลิกแล้วกลับมาเปิดก่อนเลิกเสร็จ ทำต่อในงานเดิม
    again: bool,
}

impl Making {
    fn leave(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        self.again = false;
    }
}

pub struct Maps {
    dir: PathBuf,
    making: Mutex<HashMap<PathBuf, Making>>,
    /// ทำไม่ได้เพราะอะไร บอกหน้าจอครั้งเดียว ถามอีกครั้งคือลองใหม่
    failed: Mutex<HashMap<PathBuf, String>>,
}

/// ของนอกโฟลเดอร์นี้ที่ตัวทำแผนที่ต้องใช้
pub trait Site: Send + Sync {
    fn tools(&self) -> PathBuf;
    fn closing(&self) -> bool;
    /// มีแผ่นใหม่ หรือจบแล้ว
    fn drawn(&self, film: &Path);
}

impl Maps {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            making: Mutex::default(),
            failed: Mutex::default(),
        }
    }

    fn home(&self, film: &Path) -> PathBuf {
        self.dir.join(&hex(&Sha256::digest(print_of(film)))[..16])
    }

    /// เท่าที่มีตอนนี้ ยังไม่ครบเริ่มทำต่อให้เบื้องหลัง
    pub fn ask(self: &Arc<Self>, film: &Path, site: Arc<dyn Site>) -> Result<Shown, String> {
        let home = self.home(film);
        if let Some(why) = self.failed.lock_or_recover().remove(&home) {
            return Err(why);
        }
        let have = sheets::read(&home);
        if have.whole() {
            sheets::touch(&home);
            return Ok(have.shown(&home));
        }
        let stop = {
            let mut making = self.making.lock_or_recover();
            if let Some(now) = making.get_mut(&home) {
                now.again = now.stop.load(Ordering::SeqCst);
                return Ok(have.shown(&home));
            }
            // ดูได้ทีละเรื่อง เรื่องก่อนเลิกไปก่อน เปิดกลับมาแล้วทำต่อ
            making.values_mut().for_each(Making::leave);
            let new = Making::default();
            let stop = new.stop.clone();
            making.insert(home.clone(), new);
            stop
        };
        let shown = have.shown(&home);
        let (maps, film) = (self.clone(), film.to_path_buf());
        std::thread::spawn(move || {
            sheets::tidy(&maps.dir, &home, KEPT);
            let over = || stop.load(Ordering::SeqCst) || site.closing();
            let made = loop {
                let made = make::run(&site.tools(), &film, &home, &over, &|| site.drawn(&film));
                let mut making = maps.making.lock_or_recover();
                let back = making
                    .get_mut(&home)
                    .is_some_and(|now| std::mem::take(&mut now.again));
                if !back || site.closing() || !matches!(made, Err(Miss::Stopped)) {
                    making.remove(&home);
                    break made;
                }
                stop.store(false, Ordering::SeqCst);
            };
            if let Err(Miss::Broken(why)) = &made {
                maps.failed
                    .lock_or_recover()
                    .insert(home.clone(), why.clone());
            }
            if !matches!(made, Err(Miss::Stopped)) {
                site.drawn(&film);
            }
        });
        Ok(shown)
    }

    /// เส้นแบ่งซีนของเรื่องนี้ ยังไม่มีแผนที่ทำให้จบก่อน · AI แนะนำช่วงใช้ (hint/)
    /// ผู้ใช้เปิดเรื่องอื่นอยู่ให้ผู้ใช้ก่อน แล้วค่อยกลับมาทำต่อ
    pub fn cuts(
        &self,
        film: &Path,
        site: &dyn Site,
        over: &dyn Fn() -> bool,
    ) -> Result<Vec<Cut>, Miss> {
        let home = self.home(film);
        loop {
            let have = sheets::read(&home);
            if let Some(cuts) = have.cuts.filter(|_| have.done) {
                return Ok(cuts);
            }
            if over() || site.closing() {
                return Err(Miss::Stopped);
            }
            let stop = {
                let mut making = self.making.lock_or_recover();
                let free = making.is_empty();
                free.then(|| making.entry(home.clone()).or_default().stop.clone())
            };
            let Some(stop) = stop else {
                std::thread::sleep(WAIT);
                continue;
            };
            sheets::tidy(&self.dir, &home, KEPT);
            let left = || stop.load(Ordering::SeqCst) || site.closing() || over();
            let made = make::run(&site.tools(), film, &home, &left, &|| site.drawn(film));
            self.making.lock_or_recover().remove(&home);
            if !matches!(made, Err(Miss::Stopped)) {
                made?;
                site.drawn(film);
            }
        }
    }

    pub fn stop(&self, film: &Path) {
        if let Some(now) = self.making.lock_or_recover().get_mut(&self.home(film)) {
            now.leave();
        }
    }
}

#[cfg(test)]
#[path = "map_tests.rs"]
mod tests;
