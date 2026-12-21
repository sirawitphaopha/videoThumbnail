//! ฐาน OCR ของงานอ่าน ชนิดฐาน ที่อยู่ไฟล์ โหลดฐาน รายชื่อฐาน และพจนานุกรมสะกดคำ
//! แยกจาก ocrjob/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R3 (BUGS ข้อ 977.3) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

// ---------------------------------------------------------------- ฐาน

/// ชนิดฐาน nocr binary own → โฟลเดอร์ย่อยกับนามสกุล
fn db_kind(kind: &str) -> (&'static str, &'static str) {
    match kind {
        "binary" => ("binary", "db"),
        "own" => ("own", "nocr"),
        _ => ("nocr", "nocr"),
    }
}

/// ชื่อฐานต้องเป็นชื่อไฟล์ล้วน กันชื่อที่พาออกนอกโฟลเดอร์
pub(crate) fn check_name(name: &str) -> Result<(), String> {
    if name.trim().is_empty() || name.contains(['/', '\\', ':']) || name.contains("..") {
        return Err(format!("ชื่อฐาน \"{name}\" ใช้ไม่ได้"));
    }
    Ok(())
}

/// ที่เปิดกับที่บันทึกของฐาน · มีฐานของผู้ใช้เปิดฐานของผู้ใช้ ไม่มีเปิดฐานที่แนบมา · บันทึกลงโฟลเดอร์ของผู้ใช้เสมอ
pub fn db_paths(d: &Dirs, kind: &str, name: &str) -> (PathBuf, PathBuf) {
    let (sub, ext) = db_kind(kind);
    let user = d.user.join(sub).join(format!("{name}.{ext}"));
    let bundled = d.ocr.join("Ocr").join(format!("{name}.{ext}"));
    (
        if user.is_file() || !bundled.is_file() {
            user.clone()
        } else {
            bundled
        },
        user,
    )
}

pub(crate) fn load_nocr(d: &Dirs, kind: &str, name: &str) -> Result<NOcrDb, String> {
    check_name(name)?;
    let (from, to) = db_paths(d, kind, name);
    let mut db = if from.is_file() {
        NOcrDb::load(&from)?
    } else {
        NOcrDb::empty(&to)
    };
    db.file = to;
    Ok(db)
}

pub(crate) fn load_bin(d: &Dirs, name: &str) -> Result<BinDb, String> {
    check_name(name)?;
    let (from, to) = db_paths(d, "binary", name);
    let mut db = if from.is_file() {
        BinDb::load(&from)?
    } else {
        BinDb::empty(&to)
    };
    db.file = to;
    Ok(db)
}

pub(crate) fn ensure_parent(f: &Path) -> Result<(), String> {
    if let Some(p) = f.parent() {
        std::fs::create_dir_all(p).map_err(|e| format!("สร้างโฟลเดอร์เก็บฐานไม่ได้ {e}"))?;
    }
    Ok(())
}

/// รายชื่อฐานที่มี ทั้งที่แนบมาและของผู้ใช้
#[derive(Serialize, Clone, Debug, Default)]
pub struct DbList {
    pub nocr: Vec<String>,
    pub binary: Vec<String>,
    pub own: Vec<String>,
}

pub fn db_list(d: &Dirs) -> DbList {
    let merge = |mut a: Vec<String>, b: Vec<String>| {
        for x in b {
            if !a.contains(&x) {
                a.push(x);
            }
        }
        a.sort();
        a
    };
    DbList {
        nocr: merge(
            crate::ocr::nocr::databases(&d.ocr.join("Ocr")),
            crate::ocr::nocr::databases(&d.user.join("nocr")),
        ),
        binary: merge(
            crate::ocr::binocr::databases(&d.ocr.join("Ocr")),
            crate::ocr::binocr::databases(&d.user.join("binary")),
        ),
        own: crate::ocr::nocr::databases(&d.user.join("own")),
    }
}

// ---------------------------------------------------------------- พจนานุกรม

/// พจนานุกรม Hunspell · ของผู้ใช้ก่อน (โหลดเพิ่ม) แล้วที่แนบมา (tools/ocr/hunspell ชุด LibreOffice)
/// ไม่ใช้ชุดในโฟลเดอร์ Dictionaries ของ Subtitle Edit เพราะ spellbook อ่านเครื่องหมายคำแบบตัวเลขของชุดนั้นไม่ครบ (เทส bundled_hunspell_knows_inflected_words)
pub(super) fn open_spell(d: &Dirs, five: &str) -> Option<Box<dyn Spell>> {
    if five.is_empty() || five.contains(['/', '\\']) {
        return None;
    }
    for dir in [d.user.join("hunspell"), d.ocr.join("hunspell")] {
        let (aff, dic) = (
            dir.join(format!("{five}.aff")),
            dir.join(format!("{five}.dic")),
        );
        if aff.is_file()
            && dic.is_file()
            && let Ok(h) = Hunspell::open(&aff, &dic)
        {
            return Some(Box::new(h));
        }
    }
    None
}
