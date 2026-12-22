//! รายการรูปในโฟลเดอร์เดียวกับไฟล์หนัง ทีละหน้า เรื่องนี้ขึ้นก่อน ค้นชื่อได้ (BUGS ข้อ 601.5.2)
//! แยกจาก cover/poster/mod.rs 15 ธ.ค. 2569 ไฟล์เกิน 450 บรรทัดหลังเพิ่มส่วนนี้ (BUGS ข้อ 173) เนื้อไม่แก้
use super::*;
use crate::app::lock::LockExt;

/// รูปต่อหน้า · เลื่อนลงโหลดหน้าถัดไป
pub(crate) const FOLDER_PAGE: usize = 40;

/// หนึ่งหน้าของรายการรูปในโฟลเดอร์ · total จำนวนรูปที่ตรงกับคำค้นทั้งหมด · matched จำนวนรูปที่ชื่อตรงกับเรื่องนี้ (ขึ้นก่อน)
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderPage {
    pub items: Vec<FolderImage>,
    pub total: usize,
    pub matched: usize,
}

/// คำจากชื่อหนังที่ใช้หารูปของเรื่องนี้ · ชื่อไฟล์ทั้งชื่อ กับรหัสแบบตัวอักษรตามด้วยตัวเลข (SSIS-001) ตัดขีดตัดช่องว่าง ตัวเล็ก
pub(crate) fn movie_keys(stem: &str) -> Vec<String> {
    let squash = |s: &str| {
        s.chars()
            .filter(|c| c.is_alphanumeric())
            .collect::<String>()
            .to_lowercase()
    };
    let mut keys = vec![squash(stem)];
    let chars: Vec<char> = stem.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i].is_ascii_alphabetic() && (i == 0 || !chars[i - 1].is_ascii_alphanumeric()) {
            let s = i;
            while i < chars.len() && chars[i].is_ascii_alphabetic() {
                i += 1;
            }
            let letters = i - s;
            while i < chars.len() && matches!(chars[i], '-' | '_' | ' ') {
                i += 1;
            }
            let ds = i;
            while i < chars.len() && chars[i].is_ascii_digit() {
                i += 1;
            }
            if letters >= 2 && i - ds >= 2 {
                keys.push(squash(&chars[s..i].iter().collect::<String>()));
            }
        } else {
            i += 1;
        }
    }
    keys.retain(|k| k.len() >= 4);
    keys.dedup();
    keys
}

/// เรียงรูปในโฟลเดอร์ · รูปที่ชื่อมีคำของเรื่องนี้ขึ้นก่อน ที่เหลือเรียงตามชื่อ · query กรองตามชื่อรูป ไม่สนตัวเล็กตัวใหญ่
/// คืน (ลำดับที่เรียงแล้ว, จำนวนที่ตรงกับเรื่องนี้)
/// (BUGS ข้อ 601.5.2 · เดิมเรียงตามชื่อแล้วตัดเหลือ 40 รูปไม่บอก โฟลเดอร์ปก 900 กว่ารูป ปกของเรื่องที่เปิดมักไม่อยู่ใน 40 รูปแรก)
pub(crate) fn order_images(names: &[String], movie_stem: &str, query: &str) -> (Vec<usize>, usize) {
    let keys = movie_keys(movie_stem);
    let q = query.trim().to_lowercase();
    let squash = |s: &str| {
        s.chars()
            .filter(|c| c.is_alphanumeric())
            .collect::<String>()
            .to_lowercase()
    };
    let mut idx: Vec<(bool, String, usize)> = names
        .iter()
        .enumerate()
        .filter(|(_, n)| q.is_empty() || n.to_lowercase().contains(&q))
        .map(|(i, n)| {
            let sq = squash(n);
            (
                !keys.iter().any(|k| sq.contains(k.as_str())),
                n.to_lowercase(),
                i,
            )
        })
        .collect();
    idx.sort();
    let matched = idx.iter().filter(|x| !x.0).count();
    (idx.into_iter().map(|x| x.2).collect(), matched)
}

/// รูปในโฟลเดอร์เดียวกับไฟล์หนัง (ปุ่ม เปลี่ยนรูป) ทีละหน้า · ภาพเล็กจำไว้ตามชื่อ ขนาด เวลาแก้ไข ไม่อ่านซ้ำ
#[tauri::command]
pub async fn poster_folder_images(
    app: AppHandle,
    movie: String,
    offset: Option<usize>,
    query: Option<String>,
) -> Result<FolderPage, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let dir = Path::new(&movie)
            .parent()
            .ok_or("หาโฟลเดอร์ของไฟล์หนังไม่เจอ")?
            .to_path_buf();
        let all: Vec<PathBuf> = std::fs::read_dir(&dir)
            .map_err(|e| format!("อ่านโฟลเดอร์ไม่ได้: {e}"))?
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.is_file() && pi::ACCEPTED.contains(&pi::ext_of(p).as_str()))
            .collect();
        let names: Vec<String> = all
            .iter()
            .map(|p| {
                p.file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default()
            })
            .collect();
        let stem = Path::new(&movie)
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default();
        let (order, matched) = order_images(&names, &stem, query.as_deref().unwrap_or(""));
        let total = order.len();
        let files: Vec<PathBuf> = order
            .into_iter()
            .skip(offset.unwrap_or(0))
            .take(FOLDER_PAGE)
            .map(|i| all[i].clone())
            .collect();
        let st = app.state::<PosterState>();
        let mut out = vec![];
        for p in files {
            let md = std::fs::metadata(&p).ok();
            let key = format!(
                "{}|{}|{:?}",
                p.display(),
                md.as_ref().map_or(0, std::fs::Metadata::len),
                md.and_then(|m| m.modified().ok())
            );
            if let Some(hit) = st.thumbs.lock_or_recover().get(&key) {
                out.push(hit.clone());
                continue;
            }
            let ext = pi::ext_of(&p);
            let mut item = FolderImage {
                path: p.to_string_lossy().to_string(),
                name: p
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default(),
                attachable: pi::ATTACHABLE.contains(&ext.as_str()),
                ext,
                width: 0,
                height: 0,
                thumb: None,
                error: None,
            };
            match pi::decode(&d.tools, &d.work, &p) {
                Ok(dec) => {
                    (item.width, item.height) = dec.img.dimensions();
                    item.thumb = pi::write_preview(&dec.img, 120, &d.previews.join("folder"), "th")
                        .ok()
                        .map(|t| t.to_string_lossy().to_string());
                }
                Err(e) => item.error = Some(e),
            }
            st.thumbs.lock_or_recover().insert(key, item.clone());
            out.push(item);
        }
        Ok(FolderPage {
            items: out,
            total,
            matched,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}
