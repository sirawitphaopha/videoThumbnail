//! ปกเดิมที่ถูกแทนที่หรือลบตอนเปลี่ยนปกใน MKV เก็บสำเนาไว้ เอาคืนได้ (AUDIT-2026-12-12 ข้อ 77 · BUGS ข้อ 482.2 พี่กันสั่ง "ทำต่อ")
//! ต้นแบบ MKVToolNix GUI หน้า Header editor มีปุ่ม Save attachment เก็บไฟล์แนบออกมาก่อนลบ
//! เดิมเปลี่ยนปกแล้วปกเดิมหายจากไฟล์ถาวร ขัดหลักไม่ทำลายไฟล์ต้นฉบับในระดับไฟล์แนบ (ปกที่สะสมมาหลายปีบางเรื่องหาใหม่ไม่ได้)
//! ที่เก็บ <ข้อมูลโปรแกรม>/cover-backup/ รูปละไฟล์ กับ index.json บอกว่าเป็นปกของไฟล์ไหน ชื่อ ชนิด เวลา
//! แบ่งเป็น oldcover_list.rs (รายการ) oldcover_files.rs (ดึงออกและใส่กลับ) ไฟล์นี้เป็นคำสั่งของหน้าจอ (BUGS ข้อ 840.1)
//! เรื่องละไม่เกิน 10 รูป รูปเดียวกันเป๊ะ (sha256) ของเรื่องเดียวกันไม่เก็บซ้ำ · คืนปกก็เก็บปกที่อยู่ในไฟล์ตอนนั้นก่อน คืนกลับได้อีกทาง
use super::*;
use crate::app::lock::LockExt;

/// เรื่องละไม่เกินเท่านี้ เก่าสุดถูกลบก่อน · ค่าตั้ง old_cover_keep ในหน้าตั้งค่า ใส่โปสเตอร์ ตั้งต้น 10 (BUGS ข้อ 484.4 485.1)
fn per_file(app: &AppHandle) -> usize {
    app.state::<crate::app::store::SettingsStore>()
        .current
        .lock_or_recover()
        .old_cover_keep
        .clamp(1, 50) as usize
}

/// ที่เก็บปกเดิมของไฟล์นี้
fn keep_at(app: &AppHandle, path: &str) -> Result<KeepAt, String> {
    Ok(KeepAt {
        root: root(app)?,
        keep: per_file(app),
        movie: movie_id(app, path),
    })
}

/// เก็บปกเดิมก่อนแก้ไฟล์ · ตัวจริงคือ oldcover_files::keep_files
pub(crate) fn keep_old(
    app: &AppHandle,
    tools: &Path,
    file: &Path,
    atts: &[(String, String, u64)],
    ids: &[u64],
    skip_sha: &str,
) -> Result<usize, String> {
    if ids.is_empty() {
        return Ok(0);
    }
    keep_files(
        &keep_at(app, &file.to_string_lossy())?,
        tools,
        file,
        atts,
        ids,
        skip_sha,
    )
}

/// ที่หน้าจอใช้ · file เป็นที่อยู่เต็มของรูป
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct OldCoverInfo {
    pub id: String,
    pub name: String,
    pub file: String,
    pub at: i64,
    pub size: u64,
    pub width: u32,
    pub height: u32,
}

/// รหัสเรื่องในคลังของไฟล์นี้ · ไม่อยู่ในคลังได้ None
fn movie_id(app: &AppHandle, path: &str) -> Option<String> {
    let lib = app.state::<std::sync::Arc<crate::app::library::LibraryStore>>();
    let g = lib.movies.lock_peek();
    g.iter()
        .find(|m| same_path(&m.path, path))
        .map(|m| m.id.clone())
}

pub(crate) fn root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("cover-backup"))
}

/// เรื่องที่ได้เลขใหม่ ปกเดิมตามไป (app/moved.rs)
pub fn renumbered(app: &AppHandle, new_ids: &HashMap<String, String>) {
    if let Err(why) = root(app).and_then(|at| edit(&at, |list| renumber(list, new_ids))) {
        crate::app::actlog::note("ย้ายรายการปกเดิมตามไฟล์ที่ห่อใหม่ไม่ได้", &why);
    }
}

