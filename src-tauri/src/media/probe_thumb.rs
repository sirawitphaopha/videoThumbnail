//! ภาพเล็กของปก ทำจากรูปแนบหรือเฟรมในหนัง เช็กว่าภาพเล็กยังตรงกับไฟล์ไหม และข้อความเมื่อทำไม่ได้
//! แยกจาก media/probe.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ไฟล์ JPG เขียนจบแล้ว มีป้ายปิดท้าย
fn is_whole_jpg(file: &Path) -> bool {
    std::fs::read(file).is_ok_and(|b| b.len() > 4 && b.ends_with(&[0xFF, 0xD9]))
}

/// ภาพเล็กของปกที่ทำเสร็จ
#[derive(Debug, Clone)]
pub struct Thumb {
    pub path: PathBuf,
    /// ค่า SHA-256 ของรูปปกในไฟล์ (ก่อนย่อ) ไว้เทียบว่าปกบนชั้นตรงกับปกในไฟล์
    pub cover_sha256: String,
    pub cover_name: String,
    /// กว้างหารสูงของปก (ภาพเล็กคงสัดส่วน) · 2:3 = 0.667 · 16:9 = 1.778
    pub aspect: f32,
}

/// สาเหตุที่เครื่องมือทำไม่สำเร็จเป็นประโยคไทย (BUGS ข้อ 150) เดิมบอกแค่รหัส · made = เครื่องมือจบแล้วได้ไฟล์ไหม
pub(super) fn fail_line(tool: &str, out: &std::process::Output, made: bool) -> String {
    crate::app::tools::output_fail(tool, out, made)
}

/// ดึงปกออกจากไฟล์หนัง แล้วย่อเป็น 300 × 450 (คมพอสำหรับปกใหญ่ 150 × 225 บนจอขยาย 200%)
/// ชื่อภาพเล็กมีค่า hash ของปก เปลี่ยนปกแล้วได้ชื่อใหม่ หน้าจอไม่ได้ภาพเก่าค้าง (TECH-REVIEW ข้อ 5)
pub fn make_thumb(
    tools: &Path,
    file: &Path,
    cover: &CoverSource,
    work: &Path,
    thumbs: &Path,
    id: &str,
) -> Result<Thumb, String> {
    std::fs::create_dir_all(work).map_err(|e| format!("สร้างโฟลเดอร์ชั่วคราวไม่ได้: {e}"))?;
    std::fs::create_dir_all(thumbs).map_err(|e| format!("สร้างโฟลเดอร์ภาพเล็กไม่ได้: {e}"))?;
    let (raw, cover_name) = match cover {
        CoverSource::Attachment { name } => {
            let id_num = mkv_attachment_id(tools, file, name)?;
            let ext = Path::new(name)
                .extension()
                .and_then(OsStr::to_str)
                .unwrap_or("img")
                .to_lowercase();
            let raw = work.join(format!("{id}-ปก.{ext}"));
            let _ = std::fs::remove_file(&raw);
            let mut target = std::ffi::OsString::from(format!("{id_num}:"));
            target.push(raw.as_os_str());
            let out = run_tool_timeout(
                tools,
                "mkvextract",
                [file.as_os_str(), OsStr::new("attachments"), &target],
                PROBE_TIMEOUT,
            )?;
            if !tool_succeeded("mkvextract", &out.status) || !raw.exists() {
                return Err(format!(
                    "ดึงปกออกจากไฟล์ไม่ได้ {}",
                    fail_line("mkvextract", &out, raw.exists())
                ));
            }
            (raw, name.clone())
        }
        CoverSource::AttachedPic { index, codec } => {
            let ext = if codec == "png" { "png" } else { "jpg" };
            let raw = work.join(format!("{id}-ปก.{ext}"));
            let _ = std::fs::remove_file(&raw);
            let out = run_tool_timeout(
                tools,
                "ffmpeg",
                [
                    OsStr::new("-hide_banner"),
                    OsStr::new("-nostdin"),
                    OsStr::new("-v"),
                    OsStr::new("error"),
                    OsStr::new("-n"),
                    OsStr::new("-i"),
                    file.as_os_str(),
                    OsStr::new("-map"),
                    OsStr::new(&format!("0:{index}")),
                    OsStr::new("-c"),
                    OsStr::new("copy"),
                    OsStr::new("-frames:v"),
                    OsStr::new("1"),
                    OsStr::new("-f"),
                    OsStr::new("image2"),
                    raw.as_os_str(),
                ],
                PROBE_TIMEOUT,
            )?;
            if !tool_succeeded("ffmpeg", &out.status) || !raw.exists() {
                return Err(format!(
                    "ดึงภาพปกออกจากไฟล์ไม่ได้ {}",
                    fail_line("ffmpeg", &out, raw.exists())
                ));
            }
            (raw, format!("ภาพปก.{ext}"))
        }
    };
    let bytes = std::fs::read(&raw).map_err(|e| format!("อ่านปกที่ดึงออกมาไม่ได้: {e}"))?;
    let sha = hex(&Sha256::digest(&bytes));
    // ภาพเล็กคงสัดส่วนเดิม สูง 450 (ปก 2:3 ได้ 300 × 450 · ปกแนวนอน 16:9 ได้ 800 × 450) ชั้นวางวางปกแนวนอนเป็นกรอบแนวนอน
    // เดิมตัดเป็น 300 × 450 ทุกปก ปกแนวนอนเหลือแค่กลางภาพ (พี่กัน 7 พ.ย. 2569 *"ถ้าเราเอาโปสเตอร์แบบเเนวนอนมา มันก็จะเเสดงเป็เเเนวนอนด้วยนะ"*)
    // ชื่อลงท้าย -a = ภาพเล็กแบบคงสัดส่วน ภาพเล็กแบบเก่าที่ตัดแล้วไม่มี -a ตัวอ่านโฟลเดอร์สร้างใหม่ให้ (library.rs scan)
    let thumb = thumbs.join(format!("{id}-{}-a.jpg", &sha[..12]));
    let made = if is_whole_jpg(&thumb) {
        Ok(())
    } else {
        // เขียนชื่อชั่วคราวก่อน ปิดโปรแกรมกลางทางแล้วปกบนชั้นไม่แตกค้าง (BUGS ข้อ 1526)
        let part = thumb.with_extension(format!(
            "{}.partial.jpg",
            crate::cover::poster_image::unique()
        ));
        let out = run_tool_timeout(
            tools,
            "ffmpeg",
            [
                OsStr::new("-hide_banner"),
                OsStr::new("-nostdin"),
                OsStr::new("-v"),
                OsStr::new("error"),
                OsStr::new("-n"),
                OsStr::new("-i"),
                raw.as_os_str(),
                OsStr::new("-vf"),
                OsStr::new("scale=-2:450"),
                OsStr::new("-frames:v"),
                OsStr::new("1"),
                OsStr::new("-q:v"),
                OsStr::new("3"),
                part.as_os_str(),
            ],
            PROBE_TIMEOUT,
        );
        let done = match out {
            Ok(o) if tool_succeeded("ffmpeg", &o.status) && is_whole_jpg(&part) => {
                std::fs::rename(&part, &thumb).map_err(|e| format!("เก็บภาพเล็กของปกไม่ได้ {e}"))
            }
            Ok(o) => Err(cover_fail(&fail_line("ffmpeg", &o, part.exists()))),
            Err(e) => Err(e),
        };
        let _ = std::fs::remove_file(&part);
        done
    };
    let _ = std::fs::remove_file(&raw);
    made?;
    let aspect =
        image::image_dimensions(&thumb).map_or(2.0 / 3.0, |(w, h)| w as f32 / h.max(1) as f32);
    Ok(Thumb {
        path: thumb,
        cover_sha256: sha,
        cover_name,
        aspect,
    })
}

