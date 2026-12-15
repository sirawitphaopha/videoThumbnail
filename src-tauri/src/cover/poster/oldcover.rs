//! ปกเดิมที่ถูกแทนที่หรือลบตอนเปลี่ยนปกใน MKV เก็บสำเนาไว้ เอาคืนได้ (AUDIT-2026-12-12 ข้อ 77 · BUGS ข้อ 482.2 พี่กันสั่ง "ทำต่อ")
//! ต้นแบบ MKVToolNix GUI หน้า Header editor มีปุ่ม Save attachment เก็บไฟล์แนบออกมาก่อนลบ
//! เดิมเปลี่ยนปกแล้วปกเดิมหายจากไฟล์ถาวร ขัดหลักไม่ทำลายไฟล์ต้นฉบับในระดับไฟล์แนบ (ปกที่สะสมมาหลายปีบางเรื่องหาใหม่ไม่ได้)
//! ที่เก็บ <ข้อมูลโปรแกรม>/cover-backup/ รูปละไฟล์ กับ index.json บอกว่าเป็นปกของไฟล์ไหน ชื่อ ชนิด เวลา
//! เรื่องละไม่เกิน 10 รูป รูปเดียวกันเป๊ะ (sha256) ของเรื่องเดียวกันไม่เก็บซ้ำ · คืนปกก็เก็บปกที่อยู่ในไฟล์ตอนนั้นก่อน คืนกลับได้อีกทาง
use super::*;
use crate::app::lock::LockExt;
use std::time::{SystemTime, UNIX_EPOCH};

/// เรื่องละไม่เกินเท่านี้ เก่าสุดถูกลบก่อน · ค่าตั้ง old_cover_keep ในหน้าตั้งค่า ใส่โปสเตอร์ ตั้งต้น 10 (BUGS ข้อ 484.4 485.1)
fn per_file(app: &AppHandle) -> usize {
    app.state::<crate::app::store::SettingsStore>().current.lock_or_recover().old_cover_keep.clamp(1, 50) as usize
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OldCover {
    pub id: String,
    /// ที่อยู่ไฟล์หนัง
    pub path: String,
    /// ชื่อไฟล์แนบเดิม เช่น cover.jpg
    pub name: String,
    pub mime: String,
    /// ชื่อไฟล์รูปในโฟลเดอร์ cover-backup
    pub file: String,
    pub sha: String,
    /// วินาที unix ตอนเก็บ
    pub at: i64,
    pub size: u64,
    /// รหัสเรื่องในคลัง ตามไฟล์ไปเองตอนเปลี่ยนชื่อหรือย้าย · รายการเก่าที่ไม่มีใช้ที่อยู่ไฟล์แทน
    /// (BUGS ข้อ 601.5 · เดิมผูกกับที่อยู่อย่างเดียว เปลี่ยนชื่อหนังแล้วคืนปกเดิมหาไม่เจอ)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub movie: Option<String>,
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

fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

/// ที่อยู่เดียวกันไหม ไม่สนตัวเล็กตัวใหญ่ และ / กับ \ (BUGS ข้อ 601.5)
fn same_path(a: &str, b: &str) -> bool {
    a.replace('/', "\\").to_lowercase() == b.replace('/', "\\").to_lowercase()
}

/// ปกเดิมรายการนี้เป็นของเรื่องนี้ไหม · มีรหัสเรื่องทั้งคู่เทียบรหัส ไม่งั้นเทียบที่อยู่
pub(crate) fn belongs(x: &OldCover, path: &str, movie: Option<&str>) -> bool {
    match (x.movie.as_deref(), movie) {
        (Some(a), Some(b)) => a == b,
        _ => same_path(&x.path, path),
    }
}

/// รหัสเรื่องในคลังของไฟล์นี้ · ไม่อยู่ในคลังได้ None
fn movie_id(app: &AppHandle, path: &str) -> Option<String> {
    let lib = app.state::<std::sync::Arc<crate::app::library::LibraryStore>>();
    let g = lib.movies.lock_peek();
    g.iter().find(|m| same_path(&m.path, path)).map(|m| m.id.clone())
}

pub(crate) fn root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("cover-backup"))
}

pub(crate) fn load(root: &Path) -> Vec<OldCover> {
    load_strict(root).unwrap_or_default()
}

