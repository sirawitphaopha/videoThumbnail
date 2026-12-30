//! คำสั่งของคลังข้อมูลหนังผู้ใหญ่ที่หน้าจอเรียก แกะรหัส อ่าน บันทึก ลบ นำเข้าและส่งออก .nfo
//! แยกจาก mod.rs ให้ไฟล์นั้นต่ำกว่า 450 บรรทัด (BUGS ข้อ 931.9) · ที่อยู่ในรายการคำสั่งเป็น app::javmeta::meta_cmd::<ชื่อ>

use super::*;
use crate::media::javcode::Confidence;
use crate::media::javname::{ParsedName, parse_name};

/// แกะรหัสพร้อมป้ายเวอร์ชันกับเลขแผ่น (BUGS ข้อ 374) · ชื่อรูปปก FANZA สอนเลขค่ายให้ตารางเลขค่ายด้วย (ข้อ 373.1)
#[tauri::command]
pub fn jav_parse_code(
    app: AppHandle,
    store: State<'_, Arc<JavMetaStore>>,
    filename: &str,
) -> ParsedName {
    read_name(&app, &store, filename)
}

/// แกะรหัสทั้งรายการในครั้งเดียว ผลเรียงตามชื่อที่ส่งมา · หน้าต่างดึงข้อมูลเดิมถามทีละชื่อ คลัง 1,833 เรื่องจอค้างสองวินาทีตอนเปิด (BUGS ข้อ 1424.1)
#[tauri::command]
pub async fn jav_parse_codes(
    app: AppHandle,
    store: State<'_, Arc<JavMetaStore>>,
    filenames: Vec<String>,
) -> Result<Vec<ParsedName>, String> {
    Ok(filenames
        .iter()
        .map(|name| read_name(&app, &store, name))
        .collect())
}

fn read_name(app: &AppHandle, store: &JavMetaStore, filename: &str) -> ParsedName {
    prefix::learn_from_name(app, filename, "ชื่อไฟล์");
    settle(parse_name(filename), store)
}

/// รหัสที่ไม่มีขีดเป็นการเดา · คำนำหน้าที่คลังมีอยู่แล้วเดาไม่ผิด ขึ้นว่าแม่นยำ (BUGS ข้อ 1396.8)
fn settle(mut name: ParsedName, store: &JavMetaStore) -> ParsedName {
    if name.parsed.confidence == Confidence::Guess && store.knows_label(&name.parsed.code) {
        name.parsed.confidence = Confidence::Exact;
    }
    name
}

#[tauri::command]
pub fn jav_meta_list(store: State<'_, Arc<JavMetaStore>>) -> Vec<JavMeta> {
    store.list()
}

/// ขั้นหลังรวมผลของตัวดึง (fetch.rs jav_fetch_one) กับข้อมูลที่ได้มาจากที่อื่น จัดชื่อนักแสดงนามสกุลก่อน ล้างชื่อค่าย แก้คำที่เว็บเซ็นเซอร์ · ไม่บันทึก
/// ใช้กับข้อมูลที่ดึงเก็บไว้แล้ว ให้ผลเหมือนดึงผ่านโปรแกรม (BUGS ข้อ 953.4 พี่กัน "มึงเเค่ทำตามโฟลโปรแกรม")
#[tauri::command]
pub fn jav_meta_tidy(app: AppHandle, mut meta: JavMeta) -> JavMeta {
    names::fix(&app, &mut meta);
    uncensor::fix(&mut meta);
    meta
}

#[tauri::command]
pub fn jav_meta_save(
    store: State<'_, Arc<JavMetaStore>>,
    mut meta: JavMeta,
) -> Result<JavMeta, String> {
    meta.asked.clear();
    let saved = store.upsert(meta)?;
    actlog::note(
        "บันทึกข้อมูลหนังผู้ใหญ่",
        &format!("{} ({})", saved.code, saved.source),
    );
    Ok(saved)
}

#[tauri::command]
pub fn jav_meta_remove(
    store: State<'_, Arc<JavMetaStore>>,
    movie_id: &str,
) -> Result<bool, String> {
    let ok = store.remove(movie_id)?;
    if ok {
        actlog::note("ลบข้อมูลหนังผู้ใหญ่", movie_id);
    }
    Ok(ok)
}

