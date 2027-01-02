//! หาหนังซ้ำจากหน้าตาภาพ แท็บในหน้าตรวจไฟล์ (แผน encode ชั้น 6.2 · BUGS ข้อ 1186 · รายงานข้อ 18.7.8)
//! ขึ้นเป็นคู่ให้ผู้ใช้ดูเทียบ ไม่ลบไม่ย้ายอะไรเอง · วิธีเดียวกับ vid_dup_finder_lib เขียนใหม่ให้ใช้ ffmpeg ที่แนบ หยุดกลางทางและทำต่อได้
mod desk;
mod judge;
mod keep;
mod looks;
mod read;

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};

use crate::app::actlog;
use crate::app::javmeta::home_cmd::moving;
use crate::app::jobs::Jobs;
use crate::app::library::{LibraryStore, Movie};
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded, tools_dir};
use crate::audio::audiograph::cache_file;
use crate::scene::Sides;
use crate::scene::head::print_of;
use crate::vencode::queue::Queue;
use desk::{Desk, Film, Found, World};
use keep::Files;
use looks::Look;
use read::Unread;

struct Live {
    app: AppHandle,
    tools: PathBuf,
}

impl World for Live {
    fn films(&self, adult: bool) -> Vec<Film> {
        let sides = Sides::of(&self.app.state::<SettingsStore>().current.lock_or_recover());
        let library = self.app.state::<Arc<LibraryStore>>();
        let movies = library.movies.lock_peek();
        // ไฟล์ที่โปรแกรมแปลงเองรู้อยู่แล้วว่ามาจากเรื่องไหน
        let mine = movies.iter().filter(|m| {
            !m.missing && m.error.is_none() && m.encode.is_none() && sides.movie(m) == adult
        });
        mine.filter_map(|m| {
            let duration = m.duration.filter(|d| *d > 0.0)?;
            let (id, path) = (m.id.clone(), m.path.clone());
            Some(Film { id, path, duration })
        })
        .collect()
    }
    fn paths(&self) -> Vec<String> {
        let library = self.app.state::<Arc<LibraryStore>>();
        let of = |movies: &[Movie]| movies.iter().map(|m| m.path.clone()).collect();
        let mut all: Vec<String> = of(&library.movies.lock_peek());
        all.extend::<Vec<String>>(of(&library.parked.lock_peek()));
        all
    }
    fn stamp(&self, film: &Film) -> String {
        print_of(Path::new(&film.path))
    }
    fn read(&self, film: &Film) -> Result<Vec<Look>, Unread> {
        read::read(&self.tools, Path::new(&film.path), film.duration)
    }
    fn opening(&self, film: &Film) -> Option<[f64; 2]> {
        crate::intro::known_opening(&self.app, Path::new(&film.path))
    }
    fn busy(&self) -> bool {
        let queue = self.app.try_state::<Arc<Queue>>();
        moving() || queue.is_some_and(|q| q.view().running)
    }
    fn closing(&self) -> bool {
        self.app.state::<Arc<Jobs>>().cancelled()
    }
    fn tell(&self) {
        let _ = self.app.emit("lookalike", ());
    }
}

/// ตัวเดียวทั้งโปรแกรม
fn desk_of(app: &AppHandle) -> Result<Arc<Desk>, String> {
    if let Some(desk) = app.try_state::<Arc<Desk>>() {
        return Ok(desk.inner().clone());
    }
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let live = Live {
        app: app.clone(),
        tools: tools_dir(app)?,
    };
    let desk = Arc::new(Desk::new(Files(local.join("lookalike")), Box::new(live)));
    // เรียกพร้อมกันสองทาง ตัวที่มาทีหลังถูกทิ้ง ทุกคนได้ตัวเดียวกัน
    app.manage(desk);
    Ok(app.state::<Arc<Desk>>().inner().clone())
}

/// เรื่องที่ห่อใหม่จากในโปรแกรม เลขเดิมคู่กับเลขใหม่ · app/moved.rs เป็นคนบอก
pub fn renumbered(app: &AppHandle, new_ids: &HashMap<String, String>) {
    if let Err(why) = desk_of(app).and_then(|desk| desk.renumber(new_ids)) {
        actlog::note("จดเลขใหม่ของคู่ที่ไม่ใช่เรื่องเดียวกันไม่ได้", &why);
    }
}

