//! รูปนักแสดงหลายรูปต่อคน ดึงจากเว็บ เลือกสลับได้ (BUGS ข้อ 584.50 พี่กันสั่ง "ให้หน้านักแสดง มีปุ่มดึงรูปนักแสดงเหมือนดึงข้อมูล"
//! "ถ้าผู้ใช้เปลี่ยนรูปนักแสดง รูปนั้นจะไม่โดนดึงรูปมาทับ" "รูปนักแสดงสามารถเพิ่มกี่รูปก็ได้ สามารถเปลี่ยนตอนไหนก็ได้")
//! รูปทุกรูปของคนหนึ่งเป็นไฟล์ในโฟลเดอร์เดียวกับรูปที่ครอปเอง (AppData/cache/javmeta/actresses) ชื่อไฟล์ขึ้นต้นด้วยกุญแจของคนนั้น
//! รูปที่เลือกใช้ยังเก็บในค่าตั้ง javActressPhotos เหมือนเดิม ไฟล์นี้ไม่แตะค่าตั้ง ดึงรูปใหม่จึงไม่ทับรูปที่ผู้ใช้เลือก
//! ห้ามใช้ unsafe / unwrap / expect

use std::fs;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

use super::fetch::{cache_dir, photo_key};

/// คั่นกุญแจของคนกับส่วนท้ายชื่อไฟล์ · กุญแจของคนหนึ่งไม่ไปขึ้นต้นชื่อไฟล์ของอีกคน (aoi กับ aoi_sino)
pub(crate) const SEP: &str = "--";

/// ไฟล์นี้เป็นรูปของคนที่มีกุญแจนี้ไหม · ชื่อเต็มเท่ากุญแจ (รูปครอปแบบเดิม) หรือกุญแจตามด้วยตัวคั่น
pub(crate) fn is_photo_of(key: &str, stem: &str) -> bool {
    stem == key
        || stem
            .strip_prefix(key)
            .is_some_and(|rest| rest.starts_with(SEP))
}

