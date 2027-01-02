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
    let root = &at.root;
    std::fs::create_dir_all(root).map_err(|e| format!("สร้างโฟลเดอร์เก็บปกเดิมไม่ได้ {e}"))?;
    let _one = LIST.lock_or_recover();
    let mut list = load_strict(root)?;
    let mut made: Vec<PathBuf> = vec![];
    let from = (tools, file, atts);
    let over = take_out(at, from, ids, skip_sha, (&mut list, &mut made))
        .and_then(|over| save(root, &list).map(|()| over));
    match over {
        // รูปที่เกินโควตา ลบหลังบันทึกรายการสำเร็จ (BUGS ข้อ 601.5 · เดิมลบก่อนบันทึก บันทึกไม่ได้รูปเก่าหายไปแล้ว)
        Ok(over) => {
            for x in over {
                let _ = std::fs::remove_file(root.join(x.file));
            }
            Ok(made.len())
        }
        // ไม่มีรายการไหนชี้ถึงรูปของรอบนี้ ทิ้งไว้แล้วค้างตลอดไป (BUGS ข้อ 1533)
        Err(why) => {
            for img in made {
                let _ = std::fs::remove_file(img);
            }
            Err(why)
        }
    }
}

/// ดึงทีละรูปแล้วเติมลงรายการ · made รูปที่เขียนในรอบนี้ · คืนรายการที่เกินโควตา
fn take_out(
    at: &KeepAt,
    (tools, file, atts): (&Path, &Path, &[(String, String, u64)]),
    ids: &[u64],
    skip_sha: &str,
    (list, made): (&mut Vec<OldCover>, &mut Vec<PathBuf>),
) -> Result<Vec<OldCover>, String> {
    let KeepAt { root, keep, movie } = at;
    let mut all_over = vec![];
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
        // โควตาไม่ตัดรูปที่เพิ่งเก็บในรอบเดียวกัน กำลังจะถูกแทนในไฟล์หนัง ไม่มีที่อื่นแล้ว (BUGS ข้อ 1533)
        let (fresh, over) = add_entry(list, e, (*keep).max(made.len() + 1));
        if fresh {
            made.push(out);
        } else {
            let _ = std::fs::remove_file(&out);
        }
        all_over.extend(over);
    }
    Ok(all_over)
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
    if let Err(cut) = propedit::edit(&d.tools, file, &args) {
        let why = format!("คืนปกเดิมไม่สำเร็จ {}", cut.lines().join(" "));
        // ไฟล์เปลี่ยนไปแล้ว ผู้เรียกต้องจดลงคลังว่าต้องตรวจ
        return if cut.touched {
            Ok((name, Err(why)))
        } else {
            Err(why)
        };
    }
    let checked = verify_cover(d, file, &name, &e.mime, &e.sha);
    Ok((name, checked))
}
