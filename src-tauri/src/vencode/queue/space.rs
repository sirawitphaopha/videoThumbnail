//! ที่ว่างของไดรฟ์ที่เก็บไฟล์ใหม่ คิดทั้งคิวก่อนเริ่ม กันไดรฟ์เต็มกลางทาง (BUGS ข้อ 1069 · รายงานข้อ 1.33 7.14.5 18.7.6)
//! ว่างมากพอเริ่มเลย ไม่เสียเวลาลอง · ตึงกว่านั้นลองเข้ารหัสจริงเฉพาะเรื่องที่ยังไม่ได้คาด แล้วค่อยเทียบ
use crate::app::finish::Trouble;
use crate::vencode::choice::RateMode;
use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::{EncodeItem, Queue, QueueProblem};
use crate::app::actlog;
use crate::app::drives::drives_for;
use crate::app::lock::LockExt;
use crate::app::outfile::{drive_is_fixed, drive_letter, fmt_gb};
use crate::cover::rename::fit_stem;
use crate::scene::SceneJob;
use crate::vencode::args::VideoJob;
use crate::vencode::auto::names::{self, Facts};
use crate::vencode::cmds::Before;
use crate::vencode::size::{Estimate, need_bytes};
use crate::vencode::source::SourceInfo;
use crate::vencode::{EncodeSet, codecs, tracks};

/// ว่างเกินที่ต้องใช้แบบไม่ต้องลอง (1.5 เท่าของต้นฉบับ) บวกเท่านี้ เริ่มได้เลย
const SPARE_BYTES: u64 = 2 << 30;
/// เผื่อเท่าที่เครื่องยนต์เผื่อตอนเริ่มแต่ละเรื่อง (size.rs) คิวบอกว่าพอแล้วเครื่องยนต์ต้องเริ่มได้
const SLACK: u64 = 64 << 20;

impl EncodeItem {
    /// โฟลเดอร์ที่ไฟล์ใหม่ของเรื่องนี้จะไป
    pub(super) fn folder<'a>(&'a self, set: &'a EncodeSet) -> &'a str {
        match self.job.out_dir.trim() {
            "" => &set.dir,
            own => own,
        }
    }