/// ชื่อไฟล์ของรูปที่ดึงจากเว็บ · ลายนิ้วมือของลิงก์ ดึงลิงก์เดิมซ้ำได้ไฟล์เดิม ไม่เก็บซ้ำ
pub(crate) fn web_file_name(key: &str, url: &str) -> String {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in url.trim().as_bytes() {
        h ^= u64::from(*b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    let low = url.to_ascii_lowercase();
    let ext = ["png", "webp", "gif"]
        .into_iter()
        .find(|e| {
            low.split(['?', '#'])
                .next()
                .unwrap_or("")
                .ends_with(&format!(".{e}"))
        })
        .unwrap_or("jpg");
    format!("{key}{SEP}web-{h:016x}.{ext}")
}

/// นามสกุลของใบจดว่าลิงก์นี้ได้ไฟล์เดียวกับรูปที่มีอยู่แล้ว ข้างในคือส่วนท้ายชื่อของรูปที่เก็บไว้
/// FANZA กับเว็บอื่นให้รูปคนเดียวกันคนละลิงก์ 329 จาก 411 คน (พี่กัน "ถ้ารูปเหมือนกันแบบไฟล์เดียวกันให้เก็บไฟล์เดียว" BUGS ข้อ 1417.5)
const SAME: &str = "same";

/// รูปของลิงก์นี้อยู่ในเครื่องแล้วไหม ทั้งไฟล์ของลิงก์เอง หรือใบจดที่ชี้รูปซึ่งยังอยู่ · รูปที่ชี้ถูกลบไปแล้วนับว่ายังไม่มี
fn have(dir: &Path, key: &str, dest: &Path) -> bool {
    dest.is_file()
        || fs::read_to_string(dest.with_extension(SAME))
            .is_ok_and(|tail| !tail.is_empty() && dir.join(format!("{key}{tail}")).is_file())
}

/// รูปที่เพิ่งโหลดเหมือนรูปที่มีอยู่ของคนนี้ทุกไบต์ ลบใบใหม่ เหลือใบจด · คืน true เมื่อซ้ำ
/// จดก่อนแล้วค่อยลบ จดไม่ได้เก็บรูปไว้ทั้งสองใบ
pub(crate) fn drop_same(dir: &Path, key: &str, dest: &Path) -> bool {
    let Ok(new) = fs::read(dest) else {
        return false;
    };
    let twin = list_in(dir, key).into_iter().map(PathBuf::from).find(|p| {
        p != dest
            && fs::metadata(p).is_ok_and(|m| m.len() == new.len() as u64)
            && fs::read(p).is_ok_and(|b| b == new)
    });
    let tail = twin
        .as_deref()
        .and_then(Path::file_name)
        .and_then(|n| n.to_str())
        .and_then(|n| n.strip_prefix(key));
    let Some(tail) = tail else { return false };
    fs::write(dest.with_extension(SAME), tail).is_ok() && fs::remove_file(dest).is_ok()
}

fn photo_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = cache_dir(app)?.join("actresses");
    fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์รูปนักแสดงไม่ได้ {e}"))?;
    Ok(dir)
}

/// นามสกุลรูปที่เก็บเป็นรูปนักแสดงได้ · รับเฉพาะที่รู้จัก ไฟล์ที่ยังโหลดไม่เสร็จ (.partial) ไม่ขึ้นเป็นรูปเสีย
/// เดิมไล่กันทีละชื่อ ตัวโหลดเปลี่ยนวิธีตั้งชื่อแล้วตัวกันไม่ทำงาน (BUGS ข้อ 1526)
pub(crate) fn is_picture(p: &Path) -> bool {
    let Some(ext) = p.extension().and_then(|x| x.to_str()) else {
        return false;
    };
    let half = p
        .file_stem()
        .is_some_and(|s| s.to_string_lossy().ends_with(".part"));
    !half
        && ["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif"]
            .iter()
            .any(|k| ext.eq_ignore_ascii_case(k))
}

/// รูปทุกรูปของคนนี้ เรียงตามเวลาที่เก็บ เก่าไปใหม่
pub(crate) fn list_in(dir: &Path, key: &str) -> Vec<String> {
    let mut out: Vec<(std::time::SystemTime, String)> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
        .filter(|e| {
            e.path()
                .file_stem()
                .is_some_and(|s| is_photo_of(key, &s.to_string_lossy()))
        })
        .filter(|e| is_picture(&e.path()))
        .map(|e| {
            (
                e.metadata()
                    .and_then(|m| m.modified())
                    .unwrap_or(std::time::UNIX_EPOCH),
                e.path().to_string_lossy().to_string(),
            )
        })
        .collect();
    out.sort();
    out.into_iter().map(|(_, p)| p).collect()
}

/// รูปทุกรูปของนักแสดงคนนี้ในเครื่อง
#[tauri::command]
pub fn jav_actress_photo_list(app: AppHandle, name: &str) -> Result<Vec<String>, String> {
    if name.trim().is_empty() {
        return Ok(vec![]);
    }
    Ok(list_in(&photo_dir(&app)?, &photo_key(name)))
}

/// ผลดึงรูป รูปทั้งหมดของคนนี้หลังดึง กับลิงก์ที่ดึงไม่สำเร็จ · บางลิงก์ได้บางลิงก์พัง หน้าจอบอกได้ว่าพังกี่ลิงก์ (BUGS ข้อ 584.128 ข้อ 5)
#[derive(Debug, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PhotoFetch {
    pub all: Vec<String>,
    pub failed: Vec<String>,
}

