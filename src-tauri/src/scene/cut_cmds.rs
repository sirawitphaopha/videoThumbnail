//! คำสั่งตัดและรวมฉาก (BUGS ข้อ 1112 · แผน encode ชั้น 2.5 · สัญญากับหน้าจอ src/lib/api/scene.ts)
//! แบบไม่เข้ารหัสใหม่ทำทันที ทำได้ทีละงาน ความคืบหน้าทางเหตุการณ์ scene-progress · แบบเข้ารหัสใหม่ส่งเข้าคิว encode
use std::cell::Cell;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::Ordering;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use super::cmds::blocking;
use super::cut::make::{file_stem, make, typed_name};
use super::cut::{CutPlan, copy::text, told};
use super::desk::{Desk, tell};
use super::edit;
use super::join::coded::{JoinJob, Part};
use super::join::plan::{self, Shot};
use super::join::{JoinPlan, Joined, Seam, make as join_make};
use super::order::{self, SceneJob};
use super::saved::{SavedScene, SceneFile};
use super::shots::Miss;
use crate::app::actlog;
use crate::app::jobs::Jobs;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::app::tools::tools_dir;
use crate::grab::moving::clips_dir;
use crate::grab::{calc, now_ms};
use crate::vencode::queue::EncodeItem;
use crate::vencode::slots::{self, Slot};
use crate::vencode::spec::{EncodeJob, EncodeResult, EncodeSpec, VideoSpec};
use crate::vencode::{Ctx, history, shelf};

/// ชื่อช่องงานของตัดกับรวม มีช่องเดียวจึงทำได้ทีละงาน
const WORK: &str = "scene-file";

#[derive(Serialize, Clone)]
struct Progress<'a> {
    /// ฉากที่ตัด ไม่มีคือกำลังรวม
    id: Option<&'a str>,
    done: f64,
}

/// จองช่องตั้งแต่คำสั่งมาถึง กดหยุดทันทีหลังกดเริ่มจึงหยุดได้
fn begin() -> Result<Slot, String> {
    Slot::take(WORK).ok_or_else(|| "กำลังตัดหรือรวมฉากอื่นอยู่ รอให้เสร็จหรือหยุดก่อน".into())
}

fn with_ctx<T>(
    app: &AppHandle,
    (slot, id): (&Slot, Option<&str>),
    work: impl FnOnce(&Ctx, &dyn Fn(f64)) -> Result<T, Miss>,
) -> Result<T, String> {
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let tmp = local.join("tmp");
    std::fs::create_dir_all(&tmp).map_err(|e| format!("สร้างโฟลเดอร์ชั่วคราวไม่ได้ {e}"))?;
    let jobs = app.state::<Arc<Jobs>>().inner().clone();
    let _open = jobs.start();
    let shown = Cell::new(-1.0);
    let done = |done: f64| {
        // หน้าจอขยับทีละหนึ่งในร้อยพอ และไม่ถอยหลัง
        if done - shown.get() >= 0.01 || (done >= 1.0 && shown.get() < 1.0) {
            shown.set(done);
            let _ = app.emit("scene-progress", Progress { id, done });
        }
    };
    let cx = Ctx {
        tools: &tools_dir(app)?,
        work: &tmp,
        user_encoders: &tmp,
        // มีคนรอดูอยู่ ได้ซีพียูก่อนคิว encode
        priority: "normal",
        expect: None,
        stop: &|| slot.stop.load(Ordering::SeqCst) || jobs.cancelled(),
        emit: &|_| {},
    };
    work(&cx, &done).map_err(told)
}

/// ฉากตามเลข ลำดับเดิม เลขซ้ำได้ซ้ำ
fn scenes_of(desk: &Desk, ids: &[String]) -> Result<Vec<SavedScene>, String> {
    let scenes = desk.scenes.read(|all| {
        let find = |id: &String| all.iter().find(|s| s.id == *id).cloned();
        ids.iter().map(find).collect::<Option<Vec<_>>>()
    })?;
    let scenes = scenes.ok_or("หาฉากนี้ไม่เจอ อาจถูกลบไปแล้ว")?;
    Ok(desk.show(scenes))
}

fn shots_of(desk: &Desk, ids: &[String]) -> Result<Vec<Shot>, String> {
    Ok(scenes_of(desk, ids)?.iter().map(Shot::of).collect())
}