/// ข้อความตอนย่อปกไม่ได้ · ตัวที่ ffmpeg อ่านคือไฟล์รูปปกที่ดึงออกมา ไม่ใช่ไฟล์หนัง
/// ตัวแปลข้อความกลาง (app/tools.rs) เขียนว่าไฟล์หนังเสีย คนอ่านจะเข้าใจว่าหนังเสียทั้งที่หนังเล่นได้ปกติ (BUGS ข้อ 174.10 พี่กันสั่ง "แก้")
pub(crate) fn cover_fail(why: &str) -> String {
    if why.contains("ไฟล์หนังเสีย") {
        "ย่อปกไม่ได้ รูปปกที่แนบในไฟล์เสียหรือไม่ใช่ไฟล์รูป หนังยังเล่นได้ตามปกติ".into()
    } else {
        format!("ย่อปกไม่ได้ {why}")
    }
}

/// ภาพเล็กรุ่นปัจจุบัน (คงสัดส่วน) ไหม · รุ่นเก่าที่ตัดเป็น 2:3 ต้องสร้างใหม่
pub fn thumb_is_current(path: &str) -> bool {
    path.ends_with("-a.jpg") && Path::new(path).exists()
}

/// เลขไฟล์แนบใน MKV ที่ mkvextract ใช้ หาจากชื่อไฟล์แนบ
pub(super) fn mkv_attachment_id(tools: &Path, file: &Path, name: &str) -> Result<u64, String> {
    let out = run_tool_timeout(
        tools,
        "mkvmerge",
        [OsStr::new("-J"), file.as_os_str()],
        PROBE_TIMEOUT,
    )?;
    let j = crate::app::tools::tool_json("mkvmerge", &out)
        .map_err(|why| format!("อ่านรายการไฟล์แนบไม่ได้ {why}"))?;
    j["attachments"]
        .as_array()
        .and_then(|a| a.iter().find(|x| x["file_name"].as_str() == Some(name)))
        .and_then(|x| x["id"].as_u64())
        .ok_or_else(|| format!("หาไฟล์แนบ {name} ในไฟล์ไม่เจอ"))
}

#[cfg(test)]
#[path = "probe_thumb_tests.rs"]
mod tests;