    /// แม่แบบที่เรื่องนี้ใช้ · เรื่องที่ตั้งชื่อเองกับงานจากหน้าฉากไม่ใช้แม่แบบ
    fn rule<'a>(&self, set: &'a EncodeSet) -> Option<&'a str> {
        let own = !self.job.name.trim().is_empty() || self.job.scene.is_some();
        let none = own || set.name_rule.is_empty() || self.folder(set).is_empty();
        (!none).then_some(set.name_rule.as_str())
    }

    /// ตั้งไว้ว่าให้ไปที่ไหน แม่แบบยังไม่เติม · ชื่อโฟลเดอร์ที่เติมแล้วเปลี่ยนตามวันได้ แต่ที่ตั้งไว้ยังเหมือนเดิม
    pub(super) fn asked(&self, set: &EncodeSet) -> String {
        let folder = self.folder(set);
        match self.rule(set) {
            Some(rule) => format!("{folder}|{rule}"),
            None => folder.into(),
        }
    }

    /// โฟลเดอร์กับชื่อที่ได้จากแม่แบบ แม่แบบผิดใช้ชื่อเดิม
    pub(super) fn destination(&self, set: &EncodeSet) -> (String, Option<String>) {
        let folder = self.folder(set);
        let Some(rule) = self.rule(set) else {
            return (folder.into(), None);
        };
        match names::fill(rule, &self.facts()) {
            Ok(place) => {
                let whole = Path::new(folder).join(place.folder);
                let stem = fit_stem(&whole, &place.stem, 20);
                (whole.to_string_lossy().into(), Some(stem))
            }
            Err(_) => (folder.into(), None),
        }
    }

    fn facts(&self) -> Facts {
        let stem = Path::new(&self.job.src).file_stem().unwrap_or_default();
        let side = |key: &str| {
            let video = self.source.as_ref().map(|s| &s["video"]);
            video.and_then(|v| v[key].as_u64()).unwrap_or(0)
        };
        let short = match self.job.spec.picture.short {
            0 => side("width").min(side("height")),
            set => u64::from(set),
        };
        Facts {
            name: stem.to_string_lossy().into(),
            title: self.title.clone(),
            preset: self.preset_name.clone(),
            codec: codecs::find(&self.job.spec.video.encoder)
                .map_or_else(String::new, |c| c.format.to_string()),
            res: format!("{short}p"),
            date: actlog::now_local().ymd(),
        }
    }

    /// ขนาดต้นฉบับเฉพาะช่วงที่เอามา
    fn source_bytes(&self) -> u64 {
        let Some(source) = &self.source else { return 0 };
        let size = source["size"].as_u64().unwrap_or(0);
        let whole = source["duration"].as_f64().unwrap_or(0.0);
        match self.job.seconds() {
            Some(part) if whole > 0.0 => (size as f64 * (part / whole).max(0.0)) as u64,
            _ => size,
        }
    }

    /// ที่ที่ต้องใช้โดยไม่ต้องลอง · ชุดล็อกคุณภาพคิดจากต้นฉบับ แบบอื่นรู้จากค่าที่ตั้ง
    /// แบบไม่เสียคุณภาพกับ ProRes ได้ไฟล์ใหญ่กว่าต้นฉบับหลายเท่า เทียบกับต้นฉบับแล้วจะบอกว่าพอทั้งที่ไม่พอ
    fn room_untried(&self, source: Option<&SourceInfo>) -> u64 {
        // งานรวมหลายฉากไม่ใช่หนังของฉากแรกทั้งเรื่อง คิดจากความยาวรวมแทน
        let one = self.job.cut.is_some() || self.job.whole_film();
        let known = source.filter(|_| one && self.job.spec.video.rate.by() != RateMode::Crf);
        known
            .and_then(|src| {
                let video = VideoJob::new(&self.job, src).ok()?;
                let tracks = tracks::resolve(&self.job, src, video.container);
                Some(need_bytes(&video, &self.job, &tracks, None))
            })
            .unwrap_or_else(|| self.source_bytes().saturating_mul(3) / 2)
    }

    /// ที่ที่ต้องใช้ระหว่างทำเรื่องนี้ · ไฟล์ภาพพักกับไฟล์ที่รวมแล้วอยู่พร้อมกัน จึงเป็นสองเท่าของขนาดที่คาด
    /// รวมหลายฉากมีไฟล์ที่ต่อแล้วเพิ่มอีกชุด (scene/join/coded.rs · BUGS ข้อ 1526)
    pub(super) fn room(&self) -> u64 {
        match &self.estimate {
            Some(e) => e.high.saturating_mul(if self.joins() { 3 } else { 2 }),
            None => self.source_bytes().saturating_mul(3) / 2,
        }
    }

    /// งานรวมหลายฉากแบบเข้ารหัสใหม่
    fn joins(&self) -> bool {
        matches!(self.job.scene, Some(SceneJob::Join(_)))
    }
}

/// ผลอ่านไฟล์ของเรื่องที่จะเริ่ม
pub(super) type ReadNow = HashMap<String, Arc<SourceInfo>>;

/// ไดรฟ์ของที่อยู่ หรือโฟลเดอร์ที่แชร์บนเครือข่าย
pub(super) fn drive_of(dir: &str) -> String {
    let first = Path::new(dir).components().next();
    first.map_or(String::new(), |c| {
        c.as_os_str().to_string_lossy().to_lowercase()
    })
}

/// ทั้งกองใช้ที่เท่าไหร่ · ไฟล์ใหม่ทุกไฟล์ บวกไฟล์พักของเรื่องใหญ่สุดเท่าจำนวนที่ทำพร้อมกัน
fn total(sizes: &[u64], jobs: u8) -> u64 {
    let mut sorted = sizes.to_vec();
    sorted.sort_unstable_by(|a, b| b.cmp(a));
    let scratch = sorted.iter().take(jobs.into());
    sizes.iter().chain(scratch).sum()
}

impl Queue {
    /// ไดรฟ์ไหนไม่พอ ไม่เริ่มเลยทั้งคิว
    pub(super) fn check_space(
        &self,
        items: &[EncodeItem],
        read: &ReadNow,
        set: &EncodeSet,
    ) -> Result<(), QueueProblem> {
        let mut drives: Vec<(String, Vec<&EncodeItem>)> = vec![];
        for item in items {
            let drive = drive_of(item.folder(set));
            match drives.iter_mut().find(|(d, _)| *d == drive) {
                Some((_, group)) => group.push(item),
                None => drives.push((drive, vec![item])),
            }
        }
        for (_, group) in drives {
            self.check_drive(&group, read, set)?;
        }
        Ok(())
    }