/// อ่านรายการปกเดิม · ยังไม่มีไฟล์ได้รายการว่าง · อ่านไม่ได้ลองสำเนา .bak · อ่านไม่ได้ทั้งคู่คืนข้อผิดพลาด
/// (BUGS ข้อ 601.5 · เดิมอ่านไม่ได้ถือว่าว่างแล้วบันทึกทับ รายการปกเดิมของทุกเรื่องหาย รูปยังอยู่แต่ไม่รู้ว่าเป็นของเรื่องไหน)
pub(crate) fn load_strict(root: &Path) -> Result<Vec<OldCover>, String> {
    let idx = root.join("index.json");
    if !idx.exists() { return Ok(vec![]); }
    let read = |p: &Path| std::fs::read(p).ok().and_then(|b| serde_json::from_slice::<Vec<OldCover>>(&b).ok());
    read(&idx).or_else(|| read(&idx.with_extension("json.bak"))).ok_or_else(|| "อ่านรายการปกเดิมไม่ได้ (index.json เสียหรือถูกล็อก) จึงยังไม่ได้แก้ไฟล์ ลองใหม่อีกครั้ง".into())
}

fn save(root: &Path, list: &[OldCover]) -> Result<(), String> {
    let bytes = serde_json::to_vec(list).map_err(|e| e.to_string())?;
    crate::app::store::write_atomic(&root.join("index.json"), &bytes, true).map_err(|e| format!("บันทึกรายการปกเดิมไม่ได้ {e}"))
}

/// เพิ่มรายการใหม่ · ซ้ำ (เรื่องเดียวกัน sha เดียวกัน) ไม่เพิ่ม · คืนรายการที่เกินโควตาของเรื่องนั้น ให้ผู้เรียกลบไฟล์รูป
pub(crate) fn add_entry(list: &mut Vec<OldCover>, e: OldCover, keep: usize) -> (bool, Vec<OldCover>) {
    let (path, movie) = (e.path.clone(), e.movie.clone());
    if list.iter().any(|x| belongs(x, &path, movie.as_deref()) && x.sha == e.sha) { return (false, vec![]); }
    list.push(e);
    let mut mine: Vec<(i64, String)> = list.iter().filter(|x| belongs(x, &path, movie.as_deref())).map(|x| (x.at, x.id.clone())).collect();
    mine.sort();
    let over = mine.len().saturating_sub(keep.max(1));
    let gone: Vec<String> = mine.into_iter().take(over).map(|x| x.1).collect();
    let (out, keep): (Vec<OldCover>, Vec<OldCover>) = std::mem::take(list).into_iter().partition(|x| gone.contains(&x.id));
    *list = keep;
    (true, out)
}

/// ดึงไฟล์แนบเลขเหล่านี้ออกมาเก็บก่อนแก้ไฟล์ · คืนจำนวนที่เก็บใหม่ · ดึงไม่ได้สักอันคืนข้อผิดพลาด ผู้เรียกต้องไม่แก้ไฟล์
pub(crate) fn keep_old(app: &AppHandle, tools: &Path, file: &Path, atts: &[(String, String, u64)], ids: &[u64], skip_sha: &str) -> Result<usize, String> {
    if ids.is_empty() { return Ok(0); }
    let root = root(app)?;
    std::fs::create_dir_all(&root).map_err(|e| format!("สร้างโฟลเดอร์เก็บปกเดิมไม่ได้ {e}"))?;
    let mut list = load_strict(&root)?;
    let keep = per_file(app);
    let movie = movie_id(app, &file.to_string_lossy());
    let mut added = 0;
    // รูปที่เกินโควตา ลบหลังบันทึกรายการสำเร็จ (BUGS ข้อ 601.5 · เดิมลบก่อนบันทึก บันทึกไม่ได้รูปเก่าหายไปแล้ว)
    let mut drop_after: Vec<String> = vec![];
    for id in ids {
        let Some((name, mime, _)) = atts.iter().find(|a| a.2 == *id) else { continue };
        let ext = Path::new(name).extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_else(|| "bin".into());
        let key = format!("{}-{}", now(), pi::unique());
        let out = root.join(format!("{key}.{ext}"));
        let mut target = OsString::from(format!("{id}:"));
        target.push(out.as_os_str());
        // ดึงไม่ทันหรือเรียกไม่ได้ ไม่ทิ้งไฟล์ค้างในโฟลเดอร์ปกเดิม (BUGS ข้อ 601.5)
        let r = match run_tool_timeout(tools, "mkvextract", [file.as_os_str(), OsStr::new("attachments"), &target], Duration::from_secs(300)) {
            Ok(r) => r,
            Err(e) => { let _ = std::fs::remove_file(&out); return Err(e); }
        };
        let bytes = std::fs::read(&out).ok().filter(|_| tool_succeeded("mkvextract", &r.status));
        let Some(bytes) = bytes else {
            let _ = std::fs::remove_file(&out);
            return Err(format!("ดึงปกเดิม {name} ออกมาเก็บไม่ได้ ยังไม่ได้แก้ไฟล์"));
        };
        let sha = crate::media::probe::hex(&Sha256::digest(&bytes));
        // รูปใหม่ที่จะใส่เหมือนรูปเดิมเป๊ะ ไม่มีอะไรหาย ไม่ต้องเก็บ
        if sha == skip_sha { let _ = std::fs::remove_file(&out); continue; }
        let e = OldCover {
            id: key, path: file.to_string_lossy().to_string(), name: name.clone(), mime: mime.clone(),
            file: out.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), sha, at: now(), size: bytes.len() as u64,
            movie: movie.clone(),
        };
        let (fresh, over) = add_entry(&mut list, e, keep);
        if fresh { added += 1; } else { let _ = std::fs::remove_file(&out); }
        drop_after.extend(over.into_iter().map(|o| o.file));
    }
    save(&root, &list)?;
    for f in drop_after { let _ = std::fs::remove_file(root.join(f)); }
    Ok(added)
}

