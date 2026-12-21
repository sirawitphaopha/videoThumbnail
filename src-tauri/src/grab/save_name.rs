//! ชื่อไฟล์ภาพที่บันทึก ภาษาของซับ นามสกุล ป้ายท้ายชื่อ ไฟล์เดิมที่มีอยู่ และแคชที่ใช้ซ้ำได้
//! แยกจาก grab/save.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R4 (BUGS ข้อ 977.4) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// รหัสภาษาสามตัวอักษรเล็กของซับ · แทร็กในหนังใช้ภาษาของแทร็ก ไฟล์ที่จับคู่หาจากชื่อไฟล์ (.th.ass ได้ tha) · und หรือรูปแบบอื่นได้ว่าง
pub fn sub_lang(m: &SubMark) -> String {
    let ok = |l: &str| l.len() == 3 && l.bytes().all(|c| c.is_ascii_alphabetic()) && l != "und";
    let l = m.lang.trim().to_ascii_lowercase();
    if ok(&l) {
        return l;
    }
    if !m.path.is_empty() && m.key.starts_with("p:") {
        let stem = Path::new(&m.path)
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default();
        if let Some(c) = crate::merge::lang_from_name(&stem)
            && ok(c)
        {
            return c.to_string();
        }
    }
    String::new()
}

/// นามสกุลไฟล์ที่ตัวบันทึกจะเขียนตามชนิดที่ขอ · HDR หรือ 10 บิตเป็น HEIC เสมอ
pub fn out_ext(fmt: &str, rich: bool, png16: bool) -> &str {
    // หนัง 10 บิตหรือ HDR ตั้งเป็น PNG และเปิด PNG 16 บิต ได้ PNG · นอกนั้นเก็บสีเต็มได้แค่ HEIC (BUGS ข้อ 482.9)
    if rich {
        return if fmt == "png" && png16 { "png" } else { "heic" };
    }
    match fmt {
        "jpg" => "jpg",
        "tiff" => "tif",
        "webp" => "webp",
        "heic" => "heic",
        _ => "png",
    }
}

/// ภาพที่เจอในโฟลเดอร์เฉพาะนามสกุลนี้ · เดิมนับทุกนามสกุล ภาพที่บันทึกเป็น PNG แล้วบันทึกซ้ำเป็น JPG ไม่ได้ ขึ้นว่าเฟรมนี้บันทึกไว้แล้ว
pub fn same_ext(found: &[(u32, String, String)], ext: &str) -> Vec<(u32, String, String)> {
    found
        .iter()
        .filter(|(_, _, p)| {
            Path::new(p)
                .extension()
                .is_some_and(|e| e.to_string_lossy().eq_ignore_ascii_case(ext))
        })
        .cloned()
        .collect()
}

/// ส่วนต่อท้ายชื่อไฟล์ของภาพเฟรม n · ภาพไม่มีซับได้ว่าง · ภาพพร้อมซับเริ่มที่ `sub <ภาษา>` ชื่อนี้มีภาพของแทร็กอื่นภาษาเดียวกันแล้ว ไล่เป็น (2) (3)
/// Err = แทร็กนี้บันทึกเฟรมนี้ไว้แล้ว (ไฟล์ที่เจอ) · ไฟล์ที่เจอจากโฟลเดอร์แต่โปรแกรมไม่ได้จดว่าแทร็กไหน นับว่าเป็นแทร็กนี้ ไม่บันทึกซ้ำ
pub fn pick_tag(
    n: u32,
    lang: Option<&str>,
    key: &str,
    found: &[(u32, String, String)],
    recorded: &[SavedFrame],
) -> Result<String, String> {
    let Some(lang) = lang else {
        return match found.iter().find(|(fn_, t, _)| *fn_ == n && t.is_empty()) {
            Some((_, _, p)) => Err(p.clone()),
            None => Ok(String::new()),
        };
    };
    for k in 1..1000 {
        let tag = calc::sub_tag(lang, k);
        let Some((_, _, p)) = found.iter().find(|(fn_, t, _)| *fn_ == n && *t == tag) else {
            return Ok(tag);
        };
        let rec = recorded
            .iter()
            .find(|r| calc::same_path(Path::new(&r.path), Path::new(p)));
        if rec.is_none_or(|r| r.track.is_empty() || r.track == key) {
            return Err(p.clone());
        }
    }
    Err("ภาพของเฟรมนี้มีมากเกินไป".into())
}

#[derive(Serialize, Clone, Debug)]
pub struct SaveOut {
    pub n: u32,
    /// "saved" บันทึกใหม่ | "exists" มีไฟล์ของเฟรมนี้อยู่แล้ว | "copied" ใส่คลิปบอร์ดแล้ว | "failed"
    pub status: String,
    pub path: Option<String>,
    pub w: u32,
    pub h: u32,
    pub error: Option<String>,
}

/// (ตอนบันทึกใช้ pick_tag ที่แยกแทร็กได้ด้วย ตัวนี้เหลือให้เทสกับเครื่องมืออื่นเรียก)
#[allow(
    dead_code,
    reason = "ตอนบันทึกใช้ pick_tag ที่แยกแทร็กได้แทนแล้ว ตัวนี้เหลือให้เทสเรียก (BUGS ข้อ 571.7)"
)]
/// ไฟล์ในโฟลเดอร์ที่เป็นภาพของเฟรม n แบบ tag ของหนังเรื่องนี้อยู่แล้ว (ชนิดไหนก็ได้) · ภาพไม่มีซับกับภาพซับแต่ละภาษาเป็นคนละภาพ
pub fn existing(dir: &Path, stem: &str, n: u32, tag: &str) -> Option<PathBuf> {
    std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .find(|e| {
            calc::parse_frame_tag_of(stem, &e.file_name().to_string_lossy())
                .is_some_and(|(x, t)| x == n && t == tag)
        })
        .map(|e| e.path())
}

/// ไฟล์แคชที่หน้าจอส่งมา ใช้ได้เฉพาะไฟล์ในโฟลเดอร์แคชของโปรแกรม ไม่มีส่วน .. หรือรากไดรฟ์ซ้อนหลังโฟลเดอร์แคช (ผู้ช่วยตรวจทาน ข้อ 5)
pub fn cache_ok(root: &Path, p: &Path) -> bool {
    p.strip_prefix(root).is_ok_and(|rest| {
        rest.components()
            .all(|c| matches!(c, std::path::Component::Normal(_)))
    }) && p.is_file()
}
