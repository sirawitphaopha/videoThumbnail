//! จับคู่รูปปก คำสั่งให้หน้าจอ อ่านสถานะ รูป จับคู่อัตโนมัติ จับคู่เอง เลิกทำ ครอป แก้แถว
//! แยกจาก link/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
use super::*;
use crate::app::lock::LockExt;

mod edit;
mod thumbs;
pub use edit::*;
use thumbs::*;

// ---------------------------------------------------------------- คำสั่งให้หน้าจอเรียก

pub(crate) struct Dirs {
    tools: PathBuf,
    work: PathBuf,
    thumbs: PathBuf,
}

pub(crate) fn dirs(app: &AppHandle) -> Result<Dirs, String> {
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(Dirs {
        tools: crate::app::tools::tools_dir(app)?,
        work: local.join("tmp"),
        thumbs: local.join("thumbs").join("link-src"),
    })
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LinkReply {
    pub rows: Vec<Row>,
    pub image_folders: Vec<String>,
    pub loose: Vec<String>,
    pub scope: String,
    pub waiting: usize,
}

/// หนังที่ถูกเปลี่ยนชื่อหรือย้าย แถวตามชื่อใหม่ · หนังที่หายจากคลังแล้ว แถวหายด้วย
fn refresh_rows(data: &mut LinkFile, movies: &[Movie]) {
    // เลขประจำไฟล์เปลี่ยนได้โดยที่เป็นเรื่องเดิม (รวมเสียงเข้าไฟล์ได้ไฟล์ใหม่ชื่อเดิม) หาจากที่อยู่ก่อนทิ้งแถว
    data.rows.retain_mut(|r| {
        match movies.iter().find(|m| m.id == r.id).or_else(|| {
            movies
                .iter()
                .find(|m| m.path.eq_ignore_ascii_case(&r.movie))
        }) {
            Some(m) => {
                r.id = m.id.clone();
                if r.movie != m.path {
                    let t = movie_title(Path::new(&m.path));
                    if !t.pretty.is_empty() {
                        r.title = t.pretty;
                    }
                    r.movie = m.path.clone();
                }
                r.has_cover = m.has_cover;
                true
            }
            None => false,
        }
    });
}

pub(crate) fn reply(store: &LinkStore, movies: &[Movie]) -> LinkReply {
    let mut d = store.data.lock().unwrap();
    refresh_rows(&mut d, movies);
    let waiting = d.rows.iter().filter(|r| is_waiting(r)).count();
    LinkReply {
        rows: d.rows.clone(),
        image_folders: d.image_folders.clone(),
        loose: d.loose.clone(),
        scope: d.scope.clone(),
        waiting,
    }
}

pub(crate) fn movies_of(lib: &LibraryStore) -> Vec<Movie> {
    lib.movies.lock().unwrap().clone()
}

/// แถวที่จับคู่ได้รูปต้นทางเดียวกับปกจับคู่เดิมช่องเดียวกัน ยกค่าครอปกับภาพหลังครอปเดิมมาใส่
/// ยืนยันทั้งหมดแล้วได้ปกแบบที่ครอปเองไว้ ไม่กลายเป็นครอปกลางรูป (AUDIT 12 พ.ย. 2569 ข้อ 11)
pub(crate) fn carry_crops(rows: &mut [Row], movies: &[Movie]) {
    for r in rows.iter_mut() {
        let Some(m) = movies.iter().find(|m| m.id == r.id) else {
            continue;
        };
        for (orient, slot) in [("tall", &mut r.tall), ("wide", &mut r.wide)] {
            let Some(p) = slot.as_mut() else { continue };
            if p.geo.is_some() {
                continue;
            }
            let old = m.linked.iter().find(|c| {
                c.orient == orient
                    && c.geo.is_some()
                    && same_file(Path::new(&c.source), Path::new(&p.path))
            });
            if let Some(c) = old {
                p.geo = c.geo.clone();
                p.crop_thumb = Some(c.thumb.clone());
            }
        }
    }
}

#[tauri::command]
pub fn link_state(
    store: State<'_, Arc<LinkStore>>,
    lib: State<'_, Arc<LibraryStore>>,
) -> LinkReply {
    reply(&store, &movies_of(&lib))
}

/// รูปทั้งหมดบนกระดาน · เริ่มทำภาพเล็กของรูปที่ยังไม่มี
#[tauri::command]
pub async fn link_images(app: AppHandle) -> Result<Vec<LinkImage>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = app.state::<Arc<LinkStore>>().inner().clone();
        let out = images_now(&app, &store)?;
        start_thumbs(&app);
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// เพิ่มโฟลเดอร์รูปหรือรูปทีละรูป · ลากมาหลายอย่างปนกันได้ · ไฟล์ที่ไม่ใช่รูปไม่รับ บอกกลับ
#[tauri::command]
pub fn link_add_images(
    app: AppHandle,
    store: State<'_, Arc<LinkStore>>,
    lib: State<'_, Arc<LibraryStore>>,
    paths: Vec<String>,
) -> Result<LinkReply, String> {
    store.idle()?;
    let mut bad = vec![];
    {
        let mut d = store.data.lock().unwrap();
        for p in paths {
            let path = Path::new(&p);
            if path.is_dir() {
                if !d.image_folders.iter().any(|f| f.eq_ignore_ascii_case(&p)) {
                    d.image_folders.push(p);
                }
            } else if path.is_file() && pi::ACCEPTED.contains(&pi::ext_of(path).as_str()) {
                if !d.loose.iter().any(|f| f.eq_ignore_ascii_case(&p)) {
                    d.loose.push(p);
                }
            } else {
                bad.push(
                    path.file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or(p),
                );
            }
        }
    }
    store.save()?;
    start_thumbs(&app);
    if !bad.is_empty() {
        return Err(format!(
            "ไฟล์ {} ไม่ใช่รูปจึงไม่รับ  รับรูป JPG PNG WebP BMP TIFF และ HEIC",
            bad.join(", ")
        ));
    }
    Ok(reply(&store, &movies_of(&lib)))
}

/// เอาโฟลเดอร์รูปหรือรูปออกจากกระดาน · รูปในเครื่องไม่ถูกแตะ
#[tauri::command]
pub fn link_remove_images(
    store: State<'_, Arc<LinkStore>>,
    lib: State<'_, Arc<LibraryStore>>,
    path: String,
) -> Result<LinkReply, String> {
    {
        let mut d = store.data.lock().unwrap();
        d.image_folders.retain(|f| !f.eq_ignore_ascii_case(&path));
        d.loose.retain(|f| !f.eq_ignore_ascii_case(&path));
    }
    store.save()?;
    Ok(reply(&store, &movies_of(&lib)))
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AutoSummary {
    pub images: usize,
    pub sure: usize,
    pub unsure: usize,
    pub none: usize,
    /// รูปแนวตั้ง · รูปแนวนอน
    pub tall: usize,
    pub wide: usize,
    pub reply: LinkReply,
}

/// จับคู่อัตโนมัติ · แถวที่จับคู่เองกับแถวที่ยืนยันแล้วคงไว้ แถวอัตโนมัติเดิมถูกแทน · ยังไม่บันทึกอะไรนอกจากรายการรอยืนยัน
#[tauri::command]
pub async fn link_auto(app: AppHandle, scope: String) -> Result<AutoSummary, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let store = app.state::<Arc<LinkStore>>().inner().clone();
        // ถือตัวกันงานตลอดการอ่านรูป · เดิมเช็กว่างแค่ตอนเริ่ม แล้วเขียนรายการที่จดไว้ตอนเริ่มทับตอนจบ
        // ครอป เอาติ๊กออก หรือยืนยันระหว่างอ่านจึงหายหมด และจับคู่ซ้อนสองงานได้ (AUDIT 12 พ.ย. 2569 ข้อ 10)
        let _busy = begin_busy(&store)?;
        let movies = movies_of(&app.state::<Arc<LibraryStore>>());
        let scope = if scope == "all" {
            "all".to_string()
        } else {
            "nocover".to_string()
        };
        let (folders, loose, keep) = {
            let mut x = store.data.lock().unwrap();
            x.scope = scope.clone();
            (
                x.image_folders.clone(),
                x.loose.clone(),
                x.rows
                    .iter()
                    .filter(|r| r.status == "saved" || r.via != "auto" || r.touched)
                    .cloned()
                    .collect::<Vec<_>>(),
            )
        };
        let own = own_files(&movies);
        let mut images = list_images(&folders, &loose, &d.thumbs);
        images.retain(|i| !own.contains(&i.path.to_lowercase()));
        // HEIC อ่านขนาดจากหัวไฟล์ไม่ได้ ถอดเลย ไม่งั้นบอกแนวไม่ได้
        for i in images.iter_mut().filter(|i| i.width == 0) {
            if let Ok((t, w, h)) = make_src_thumb(&d.tools, &d.work, &d.thumbs, Path::new(&i.path))
            {
                i.width = w;
                i.height = h;
                i.thumb = Some(t.to_string_lossy().to_string());
            }
        }
        let counts = dir_counts(movies.iter().map(|m| m.path.as_str()));
        let kept: HashSet<&str> = keep.iter().map(|r| r.id.as_str()).collect();
        let shelf: Vec<Title> = movies
            .iter()
            .map(|m| movie_title(Path::new(&m.path)))
            .collect();
        let mut beside = BesideCache::new(&d.thumbs, &own);
        let targets: Vec<MovieIn> = movies
            .iter()
            .filter(|m| {
                !m.missing
                    && !kept.contains(m.id.as_str())
                    && (scope == "all" || (!m.has_cover && m.linked.is_empty()))
            })
            .map(|m| movie_in(&m.id, &m.path, m.has_cover, &counts, &mut beside))
            .collect();
        let mut taken: HashSet<String> = keep
            .iter()
            .flat_map(|r| [&r.tall, &r.wide])
            .flatten()
            .map(|p| p.path.clone())
            .collect();
        // เฉพาะเรื่องที่ยังไม่มีปก รูปที่ยืนยันไปแล้วไม่ไปซ้ำเรื่องอื่น · ทุกเรื่องตั้งใจจับคู่ใหม่หมด จึงไม่กัน
        if scope != "all" {
            taken.extend(
                movies
                    .iter()
                    .flat_map(|m| &m.linked)
                    .map(|c| c.source.clone()),
            );
        }
        let mut fresh = match_core(&targets, &shelf, &images, &taken);
        // จับคู่ทุกเรื่องรอบใหม่ รูปที่ได้เป็นรูปต้นทางเดิมของปกช่องเดียวกัน ยกค่าครอปกับภาพหลังครอปเดิมมาด้วย (AUDIT 12 พ.ย. 2569 ข้อ 11)
        if scope == "all" {
            carry_crops(&mut fresh, &movies);
        }
        let mut sum = (0, 0, 0);
        for r in &fresh {
            match r.status.as_str() {
                "sure" => sum.0 += 1,
                "unsure" => sum.1 += 1,
                _ => sum.2 += 1,
            }
        }
        {
            let mut x = store.data.lock().unwrap();
            let mut rows = keep;
            rows.extend(fresh);
            x.rows = rows;
        }
        store.save()?;
        start_thumbs(&app);
        Ok(AutoSummary {
            images: images.len(),
            sure: sum.0,
            unsure: sum.1,
            none: sum.2,
            tall: images.iter().filter(|i| i.width <= i.height).count(),
            wide: images.iter().filter(|i| i.width > i.height).count(),
            reply: reply(&store, &movies),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}
