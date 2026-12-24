//! ฉากที่ส่งเข้าคิว encode ตัดฉากเดียวกับรวมหลายฉาก (BUGS ข้อ 1112 · แผน encode ชั้น 2.5)
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::cut_cmds::note;
use super::desk::Desk;
use super::join::coded::JoinJob;
use super::saved::SceneFile;
use crate::grab::now_ms;
use crate::vencode::queue::Queue;
use crate::vencode::spec::{EncodeJob, EncodeResult};

/// งานในคิวที่มาจากหน้าฉาก
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum SceneJob {
    /// ฉากเดียว เสร็จแล้วจดไฟล์ไว้กับฉากนี้ ไม่ขึ้นชั้นไฟล์ที่แปลง
    Clip {
        id: String,
        /// เลขเฟรมในหนังตอนส่งเข้าคิว ผู้ใช้แก้ช่วงของฉากระหว่างรอได้
        frames: [u32; 2],
    },
    Join(JoinJob),
}

/// ชื่อที่ขึ้นในคิว เลขเรื่องบนชั้น และเป็นหนังผู้ใหญ่ไหม
pub type About = (String, Option<String>, bool);

/// เข้าคิวแล้วรอ ไม่เริ่มเอง ผู้ใช้กดเริ่มที่หน้า encode
pub fn send(app: &AppHandle, job: EncodeJob, scene: SceneJob, about: About) -> Result<(), String> {
    let queue = app.try_state::<Arc<Queue>>();
    let queue = queue.ok_or("คิว encode ยังไม่พร้อม ปิดแล้วเปิดโปรแกรมใหม่")?;
    let job = EncodeJob {
        scene: Some(scene),
        ..job
    };
    queue.add_job(job, about).map_err(|p| {
        let all = std::iter::once(p.title).chain(p.detail);
        all.collect::<Vec<_>>().join(" ")
    })
}

/// คิวเข้ารหัสฉากเดียวเสร็จ จดไฟล์ไว้กับฉาก คลังภาพเห็นจากตรงนั้น · งานอื่นไม่ทำอะไร
pub fn clip_made(app: &AppHandle, job: &EncodeJob, made: &EncodeResult) -> Result<(), String> {
    let (Some(SceneJob::Clip { id, frames }), Some([from, to])) = (&job.scene, job.cut) else {
        return Ok(());
    };
    let file = SceneFile {
        path: made.path.clone(),
        copy: false,
        from,
        to,
        frames: *frames,
        bytes: made.size,
        at: now_ms(),
        rest: serde_json::Map::new(),
    };
    let desk = Desk::of(app)?;
    note(app, &desk, id, file)
}
