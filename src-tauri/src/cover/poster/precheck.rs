//! เช็กก่อนใส่โปสเตอร์ · ชื่อไฟล์ใหม่ แทร็กที่ MP4 ใส่ไม่ได้ ที่ว่าง รูปตรงกับบนจอไหม · ไม่เขียนไฟล์ใดทั้งนั้น
//! แยกจาก apply.rs ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) ไม่พึ่งหน้าต่างโปรแกรม เทสเรียกตรงได้
use super::*;

/// เผื่อที่ว่างให้ไฟล์ใหม่นอกจากขนาดหนังกับรูป
const SPARE_NEW: u64 = 64 * 1024 * 1024;
/// เปลี่ยนรูปแนบในไฟล์เดิม ไฟล์โตขึ้นเท่ารูป เผื่อไว้สองเท่ากับอีกก้อนนี้
const SPARE_EDIT: u64 = 16 * 1024 * 1024;

/// ทำแบบไหน · cover เปลี่ยนแค่รูปแนบในไฟล์เดิม · wrap ห่อเป็น MKV · mp4 ส่งออก MP4
pub(super) fn mode_of(output: &str, ext: &str) -> &'static str {
    if output == "mp4" {
        "mp4"
    } else if ext == "mkv" {
        "cover"
    } else {
        "wrap"
    }
}

/// ที่ว่างที่ต้องใช้ · ห่อเป็นไฟล์ใหม่ต้องการราวขนาดไฟล์เดิม
pub(super) fn space_need(mode: &str, src_size: u64, poster: u64) -> u64 {
    if mode == "cover" {
        poster * 2 + SPARE_EDIT
    } else {
        src_size + poster + SPARE_NEW
    }
}

/// รูปที่จะเขียนต้องเป็นรูปเดียวกับที่จอแสดง หน้าจอส่งลายนิ้วมือของรูปที่กดใช้มาด้วย ไม่พึ่งสถานะกลางอย่างเดียว
/// แบบ Jellyfin ที่ส่งตัวระบุรูปไปกับคำสั่งบันทึกทุกครั้ง กันบั๊กตระกูล B5 ที่หน้าอื่นใช้หน้าครอปตัวเดียวกันแล้วทับรูปกลาง (AUDIT-2026-12-12 ข้อ 79 · BUGS ข้อ 482.4)
pub(super) fn chosen_problem(
    poster: &[u8],
    want: Option<&str>,
    untouched: &str,
) -> Option<ApplyProblem> {
    (chosen_sha(poster) != want?).then(|| {
        fail(
            "nocover",
            "รูปที่จะเขียนไม่ตรงกับรูปบนจอ",
            vec![
                "รูปที่กดใช้ถูกเปลี่ยนจากหน้าอื่นระหว่างนั้น กด ใช้รูปนี้ ในหน้าครอปอีกครั้ง".into(),
                untouched.into(),
            ],
        )
    })
}

/// ที่อยู่ไฟล์ปลายทางใช้ได้ไหม · ชื่อซ้ำไม่เขียนทับ · ยาวเกินที่ Windows รับไม่ทำ
/// ไฟล์ใหม่ต่อท้าย .partial (8 ตัว) · เปลี่ยนรูปแนบแก้ในไฟล์เดิม ไม่มีไฟล์ใหม่ ไม่ต้องบวก (เดิมบวกทุกโหมด ไฟล์ที่ที่อยู่ยาว 252–259 ใส่ปกไม่ได้)
pub(super) fn output_problem(
    mode: &str,
    src: &Path,
    target: &Path,
    untouched: &str,
) -> Option<ApplyProblem> {
    let same = target.to_string_lossy().to_lowercase() == src.to_string_lossy().to_lowercase();
    if mode != "cover" && !same && target.exists() {
        return Some(fail(
            "exists",
            "มีไฟล์ชื่อนี้อยู่แล้ว ไม่เขียนทับ",
            vec![target.to_string_lossy().to_string(), untouched.into()],
        ));
    }
    let extra = if mode == "cover" { 0 } else { 8 };
    (target.to_string_lossy().encode_utf16().count() + extra > MAX_PATH_LEN).then(|| {
        fail(
            "other",
            "ที่อยู่ไฟล์ยาวเกินไป",
            vec!["เปลี่ยนชื่อไฟล์ให้สั้นลงก่อน".into(), untouched.into()],
        )
    })
}