/// อ่านไฟล์ .nfo ข้างไฟล์หนัง (ออฟไลน์ 100%) แล้วบันทึกลงคลัง
#[tauri::command]
pub fn jav_nfo_import(
    store: State<'_, Arc<JavMetaStore>>,
    movie_id: &str,
    movie_path: &str,
) -> Result<Option<JavMeta>, String> {
    if movie_path.trim().is_empty() {
        return Err("ไม่มีที่อยู่ไฟล์หนัง".into());
    }
    let nfo_path = nfo::nfo_path_for(Path::new(&movie_path));
    if !nfo_path.is_file() {
        return Ok(None);
    }
    let text = fs::read_to_string(&nfo_path)
        .map_err(|e| format!("อ่านไฟล์ {} ไม่ได้ {e}", nfo_path.display()))?;
    let mut meta = nfo::parse_nfo(&text, movie_id)?;
    if meta.code.is_empty() {
        let p = parse_code(movie_path);
        if !p.code.is_empty() {
            meta.code = p.code;
        }
    }
    let saved = store.upsert(meta)?;
    actlog::note(
        "นำเข้า .nfo",
        &format!("{} ← {}", saved.code, nfo_path.display()),
    );
    Ok(Some(saved))
}

/// ส่งออกข้อมูลของเรื่องเป็นไฟล์ .nfo ข้างไฟล์หนัง (เขียนผ่านไฟล์ชั่วคราวแล้วค่อยแทนที่)
#[tauri::command]
pub fn jav_nfo_export(
    app: AppHandle,
    store: State<'_, Arc<JavMetaStore>>,
    movie_id: &str,
    movie_path: &str,
) -> Result<String, String> {
    let meta = store
        .get(movie_id)
        .ok_or_else(|| "ยังไม่มีข้อมูลของเรื่องนี้ในคลัง".to_string())?;
    if movie_path.trim().is_empty() {
        return Err("ไม่มีที่อยู่ไฟล์หนัง".into());
    }
    let nfo_path = nfo::nfo_path_for(Path::new(&movie_path));
    // แท็กในไฟล์ใช้ชื่อกลุ่มที่รวมไว้กับแท็กที่ใส่เอง ข้อมูลในคลังไม่เปลี่ยน (BUGS ข้อ 584.145)
    let mut meta = meta;
    {
        let s = app.state::<crate::app::store::SettingsStore>();
        let g = s.current.lock_or_recover();
        meta.tags = tags::canon(&meta.tags, &meta.code, &g.jav_tags);
    }
    let mut xml = nfo::render_nfo(&meta);
    // มีไฟล์ .nfo อยู่แล้ว เก็บสำเนา .nfo.bak ครั้งแรก (ไม่ทับสำเนาเดิม) แล้วคงแท็กที่โปรแกรมไม่ได้ดูแลไว้
    // เดิมเขียนทับทันที แท็กที่โปรแกรมอื่นเขียนไว้หายหมด (AUDIT-2026-12-12 ข้อ 12 · BUGS ข้อ 441.3)
    if nfo_path.exists() {
        let old =
            fs::read(&nfo_path).map_err(|e| format!("อ่านไฟล์ .nfo เดิมไม่ได้ จึงยังไม่ส่งออกทับ {e}"))?;
        let bak = crate::app::long_path::beside(&nfo_path, ".bak");
        if !bak.exists() {
            // เขียนสำเนาพังกลางทาง ลบไฟล์ครึ่งเดียวทิ้ง รอบหน้าจะได้เขียนใหม่ (Gemini รอบสอง BUGS ข้อ 584.239)
            fs::write(&bak, &old).map_err(|e| {
                let _ = fs::remove_file(&bak);
                format!("เก็บสำเนา .nfo เดิมไม่ได้ จึงยังไม่ส่งออกทับ {e}")
            })?;
        }
        xml = nfo::merge_nfo(&String::from_utf8_lossy(&old), &xml);
    }
    let part = crate::app::long_path::beside(&nfo_path, ".partial");
    fs::write(&part, xml.as_bytes()).map_err(|e| {
        let _ = fs::remove_file(&part);
        format!("เขียนไฟล์ {} ไม่ได้ {e}", part.display())
    })?;
    // ย้ายทับไม่สำเร็จ ลบไฟล์ .partial ไม่ทิ้งค้าง (Gemini ชี้ BUGS ข้อ 567)
    if let Err(e) = crate::app::outfile::replace_often(&part, &nfo_path) {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    actlog::note(
        "ส่งออก .nfo",
        &format!("{} → {}", meta.code, nfo_path.display()),
    );
    // รูปนักแสดงลง .actors ข้างหนังแบบ Javinizer บนเธรดแยก ปุ่มส่งออกไม่ต้องรอ (BUGS ข้อ 471.2 · actors.rs)
    actors::spawn(&app, meta, Path::new(&movie_path));
    Ok(nfo_path.to_string_lossy().to_string())
}

#[cfg(test)]
#[path = "meta_cmd_tests.rs"]
mod meta_cmd_tests;