/// รายการปกเดิมของไฟล์นี้ ใหม่สุดก่อน
/// ทำนอกเธรดหน้าจอ อ่านขนาดรูปทุกใบ (BUGS ข้อ 601.5 · เดิมคลิกขวาแล้วหน้าต่างหน่วง)
#[tauri::command(async)]
pub fn poster_old_covers(app: AppHandle, path: &str) -> Result<Vec<OldCoverInfo>, String> {
    let root = root(&app)?;
    let films = app
        .state::<Arc<crate::app::library::LibraryStore>>()
        .movies
        .lock_peek()
        .clone();
    edit(&root, |list| adopt(list, &films))?;
    let movie = movie_id(&app, path);
    let mut list: Vec<OldCover> = load_strict(&root)?
        .into_iter()
        .filter(|x| belongs(x, path, movie.as_deref()) && root.join(&x.file).exists())
        .collect();
    list.sort_by_key(|x| std::cmp::Reverse(x.at));
    Ok(list
        .into_iter()
        .map(|x| {
            let f = root.join(&x.file);
            let (width, height) = image::image_dimensions(&f).unwrap_or((0, 0));
            OldCoverInfo {
                id: x.id,
                name: x.name,
                file: f.to_string_lossy().to_string(),
                at: x.at,
                size: x.size,
                width,
                height,
            }
        })
        .collect())
}

/// คืนปกเดิมเข้าไฟล์ · แทนที่ปกแนวเดียวกันที่อยู่ในไฟล์ตอนนี้ (เก็บสำเนาไว้ก่อน) ไม่มีก็แนบเพิ่ม · ตรวจด้วยการดึงออกมาเทียบ sha
#[tauri::command]
pub async fn poster_restore_old(
    app: AppHandle,
    path: String,
    id: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || restore_old(&app, &path, &id))
        .await
        .map_err(|e| e.to_string())?
}

/// 🔴 ถือ JobGuard ตลอดงาน รวมช่วงคิด hash ท้ายงาน · เดิมไม่ถือ ปิดโปรแกรมได้ทันทีโดยไม่ถาม mkvpropedit ถูกฆ่ากลางการเขียนไฟล์หนัง (BUGS ข้อ 1518)
fn restore_old(app: &AppHandle, path: &str, id: &str) -> Result<String, String> {
    let st = app.state::<PosterState>();
    let Some(_running) = crate::app::lock::Running::take(&st.running) else {
        return Err("กำลังใส่โปสเตอร์อีกเรื่องอยู่ รอให้เสร็จก่อน".into());
    };
    let job = app.state::<Arc<crate::app::jobs::Jobs>>().inner().start();
    let d = dirs(app)?;
    let at = keep_at(app, path)?;
    let e = load_strict(&at.root)?
        .into_iter()
        .find(|x| x.id == id && belongs(x, path, at.movie.as_deref()))
        .ok_or("หาปกเดิมนี้ไม่เจอแล้ว")?;
    let file = PathBuf::from(path);
    // ตัวเฝ้าโฟลเดอร์ไม่นับการเขียนนี้เป็นไฟล์เปลี่ยนจากข้างนอก
    let _own = crate::app::library::watch::own(&[&file]);
    let (name, checked) = put_back(&job, &at, &d, &file, &e)?;
    crate::app::library::refresh_own_edit(app, &file, checked.is_err(), &|_| {});
    checked.map_err(|x| format!("คืนปกแล้วแต่ตรวจไม่ผ่าน {x} ควรตรวจไฟล์นี้"))?;
    Ok(name)
}

/// ภาพรวมปกเดิมที่เก็บไว้ทั้งหมด หน้าตั้งค่า ใส่โปสเตอร์ (BUGS ข้อ 485.1) · dir ที่อยู่ไฟล์รายการ ใช้กับปุ่มเปิดโฟลเดอร์
#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct OldCoverStats {
    pub movies: usize,
    pub count: usize,
    pub bytes: u64,
    pub dir: Option<String>,
}