/// รายการปกเดิมของไฟล์นี้ ใหม่สุดก่อน
/// ทำนอกเธรดหน้าจอ อ่านขนาดรูปทุกใบ (BUGS ข้อ 601.5 · เดิมคลิกขวาแล้วหน้าต่างหน่วง)
#[tauri::command(async)]
pub fn poster_old_covers(app: AppHandle, path: String) -> Result<Vec<OldCoverInfo>, String> {
    let root = root(&app)?;
    let movie = movie_id(&app, &path);
    let mut list: Vec<OldCover> = load_strict(&root)?.into_iter().filter(|x| belongs(x, &path, movie.as_deref()) && root.join(&x.file).exists()).collect();
    list.sort_by_key(|x| std::cmp::Reverse(x.at));
    Ok(list.into_iter().map(|x| {
        let f = root.join(&x.file);
        let (width, height) = image::image_dimensions(&f).unwrap_or((0, 0));
        OldCoverInfo { id: x.id, name: x.name, file: f.to_string_lossy().to_string(), at: x.at, size: x.size, width, height }
    }).collect())
}

/// คืนปกเดิมเข้าไฟล์ · แทนที่ปกแนวเดียวกันที่อยู่ในไฟล์ตอนนี้ (เก็บสำเนาไว้ก่อน) ไม่มีก็แนบเพิ่ม · ตรวจด้วยการดึงออกมาเทียบ sha
#[tauri::command]
pub async fn poster_restore_old(app: AppHandle, path: String, id: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || restore_old(&app, &path, &id)).await.map_err(|e| e.to_string())?
}

