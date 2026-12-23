//! คำสั่งของหน้าต่างทำภาพเคลื่อนไหว (BUGS ข้อ 1113 · สัญญากับหน้าจอ src/lib/api/anim.ts)
//! ข้อผิดพลาดเป็นข้อความล้วน หน้าจอแสดงตรง ๆ · เลขงานใช้ทะเบียนเดียวกับ encode การลองครั้งใหม่ของเลขเดิมแทนครั้งเก่า
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::sync::{Arc, LazyLock};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use super::Miss;
use super::desk::{Ask, Desk, Made, Tried};
use super::spec::AnimSpec;
use crate::app::jobs::Jobs;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::app::tools::tools_dir;
use crate::grab::moving::{Moving, record_moving};
use crate::grab::{calc, now_ms};
use crate::vencode::Ctx;
use crate::vencode::slots::{self, SHOT, Slot, Turn};

static DESK: LazyLock<Desk> = LazyLock::new(Desk::default);

#[derive(Serialize, Clone)]
struct Progress<'a> {
    id: &'a str,
    done: f64,
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, Miss> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())?
        .map_err(Miss::text)
}

fn with_ctx<T>(
    app: &AppHandle,
    slot: &Slot,
    work: impl FnOnce(&Ctx) -> Result<T, Miss>,
) -> Result<T, Miss> {
    let tmp = local(app)?.join("tmp");
    std::fs::create_dir_all(&tmp).map_err(|e| format!("สร้างโฟลเดอร์ชั่วคราวไม่ได้ {e}"))?;
    let jobs = app.state::<Arc<Jobs>>().inner().clone();
    work(&Ctx {
        tools: &tools_dir(app)?,
        work: &tmp,
        user_encoders: &tmp,
        // มีคนรอดูอยู่ ได้ซีพียูก่อนคิว encode
        priority: "normal",
        expect: None,
        stop: &|| slot.stop.load(Ordering::SeqCst) || jobs.cancelled(),
        emit: &|_| {},
    })
}

fn local(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_local_data_dir().map_err(|e| e.to_string())
}

/// ลองทำไว้เล่นบนจอ · ช่วงยาวหรือภาพใหญ่ลองแค่บางส่วนแล้วคาดขนาดของทั้งช่วง
#[tauri::command]
pub async fn anim_try(
    app: AppHandle,
    path: String,
    spec: AnimSpec,
    id: String,
) -> Result<Tried, String> {
    let turn = Turn::new(&id, SHOT);
    blocking(move || {
        let slot = turn.take().ok_or(Miss::Stopped)?;
        // previews เปิดผ่านหน้าจอได้ และถูกกวาดตอนเปิดโปรแกรมทุกครั้ง (app/boot.rs)
        let shelf = local(&app)?.join("previews").join("anim");
        let ask = Ask {
            id: &id,
            path: &path,
            spec: &spec,
        };
        with_ctx(&app, &slot, |cx| DESK.attempt(&ask, &shelf, cx))
    })
    .await
}

/// ทำจริงแล้วจดลงคลังภาพของเรื่อง
#[tauri::command]
pub async fn anim_make(
    app: AppHandle,
    path: String,
    spec: AnimSpec,
    name: String,
    id: String,
) -> Result<Made, String> {
    blocking(move || {
        let slot = Slot::take(&id).ok_or_else(|| "งานนี้กำลังทำอยู่".to_string())?;
        let _open = app.state::<Arc<Jobs>>().inner().start();
        let told = std::cell::Cell::new(-1.0);
        let done = |done: f64| {
            // หน้าจอขยับทีละหนึ่งในร้อยพอ
            if done - told.get() >= 0.01 || (done >= 1.0 && told.get() < 1.0) {
                told.set(done);
                let _ = app.emit("anim-progress", Progress { id: &id, done });
            }
        };
        let ask = Ask {
            id: &id,
            path: &path,
            spec: &spec,
        };
        let dir = target_dir(&app, Path::new(&path));
        let made = with_ctx(&app, &slot, |cx| {
            let mut made = DESK.save(&ask, (&dir, &name), cx, &done)?;
            // ไฟล์เสร็จแล้ว จดไม่ได้ไม่ใช่ทำไม่สำเร็จ
            if let Err(why) = record(&app, &ask, &made, cx) {
                made.notes.push(format!("จดลงคลังภาพไม่ได้ {why}"));
            }
            Ok(made)
        })?;
        // โฟลเดอร์ของภาพอยู่นอกที่ที่หน้าจอเปิดได้ อนุญาตทีละไฟล์
        let _ = app.asset_protocol_scope().allow_file(&made.file);
        Ok(made)
    })
    .await
}

/// หยุดทั้งตัวลองและตัวทำจริงของเลขนี้ แล้วทิ้งของที่พักไว้ให้หน้าต่างนั้น · ไม่มีงานค้างก็ไม่ผิดพลาด
#[tauri::command]
pub async fn anim_stop(id: String) -> Result<(), String> {
    slots::stop(&id);
    // ลบโฟลเดอร์ที่โปรแกรมกันไวรัสถืออยู่ต้องรอได้ถึงสองวินาที
    blocking(move || {
        DESK.forget(&id);
        Ok(())
    })
    .await
}

/// โฟลเดอร์ที่ตั้งไว้ของภาพเคลื่อนไหว ไม่ได้ตั้งใช้ที่เดียวกับภาพเฟรม · แยกโฟลเดอร์ละเรื่องเหมือนกัน
fn target_dir(app: &AppHandle, movie: &Path) -> PathBuf {
    let store = app.state::<SettingsStore>();
    let set = store.current.lock_or_recover();
    let own = set.anim.dir.trim();
    let folder = if own.is_empty() {
        set.frame_img.folder()
    } else {
        Some(PathBuf::from(own))
    };
    calc::save_dir(movie, folder.as_deref())
}

/// จดลงรายการภาพที่บันทึกของเรื่อง · ไฟล์นอกชั้นวางไม่มีที่จด
fn record(app: &AppHandle, ask: &Ask, made: &Made, cx: &Ctx) -> Result<(), String> {
    let lib = app.state::<Arc<LibraryStore>>().inner().clone();
    let film = Path::new(ask.path);
    let id = lib
        .movies
        .lock_peek()
        .iter()
        .find(|m| calc::same_path(Path::new(&m.path), film))
        .map(|m| m.id.clone());
    let Some(id) = id else { return Ok(()) };
    let src = DESK.source(ask.path, cx.tools)?;
    // เลขเฟรมแรกของช่วง นับจากเฟรมแรกของเรื่องแบบเดียวกับหน้าเฟรม
    let first = ask.spec.from - (src.video.first - src.start);
    let fps = if src.video.vfr {
        src.video.avg_fps
    } else {
        src.video.fps
    };
    let n = (first * fps).round().max(0.0) as u32;
    let moving = Moving {
        kind: ask.spec.kind.ext().into(),
        seconds: made.seconds,
        frames: made.frames,
    };
    let noted = lib.update_movie(&id, |m| {
        record_moving(&mut m.frames_saved, n, &made.file, moving, now_ms());
    });
    let movie = noted.ok_or("แก้รายการของเรื่องนี้ไม่ได้ ไฟล์ที่ทำอยู่ครบ")?;
    lib.save()?;
    let _ = app.emit("movie-updated", &movie);
    Ok(())
}