    fn check_drive(
        &self,
        group: &[&EncodeItem],
        read: &ReadNow,
        set: &EncodeSet,
    ) -> Result<(), QueueProblem> {
        let Some(first) = group.first() else {
            return Ok(());
        };
        let dir = first.folder(set);
        let free = self.host.free(dir);
        let easy = |i: &&EncodeItem| i.room_untried(read.get(&i.id).map(|s| &**s));
        if free
            > group
                .iter()
                .map(easy)
                .sum::<u64>()
                .saturating_add(SPARE_BYTES)
        {
            return Ok(());
        }
        let (mut sizes, mut joined) = (vec![], 0u64);
        for item in group {
            // คาดไม่ได้คือเรื่องที่แปลงไม่ได้อยู่แล้ว ไม่กินที่
            if let Some(e) = self.expected(item, set)? {
                sizes.push(e.high);
                if item.joins() {
                    joined = joined.max(e.high);
                }
            }
        }
        let need = total(&sizes, set.jobs)
            .saturating_add(joined)
            .saturating_add(SLACK);
        if need <= free {
            return Ok(());
        }
        Err(QueueProblem::new(
            "space",
            format!("ที่ว่างในไดรฟ์ {} ไม่พอ", drive_letter(Path::new(dir))),
            vec![
                format!(
                    "{} เรื่องต้องใช้ราว {} มีว่าง {}",
                    group.len(),
                    fmt_gb(need),
                    fmt_gb(free)
                ),
                "ลบของในไดรฟ์นี้ เลือกโฟลเดอร์ในไดรฟ์อื่น หรือเริ่มทีละน้อยเรื่อง".into(),
            ],
        ))
    }

    /// ขนาดที่คาดของเรื่องนี้ ยังไม่มีลองให้แล้วจำไว้
    fn expected(
        &self,
        item: &EncodeItem,
        set: &EncodeSet,
    ) -> Result<Option<Estimate>, QueueProblem> {
        if item.estimate.is_some() {
            return Ok(item.estimate.clone());
        }
        let mut job = item.job.clone();
        job.out_dir = item.folder(set).into();
        let stop = || self.begin_stopped();
        if job.aims() {
            // คาดด้วยเลขที่ค้างอยู่ไม่ได้ ไม่เกี่ยวกับคะแนนที่ตั้ง · หาแล้วจำไว้ ถึงคิวไม่ต้องหาอีก
            return match self.aim(&item.id, &job, Before::default(), &stop) {
                Ok(found) => Ok(found.estimate),
                Err(why) if why.kind == Trouble::Cancelled => Err(why.into()),
                Err(_) => Ok(None),
            };
        }
        match self.host.estimate(&item.id, &job, &stop) {
            Ok(made) => {
                self.estimated(&item.id, &item.job, &made);
                Ok(Some(made))
            }
            Err(why) if why.kind == Trouble::Cancelled => Err(why.into()),
            Err(_) => Ok(None),
        }
    }
}

/// ไดรฟ์ที่วางไฟล์ใหม่ได้
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Drive {
    pub root: String,
    pub free: u64,
    pub total: u64,
    /// ไดรฟ์ที่โปรแกรมเก็บข้อมูล
    pub app: bool,
}

/// ไดรฟ์ในเครื่องทุกตัว กับไดรฟ์ที่โฟลเดอร์หนังอยู่ (แฟลชไดรฟ์ โฟลเดอร์บนเครือข่าย)
/// ไม่ไล่ถามไดรฟ์ถอดได้ทุกตัว ช่องอ่านการ์ดที่ว่างทำให้ Windows เด้งหน้าต่างถามหาแผ่น และเครือข่ายที่หลุดค้างหลายสิบวินาที
pub fn drives(app: &AppHandle) -> Vec<Drive> {
    let set = app
        .state::<crate::app::store::SettingsStore>()
        .current
        .lock_or_recover()
        .clone();
    let folders = set.folders.iter().chain(&set.adult_folders);
    let app_dir = app.path().app_data_dir().ok();
    writable(folders, app_dir.as_deref())
}

fn writable<'a>(folders: impl Iterator<Item = &'a String>, app_dir: Option<&Path>) -> Vec<Drive> {
    let local = ('A'..='Z')
        .map(|letter| format!("{letter}:\\"))
        .filter(|root| drive_is_fixed(Path::new(root)));
    let all: Vec<String> = local.chain(folders.cloned()).collect();
    let mut drives: Vec<Drive> = drives_for(&all, app_dir)
        .into_iter()
        .map(|d| Drive {
            root: d.root,
            free: d.free,
            total: d.total,
            app: d.app,
        })
        .collect();
    drives.sort_by_key(|d| d.root.to_lowercase());
    drives
}

#[cfg(test)]
#[path = "space_tests.rs"]
mod tests;