fn restore_old(app: &AppHandle, path: &str, id: &str) -> Result<String, String> {
    let st = app.state::<PosterState>();
    let Some(_running) = crate::app::lock::Running::take(&st.running) else {
        return Err("กำลังใส่โปสเตอร์อีกเรื่องอยู่ รอให้เสร็จก่อน".into());
    };
    let d = dirs(app)?;
    let root = root(app)?;
    let movie = movie_id(app, path);
    let e = load_strict(&root)?.into_iter().find(|x| x.id == id && belongs(x, path, movie.as_deref())).ok_or("หาปกเดิมนี้ไม่เจอแล้ว")?;
    let file = PathBuf::from(path);
    let img = root.join(&e.file);
    if !img.exists() { return Err("ไฟล์รูปของปกเดิมนี้หายไปแล้ว".into()); }
    if !not_in_use(&file) { return Err("ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น ปิดโปรแกรมเล่นหนังก่อน".into()); }
    let (w, h) = image::image_dimensions(&img).map_err(|e| format!("อ่านรูปปกเดิมไม่ได้ {e}"))?;
    let land = w > h;
    let ext = Path::new(&e.name).extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_else(|| "jpg".into());
    let name = format!("{}.{ext}", if land { "cover_land" } else { "cover" });
    let atts = mkv_attachments(&d.tools, &file)?;
    let olds: Vec<cover_plan::OldAtt> = atts.iter().filter_map(|a| {
        let st = crate::media::probe::att_stem(&a.0);
        (st == "cover" || st == "cover_land").then(|| cover_plan::OldAtt { name: a.0.clone(), land: st == "cover_land" || attachment_is_land(&d, &file, a.2).unwrap_or(false), id: a.2 })
    }).collect();
    let plan = cover_plan::plan_cover(&olds, land);
    // ปกที่อยู่ในไฟล์ตอนนี้ เก็บก่อน คืนแล้วไม่ชอบก็คืนกลับได้
    keep_old(app, &d.tools, &file, &atts, &plan.lost(), &e.sha)?;
    let args = cover_plan::propedit_args(&file, &plan, &name, &e.mime, &img);
    let out = run_tool_timeout(&d.tools, "mkvpropedit", &args, PROPEDIT_LIMIT).map_err(|x| format!("{x} {PROPEDIT_CUT}"))?;
    if !tool_succeeded("mkvpropedit", &out.status) {
        // สาเหตุเป็นประโยคไทยจากตัวแปลกลาง ข้อผิดพลาดของ mkvpropedit ออกช่องปกติ (BUGS ข้อ 601.5)
        let lines = crate::app::tools::tool_lines(&String::from_utf8_lossy(&out.stdout));
        return Err(format!("คืนปกเดิมไม่สำเร็จ {}", crate::app::tools::explain_fail("mkvpropedit", &lines, Some(&out.status)).line()));
    }
    let checked = verify_cover(&d, &file, &name, &e.mime, &e.sha);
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

#[tauri::command]
pub fn poster_old_cover_stats(app: AppHandle) -> Result<OldCoverStats, String> {
    let root = root(&app)?;
    let list: Vec<OldCover> = load(&root).into_iter().filter(|x| root.join(&x.file).exists()).collect();
    let mut paths: Vec<String> = list.iter().map(|x| x.path.to_lowercase()).collect();
    paths.sort();
    paths.dedup();
    let idx = root.join("index.json");
    Ok(OldCoverStats { movies: paths.len(), count: list.len(), bytes: list.iter().map(|x| x.size).sum(), dir: idx.exists().then(|| idx.to_string_lossy().to_string()) })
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

/// กุญแจกลุ่ม · รหัสเรื่องถ้ามี ไม่งั้นที่อยู่ตัวเล็ก
fn group_key(x: &OldCover) -> String {
    x.movie.clone().map(|m| format!("id:{m}")).unwrap_or_else(|| format!("path:{}", x.path.replace('/', "\\").to_lowercase()))
}

/// สถานะไฟล์หนังของกลุ่ม · exists กับ drive_ok ส่งมาเพื่อเทสได้
pub(crate) fn group_state(path: &str, exists: &dyn Fn(&Path) -> bool) -> &'static str {
    let p = Path::new(path);
    if exists(p) { return "lib"; }
    let root: PathBuf = p.components().take(2).collect();
    if root.as_os_str().is_empty() || !exists(&root) { "offline" } else { "missing" }
}

/// ปกเดิมทั้งหมดแยกตามเรื่อง ใหม่สุดก่อน · ทำนอกเธรดหน้าจอ
#[tauri::command(async)]
pub fn poster_old_cover_groups(app: AppHandle) -> Result<Vec<OldCoverGroup>, String> {
    let root = root(&app)?;
    let list = load_strict(&root)?;
    // ที่อยู่ล่าสุดของเรื่องในคลัง (เรื่องที่เปลี่ยนชื่อแล้ว ใช้ที่อยู่ใหม่)
    let lib = app.state::<std::sync::Arc<crate::app::library::LibraryStore>>();
    let now_path = |id: &str| lib.movies.lock_peek().iter().find(|m| m.id == id).map(|m| m.path.clone());
    let mut groups: Vec<(String, Vec<&OldCover>)> = vec![];
    for x in list.iter().filter(|x| root.join(&x.file).exists()) {
        let k = group_key(x);
        match groups.iter_mut().find(|g| g.0 == k) { Some(g) => g.1.push(x), None => groups.push((k, vec![x])) }
    }
    let mut out: Vec<(i64, OldCoverGroup)> = groups.into_iter().map(|(key, xs)| {
        let newest = xs.iter().max_by_key(|x| x.at).copied();
        let path = newest.and_then(|n| n.movie.as_deref().and_then(now_path)).or_else(|| newest.map(|n| n.path.clone())).unwrap_or_default();
        let name = Path::new(&path).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| path.clone());
        let g = OldCoverGroup {
            key, state: group_state(&path, &|p| p.exists()), name,
            count: xs.len(), bytes: xs.iter().map(|x| x.size).sum(),
            thumb: newest.map(|n| root.join(&n.file).to_string_lossy().to_string()), path,
        };
        (newest.map(|n| n.at).unwrap_or(0), g)
    }).collect();
    out.sort_by_key(|x| std::cmp::Reverse(x.0));
    Ok(out.into_iter().map(|x| x.1).collect())
}

/// ส่งปกเดิมของเรื่องที่เลือกลงถังขยะ · บันทึกรายการก่อน แล้วค่อยย้ายรูป บันทึกไม่ได้ไม่แตะรูป · คืนจำนวนรูปที่ย้ายลงถังขยะ
#[tauri::command(async)]
pub fn poster_old_cover_trash(app: AppHandle, keys: Vec<String>) -> Result<usize, String> {
    let root = root(&app)?;
    let list = load_strict(&root)?;
    let (gone, keep): (Vec<OldCover>, Vec<OldCover>) = list.into_iter().partition(|x| keys.contains(&group_key(x)));
    if gone.is_empty() { return Ok(0); }
    save(&root, &keep)?;
    let mut n = 0;
    for x in gone {
        let f = root.join(&x.file);
        if f.exists() && crate::app::trash::to_trash(&f).is_ok() { n += 1; }
    }
    Ok(n)
}