/// ชื่อไฟล์แนบกับชนิดของรูป · แนวนอนแนบชื่อ cover_land · แนวตั้งหรือจัตุรัสชื่อ cover ตามธรรมเนียมไฟล์แนบของ MKV
/// ไฟล์หนึ่งมีได้ทั้งสองปก ชั้นวางสลับดูได้ (พี่กัน 7 พ.ย. 2569 *"ทำระบบนี้มาเลย ให้เเนบหลายรูปได้ เเละทำระบบที่ดูรูปแบบเเนวตั้ง หรือเเนวนอนได้"*)
pub(super) fn cover_name(poster: &[u8], format: &str) -> (bool, String, &'static str) {
    let land = image::ImageReader::new(std::io::Cursor::new(poster))
        .with_guessed_format()
        .ok()
        .and_then(|r| r.into_dimensions().ok())
        .map(|(w, h)| w > h)
        .unwrap_or(false);
    let stem = if land { "cover_land" } else { "cover" };
    let mime = if format == "png" {
        "image/png"
    } else {
        "image/jpeg"
    };
    (land, format!("{stem}.{format}"), mime)
}

/// ที่อยู่ไฟล์ใหม่ · ไม่ได้พิมพ์ชื่อหรือพิมพ์เท่าเดิมใช้ชื่อไฟล์ต้นทาง · ชื่อที่พิมพ์ผ่านตัวเช็กตัวเดียวกับปุ่มเปลี่ยนชื่อบนชั้นวาง
pub(crate) fn new_target(
    src: &Path,
    output: &str,
    name: Option<&str>,
) -> Result<PathBuf, RenameProblem> {
    let stem = src
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();
    let plain = src.with_file_name(format!(
        "{stem}.{}",
        if output == "mp4" { "mp4" } else { "mkv" }
    ));
    match name {
        Some(n) if n != stem => rename::check_name(&plain, n),
        _ => Ok(plain),
    }
}

/// เช็กไฟล์ปลายทางก่อนลงมือ · ปลายทางชื่อเดียวกับไฟล์ต้นทางไม่นับว่าซ้ำ เพราะไฟล์ต้นทางย้ายออกตอนจบ
pub(crate) fn target_problem(src: &Path, target: &Path) -> Option<RenameProblem> {
    let same = target.to_string_lossy().to_lowercase() == src.to_string_lossy().to_lowercase();
    if !same && target.exists() {
        return Some(RenameProblem {
            kind: "duplicate",
            title: "ในโฟลเดอร์นี้มีไฟล์ชื่อนี้อยู่แล้ว ตั้งชื่ออื่น".into(),
            detail: None,
        });
    }
    // ระหว่างทำไฟล์ต่อท้าย .partial (8 ตัว)
    if target.to_string_lossy().encode_utf16().count() + 8 > MAX_PATH_LEN {
        return Some(RenameProblem {
            kind: "long",
            title: "ชื่อยาวเกินไป".into(),
            detail: Some("ที่อยู่ไฟล์ยาวเกินที่ Windows รับได้ ตั้งชื่อให้สั้นลง".into()),
        });
    }
    None
}

/// ส่งออกเป็น MP4 ได้ไหม · คืนหัวเรื่องกับรายละเอียดเมื่อไม่ได้ · แทร็กที่ใส่ไม่ได้ต้องได้รับอนุญาตให้ทิ้งก่อน
/// ทิ้งแทร็กแล้วไฟล์ใหม่ไม่เหลือภาพก็ไม่ได้ · เดิมหน้าต่างเตือนทิ้งแทร็กภาพที่ใส่ MP4 ไม่ได้ไปด้วย ได้ MP4 ที่มีแต่เสียงแต่ขึ้นตรวจผ่าน (AUDIT 12 พ.ย. 2569 ข้อ 7)
pub(crate) fn mp4_refusal(src: &[StreamInfo], drop: &[u64]) -> Option<(String, Vec<String>)> {
    if let Some(v) = src.iter().find(|s| s.kind == "video")
        && !src
            .iter()
            .any(|s| s.kind == "video" && !drop.contains(&s.index))
    {
        return Some((
            "ส่งออกเป็น MP4 ไม่ได้".into(),
            vec![
                v.why.clone().unwrap_or_default(),
                "ไฟล์ใหม่จะไม่มีภาพ ใช้ MKV แทน".into(),
            ],
        ));
    }
    let bad: Vec<&StreamInfo> = src
        .iter()
        .filter(|s| s.mp4 == "no" && !drop.contains(&s.index))
        .collect();
    if let Some(v) = bad.iter().find(|s| s.kind == "video") {
        return Some((
            "ส่งออกเป็น MP4 ไม่ได้".into(),
            vec![v.why.clone().unwrap_or_default(), "ใช้ MKV แทน".into()],
        ));
    }
    if !bad.is_empty() {
        return Some((format!("มีแทร็กที่ใส่ใน MP4 ไม่ได้ {} อัน", bad.len()), vec![]));
    }
    None
}
