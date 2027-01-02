//! คำสั่งของฉากที่จำไว้ (BUGS ข้อ 1112 · สัญญากับหน้าจอ src/lib/api/scene.ts) · รายการเปลี่ยนส่งเหตุการณ์ scenes หน้าจอถามใหม่เอง
//! ทุกคำสั่งทำในเธรดของงาน หน้าต่างไม่ค้างแม้ไดรฟ์ช้า · 🔴 ไม่มีคำสั่งไหนแตะไฟล์หนัง
use std::path::Path;
use std::sync::Arc;

use serde::Serialize;
use tauri::AppHandle;

use super::bin;
use super::covers::World;
use super::desk::{Desk, Of, Page, camera, settled, tell, view};
use super::edit::{self, Change, Draft};
use super::films::Home;
use super::lists::{self, SceneList};
use super::saved::{Cover, FilmFile, Num, SavedScene, Scene, Span};
use super::shots::{Camera, HAIR, Miss};
use super::strip::Want;
use super::tags::Words;
use super::wave::{Reach, Wave};
use crate::app::actlog;
use crate::app::library::id_of;
use crate::app::tools::tools_dir;
use crate::app::trash::to_trash;

pub(super) async fn blocking<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&AppHandle, &Arc<Desk>) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || work(&app, &Desk::of(&app)?))
        .await
        .map_err(|e| e.to_string())?
}

/// เรียกครั้งเดียวตอนเปิดโปรแกรม หลังคลังหนังพร้อม · ต่อฉากกับไฟล์ที่ย้าย ทำหน้าปกที่ค้าง
pub fn start(app: &AppHandle) {
    if let Err(why) = Desk::of(app) {
        actlog::note("เริ่มระบบฉากไม่ได้", &why);
    }
}

/// ไฟล์ที่เปลี่ยนชื่อ ย้าย หรือห่อใหม่จากในโปรแกรม ฉากตามไป · คู่ละ (ที่เดิม ที่ใหม่) ตามลำดับที่ทำ
pub fn followed(app: &AppHandle, pairs: &[(String, String)]) {
    note_files(app, |all| {
        edit::moved(all, pairs, |path| id_of(Path::new(path)), size_of);
    });
}

/// โปรแกรมแก้ไฟล์นี้เองโดยอยู่ที่เดิม
pub fn edited(app: &AppHandle, path: &str) {
    if let Some(size) = size_of(path) {
        note_files(app, |all| edit::resized(all, path, size));
    }
}

fn size_of(path: &str) -> Option<u64> {
    std::fs::metadata(path).ok().map(|facts| facts.len())
}

fn note_files(app: &AppHandle, change: impl FnOnce(&mut Vec<Scene>)) {
    let noted = Desk::of(app).and_then(|desk| {
        desk.scenes.edit(|all| {
            change(all);
            Ok(())
        })
    });
    match noted {
        Ok(edited) if edited.changed => tell(app),
        Ok(_) => {}
        Err(why) => actlog::note("จดที่อยู่ใหม่ของฉากไม่ได้", &why),
    }
}

#[tauri::command]
pub async fn scene_list(
    app: AppHandle,
    movie: Option<String>,
    path: Option<String>,
) -> Result<Page, String> {
    blocking(app, move |_, desk| Ok(desk.page(&Of { movie, path }))).await
}

/// ตอบทันที หน้าปกกับความยาวของไฟล์นอกชั้นตามมาทีหลัง
#[tauri::command]
pub async fn scene_add(
    app: AppHandle,
    path: String,
    movie: Option<String>,
    from: Num,
    to: Num,
    frames: [Num; 2],
) -> Result<SavedScene, String> {
    blocking(app, move |app, desk| {
        let file = std::fs::metadata(&path).map_err(|_| "หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่")?;
        let films = desk.films().with_guest(&path, file.len());
        let film = films.of_file(movie.as_deref(), &path);
        let film = film.ok_or("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่")?;
        let draft = Draft {
            span: Span::check(from, to, frames, film.duration)?,
            movie: film.id.clone(),
            adult: film.adult,
            title: film.title.clone(),
            file: FilmFile {
                path,
                size: file.len(),
                duration: film.duration,
                ..FilmFile::default()
            },
            now: crate::grab::now_ms(),
        };
        let edited = desk.scenes.edit(|all| Ok(edit::add(all, draft)))?;
        if edited.changed {
            tell(app);
            desk.covers.ring();
        }
        Ok(view(edited.made, Home::at(film), true, desk.covers.dir()))
    })
    .await
}

