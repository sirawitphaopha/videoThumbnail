//! ของนอกคิวตัวจริง เครื่องยนต์ชั้น 1.1 ค่าตั้ง หน้าจอ และแจ้งเตือนของ Windows (BUGS ข้อ 1069) · คู่กับของปลอมใน testkit_tests.rs
use std::any::Any;
use std::path::Path;
use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

use super::host::{Host, Stop};
use super::{EncodeItem, EncodeQueue, Finished, notice};
use crate::app::actlog;
use crate::app::finish::ApplyProblem;
use crate::app::jobs::Jobs;
use crate::app::lock::LockExt;
use crate::app::reading::reading;
use crate::app::store::SettingsStore;
use crate::vencode::auto::{self, Done, When};
use crate::vencode::cmds::{Before, look_queued, run_queued, settings};
use crate::vencode::look::EncodeLook;
use crate::vencode::segment::{self, LONG, Split};
use crate::vencode::size::{self, Estimate};
use crate::vencode::source::{self, SourceInfo};
use crate::vencode::spec::{EncodeJob, EncodeResult};
use crate::vencode::target::{CrfFound, cmds::hunt_aloud};
use crate::vencode::{Ctx, EncodeSet, power, rehearsal, run, shelf};

/// บอกคนที่จะแก้ไฟล์ตอนคิวใช้อยู่
const CONVERTING: &str = "กำลังแปลงหนังเรื่องนี้ในคิว encode";

pub struct Real(pub AppHandle);

/// ไฟล์อยู่ในโฟลเดอร์นี้หรือโฟลเดอร์ย่อย · Windows ไม่แยกตัวใหญ่ตัวเล็กในที่อยู่
fn inside(path: &str, folder: &str) -> bool {
    let clean = |s: &str| s.replace('/', "\\").to_lowercase();
    let folder = clean(folder);
    let folder = folder.trim_end_matches('\\');
    !folder.is_empty()
        && clean(path)
            .strip_prefix(folder)
            .is_some_and(|rest| rest.starts_with('\\'))
}

impl Real {
    fn toast(&self, title: &str, body: &str) {
        let shown = self
            .0
            .notification()
            .builder()
            .title(title)
            .body(body)
            .show();
        if let Err(why) = shown {
            actlog::note("แจ้งเตือนของ Windows ไม่ขึ้น", &why.to_string());
        }
    }

    fn jobs(&self) -> Arc<Jobs> {
        self.0.state::<Arc<Jobs>>().inner().clone()
    }
}