#[tauri::command(async)]
pub fn poster_old_cover_stats(app: AppHandle) -> Result<OldCoverStats, String> {
    let root = root(&app)?;
    let list: Vec<OldCover> = load(&root)
        .into_iter()
        .filter(|x| root.join(&x.file).exists())
        .collect();
    let mut paths: Vec<String> = list.iter().map(|x| x.path.to_lowercase()).collect();
    paths.sort();
    paths.dedup();
    let idx = root.join("index.json");
    Ok(OldCoverStats {
        movies: paths.len(),
        count: list.len(),
        bytes: list.iter().map(|x| x.size).sum(),
        dir: idx.exists().then(|| idx.to_string_lossy().to_string()),
    })
}

/// ปกเดิมหนึ่งเรื่องในหน้าต่างล้างปกเดิม (BUGS ข้อ 601.5.1 พี่กันเคาะ "เอา แบบเลือกเอง")
/// state · lib = ไฟล์หนังยังอยู่ · offline = ไดรฟ์ของไฟล์ไม่ได้เสียบ · missing = ไดรฟ์อยู่แต่หาไฟล์ไม่เจอ
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct OldCoverGroup {
    pub key: String,
    pub path: String,
    pub name: String,
    pub count: usize,
    pub bytes: u64,
    pub thumb: Option<String>,
    pub state: &'static str,
}

/// ปกเดิมทั้งหมดแยกตามเรื่อง ใหม่สุดก่อน · ทำนอกเธรดหน้าจอ
#[tauri::command(async)]
pub fn poster_old_cover_groups(app: AppHandle) -> Result<Vec<OldCoverGroup>, String> {
    let root = root(&app)?;
    let list = load_strict(&root)?;
    // ที่อยู่ล่าสุดของเรื่องในคลัง (เรื่องที่เปลี่ยนชื่อแล้ว ใช้ที่อยู่ใหม่)
    let lib = app.state::<std::sync::Arc<crate::app::library::LibraryStore>>();
    let now_path = |id: &str| {
        lib.movies
            .lock_peek()
            .iter()
            .find(|m| m.id == id)
            .map(|m| m.path.clone())
    };
    let mut groups: Vec<(String, Vec<&OldCover>)> = vec![];
    for x in list.iter().filter(|x| root.join(&x.file).exists()) {
        let k = group_key(x);
        match groups.iter_mut().find(|g| g.0 == k) {
            Some(g) => g.1.push(x),
            None => groups.push((k, vec![x])),
        }
    }
    let mut out: Vec<(i64, OldCoverGroup)> = groups
        .into_iter()
        .map(|(key, xs)| {
            let newest = xs.iter().max_by_key(|x| x.at).copied();
            let path = newest
                .and_then(|n| n.movie.as_deref().and_then(now_path))
                .or_else(|| newest.map(|n| n.path.clone()))
                .unwrap_or_default();
            let name = Path::new(&path)
                .file_name()
                .map_or_else(|| path.clone(), |n| n.to_string_lossy().to_string());
            let g = OldCoverGroup {
                key,
                state: group_state(&path, &|p| p.exists()),
                name,
                count: xs.len(),
                bytes: xs.iter().map(|x| x.size).sum(),
                thumb: newest.map(|n| root.join(&n.file).to_string_lossy().to_string()),
                path,
            };
            (newest.map_or(0, |n| n.at), g)
        })
        .collect();
    out.sort_by_key(|x| std::cmp::Reverse(x.0));
    Ok(out.into_iter().map(|x| x.1).collect())
}

/// ส่งปกเดิมของเรื่องที่เลือกลงถังขยะ · บันทึกรายการก่อน แล้วค่อยย้ายรูป บันทึกไม่ได้ไม่แตะรูป · คืนจำนวนรูปที่ย้ายลงถังขยะ
#[tauri::command(async)]
pub fn poster_old_cover_trash(app: AppHandle, keys: Vec<String>) -> Result<usize, String> {
    let root = root(&app)?;
    let _one = LIST.lock_or_recover();
    let list = load_strict(&root)?;
    let keys: std::collections::HashSet<String> = keys.into_iter().collect();
    let (gone, keep): (Vec<OldCover>, Vec<OldCover>) =
        list.into_iter().partition(|x| keys.contains(&group_key(x)));
    if gone.is_empty() {
        return Ok(0);
    }
    save(&root, &keep)?;
    let mut n = 0;
    for x in gone {
        let f = root.join(&x.file);
        if f.exists() && crate::app::trash::to_trash(&f).is_ok() {
            n += 1;
        }
    }
    Ok(n)
}