#[tauri::command]
pub async fn scene_set(app: AppHandle, id: String, change: Change) -> Result<SavedScene, String> {
    blocking(app, move |app, desk| {
        let cover = match change.cover_at {
            Some(Some(at)) => Some(shoot(app, desk, &id, &change, at)?),
            _ => None,
        };
        let edited = desk.scenes.edit(|all| {
            let scene = edit::find(all, &id)?;
            change.apply(scene, cover)?;
            Ok(scene.clone())
        })?;
        if edited.changed {
            tell(app);
        }
        // ฉากที่ยังไม่มีหน้าปก สั่งเลือกใหม่ไม่เปลี่ยนอะไรในรายการ แต่ต้องได้ลองอีก (BUGS ข้อ 1534)
        if edited.changed || change.new_cover() {
            desk.covers.forgive(&id);
        }
        only(desk.show(vec![edited.made]))
    })
    .await
}

fn only(mut shown: Vec<SavedScene>) -> Result<SavedScene, String> {
    shown.pop().ok_or_else(|| "อ่านฉากที่จำไว้ไม่ได้".into())
}

/// ถ่ายเฟรมที่ผู้ใช้เลือกเป็นหน้าปก
fn shoot(
    app: &AppHandle,
    desk: &Desk,
    id: &str,
    change: &Change,
    at: f64,
) -> Result<Cover, String> {
    settled()?;
    let scene = desk
        .scenes
        .read(|all| all.iter().find(|s| s.id == id).cloned())?;
    let scene = scene.ok_or("หาฉากนี้ไม่เจอ อาจถูกลบไปแล้ว")?;
    let span = change.span(&scene)?;
    if !(span.from - HAIR..span.to).contains(&at) {
        return Err("เฟรมที่เลือกอยู่นอกฉากนี้".into());
    }
    let shown = only(desk.show(vec![scene]))?;
    let film = there(&shown.scene.file.path)?;
    let tools = tools_dir(app)?;
    let closing = || desk.closing();
    let camera = Camera {
        hurry: true,
        ..camera(&tools, film, &closing)
    };
    let roll = camera.take(&[at]).map_err(|miss| match miss {
        Miss::Slow => "เครื่องทำงานหนักอยู่ ถ่ายหน้าปกไม่ทัน ลองใหม่อีกครั้ง".to_string(),
        Miss::Stopped => "กำลังปิดโปรแกรม".to_string(),
        Miss::Broken(why) => format!("ถอดภาพเฟรมนี้ไม่ได้ {why}"),
    })?;
    let shot = roll.at(at).ok_or("ถอดภาพเฟรมนี้ไม่ได้")?;
    desk.covers.save(id, shot, false)
}

#[derive(Serialize)]
pub struct Removed {
    items: Vec<SavedScene>,
    /// ไฟล์ที่ตัดไว้ลงถังขยะกี่ไฟล์จริง
    binned: usize,
}

/// ลบแค่รายการ คืนของที่ลบให้เลิกทำ · trash ส่งไฟล์ที่ตัดไว้ลงถังขยะด้วย ส่งไม่ได้ไม่ลบฉาก
#[tauri::command]
pub async fn scene_remove(
    app: AppHandle,
    ids: Vec<String>,
    trash: Option<bool>,
) -> Result<Removed, String> {
    blocking(app, move |app, desk| {
        let mut binned = 0;
        if trash == Some(true) {
            let leaving = |all: &[Scene]| -> Vec<Scene> {
                all.iter()
                    .filter(|s| ids.contains(&s.id))
                    .cloned()
                    .collect()
            };
            let (gone, sent) = bin::toss(&desk.scenes.read(leaving)?, &to_trash);
            binned = gone.sent;
            // เลิกทำแล้วฉากกลับมาโดยไม่มีไฟล์ที่อยู่ในถังขยะ
            let edited = desk.scenes.edit(|all| {
                edit::forget_files(all, &gone.paths);
                Ok(())
            })?;
            if edited.changed {
                tell(app);
            }
            sent?;
        }
        let edited = desk.scenes.edit(|all| Ok(edit::remove(all, &ids)))?;
        if edited.changed {
            tell(app);
        }
        Ok(Removed {
            items: desk.show(edited.made),
            binned,
        })
    })
    .await
}

