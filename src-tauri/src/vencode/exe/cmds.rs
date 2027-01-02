//! คำสั่งของหน้าตั้งค่า หัวข้อ ตัวเข้ารหัสวิดีโอ (BUGS ข้อ 1154) · ระหว่างลองส่งเหตุการณ์ venc-progress เลขงาน exe หยุดได้ด้วย venc_stop เลขเดียวกัน
//! Rust เป็นคนเขียนรายชื่อคนเดียว บันทึกลงไฟล์ก่อนแล้วค่อยเปลี่ยนในหน่วยความจำ บันทึกไม่ได้คือไม่ได้เพิ่ม
use crate::app::finish::Trouble;
use std::path::Path;
use std::sync::OnceLock;
use std::sync::atomic::Ordering;

use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use super::probe::{self, No};
use super::{EncoderExe, State as Status, keep, list, tongue, trial};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::vencode::cmds::{aside, blocking, light, reporter, settings};
use crate::vencode::slots::Slot;
use crate::vencode::{Ctx, EncodeSet, Step};

/// เลขงานของการลอง
const JOB: &str = "exe";

/// แถวหนึ่งของตาราง
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Listed {
    pub exe: EncoderExe,
    pub state: Status,
    pub why: String,
    /// ค่าที่ตัวที่แนบมีแต่ตัวนี้ไม่มี หน้าจอทำแถวจางไว้ก่อนตั้งแล้วเริ่มไม่ได้
    #[serde(skip_serializing_if = "<[_]>::is_empty")]
    pub lacks: &'static [&'static str],
}

/// ผลของการเพิ่ม ไม่ผ่านมีเหตุผล
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct Added {
    pub exe: Option<EncoderExe>,
    pub why: String,
}

/// รุ่นของ ffmpeg ที่แนบ ถามครั้งเดียว
fn bundled_version(tools: &Path) -> &'static str {
    static VERSION: OnceLock<String> = OnceLock::new();
    VERSION.get_or_init(|| {
        let checks = crate::app::tools::run_tool_timeout(
            tools,
            "ffmpeg",
            ["-version"],
            crate::app::tools::SHORT_TIMEOUT,
        );
        // บรรทัดแรก ffmpeg version 9.1-full_build-www.gyan.dev Copyright (c) …
        let text = checks.map(|o| String::from_utf8_lossy(&o.stdout).to_string());
        text.ok()
            .and_then(|t| Some(t.split_whitespace().nth(2)?.split('-').next()?.to_string()))
            .unwrap_or_default()
    })
}

fn bundled(tools: &Path) -> impl Iterator<Item = Listed> {
    let (path, version) = (tools.join("ffmpeg.exe"), bundled_version(tools));
    let kinds = tongue::TONGUES.iter().map(|t| t.codec).chain(["vvenc"]);
    kinds.map(move |codec| Listed {
        exe: EncoderExe {
            codec: codec.into(),
            path: path.to_string_lossy().to_string(),
            name: "ffmpeg".into(),
            version: version.into(),
            ..EncoderExe::default()
        },
        state: Status::Bundled,
        why: if codec == "vvenc" {
            probe::NO_H266.into()
        } else {
            String::new()
        },
        lacks: &[],
    })
}

/// ตัวที่แนบของทุกชนิดก่อน แล้วตามด้วยตัวที่เพิ่ม · ไม่รันตัวที่เพิ่มเลย ดูแค่ขนาดกับเวลาแก้ไฟล์
pub(super) fn rows(tools: &Path, set: &EncodeSet) -> Vec<Listed> {
    let own = set.exes.iter().map(|exe| {
        let (state, why) = exe.state();
        Listed {
            exe: exe.clone(),
            state,
            why,
            lacks: tongue::of(&exe.codec).map_or(&[], |t| t.missing),
        }
    });
    bundled(tools).chain(own).collect()
}

#[tauri::command]
pub async fn venc_exe_list(app: AppHandle) -> Result<Vec<Listed>, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    let set = settings(&app);
    blocking(move || Ok(rows(&tools, &set))).await
}

/// อ่านรุ่น รู้ว่าเป็นตัวไหน แล้วลองเข้ารหัส ผ่านแล้วค่อยลงรายชื่อ
#[tauri::command]
pub async fn venc_exe_add(app: AppHandle, path: String) -> Result<Added, ApplyProblem> {
    light(move || {
        let slot = Slot::take(JOB).ok_or_else(busy)?;
        let emit = reporter(&app, JOB);
        let stop = || slot.stop.load(Ordering::SeqCst);
        let tried = aside(&app, "normal", &stop, &emit, |cx| {
            Ok(examine(path.as_ref(), cx))
        })?;
        let who = match tried {
            Ok(who) => who,
            Err(No::Why(why)) => return Ok(Added { exe: None, why }),
            Err(No::Stopped) => return Err(cancelled("ไม่ได้เพิ่มตัวเข้ารหัส รายชื่อเหมือนเดิม", None)),
        };
        let store: State<SettingsStore> = app.state();
        let now = crate::grab::now_ms().unsigned_abs();
        let exe = relist(&store, |set| list::put(set, &path, who, now))
            .map_err(|why| fail(Trouble::Other, "เพิ่มตัวเข้ารหัสไม่ได้", vec![why]))?;
        Ok(Added {
            exe: Some(exe),
            why: String::new(),
        })
    })
    .await
}

fn busy() -> ApplyProblem {
    fail(
        Trouble::Other,
        "กำลังลองตัวเข้ารหัสอยู่",
        vec!["รอให้ตัวก่อนหน้าลองเสร็จ หรือยกเลิกก่อน".into()],
    )
}

/// เอาออกจากรายชื่อ ไม่ลบไฟล์
#[tauri::command]
pub fn venc_exe_remove(store: State<'_, SettingsStore>, id: &str) -> Result<(), String> {
    relist(&store, |set| {
        list::remove(set, id);
        Ok(())
    })
}

/// รู้จักแล้วลองทั้งสองบิต
pub(super) fn examine(path: &Path, cx: &Ctx) -> Result<probe::Identity, No> {
    (cx.emit)(Step {
        phase: format!("กำลังอ่านรุ่นของ {}", probe::file_name(path)),
        pct: 10.0,
        ..Step::default()
    });
    let who = probe::identify(path, cx)?;
    let exe = EncoderExe {
        path: path.to_string_lossy().to_string(),
        name: who.name.clone(),
        ..EncoderExe::default()
    };
    let tongue = tongue::of(who.codec).ok_or_else(|| No::Why(probe::NO_H266.into()))?;
    trial::try_out(&exe, tongue, cx)?;
    Ok(who)
}

/// แก้รายชื่อแล้วบอกตัวสร้างคำสั่งด้วย
fn relist<T>(
    store: &SettingsStore,
    edit: impl FnOnce(&mut EncodeSet) -> Result<T, String>,
) -> Result<T, String> {
    let made = change(store, edit)?;
    keep(&store.current.lock_or_recover().encode.exes);
    Ok(made)
}

/// แก้ค่าตั้งของ encode แล้วบันทึก
fn change<T>(
    store: &SettingsStore,
    edit: impl FnOnce(&mut EncodeSet) -> Result<T, String>,
) -> Result<T, String> {
    let mut now = store.current.lock_or_recover();
    let mut next = now.clone();
    let made = edit(&mut next.encode)?;
    store.save(&next)?;
    *now = next;
    Ok(made)
}

#[cfg(test)]
#[path = "cmds_tests.rs"]
mod tests;
