//! หน้าเสียงและซับ (แผนเสียงและซับ ขั้น 1) · รวมเสียง ซับ โปสเตอร์ ที่โหลดแยกเข้าไฟล์หนังรอบเดียว
//! ① ไฟล์ที่ได้เป็น MKV → mkvmerge คำสั่งเดียว เลือกแทร็ก เรียงลำดับ ภาษา ชื่อ ธงหลัก ดีเลย์ (--sync) ไฟล์แนบเดิม ปกตั้ง ปกนอน
//! ② ไฟล์ที่ได้เป็น MP4 → ffmpeg ไม่แปลงภาพเสียง ดีเลย์ด้วย -itsoffset ของไฟล์ต้นทาง · ภาษา ชื่อ ธงหลัก ปกตั้ง
//! ลำดับงานแบบหน้าใส่โปสเตอร์ (poster.rs apply) เช็กไฟล์ถูกเปิด เช็กที่ว่าง ทำไฟล์ .partial ตรวจไฟล์ใหม่เทียบที่สั่ง แล้วค่อยเป็นไฟล์จริง
//! 🔴 ไฟล์เดิมไม่ถูกแตะจนกว่าไฟล์ใหม่ตรวจผ่าน · ไม่เขียนทับไฟล์ใด · กดหยุด ไฟล์ทำค้างถูกลบ · ffmpeg ใช้ -n ไม่ใช้ -y
//! 🔴 ดีเลย์ติดลบ = เสียงหรือซับมาเร็วขึ้น (ชื่อไฟล์แบบ eac3to "DELAY -120ms" = ต้องเลื่อน −120 ms) · mkvmerge --sync ใช้เครื่องหมายเดียวกัน

use crate::app::finish::Trouble;
use std::collections::{HashMap, HashSet};
use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::app::finish::{Fate, Original, Output, name_taken};
use crate::app::mux_log::{MuxLog, original_after};
use crate::app::outfile::{
    ApplyProblem, Counts, Run, cancelled, count, duration_of, eta, fail, ffprobe_json, kind_word,
    mp4_fit, run_live, scopeguard, streams_of,
};
use crate::app::tools::{run_tool_timeout, tool_succeeded};

// ---------------------------------------------------------------- สถานะของหน้า

#[derive(Default)]
pub struct MergeState {
    cancel: AtomicBool,
    running: AtomicBool,
    /// รูปปกใหม่ที่ครอปแล้ว แยกตามช่อง cover (ปกตั้ง) · cover_land (ปกนอน) → (ไบต์, jpg | png)
    pub covers: Mutex<HashMap<String, (Vec<u8>, String)>>,
    /// ภาพปกเดิมที่ดึงออกมาให้หน้าจอดู แยกตามช่อง · ดึงใหม่แล้วลบของเก่า ไม่ให้กองในเครื่อง
    previews: Mutex<HashMap<String, PathBuf>>,
}

// ---------------------------------------------------------------- คำสั่งของหน้าจอ

#[tauri::command]
pub fn merge_cancel(st: State<'_, MergeState>) {
    st.cancel.store(true, Ordering::SeqCst);
}

/// รวมตามที่ตั้ง · คืนผลเมื่อเสร็จ ความคืบหน้าส่งทางเหตุการณ์ merge-progress
#[tauri::command]
pub async fn merge_apply(app: AppHandle, req: MergeReq) -> Result<MergeResult, ApplyProblem> {
    tauri::async_runtime::spawn_blocking(move || {
        let st = app.state::<MergeState>();
        // คืนธงเองแม้งานล้มกลางทาง เดิมล้มครั้งเดียวแล้วปุ่มรวมใช้ไม่ได้จนปิดโปรแกรม (BUGS ข้อ 1534)
        let Some(_running) = crate::app::lock::Running::take(&st.running) else {
            return Err(fail(
                Trouble::Other,
                "กำลังรวมไฟล์อีกเรื่องอยู่",
                vec!["รอให้เสร็จก่อน".into()],
            ));
        };
        st.cancel.store(false, Ordering::SeqCst);
        let jobs = app.state::<Arc<crate::app::jobs::Jobs>>().inner().clone();
        let _guard = jobs.start();
        apply(&app, &req, &jobs)
    })
    .await
    .map_err(|e| fail(Trouble::Other, "รวมไฟล์ไม่สำเร็จ", vec![e.to_string()]))?
}

mod apply;
use apply::apply;
pub mod cover;
mod precheck;

mod run;
pub use run::*;
/// ตัวช่วยของการทำไฟล์ใหม่ (แยกไฟล์ BUGS ข้อ 977.4)
mod run_parts;
pub use run_parts::*;
/// ขั้นย่อยของการทำไฟล์ใหม่ (แยกไฟล์ BUGS ข้อ 980)
mod run_prep;
use run_prep::*;

mod convaudio;
use convaudio::{ConvJob, convert_audio};

mod verify;
pub use verify::*;

mod args;
pub use args::*;

pub mod inspect;
pub use inspect::*;

pub mod film_fonts;
#[cfg(test)]
use film_fonts::missing_fonts;

mod verify_length;
use verify_length::{cut_short, film_streams, should_last};

mod verify_lost;

mod tracks;
pub use tracks::*;

#[cfg(test)]
#[path = "audit_tests.rs"]
mod audit_tests;
#[cfg(test)]
mod tests;