/// ไฟล์หนังของฉากที่หาไม่เจอเพราะมีสำเนาหลายไฟล์ ผู้ใช้บอกเองว่าไฟล์ไหน (BUGS ข้อ 1526)
#[tauri::command]
pub async fn scene_choose_film(
    app: AppHandle,
    id: String,
    path: String,
) -> Result<SavedScene, String> {
    blocking(app, move |app, desk| {
        let film = desk.film(&path, None)?;
        let edited = desk.scenes.edit(|all| {
            let scene = edit::find(all, &id)?;
            edit::follow(scene, &Home::at(&film));
            Ok(scene.clone())
        })?;
        if edited.changed {
            tell(app);
            desk.covers.ring();
        }
        only(desk.show(vec![edited.made]))
    })
    .await
}

#[tauri::command]
pub async fn scene_restore(app: AppHandle, items: Vec<SavedScene>) -> Result<(), String> {
    blocking(app, move |app, desk| {
        let edited = desk.scenes.edit(|all| {
            edit::restore(all, items);
            Ok(())
        })?;
        if edited.changed {
            tell(app);
            desk.covers.ring();
        }
        Ok(())
    })
    .await
}

/// รายการฉากที่เล่นต่อกัน
#[tauri::command]
pub async fn scene_lists(app: AppHandle) -> Result<Vec<SceneList>, String> {
    blocking(app, move |_, desk| desk.scenes.lists()).await
}

/// คืนรายการที่มีเลขแล้ว
#[tauri::command]
pub async fn scene_list_save(app: AppHandle, list: SceneList) -> Result<SceneList, String> {
    let now = crate::grab::now_ms();
    edit_lists(app, move |all| lists::save(all, list, now)).await
}

/// คืนรายการที่ลบ ให้เลิกทำ
#[tauri::command]
pub async fn scene_list_remove(app: AppHandle, id: String) -> Result<SceneList, String> {
    edit_lists(app, move |all| lists::remove(all, &id)).await
}

async fn edit_lists(
    app: AppHandle,
    change: impl FnOnce(&mut Vec<SceneList>) -> Result<SceneList, String> + Send + 'static,
) -> Result<SceneList, String> {
    blocking(app, move |app, desk| {
        let edited = desk.scenes.edit_lists(change)?;
        if edited.changed {
            tell(app);
        }
        Ok(edited.made)
    })
    .await
}

#[tauri::command]
pub async fn scene_tags(app: AppHandle, adult: bool) -> Result<Words, String> {
    blocking(app, move |_, desk| desk.words(adult)).await
}

/// ภาพเล็กของเส้นซูม ลำดับตรงกับ times · None คือยังไม่ได้ภาพนั้น
#[tauri::command]
pub async fn scene_strip(
    app: AppHandle,
    path: String,
    times: Vec<Num>,
    height: u32,
    id: String,
) -> Result<Vec<Option<String>>, String> {
    blocking(app, move |app, desk| {
        let film = there(&path)?;
        // เวลาที่ไม่ใช่ตัวเลขไม่มีภาพ แต่ลำดับของภาพอื่นต้องไม่เลื่อน
        let times: Vec<f64> = times.iter().map(|at| at.unwrap_or(f64::NAN)).collect();
        let want = Want {
            tools: &tools_dir(app)?,
            film,
            times: &times,
            height,
            row: &id,
        };
        Ok(desk.strip.ask(&want, &|| desk.closing()))
    })
    .await
}

/// คลื่นเสียงของช่วง · คำขอที่ถูกคำขอใหม่แทนได้ข้อผิดพลาด stopped แบบเดียวกับตารางเฟรม
#[tauri::command]
pub async fn scene_wave(
    app: AppHandle,
    path: String,
    from: Num,
    to: Num,
    points: usize,
) -> Result<Wave, String> {
    blocking(app, move |_, desk| {
        let film = there(&path)?;
        let number = |n: Num| n.unwrap_or(f64::NAN);
        let reach = Reach {
            from: number(from),
            to: number(to),
            points,
        };
        let wave = desk.waves.ask(&desk.ear, film, reach);
        wave.map_err(|miss| match miss {
            Miss::Stopped => "stopped".into(),
            Miss::Slow => "อ่านเสียงไม่ทัน เครื่องทำงานหนักหรือไดรฟ์ไม่ตอบ".into(),
            Miss::Broken(why) => format!("อ่านเสียงไม่ได้ {why}"),
        })
    })
    .await
}

fn there(path: &str) -> Result<&Path, String> {
    let film = Path::new(path);
    if !film.is_file() {
        return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
    }
    Ok(film)
}