/// ดึงรูปของนักแสดงจากลิงก์ที่ข้อมูลเรื่องบอก (ช่อง thumb จาก DMM) · ไฟล์ที่มีแล้วไม่โหลดซ้ำ · คืนรายชื่อรูปทั้งหมดของคนนี้หลังดึง
/// ไม่แตะรูปที่เลือกใช้ หน้าจอเป็นคนตัดสินว่าจะใช้รูปที่ดึงมาไหม (ใช้เฉพาะคนที่ยังไม่มีรูป)
#[tauri::command]
pub async fn jav_actress_photo_fetch(
    app: AppHandle,
    name: String,
    urls: Vec<String>,
) -> Result<PhotoFetch, String> {
    if name.trim().is_empty() {
        return Err("ยังไม่มีชื่อนักแสดง".into());
    }
    let (online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_proxy.clone())
    };
    if !online {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่".into());
    }
    let dir = photo_dir(&app)?;
    let key = photo_key(&name);
    // ลิงก์ซ้ำโหลดครั้งเดียว ข้อความผิดพลาดไม่ซ้ำ (Gemini ชุดแรก BUGS ข้อ 592)
    let mut seen = std::collections::HashSet::new();
    let urls: Vec<String> = urls
        .into_iter()
        .map(|u| u.trim().to_string())
        .filter(|u| u.starts_with("http://") || u.starts_with("https://"))
        .filter(|u| seen.insert(u.clone()))
        .collect();
    let who = name.clone();
    let (got, errs) = tauri::async_runtime::spawn_blocking(move || {
        let (mut got, mut errs) = (0usize, Vec::new());
        for url in &urls {
            let dest = dir.join(web_file_name(&key, url));
            if have(&dir, &key, &dest) {
                continue;
            }
            match super::covers_url::fetch_image(url, &dest, &proxy, false) {
                Ok(Some(_)) => got += usize::from(!drop_same(&dir, &key, &dest)),
                Ok(None) => {}
                Err(e) => errs.push(e),
            }
        }
        (got, errs)
    })
    .await
    .map_err(|e| e.to_string())?;
    actlog::note(
        "ดึงรูปนักแสดง",
        &format!(
            "{who} ได้ {got} รูป{}",
            if errs.is_empty() {
                String::new()
            } else {
                format!(" ไม่สำเร็จ {}", errs.len())
            }
        ),
    );
    let all = list_in(&photo_dir(&app)?, &photo_key(&name));
    if all.is_empty() && !errs.is_empty() {
        return Err(errs.join(" · "));
    }
    Ok(PhotoFetch { all, failed: errs })
}

/// ลิงก์รูปของคนนี้ที่ยังไม่เคยดึงลงเครื่อง · ดึงครบทุกลิงก์แล้วได้ศูนย์ หน้าต่างดึงรูปทำช่องติ๊กจาง (BUGS ข้อ 584.65)
pub(crate) fn pending_in(dir: &Path, key: &str, urls: &[String]) -> usize {
    // ลิงก์เดียวกัน (ต่างแค่ช่องว่างหัวท้าย) นับครั้งเดียว (Gemini ชุดแรก BUGS ข้อ 592)
    let mut seen = std::collections::HashSet::new();
    urls.iter()
        .map(|u| u.trim())
        .filter(|u| u.starts_with("http://") || u.starts_with("https://"))
        .filter(|u| seen.insert(*u))
        .filter(|u| !have(dir, key, &dir.join(web_file_name(key, u))))
        .count()
}

#[tauri::command]
pub fn jav_actress_photo_pending(
    app: AppHandle,
    name: &str,
    urls: Vec<String>,
) -> Result<usize, String> {
    if name.trim().is_empty() {
        return Ok(0);
    }
    Ok(pending_in(&photo_dir(&app)?, &photo_key(name), &urls))
}

/// ไฟล์นี้อยู่ในโฟลเดอร์รูปนักแสดงตรง ๆ ไหม (ไม่ใช่โฟลเดอร์ลูก ไม่ใช่ทางออกนอกโฟลเดอร์ด้วย ..) คืนที่อยู่จริงของไฟล์
/// แยกจากคำสั่งลบให้เทสได้โดยไม่ต้องเปิดโปรแกรม (BUGS ข้อ 584.128 ข้อ 6)
pub(crate) fn inside_photo_dir(dir: &Path, path: &str) -> Result<PathBuf, String> {
    let dir = fs::canonicalize(dir).map_err(|e| e.to_string())?;
    let p = fs::canonicalize(path).map_err(|e| format!("หารูปไม่เจอ {e}"))?;
    if p.parent() != Some(dir.as_path()) || !p.is_file() {
        return Err("ลบได้เฉพาะรูปนักแสดงที่โปรแกรมเก็บไว้".into());
    }
    Ok(p)
}

/// ลบรูปหนึ่งรูปของนักแสดง · ลบได้เฉพาะไฟล์ในโฟลเดอร์รูปนักแสดงของโปรแกรม
#[tauri::command]
pub fn jav_actress_photo_remove(app: AppHandle, path: &str) -> Result<(), String> {
    let p = inside_photo_dir(&photo_dir(&app)?, path)?;
    // ย้ายลงถังขยะของ Windows กู้คืนได้ ไม่ลบถาวร (BUGS ข้อ 584.92 พี่กัน "อันนี้เเหละ เตือน")
    crate::app::trash::to_trash(&p).map_err(|e| format!("ย้ายรูปลงถังขยะไม่ได้ {e}"))?;
    actlog::note("ย้ายรูปนักแสดงลงถังขยะ", &p.to_string_lossy());
    Ok(())
}