#[tauri::command]
pub async fn scene_cut_plan(app: AppHandle, ids: Vec<String>) -> Result<Vec<CutPlan>, String> {
    blocking(app, move |app, desk| {
        let shots = shots_of(desk, &ids)?;
        let slices = plan::slices(&tools_dir(app)?, &shots);
        let pairs = shots.iter().zip(&slices);
        Ok(pairs
            .map(|(shot, slice)| CutPlan::of(&shot.span, slice))
            .collect())
    })
    .await
}

#[tauri::command]
pub async fn scene_join_plan(app: AppHandle, ids: Vec<String>) -> Result<JoinPlan, String> {
    blocking(app, move |app, desk| {
        Ok(plan::plan(&tools_dir(app)?, &shots_of(desk, &ids)?))
    })
    .await
}

/// หยุดงานตัดหรือรวมที่ทำอยู่ ไม่มีงานค้างก็ไม่ผิดพลาด
#[tauri::command]
pub fn scene_stop() {
    slots::stop(WORK);
}

/// ชื่อเรื่องตามด้วยเวลาแล้วชื่อฉาก แบบเดียวกับที่หน้าจอตั้งให้ภาพเคลื่อนไหว
fn clip_words(s: &SavedScene) -> String {
    let time = calc::time_label((s.scene.span.from * 1000.0) as i64);
    let time = time.split('.').next().unwrap_or_default();
    format!("{} {time} {}", s.scene.title, s.scene.name)
}

fn about(s: &SavedScene, title: String) -> order::About {
    (title, s.scene.movie.clone(), s.scene.adult)
}

/// คืนไฟล์ที่ได้ · ส่งเข้าคิวแล้วยังไม่มีไฟล์
#[tauri::command]
pub async fn scene_cut(
    app: AppHandle,
    id: String,
    copy: bool,
    job: Option<EncodeJob>,
) -> Result<Option<SceneFile>, String> {
    let slot = copy.then(begin).transpose()?;
    blocking(app, move |app, desk| {
        let scene = scenes_of(desk, std::slice::from_ref(&id))?.pop();
        let scene = scene.ok_or("หาฉากนี้ไม่เจอ อาจถูกลบไปแล้ว")?;
        let shot = Shot::of(&scene);
        shot.there()?;
        let dir = {
            let store = app.state::<SettingsStore>();
            let set = store.current.lock_or_recover();
            clips_dir(&set, shot.path())
        };
        let Some(slot) = slot else {
            let mut job = job.ok_or("ไม่ได้ส่งค่าที่จะใช้เข้ารหัส")?;
            job.src.clone_from(&shot.film);
            job.out_dir = text(&dir);
            job.cut = Some([shot.span.from, shot.span.to]);
            let asked = if job.name.trim().is_empty() {
                clip_words(&scene)
            } else {
                job.name.clone()
            };
            job.name = file_stem(&dir, &asked);
            let title = job.name.clone();
            let frames = shot.span.frames;
            order::send(
                app,
                job,
                SceneJob::Clip { id, frames },
                about(&scene, title),
            )?;
            return Ok(None);
        };
        let name = file_stem(&dir, &clip_words(&scene));
        let made = with_ctx(app, (&slot, Some(&id)), |cx, done| {
            make(&shot.film, &shot.span, (&dir, &name), cx, done)
        })?;
        let file = SceneFile {
            path: text(&made.file),
            copy: true,
            from: made.slice.start,
            to: made.slice.end,
            frames: made.slice.frames,
            bytes: made.bytes,
            at: now_ms(),
            rest: serde_json::Map::new(),
        };
        note(app, desk, &id, file.clone())?;
        Ok(Some(file))
    })
    .await
}

/// จดไฟล์ที่ตัดไว้กับฉาก · ฉากถูกลบไประหว่างตัด ไฟล์ยังเป็นของผู้ใช้
pub fn note(app: &AppHandle, desk: &Desk, id: &str, file: SceneFile) -> Result<(), String> {
    let path = file.path.clone();
    let edited = desk.scenes.edit(|all| {
        if let Ok(scene) = edit::find(all, id) {
            scene.files.push(file);
        }
        Ok(())
    });
    let edited = edited.map_err(|why| format!("ได้ไฟล์แล้วที่ {path} แต่จดไว้กับฉากไม่ได้ {why}"))?;
    if edited.changed {
        tell(app);
    }
    Ok(())
}