/// ไฟล์ที่ย้ายหรือเปลี่ยนชื่อจากในโปรแกรม ลายที่จำไว้ตามไป ไม่ต้องอ่านหนังใหม่ (BUGS ข้อ 1534) · app/moved.rs เป็นคนบอก
pub fn followed(app: &AppHandle, pairs: &[(String, String)]) {
    match desk_of(app) {
        Ok(desk) => desk.follow(pairs),
        Err(why) => actlog::note("ย้ายลายของหนังตามไฟล์ไม่ได้", &why),
    }
}

async fn asking<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&AppHandle, &Arc<Desk>) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || work(&app, &desk_of(&app)?))
        .await
        .map_err(|e| e.to_string())?
}

/// คู่ที่เจอแล้วกับความคืบหน้า · เปลี่ยนเมื่อไหร่ได้เหตุการณ์ lookalike
#[tauri::command]
pub async fn dup_state(app: AppHandle, adult: bool) -> Result<Found, String> {
    asking(app, move |_, desk| desk.found(adult)).await
}

/// ไล่เรื่องที่ยังไม่ได้ทำลาย กดซ้ำทำต่อจากเดิม
#[tauri::command]
pub async fn dup_start(app: AppHandle, adult: bool) -> Result<(), String> {
    asking(app, move |_, desk| desk.start(adult)).await
}

#[tauri::command]
pub async fn dup_stop(app: AppHandle) -> Result<(), String> {
    asking(app, |_, desk| {
        desk.stop();
        Ok(())
    })
    .await
}

/// จำว่าคู่นี้ไม่ใช่เรื่องเดียวกัน apart เท็จคือเลิกจำ
#[tauri::command]
pub async fn dup_not(app: AppHandle, a: String, b: String, apart: bool) -> Result<(), String> {
    asking(app, move |_, desk| desk.set_apart(&a, &b, apart)).await
}

/// ภาพของวินาทีนี้ไว้วางเทียบกัน คืนที่อยู่ภาพ · ลบเองตอนเปิดโปรแกรมครั้งหน้า
#[tauri::command]
pub async fn dup_shot(app: AppHandle, path: String, at: f64) -> Result<String, String> {
    let work = move |app: &AppHandle, _: &Arc<Desk>| {
        let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
        let shot = shoot(&tools_dir(app)?, &local, Path::new(&path), at)?;
        Ok(shot.to_string_lossy().into_owned())
    };
    asking(app, work).await
}

const PATIENCE: Duration = Duration::from_secs(60);

fn shoot(tools: &Path, local: &Path, film: &Path, at: f64) -> Result<PathBuf, String> {
    if !at.is_finite() || at < 0.0 {
        return Err("เวลาของภาพไม่ถูกต้อง".into());
    }
    let dir = local.join("previews").join("lookalike");
    let key = format!("{}|{}|{at:.2}", film.display(), print_of(film));
    let out = cache_file(&dir, &key).with_extension("jpg");
    if out.is_file() {
        return Ok(out);
    }
    std::fs::create_dir_all(&dir).map_err(|e| format!("สร้างที่เก็บภาพไม่ได้ {e}"))?;
    let seek = format!("{at:.3}");
    // ขอพร้อมกันสองทางเขียนคนละไฟล์
    let part = out.with_extension(format!("{:?}.part.jpg", std::thread::current().id()));
    let mut args: Vec<std::ffi::OsString> = ["-v", "error", "-nostdin", "-y", "-ss", &seek, "-i"]
        .iter()
        .map(Into::into)
        .collect();
    args.push(film.into());
    let rest = "-map 0:V:0 -frames:v 1 -vf scale=640:-2 -q:v 3";
    args.extend(rest.split(' ').map(Into::into));
    args.push(part.clone().into());
    let ran = run_tool_timeout(tools, "ffmpeg", &args, PATIENCE)?;
    if !tool_succeeded("ffmpeg", &ran.status) || !part.is_file() {
        let _ = std::fs::remove_file(&part);
        return Err(output_fail("ffmpeg", &ran, true));
    }
    std::fs::rename(&part, &out).map_err(|e| format!("เก็บภาพไม่ได้ {e}"))?;
    Ok(out)
}

#[cfg(test)]
#[path = "shot_tests.rs"]
mod tests;