impl Host for Real {
    fn settings(&self) -> EncodeSet {
        settings(&self.0)
    }
    fn source(&self, path: &Path) -> Result<SourceInfo, String> {
        let _open = reading(&path.to_string_lossy(), "กำลังอ่านข้อมูลไฟล์ให้คิว encode");
        source::read(&crate::app::tools::tools_dir(&self.0)?, path)
    }
    fn look(&self, path: &str, stop: Stop) -> Result<EncodeLook, ApplyProblem> {
        let _open = reading(path, "กำลังหาขอบดำให้คิว encode");
        look_queued(&self.0, path, stop)
    }
    fn estimate(&self, id: &str, job: &EncodeJob, stop: Stop) -> Result<Estimate, ApplyProblem> {
        let _open = reading(&job.src, CONVERTING);
        run_queued(&self.0, id, job, Before::default(), stop, size::estimate)
    }
    fn hunt(
        &self,
        id: &str,
        job: &EncodeJob,
        before: Before,
        stop: Stop,
    ) -> Result<CrfFound, ApplyProblem> {
        let _open = reading(&job.src, CONVERTING);
        run_queued(&self.0, id, job, before, stop, |job, cx| {
            hunt_aloud(&self.0, id, job, cx)
        })
    }
    fn encode(
        &self,
        id: &str,
        job: &EncodeJob,
        before: Before,
        stop: Stop,
    ) -> Result<EncodeResult, ApplyProblem> {
        let _open = reading(&job.src, CONVERTING);
        let set = self.settings();
        let split = Split {
            id,
            seconds: before.seconds,
            jobs: set.jobs,
            long: LONG,
        };
        let work = |job: &EncodeJob, cx: &Ctx| {
            // มีท่อนที่ทำเสร็จแล้ว ค่าชุดนี้เดินผ่านมาแล้ว
            let proven = segment::kept(Path::new(&job.out_dir), id).is_some_and(|k| k.goes_on());
            if set.rehearse && !proven {
                rehearsal::pass(job, cx)?;
            }
            run::encode_split(job, cx, &split)
        };
        let mut made = run_queued(&self.0, id, job, before, stop, work)?;
        if let Err(why) = crate::scene::clip_made(&self.0, job, &made) {
            made.notes.push(why);
        }
        Ok(made)
    }
    fn free(&self, dir: &str) -> u64 {
        crate::app::drives::drive_free(dir).free
    }
    fn memory(&self) -> Option<u64> {
        segment::room::free()
    }
    fn adult(&self, path: &str) -> bool {
        let settings = self.0.state::<SettingsStore>();
        let set = settings.current.lock_or_recover();
        set.adult_folders.iter().any(|f| inside(path, f))
    }
    fn closing(&self) -> bool {
        self.jobs().cancelled()
    }
    fn ai_busy(&self) -> bool {
        crate::filmtag::hint::desk::busy(&self.0)
    }
    fn hold(&self) -> Box<dyn Any> {
        Box::new((self.jobs().start(), power::stay_awake()))
    }
    fn trash(&self, file: &Path) -> Result<(), String> {
        shelf::keep_covers(&self.0, &[&file.to_string_lossy()]);
        crate::app::trash::to_trash(file)
    }
    fn changed(&self, queue: &EncodeQueue) {
        let _ = self.0.emit("venc-queue", queue);
    }
    fn learned(&self, items: &[EncodeItem]) {
        let _ = self.0.emit("venc-queue-items", items);
    }
    fn now(&self) -> i64 {
        crate::grab::now_ms()
    }
    fn said(&self, title: &str, body: &str) {
        self.toast(title, body);
    }
    fn after_each(&self, item: &EncodeItem, made: &EncodeResult, stop: Stop) -> Result<(), String> {
        let Some(command) = auto::command_for(&self.0, When::Each) else {
            return Ok(());
        };
        let folder = Path::new(&made.path).parent().unwrap_or(Path::new(""));
        let done = Done {
            file: made.path.clone(),
            source: item.job.src.clone(),
            folder: folder.to_string_lossy().into(),
            title: item.title.clone(),
            ..Done::default()
        };
        // ปิดโปรแกรมแล้วไม่รอคำสั่งนี้ ไฟล์เสร็จและจดแล้ว
        command.run(&done, &|| stop() || self.closing())
    }
    fn after_all(&self, end: &Finished) -> Result<(), String> {
        let Some(command) = auto::command_for(&self.0, When::All) else {
            return Ok(());
        };
        let done = Done {
            done: end.done,
            failed: end.failed,
            ..Done::default()
        };
        command.run(&done, &|| self.closing())
    }
    fn item_done(&self, item: &EncodeItem, left: usize) {
        if let Some(made) = &item.result {
            let (app, src, new) = (self.0.clone(), item.job.src.clone(), made.path.clone());
            std::thread::spawn(move || shelf::keep_covers(&app, &[&src, &new]));
        }
        let Some((title, body)) = notice::words(item, left) else {
            return;
        };
        self.toast(&title, &body);
    }
    fn listed(&self) {
        shelf::changed(&self.0);
    }
    fn finished(&self, end: Finished) {
        let _ = self.0.emit("venc-finished", end);
    }
}

#[cfg(test)]
#[path = "real_tests.rs"]
mod tests;