/// คืนไฟล์ที่รวมได้ · ส่งเข้าคิวแล้วยังไม่มีไฟล์
#[tauri::command]
pub async fn scene_join(
    app: AppHandle,
    ids: Vec<String>,
    copy: bool,
    job: Option<EncodeJob>,
    joins: Vec<Seam>,
    name: String,
) -> Result<Option<Joined>, String> {
    let slot = copy.then(begin).transpose()?;
    blocking(app, move |app, desk| {
        if ids.len() < 2 {
            return Err("เลือกอย่างน้อย 2 ฉากก่อน".into());
        }
        Seam::check(&joins, ids.len())?;
        let scenes = scenes_of(desk, &ids)?;
        let shots: Vec<Shot> = scenes.iter().map(Shot::of).collect();
        for shot in &shots {
            shot.there()?;
        }
        let dir = PathBuf::from(encode_dir(app)?);
        let name = typed_name(&dir, &name)?;
        let first = &scenes[0];
        let cover = first.scene.cover.as_ref().map(|c| c.path.clone());
        let Some(slot) = slot else {
            let mut job = job.ok_or("ไม่ได้ส่งค่าที่จะใช้เข้ารหัส")?;
            let part = |s: &Shot| Part {
                src: s.film.clone(),
                from: s.span.from,
                to: s.span.to,
            };
            let parts = shots.iter().map(part).collect();
            let join = JoinJob {
                parts,
                joins,
                cover,
            };
            job.src.clone_from(&shots[0].film);
            job.cut = None;
            job.name.clone_from(&name);
            order::send(app, job, SceneJob::Join(join), about(first, name))?;
            return Ok(None);
        };
        if joins.iter().any(|seam| seam.fade > 0.0) {
            return Err("ต่อโดยไม่เข้ารหัสใหม่ทำเสียงเบาแล้วดังไม่ได้ ปิดเสียงรอยต่อหรือเลือกเข้ารหัสใหม่".into());
        }
        let made = with_ctx(app, (&slot, None), |cx, done| {
            let cover = cover.as_deref().map(Path::new);
            join_make::make(&shots, cover, (&dir, &name), cx, done)
        })?;
        on_shelf(app, first, &made, name);
        Ok(Some(made))
    })
    .await
}

/// โฟลเดอร์เก็บไฟล์ที่แปลง ไฟล์รวมอยู่ชั้นเดียวกัน (รายงานข้อ 14.13.5)
fn encode_dir(app: &AppHandle) -> Result<String, String> {
    let store = app.state::<SettingsStore>();
    let dir = store
        .current
        .lock_or_recover()
        .encode
        .dir
        .trim()
        .to_string();
    if !Path::new(&dir).is_absolute() {
        return Err("ยังไม่ได้เลือกโฟลเดอร์เก็บไฟล์ เลือกที่หน้า encode ก่อน".into());
    }
    Ok(dir)
}

/// ไฟล์ที่ต่อตรง ๆ ขึ้นชั้นไฟล์ที่แปลงด้วย · จดไม่ได้ ไฟล์ยังอยู่ ไม่นับว่ารวมไม่สำเร็จ
fn on_shelf(app: &AppHandle, first: &SavedScene, made: &Joined, title: String) {
    let scene = &first.scene;
    let item = EncodeItem {
        id: format!("join-{}", crate::cover::poster_image::unique()),
        job: EncodeJob {
            src: scene.file.path.clone(),
            spec: EncodeSpec {
                video: VideoSpec {
                    encoder: "copy".into(),
                    ..VideoSpec::default()
                },
                ..EncodeSpec::default()
            },
            // บอกชั้นว่ารวมจากหลายฉาก ใช้ปกของตัวเอง ไม่เทียบขนาดกับต้นฉบับ
            scene: Some(SceneJob::Join(JoinJob::default())),
            ..EncodeJob::default()
        },
        title,
        movie: scene.movie.clone(),
        adult: scene.adult,
        ..EncodeItem::default()
    };
    let result = EncodeResult {
        path: made.path.clone(),
        size: made.bytes,
        src_size: scene.file.size,
        duration: made.seconds,
        frames: made.frames,
        ..EncodeResult::default()
    };
    let data = app.path().app_data_dir().map_err(|e| e.to_string());
    let noted =
        data.and_then(|dir| history::add(&dir.join("encodes.json"), &item, &result, now_ms()));
    if let Err(why) = noted {
        actlog::note("จดไฟล์รวมลงชั้นไฟล์ที่แปลงไม่ได้", &why);
        return;
    }
    shelf::changed(app);
    shelf::keep_covers(app, &[&made.path]);
}
