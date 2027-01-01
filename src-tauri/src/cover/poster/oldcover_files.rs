//! ปกเดิมกับไฟล์หนังจริง · ดึงไฟล์แนบออกมาเก็บก่อนแก้ไฟล์ และใส่กลับเข้าไฟล์
//! แยกจาก oldcover.rs ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) · ไม่พึ่งหน้าต่างโปรแกรม เทสลองกับไฟล์ MKV จริงได้ (ข้อ 840.5)
use super::attached::{old_covers, verify_cover};
use super::*;
use crate::app::lock::LockExt;
use crate::app::reading;
use std::time::{SystemTime, UNIX_EPOCH};

/// ที่เก็บปกเดิมกับเจ้าของปก · ผู้เรียกถามจากค่าตั้งและคลังมาให้
pub(crate) struct KeepAt {
    pub root: PathBuf,
    /// เรื่องละไม่เกินกี่รูป
    pub keep: usize,
    /// รหัสเรื่องในคลัง · ไม่อยู่ในคลังเป็น None
    pub movie: Option<String>,
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64)
}

/// ดึงไฟล์แนบเลขเหล่านี้ออกมาเก็บก่อนแก้ไฟล์ · คืนจำนวนที่เก็บใหม่ · ดึงไม่ได้สักอันคืนข้อผิดพลาด ผู้เรียกต้องไม่แก้ไฟล์
pub(crate) fn keep_files(
    at: &KeepAt,
    tools: &Path,
    file: &Path,
    atts: &[(String, String, u64)],
    ids: &[u64],
    skip_sha: &str,
) -> Result<usize, String> {
    if ids.is_empty() {
        return Ok(0);
    }
    let KeepAt { root, keep, movie } = at;
    std::fs::create_dir_all(root).map_err(|e| format!("สร้างโฟลเดอร์เก็บปกเดิมไม่ได้ {e}"))?;
    let _one = LIST.lock_or_recover();
    let mut list = load_strict(root)?;
    let mut added = 0;
    // รูปที่เกินโควตา ลบหลังบันทึกรายการสำเร็จ (BUGS ข้อ 601.5 · เดิมลบก่อนบันทึก บันทึกไม่ได้รูปเก่าหายไปแล้ว)
    let mut drop_after: Vec<String> = vec![];
    for id in ids {
        let Some((name, mime, _)) = atts.iter().find(|a| a.2 == *id) else {
            continue;
        };
        let ext = Path::new(name)
            .extension()
            .map_or_else(|| "bin".into(), |e| e.to_string_lossy().to_lowercase());
        let key = format!("{}-{}", now(), pi::unique());
        let out = root.join(format!("{key}.{ext}"));
        let mut target = OsString::from(format!("{id}:"));
        target.push(out.as_os_str());
        // ดึงไม่ทันหรือเรียกไม่ได้ ไม่ทิ้งไฟล์ค้างในโฟลเดอร์ปกเดิม (BUGS ข้อ 601.5)
        let r = match run_tool_timeout(
            tools,
            "mkvextract",
            [file.as_os_str(), OsStr::new("attachments"), &target],
            Duration::from_secs(300),
        ) {
            Ok(r) => r,
            Err(e) => {
                let _ = std::fs::remove_file(&out);
                return Err(e);
            }
        };
        let bytes = std::fs::read(&out)
            .ok()
            .filter(|_| tool_succeeded("mkvextract", &r.status));
        let Some(bytes) = bytes else {
            let _ = std::fs::remove_file(&out);
            return Err(format!("ดึงปกเดิม {name} ออกมาเก็บไม่ได้ ยังไม่ได้แก้ไฟล์"));
        };
        let sha = crate::media::probe::hex(&Sha256::digest(&bytes));
        // รูปใหม่ที่จะใส่เหมือนรูปเดิมเป๊ะ ไม่มีอะไรหาย ไม่ต้องเก็บ
        if sha == skip_sha {
            let _ = std::fs::remove_file(&out);
            continue;
        }
        let e = OldCover {
            id: key,
            path: file.to_string_lossy().to_string(),
            name: name.clone(),
            mime: mime.clone(),
            file: out
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            sha,
            at: now(),
            size: bytes.len() as u64,
            movie: movie.clone(),
        };
        let (fresh, over) = add_entry(&mut list, e, *keep);
        if fresh {
            added += 1;
        } else {
            let _ = std::fs::remove_file(&out);
        }
        drop_after.extend(over.into_iter().map(|o| o.file));
    }
    save(root, &list)?;
    for f in drop_after {
        let _ = std::fs::remove_file(root.join(f));
    }
    Ok(added)
}

/// ใส่ปกเดิมกลับเข้าไฟล์ · คืน (ชื่อไฟล์แนบ ผลตรวจหลังใส่) · ไฟล์ถูกแก้แล้วเมื่อคืน Ok ผู้เรียกต้องจดข้อมูลไฟล์ใหม่ลงคลังทุกครั้ง
/// รับ JobGuard เพราะแก้ไฟล์หนังต้นฉบับตรง ๆ ผู้เรียกที่ลืมถือ คอมไพล์ไม่ผ่าน (BUGS ข้อ 1518)
pub(super) fn put_back(
    _job: &crate::app::jobs::JobGuard,
    at: &KeepAt,
    d: &Dirs,
    file: &Path,
    e: &OldCover,
) -> Result<(String, Result<(), String>), String> {
    let img = at.root.join(&e.file);
    if !img.exists() {
        return Err("ไฟล์รูปของปกเดิมนี้หายไปแล้ว".into());
    }
    if !reading::is_free(file) {
        let (title, advice) = reading::held(file);
        return Err(format!("{title} {advice}"));
    }
    let (w, h) = image::image_dimensions(&img).map_err(|e| format!("อ่านรูปปกเดิมไม่ได้ {e}"))?;
    let land = w > h;
    let ext = Path::new(&e.name)
        .extension()
        .map_or_else(|| "jpg".into(), |x| x.to_string_lossy().to_lowercase());
    let name = format!("{}.{ext}", if land { "cover_land" } else { "cover" });
    let atts = mkv_attachments(&d.tools, file)?;
    let olds = old_covers(d, file, &atts);
    let plan = cover_plan::plan_cover(&olds, land);
    // ปกที่อยู่ในไฟล์ตอนนี้ เก็บก่อน คืนแล้วไม่ชอบก็คืนกลับได้
    keep_files(at, &d.tools, file, &atts, &plan.lost(), &e.sha)?;
    let args = cover_plan::propedit_args(file, &plan, &name, &e.mime, &img);
    let out = run_tool_timeout(&d.tools, "mkvpropedit", &args, PROPEDIT_LIMIT)
        .map_err(|x| format!("{x} {PROPEDIT_CUT}"))?;
    if !tool_succeeded("mkvpropedit", &out.status) {
        // สาเหตุเป็นประโยคไทยจากตัวแปลกลาง ข้อผิดพลาดของ mkvpropedit ออกช่องปกติ (BUGS ข้อ 601.5)
        let lines = crate::app::tools::tool_lines(&String::from_utf8_lossy(&out.stdout));
        return Err(format!(
            "คืนปกเดิมไม่สำเร็จ {}",
            crate::app::tools::explain_fail("mkvpropedit", &lines, Some(&out.status)).line()
        ));
    }
    let checked = verify_cover(d, file, &name, &e.mime, &e.sha);
    Ok((name, checked))
}
