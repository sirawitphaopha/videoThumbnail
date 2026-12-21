//! ชื่อไฟล์ที่แยกออก รูปแบบชื่อแบบ MKVToolNix โฟลเดอร์ตั้งต้น และชื่อที่ไม่ชนไฟล์ในโฟลเดอร์
//! แยกจาก media/extract/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// รูปแบบชื่อตั้งต้น ได้ชื่อเหมือนเดิม ดาวเหนือ (2023).Audio1.th.ac3 และเติม DELAY 120ms เมื่อเสียงมีดีเลย์
pub const DEFAULT_PATTERN: &str = "{Filename}.{Type}{Number}.{Language}{Delay}";

/// ชื่อแทร็กตามรูปแบบแบบ gMKVExtractGUI (BUGS ข้อ 130 พี่กันสั่ง "เอาเข้าคิว" · README ของที่เก็บ Gpower2/gMKVExtractGUI)
/// ตัวแทนว่างไม่ทิ้งจุดซ้อน อักษรที่ Windows ห้ามเปลี่ยนเป็นขีดล่าง · ดีเลย์เขียนแบบ DELAY -120ms ที่หน้าเสียงและซับอ่านกลับได้ (merge::delay_from_name)
pub fn pattern_name(
    pattern: &str,
    stem: &str,
    it: &Item,
    delay: Option<i64>,
    track_name: Option<&str>,
) -> String {
    let ty = match track_kind(it) {
        "video" => "Video",
        "audio" => "Audio",
        _ => "Text",
    };
    let lang = it.lang.clone().unwrap_or_default();
    let d = match delay {
        Some(v) if v != 0 => format!(" DELAY {v}ms"),
        _ => String::new(),
    };
    let tn: String = track_name
        .unwrap_or("")
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let p = if pattern.trim().is_empty() {
        DEFAULT_PATTERN
    } else {
        pattern
    };
    // ชื่อหนังใส่ตอนท้ายสุด ตัวเก็บกวาดไม่แตะ · เดิม "Dept. (2017)" กลายเป็น "Dept (2017)" เพราะลบจุดหน้าเว้นวรรค (พี่กันเจอ 15 พ.ย. 2569)
    const STEM: &str = "\u{E000}";
    let mut s = p
        .replace("{Filename}", STEM)
        .replace("{Type}", ty)
        .replace("{Number}", &it.nth.to_string())
        .replace("{Language}", &lang)
        .replace("{Delay}", &d)
        .replace("{TrackName}", tn.trim());
    s = s
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    while s.contains("..") {
        s = s.replace("..", ".");
    }
    while s.contains(". ") {
        s = s.replace(". ", " ");
    }
    // ตัวแทนว่างระหว่างเว้นวรรค เช่น " - {Language} - " ไม่ทิ้งเว้นวรรคซ้อน
    while s.contains("  ") {
        s = s.replace("  ", " ");
    }
    let s = s.trim().trim_matches('.').trim().replace(STEM, stem);
    let s = if s.is_empty() {
        format!("{stem}.{ty}{}", it.nth)
    } else {
        s
    };
    if it.kind == "timestamps" {
        format!("{s}.timestamps.txt")
    } else {
        format!("{s}.{}", it.ext)
    }
}

/// ชื่อไฟล์ที่แยกออกมาด้วยรูปแบบตั้งต้น · ดาวเหนือ (2023).Audio1.th.ac3 · ดาวเหนือ (2023).cover.jpg · ดาวเหนือ (2023).chapters.xml (เทสใช้)
#[cfg(test)]
pub fn out_name(stem: &str, it: &Item) -> String {
    out_name_with(stem, it, DEFAULT_PATTERN, None, None)
}

pub fn out_name_with(
    stem: &str,
    it: &Item,
    pattern: &str,
    delay: Option<i64>,
    track_name: Option<&str>,
) -> String {
    match it.kind.as_str() {
        "video" | "audio" | "text" | "timestamps" => {
            pattern_name(pattern, stem, it, delay, track_name)
        }
        "menu" => format!("{stem}.chapters.xml"),
        // แท็กเป็น XML · chapter แบบ OGM เป็นข้อความ CHAPTER01=… · CUE sheet ของไฟล์เพลงที่มี chapter (BUGS ข้อ 130)
        "tags" => format!("{stem}.tags.xml"),
        "ogm" => format!("{stem}.chapters.txt"),
        "cue" => format!("{stem}.cue"),
        _ => format!("{stem}.{}", safe_att_name(it)),
    }
}

/// โฟลเดอร์ "แยกไฟล์" ข้างไฟล์หนัง · ไฟล์ที่แยกขึ้นต้นด้วยชื่อหนังอยู่แล้ว หลายเรื่องอยู่โฟลเดอร์เดียวกันได้
/// เดิม "<ชื่อหนัง> แยกไฟล์" ชื่อหนังซ้ำสองรอบในที่อยู่ ซีรีส์ที่โฟลเดอร์ยาวเกิน 259 ตัว แยกไม่ได้เลย (พี่กันเจอ 15 พ.ย. 2569 "เเล้วจะเอาชื่อโฟลเด้อมาตั้งทำไมมมม")
pub fn default_folder(movie: &Path) -> PathBuf {
    movie.parent().unwrap_or(Path::new("")).join("แยกไฟล์")
}

/// ชื่อไฟล์ที่ไม่ทำให้ที่อยู่ (รวม .partial) ยาวเกินที่ Windows รับ · ยาวเกินตัดท้ายชื่อหนังลงจนพอดี ส่วนแทร็ก ภาษา นามสกุลคงไว้
/// คืน (ชื่อ, ตัดไหม) · โฟลเดอร์ยาวจนชื่อหนังเหลือไม่ถึง 8 ตัวอักษร คืนชื่อเต็มให้ตัวตรวจความยาวบอกว่าไม่สำเร็จ
/// งานจริงใช้ fit_name_with ที่บอกความยาวของชื่อชั่วคราวเอง (เทสใช้)
#[cfg(test)]
pub fn fit_name(dir: &Path, stem: &str, name_of: &dyn Fn(&str) -> String) -> (String, bool) {
    fit_name_with(dir, stem, ".partial".len(), name_of)
}

/// extra ความยาวที่ชื่อชั่วคราวยาวกว่าชื่อจริง · VobSub ใช้ .partial.sub กับ .partial.idx (BUGS ข้อ 150)
pub fn fit_name_with(
    dir: &Path,
    stem: &str,
    extra: usize,
    name_of: &dyn Fn(&str) -> String,
) -> (String, bool) {
    let len = |n: &str| dir.join(n).to_string_lossy().encode_utf16().count() + extra;
    let full = name_of(stem);
    let over = len(&full).saturating_sub(crate::cover::rename::MAX_PATH_LEN);
    if over == 0 {
        return (full, false);
    }
    let chars: Vec<char> = stem.chars().collect();
    let mut keep = chars.len().saturating_sub(over + 1);
    while keep >= 8 {
        let short: String = chars[..keep]
            .iter()
            .collect::<String>()
            .trim_end_matches([' ', '.', '-', '_'])
            .to_string()
            + "…";
        let n = name_of(&short);
        if len(&n) <= crate::cover::rename::MAX_PATH_LEN {
            return (n, true);
        }
        keep -= 1;
    }
    (full, false)
}
