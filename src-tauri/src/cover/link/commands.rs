//! จับคู่รูปปก คำสั่งที่หน้าจอเรียกหลังยืนยัน ยืนยัน ยกเลิก เลือกที่เก็บ เลิกแก้ เอาออก เปิดแถว เลือกปก · ย้ายที่เก็บอยู่ migrate.rs
//! แยกจาก link/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
use super::*;
use crate::app::lock::LockExt;

// ---------- คำสั่ง ----------

pub(super) fn write_env_dirs(
    app: &AppHandle,
) -> Result<(PathBuf, PathBuf, PathBuf, PathBuf), String> {
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok((
        crate::app::tools::tools_dir(app)?,
        local.join("tmp"),
        local.join("thumbs"),
        local.join("covers"),
    ))
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(super) struct LinkProgress {
    pub(super) done: usize,
    pub(super) total: usize,
    pub(super) title: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ConfirmResult {
    pub done: usize,
    pub failed: usize,
    pub stopped: bool,
    pub notes: Vec<String>,
    pub reply: LinkReply,
}

/// แถวที่จะยืนยัน · ticked ที่ติ๊กไว้ · all ทุกแถวที่มีรูป (แถวไม่แน่ใจที่ยังไม่เลือกรูป กับแถวหาคู่ไม่เจอ ไม่มีรูป จึงไม่นับ · พี่กันเคาะ *"เอาตามนี้"*) · ไม่งั้นเป็นเลขแถว
pub fn select_rows(rows: &[Row], which: &str) -> Vec<String> {
    rows.iter()
        .filter(|r| {
            r.status != "saved"
                && r.has_image()
                && match which {
                    "ticked" => r.ticked && is_waiting(r),
                    "all" => is_waiting(r),
                    id => r.id == id,
                }
        })
        .map(|r| r.id.clone())
        .collect()
}

/// ยืนยัน · ทีละคู่ คู่ที่ล้มค้างในตารางพร้อมเหตุผล คู่ที่ผ่านไม่หาย หยุดกลางทางได้
#[tauri::command]
pub async fn link_confirm(app: AppHandle, which: String) -> Result<ConfirmResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let jobs = app.state::<Arc<crate::app::jobs::Jobs>>().inner().clone();
        let _guard = jobs.start();
        let store = app.state::<Arc<LinkStore>>().inner().clone();
        let _busy = begin_busy(&store)?;
        let lib = app.state::<Arc<LibraryStore>>().inner().clone();
        let (tools, work, thumbs, covers) = write_env_dirs(&app)?;
        let (mode, shrink, format, quality, also_app) = {
            let s = app.state::<crate::app::store::SettingsStore>();
            let s = s.current.lock_or_recover();
            (
                s.link_store.clone(),
                s.shrink_large_posters,
                s.poster_format.clone(),
                s.jpg_quality,
                s.also_app(),
            )
        };
        let env = WriteEnv {
            tools: &tools,
            work: &work,
            thumbs: &thumbs,
            covers: &covers,
            shrink,
            format: &format,
            quality,
            also_app,
        };
        store.stop.store(false, Ordering::SeqCst);
        let ids = select_rows(&store.data.lock().unwrap().rows, &which);
        let total = ids.len();
        let (mut done, mut failed, mut notes, mut stopped) = (0, 0, vec![], false);
        for (i, id) in ids.iter().enumerate() {
            if store.stop.load(Ordering::SeqCst) || jobs.cancelled() {
                stopped = true;
                break;
            }
            let Some(row) = store
                .data
                .lock()
                .unwrap()
                .rows
                .iter()
                .find(|r| &r.id == id)
                .cloned()
            else {
                continue;
            };
            let _ = app.emit(
                "link-progress",
                LinkProgress {
                    done: i,
                    total,
                    title: row.title.clone(),
                },
            );
            let Some(m) = lib
                .movies
                .lock()
                .unwrap()
                .iter()
                .find(|m| &m.id == id)
                .cloned()
            else {
                continue;
            };
            let how = row.store_override.clone().unwrap_or_else(|| mode.clone());
            let result = apply_row(&env, &m, &row, &how);
            let mut d = store.data.lock().unwrap();
            let Some(r) = d.rows.iter_mut().find(|r| &r.id == id) else {
                continue;
            };
            match result {
                Ok(covers) => {
                    r.status = "saved".into();
                    r.ticked = false;
                    r.error = None;
                    r.conflict = None;
                    r.store_override = None;
                    r.prev = None;
                    drop(d);
                    let mut gone = vec![];
                    let up = lib.update_movie(id, |x| gone = merge_covers(x, covers));
                    if let Some(up) = up {
                        let _ = app.emit("movie-updated", &up);
                    }
                    // จดคลังก่อนเอาของเก่าออก ไฟดับตรงกลางคลังจะไม่ชี้ไฟล์ที่ลงถังขยะไปแล้ว
                    lib.save()?;
                    for g in &gone {
                        if let Some(n) = remove_cover(g) {
                            notes.push(n);
                        }
                    }
                    done += 1;
                }
                Err(e) => {
                    r.error = Some(e.msg);
                    r.conflict = e.conflict;
                    r.ticked = true;
                    drop(d);
                    failed += 1;
                }
            }
            // จดทุกคู่ โปรแกรมดับกลางทางคู่ที่ทำแล้วไม่กลับไปรออีก
            store.save()?;
        }
        let _ = app.emit(
            "link-progress",
            LinkProgress {
                done: total,
                total,
                title: String::new(),
            },
        );
        let movies = movies_of(&lib);
        crate::app::actlog::note(
            "ยืนยันปกจับคู่ เสร็จ",
            &format!(
                "สำเร็จ {done} เรื่อง ไม่สำเร็จ {failed} เรื่อง{}  {}",
                if stopped {
                    " หยุดกลางทาง"
                } else {
                    ""
                },
                notes.join("  ")
            ),
        );
        Ok(ConfirmResult {
            done,
            failed,
            stopped,
            notes,
            reply: reply(&store, &movies),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn link_cancel(store: State<'_, Arc<LinkStore>>) {
    store.stop.store(true, Ordering::SeqCst);
}

/// ชื่อไฟล์ชน · use ใช้ไฟล์ที่มีอยู่นั้นเป็นปก · app เก็บในโปรแกรมแทนเฉพาะแถวนี้
#[tauri::command]
pub async fn link_resolve(app: AppHandle, id: String, how: String) -> Result<LinkReply, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let store = app.state::<Arc<LinkStore>>().inner().clone();
        store.idle()?;
        let movies = movies_of(&app.state::<Arc<LibraryStore>>());
        let conflict = store
            .data
            .lock()
            .unwrap()
            .rows
            .iter()
            .find(|r| r.id == id)
            .and_then(|r| r.conflict.clone())
            .ok_or("แถวนี้ไม่มีชื่อชน")?;
        let existing = if how == "use" {
            Some(pick_of(&d, &conflict)?)
        } else {
            None
        };
        {
            let mut x = store.data.lock().unwrap();
            let r = x.rows.iter_mut().find(|r| r.id == id).ok_or("ไม่เจอแถวนี้")?;
            if let Some(p) = existing {
                let wide = conflict.to_lowercase().contains("-landscape.");
                if wide {
                    r.wide = Some(p);
                } else {
                    r.tall = Some(p);
                    r.derived_tall = false;
                }
            } else {
                r.store_override = Some("app".into());
            }
            r.conflict = None;
            r.error = None;
        }
        store.save()?;
        Ok(reply(&store, &movies))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// เอาปกออกตามช่องที่ระบุ · จดคลังก่อน แล้วค่อยเอาไฟล์ออก · ไม่ระบุคือทุกช่อง
fn drop_covers(lib: &LibraryStore, id: &str, only: Option<&[&str]>) -> Result<Vec<String>, String> {
    let mut gone = vec![];
    lib.update_movie(id, |m| {
        let (out, keep): (Vec<_>, Vec<_>) = std::mem::take(&mut m.linked)
            .into_iter()
            .partition(|c| only.is_none_or(|o| o.contains(&c.orient.as_str())));
        gone = out;
        m.linked = keep;
        if m.linked.is_empty() {
            m.cover_pick.clear();
        }
    });
    lib.save()?;
    Ok(gone.iter().filter_map(remove_cover).collect())
}

/// ภาพหลังครอปในแถวที่ชี้ภาพเล็กที่เพิ่งลบ · ไม่ล้างจะเป็นภาพแตก
fn clear_dead_crops(r: &mut Row) {
    for p in [&mut r.tall, &mut r.wide].into_iter().flatten() {
        if p.crop_thumb
            .as_deref()
            .is_some_and(|t| !Path::new(t).exists())
        {
            p.crop_thumb = None;
        }
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RemoveResult {
    pub notes: Vec<String>,
    pub reply: LinkReply,
}

/// ปุ่มยกเลิกในแถวที่ยืนยันแล้ว · เอาปกออก แถวกลับไปรอยืนยันพร้อมรูปเดิม
#[tauri::command]
pub fn link_unsave(
    app: AppHandle,
    store: State<'_, Arc<LinkStore>>,
    lib: State<'_, Arc<LibraryStore>>,
    id: String,
) -> Result<RemoveResult, String> {
    store.idle()?;
    // เอาออกเฉพาะช่องที่แถวนี้เขียน · ปกช่องที่ไม่ได้แตะต้องอยู่ (ผู้ช่วยตรวจขั้น 8)
    let slots: Vec<&str> = {
        let x = store.data.lock().unwrap();
        x.rows
            .iter()
            .find(|r| r.id == id)
            .map(|r| {
                [("tall", r.tall.is_some()), ("wide", r.wide.is_some())]
                    .into_iter()
                    .filter(|x| x.1)
                    .map(|x| x.0)
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default()
    };
    let notes = drop_covers(&lib, &id, Some(&slots))?;
    {
        let mut x = store.data.lock().unwrap();
        if let Some(r) = x.rows.iter_mut().find(|r| r.id == id) {
            r.status = if r.via != "auto" {
                "manual".into()
            } else if r.candidates.is_empty() {
                "sure".into()
            } else {
                "unsure".into()
            };
            r.ticked = true;
            // นับว่าแตะแล้ว แถวที่เปิดจากชั้นวางจะเข้ายืนยันทั้งหมด ขึ้นเลขในเมนู และหน้าต่างกันปิดถาม (AUDIT 12 พ.ย. 2569 ข้อ 13)
            r.touched = true;
            clear_dead_crops(r);
        }
    }
    store.save()?;
    lib.save()?;
    if let Some(m) = lib.movies.lock().unwrap().iter().find(|m| m.id == id) {
        let _ = app.emit("movie-updated", m);
    }
    Ok(RemoveResult {
        notes,
        reply: reply(&store, &movies_of(&lib)),
    })
}

/// ปุ่มเอาปกออกบนชั้นวาง
#[tauri::command]
pub fn link_remove(
    app: AppHandle,
    store: State<'_, Arc<LinkStore>>,
    lib: State<'_, Arc<LibraryStore>>,
    id: String,
) -> Result<RemoveResult, String> {
    store.idle()?;
    let notes = drop_covers(&lib, &id, None)?;
    {
        let mut x = store.data.lock().unwrap();
        x.rows.retain(|r| !(r.id == id && r.status == "saved"));
        if let Some(r) = x.rows.iter_mut().find(|r| r.id == id) {
            clear_dead_crops(r);
        }
    }
    store.save()?;
    lib.save()?;
    if let Some(m) = lib.movies.lock().unwrap().iter().find(|m| m.id == id) {
        let _ = app.emit("movie-updated", m);
    }
    Ok(RemoveResult {
        notes,
        reply: reply(&store, &movies_of(&lib)),
    })
}

/// ปุ่มบนชั้นวาง (ครอปใหม่ เปลี่ยนรูป จับคู่รูปปก) · เปิดแถวของเรื่องนั้นในตาราง · มีปกจับคู่อยู่แล้วเอารูปเดิมกับค่าครอปเดิมมาตั้ง ยืนยันอีกครั้งถึงเปลี่ยน
#[tauri::command]
pub async fn link_open_row(app: AppHandle, id: String) -> Result<LinkReply, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let store = app.state::<Arc<LinkStore>>().inner().clone();
        store.idle()?;
        let lib = app.state::<Arc<LibraryStore>>().inner().clone();
        let movies = movies_of(&lib);
        let m = movies
            .iter()
            .find(|m| m.id == id)
            .ok_or("หาหนังในคลังไม่เจอ")?;
        {
            let mut x = store.data.lock().unwrap();
            x.rows.retain(|r| !(r.id == id && r.status == "saved"));
            if !x.rows.iter().any(|r| r.id == id) {
                let mut r = blank_row(m);
                r.via = "shelf".into();
                for c in &m.linked {
                    if let Ok(mut p) = pick_of(&d, &c.source) {
                        p.keep_kind(c);
                        if c.cropped {
                            p.geo = c.geo.clone();
                            p.crop_thumb = Some(c.thumb.clone());
                        }
                        if c.orient == "wide" {
                            r.wide = Some(p);
                        } else {
                            r.tall = Some(p);
                        }
                    }
                }
                if r.has_image() {
                    r.status = "manual".into();
                    r.reason = "เลือกจากชั้นวาง".into();
                    r.ticked = false;
                } else if !m.linked.is_empty() {
                    r.reason = "หารูปต้นทางไม่เจอ เลือกรูปใหม่".into();
                }
                x.rows.insert(0, r);
            }
        }
        store.save()?;
        Ok(reply(&store, &movies))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// เรื่องที่มีสองปก เลือกปกที่แสดง · file ปกในไฟล์ · linked ปกจับคู่
#[tauri::command]
pub fn link_cover_pick(
    app: AppHandle,
    lib: State<'_, Arc<LibraryStore>>,
    id: String,
    pick: String,
) -> Result<Movie, String> {
    let m = lib
        .update_movie(&id, |m| {
            m.cover_pick = if pick == "file" {
                "file".into()
            } else {
                String::new()
            }
        })
        .ok_or("หาหนังในคลังไม่เจอ")?;
    lib.save()?;
    let _ = app.emit("movie-updated", &m);
    Ok(m)
}
