//! คำสั่งของหน้าจอเรื่องคิวอัตโนมัติ (BUGS ข้อ 1171) · เปลี่ยนแล้วส่งเหตุการณ์ venc-auto ทั้งก้อน
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use super::command::{AfterCommand, When, slots};
use super::keep::{Folder, Keep};
use super::line::{self, Ask};
use super::names;
use super::real::Real;
use super::ripe::mark;
use super::watch::{World, walk};
use crate::app::lock::LockExt;
use crate::cover::poster_image::unique;
use crate::vencode::queue::{AddFile, Queue, Recipe};
use crate::vencode::{mine, presets};

/// เหตุที่เฝ้าไม่ได้ของแต่ละโฟลเดอร์ ล่าสุดที่ตัวเฝ้าบอก
#[derive(Default)]
pub struct Trouble(Mutex<HashMap<String, String>>);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderView {
    #[serde(flatten)]
    folder: Folder,
    trouble: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoView {
    folders: Vec<FolderView>,
    command: AfterCommand,
}

fn view(app: &AppHandle) -> Result<AutoView, String> {
    let trouble = app.state::<Trouble>().0.lock_or_recover().clone();
    app.state::<Arc<Keep>>().read(|s| AutoView {
        folders: s
            .folders
            .iter()
            .map(|f| FolderView {
                folder: f.clone(),
                trouble: trouble.get(&f.id).cloned(),
            })
            .collect(),
        command: s.command.clone(),
    })
}

fn announce(app: &AppHandle) {
    if let Ok(view) = view(app) {
        let _ = app.emit("venc-auto", view);
    }
}

pub(super) fn told(app: &AppHandle, trouble: &HashMap<String, String>) {
    app.state::<Trouble>()
        .0
        .lock_or_recover()
        .clone_from(trouble);
    announce(app);
}

/// เรียกครั้งเดียวตอนเปิดโปรแกรม หลังคิวพร้อมแล้ว
pub fn init(app: &AppHandle) -> Result<(), String> {
    let folder = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let keep = Arc::new(Keep::open(&folder));
    app.manage(keep.clone());
    app.manage(Trouble::default());
    let world = Real(app.clone());
    std::thread::spawn(move || walk(&keep, &world));
    Ok(())
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn venc_auto(app: AppHandle) -> Result<AutoView, String> {
    blocking(move || view(&app)).await
}

/// บันทึกโฟลเดอร์ที่เฝ้า id ว่างคือเพิ่มใหม่ · old คือใส่ไฟล์ที่มีอยู่แล้วเข้าคิวด้วย ไม่ใส่คือเริ่มจากไฟล์ที่มาใหม่
#[tauri::command]
pub async fn venc_auto_folder(app: AppHandle, folder: Folder, old: bool) -> Result<(), String> {
    blocking(move || {
        let made = save_folder(&app.state::<Arc<Keep>>(), &Real(app.clone()), folder, old);
        announce(&app);
        made
    })
    .await
}

fn save_folder(
    keep: &Keep,
    world: &dyn World,
    mut folder: Folder,
    old: bool,
) -> Result<(), String> {
    folder.dir = folder.dir.trim().to_string();
    if !Path::new(&folder.dir).is_absolute() {
        return Err("ยังไม่ได้เลือกโฟลเดอร์ที่จะเฝ้า".into());
    }
    let was = keep.read(|s| s.folders.iter().find(|f| f.id == folder.id).cloned())?;
    let taken = keep.read(|s| {
        let others = s.folders.iter().filter(|f| f.id != folder.id);
        others
            .map(|f| f.dir.to_lowercase())
            .any(|d| d == folder.dir.to_lowercase())
    })?;
    if taken {
        return Err("โฟลเดอร์นี้เฝ้าอยู่แล้ว".into());
    }
    let begins = folder.on
        && was
            .as_ref()
            .is_none_or(|w| !w.on || w.dir != folder.dir || (folder.sub && !w.sub));
    // ไฟล์ที่มีอยู่แล้วนับว่าเห็นแล้ว ไม่งั้นเปิดเฝ้าทีเดียวหนังทั้งโฟลเดอร์เข้าคิว
    let seen: Vec<String> = if begins && !old {
        let files = world.list(&folder.dir, folder.sub)?;
        files.iter().map(|(f, shape)| mark(f, *shape)).collect()
    } else {
        vec![]
    };
    keep.edit(|s| {
        s.seen.extend(seen);
        match s.folders.iter_mut().find(|f| f.id == folder.id) {
            Some(kept) => {
                folder.added = kept.added;
                *kept = folder;
            }
            None => {
                folder.id = format!("auto-{}", unique());
                folder.added = 0;
                s.folders.push(folder);
            }
        }
        s.forget_left();
        Ok(())
    })
}

#[tauri::command]
pub async fn venc_auto_folder_remove(app: AppHandle, id: String) -> Result<(), String> {
    blocking(move || {
        let made = app.state::<Arc<Keep>>().edit(|s| {
            s.folders.retain(|f| f.id != id);
            s.forget_left();
            Ok(())
        });
        announce(&app);
        made
    })
    .await
}

/// คำสั่งที่จะรันจริงกับเหตุที่ใช้ไม่ได้ ไว้แสดงก่อนยืนยัน
#[derive(Serialize)]
pub struct Shown {
    line: String,
    problem: Option<String>,
    slots: Vec<&'static str>,
}

impl From<AfterCommand> for Shown {
    fn from(command: AfterCommand) -> Self {
        Self {
            line: command.shown(),
            problem: command.problem(),
            slots: slots(command.when).to_vec(),
        }
    }
}

/// ดูว่าโปรแกรมนั้นอยู่จริงไหม ไดรฟ์ที่หลับตอบช้า หน้าจอต้องไม่ค้างตอนพิมพ์ (AUDIT encode ข้อ 88)
#[tauri::command]
pub async fn venc_auto_shown(command: AfterCommand) -> Result<Shown, String> {
    blocking(move || Ok(command.into())).await
}

/// seen คือคำสั่งเต็มที่ผู้ใช้เพิ่งกดยืนยัน ต้องมีเมื่อเปิดสวิตช์หรือเปลี่ยนคำสั่งที่เปิดอยู่
#[tauri::command]
pub async fn venc_auto_command(
    app: AppHandle,
    command: AfterCommand,
    seen: Option<String>,
) -> Result<(), String> {
    blocking(move || {
        let made = app.state::<Arc<Keep>>().edit(|s| {
            s.command = command.confirmed(seen.as_deref(), &s.command)?;
            Ok(())
        });
        announce(&app);
        made
    })
    .await
}

/// แม่แบบชื่อใช้ไม่ได้เพราะอะไร · ว่างคือใช้ชื่อเดิม
#[tauri::command]
pub fn venc_name_check(rule: &str) -> Option<String> {
    (!rule.trim().is_empty())
        .then(|| names::check(rule).err())
        .flatten()
}

/// คำสั่งที่เปิดไว้สำหรับจังหวะนี้
pub fn command_for(app: &AppHandle, when: When) -> Option<AfterCommand> {
    let read = app.state::<Arc<Keep>>().read(|s| s.command.clone());
    read.ok().filter(|c| c.on && c.when == when)
}

/// จากบรรทัดคำสั่ง ทั้งตอนเปิดโปรแกรมและตอนโปรแกรมเปิดอยู่แล้ว · ผลบอกทางแจ้งเตือน เพราะหน้าต่างอาจอยู่ข้างหลัง
/// คืนเท็จเมื่อไม่ได้สั่ง encode
pub fn from_line(app: &AppHandle, args: &[String], cwd: &Path) -> bool {
    let Some(ask) = line::read(args, cwd) else {
        return false;
    };
    let app = app.clone();
    std::thread::spawn(move || {
        let queue = app.state::<Arc<Queue>>().inner().clone();
        let (title, body) = match ask.and_then(|ask| obey(&app, &queue, ask)) {
            Ok(0) => (
                "ไม่ได้เพิ่มเรื่องไหน".to_string(),
                "ไฟล์พวกนี้อยู่ในคิวแล้ว หรือไม่มีไฟล์วิดีโอ".to_string(),
            ),
            Ok(n) => (format!("เพิ่มเข้าคิว encode {n} เรื่อง"), String::new()),
            Err(why) => ("ทำตามบรรทัดคำสั่งไม่ได้".to_string(), why),
        };
        queue.tell(&title, &body);
    });
    true
}

fn obey(app: &AppHandle, queue: &Arc<Queue>, ask: Ask) -> Result<usize, String> {
    let mine = mine::all(&crate::vencode::queue::cmds::presets_file(app)?)?;
    let mut recipe = recipe_of(&ask.preset, mine)?;
    recipe.out = ask
        .out
        .map(|d| d.to_string_lossy().into())
        .unwrap_or_default();
    let files = ask.files.iter().map(|f| AddFile {
        path: f.to_string_lossy().into(),
        ..AddFile::default()
    });
    let ids = queue
        .add(files.collect(), &recipe)
        .map_err(|why| why.title)?;
    if ask.start && !ids.is_empty() {
        queue.start(Some(&ids)).map_err(|why| {
            let detail = why.detail.first().cloned().unwrap_or_default();
            format!("{} {detail}", why.title).trim_end().to_string()
        })?;
    }
    Ok(ids.len())
}

/// ชื่อหรือรหัสของชุด ไม่แยกตัวใหญ่ตัวเล็ก ชุดของผู้ใช้มาก่อน · ว่างคือชุดแรกที่แนะนำ
fn recipe_of(want: &str, mine: Vec<mine::MyPreset>) -> Result<Recipe, String> {
    let want = want.trim().to_lowercase();
    let built = presets::all()?;
    let own = mine.into_iter().map(|p| (p.id, p.name, p.spec));
    let mut all = own.chain(built.into_iter().map(|p| (p.id, p.name, p.spec)));
    let hit = if want.is_empty() {
        all.find(|(id, _, _)| id == presets::FIRST)
    } else {
        all.find(|(id, name, _)| id.to_lowercase() == want || name.to_lowercase() == want)
    };
    let (preset, preset_name, spec) = hit.ok_or_else(|| format!("ไม่มีชุดชื่อ {want}"))?;
    Ok(Recipe {
        spec,
        preset,
        preset_name,
        out: String::new(),
    })
}

#[cfg(test)]
#[path = "cmds_tests.rs"]
mod tests;
