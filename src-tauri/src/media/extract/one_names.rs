//! นามสกุลกับชื่อไฟล์ปลายทางของแทร็กที่แยก ภาษาแบบสั้น นามสกุลตามโคเดก ชื่อไฟล์แนบ และเลขต่อท้ายกันชน
//! แยกจาก media/extract/one.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// รหัสภาษาสามตัวของ mkvmerge เป็นสองตัวแบบที่หน้า MediaInfo ส่งมา · und ไม่ใส่
pub(crate) fn short_lang(l: &str) -> Option<String> {
    // ตารางกลางที่เดียว media/lang.rs (BUGS ข้อ 601.9.2 ①)
    crate::media::lang::short(l)
}

/// นามสกุลของแทร็กตาม codec id ของ Matroska · ใช้ตอนแยกหลายไฟล์ แต่ละไฟล์อาจเป็นเสียงคนละชนิด
pub(crate) fn ext_of_codec(kind: &str, codec_id: &str, raw_video: Option<&str>) -> String {
    let c = codec_id.to_uppercase();
    if kind == "video" {
        return match raw_video {
            Some(_) if c.starts_with("V_MPEG4/ISO/AVC") => "h264".into(),
            Some(_) if c.starts_with("V_MPEGH/ISO/HEVC") => "h265".into(),
            _ => "mkv".into(),
        };
    }
    let e = if c.starts_with("A_AC3") {
        "ac3"
    } else if c.starts_with("A_EAC3") {
        "eac3"
    } else if c.starts_with("A_DTS") {
        "dts"
    } else if c.starts_with("A_TRUEHD") {
        "thd"
    } else if c.starts_with("A_MLP") {
        "mlp"
    } else if c.starts_with("A_FLAC") {
        "flac"
    } else if c.starts_with("A_AAC") {
        "aac"
    } else if c.starts_with("A_OPUS") {
        "opus"
    } else if c.starts_with("A_VORBIS") {
        "ogg"
    } else if c == "A_MPEG/L3" {
        "mp3"
    } else if c == "A_MPEG/L2" {
        "mp2"
    } else if c.starts_with("A_PCM") {
        "wav"
    } else if c.starts_with("A_WAVPACK") {
        "wv"
    } else if c.starts_with("A_TTA") {
        "tta"
    }
    // mkvextract เขียน ALAC เป็น CAF (AUDIT 2026-12-12 ข้อ 45 · เดิมตั้งชื่อ .mka)
    else if c == "A_ALAC" {
        "caf"
    } else if c == "S_TEXT/UTF8" || c == "S_TEXT/ASCII" {
        "srt"
    } else if c == "S_TEXT/ASS" {
        "ass"
    } else if c == "S_TEXT/SSA" {
        "ssa"
    } else if c == "S_TEXT/WEBVTT" {
        "vtt"
    } else if c == "S_HDMV/PGS" {
        "sup"
    } else if c == "S_VOBSUB" {
        "sub"
    } else if kind == "audio" {
        "mka"
    } else {
        "mks"
    };
    e.into()
}

/// ชื่อไฟล์แนบใน MKV เป็นข้อความอะไรก็ได้ (เช่น `x\..\..\Startup\a.cmd`) · เอาเฉพาะชื่อส่วนท้าย ตัดอักษรที่ Windows ห้ามในชื่อไฟล์และอักษรควบคุม
/// ชื่อว่าง ชื่อสงวน หรือเหลือแต่จุด ใช้ attachment<n>.<ext> แทน · เดิมใช้ชื่อตรง ๆ แยกแล้วไฟล์ไปโผล่นอกโฟลเดอร์ที่เลือกได้ (ผู้ช่วยตรวจโค้ดเจอ)
pub(crate) fn safe_att_name(it: &Item) -> String {
    let fallback = || {
        let ext: String = it.ext.chars().filter(char::is_ascii_alphanumeric).collect();
        format!(
            "attachment{}.{}",
            it.nth,
            if ext.is_empty() { "bin" } else { &ext }
        )
    };
    let Some(raw) = it.name.as_deref() else {
        return fallback();
    };
    let last = raw.rsplit(['/', '\\']).next().unwrap_or("");
    let clean: String = last
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let clean = clean.trim().trim_end_matches(['.', ' ']).to_string();
    let stem = clean.split('.').next().unwrap_or("").trim().to_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.as_bytes()[3].is_ascii_digit());
    if clean.is_empty() || clean.chars().all(|c| c == '.') || reserved {
        fallback()
    } else {
        clean
    }
}

/// ชนิดไฟล์ปลายทางของ ffmpeg ตามนามสกุล · ไม่รู้จัก = None (ตั้งนามสกุลเป็น mka mks mkv ตามจริงแทน)
pub(crate) fn ff_format(ext: &str) -> Option<&'static str> {
    Some(match ext {
        "mkv" | "mka" | "mks" => "matroska",
        "aac" => "adts",
        "ac3" => "ac3",
        "eac3" => "eac3",
        "mp3" => "mp3",
        "dts" => "dts",
        "flac" => "flac",
        "thd" => "truehd",
        "wav" => "wav",
        "ogg" | "opus" => "ogg",
        "wma" => "asf",
        // AUDIT 2026-12-12 ข้อ 45 · ไฟล์ที่ไม่ใช่ MKV แยกเป็นนามสกุลของชนิดนั้นจริง
        "mp2" => "mp2",
        "wv" => "wv",
        "tta" => "tta",
        "m4a" => "ipod",
        "caf" => "caf",
        "srt" => "srt",
        "ass" | "ssa" => "ass",
        "sup" => "sup",
        "vtt" => "webvtt",
        // ภาพแบบสตรีมล้วน ไม่มีกล่องไฟล์ (BUGS ข้อ 35 ต่อ) · ffmpeg ใส่ตัวแปลงรูปแบบสตรีมจาก MP4 เป็นแบบ Annex B ให้เองตอนเขียน
        "h264" => "h264",
        "h265" | "hevc" => "hevc",
        _ => return None,
    })
}

/// ไฟล์ที่ไม่ใช่ MKV แยกด้วย ffmpeg · นามสกุลที่ ffmpeg เขียนแยกเดี่ยวไม่ได้ (เช่น ซับ VobSub .sub) เปลี่ยนเป็นไฟล์ Matroska ตามชนิด
/// เดิมเขียนข้างในเป็น Matroska ใต้นามสกุลเดิม ได้ไฟล์ .sup .thd ที่ข้างในเป็น MKV เปิดไม่ได้ (ผู้ช่วยตรวจโค้ดเจอ)
pub fn fix_ext_for_ffmpeg(it: &mut Item) {
    // บทเขียนเป็น XML เองไม่ผ่าน ffmpeg (AUDIT ข้อ 17)
    if it.kind == "menu" {
        return;
    }
    if ff_format(&it.ext).is_none() {
        it.ext = match it.kind.as_str() {
            "audio" => "mka",
            "text" => "mks",
            _ => "mkv",
        }
        .into();
    }
}

/// ชื่อชนต่อท้าย 2 3 (ตั้งชื่อใหม่ต่อท้ายเลข 2) · งานจริงใช้ numbered_free (เทสใช้)
#[cfg(test)]
pub fn numbered(p: &Path) -> PathBuf {
    numbered_free(p, false, &Taken::default())
}

/// ไฟล์ปลายทางทุกไฟล์ของชิ้นนี้ · VobSub คือ .idx กับ .sub ชื่อเดียวกัน (BUGS ข้อ 150) · ชิ้นอื่นไฟล์เดียว
pub fn finals_of(target: &Path, vobsub: bool) -> Vec<PathBuf> {
    if vobsub {
        vec![target.with_extension("idx"), target.with_extension("sub")]
    } else {
        vec![target.to_path_buf()]
    }
}

/// ชื่อที่ชิ้นก่อนหน้าในรอบนี้จองไว้ · ชิ้นที่รอรวมเข้าคำสั่งเดียวยังไม่อยู่บนดิสก์ ดูแค่ดิสก์แล้วสองแทร็กได้ชื่อเดียวกัน
/// mkvextract ไม่ยอมเขียนสองแทร็กลงไฟล์เดียว ทั้งกลุ่มแยกไม่สำเร็จ (เกิดเมื่อรูปแบบชื่อไม่มี {Number} · BUGS ข้อ 601.9.1)
#[derive(Default)]
pub struct Taken(std::collections::HashSet<String>);

impl Taken {
    /// Windows ไม่แยกตัวเล็กตัวใหญ่
    fn key(p: &Path) -> String {
        p.to_string_lossy().to_lowercase()
    }
    pub fn reserve(&mut self, target: &Path, vobsub: bool) {
        self.0
            .extend(finals_of(target, vobsub).iter().map(|f| Self::key(f)));
    }
    fn has(&self, f: &Path) -> bool {
        self.0.contains(&Self::key(f))
    }
}

/// ชื่อที่จะใช้ของชิ้นหนึ่ง
#[derive(Debug, PartialEq)]
pub enum Pick {
    /// renamed = ชนกับชิ้นอื่นในรอบเดียวกัน ต่อท้ายเลขให้เอง ต้องบอกผู้ใช้
    Use {
        target: PathBuf,
        renamed: bool,
    },
    Skip,
    /// มีไฟล์นี้บนดิสก์อยู่แล้ว ให้ผู้ใช้เลือก
    Conflict(PathBuf),
}

/// เลือกชื่อ · ชนไฟล์บนดิสก์ทำตาม policy ที่ผู้ใช้เลือก · ชนกันเองในรอบนี้ต่อท้ายเลขให้เลย ไม่มีไฟล์เดิมให้ผู้ใช้ตัดสิน
pub fn pick_name(target: PathBuf, vobsub: bool, policy: &str, taken: &Taken) -> Pick {
    // VobSub เช็กชื่อชนทั้ง .idx และ .sub (BUGS ข้อ 150)
    let finals = finals_of(&target, vobsub);
    if let Some(hit) = finals.iter().find(|f| f.exists()) {
        return match policy {
            "skip" => Pick::Skip,
            "number" => Pick::Use {
                target: numbered_free(&target, vobsub, taken),
                renamed: false,
            },
            // ชื่อไฟล์ที่มีอยู่แล้ว ส่งกลับให้การ์ดบอกว่าไฟล์ไหนชน (ต้นแบบ ในที่เก็บมีไฟล์ … อยู่แล้ว)
            _ => Pick::Conflict(hit.clone()),
        };
    }
    if finals.iter().any(|f| taken.has(f)) {
        return Pick::Use {
            target: numbered_free(&target, vobsub, taken),
            renamed: true,
        };
    }
    Pick::Use {
        target,
        renamed: false,
    }
}

/// ต่อท้ายเลขจนชื่อว่างทั้งบนดิสก์และในรอบนี้ · VobSub ต้องว่างทั้ง .idx และ .sub ไม่งั้นได้คู่ที่ไฟล์หนึ่งเป็นของเรื่องอื่น
pub fn numbered_free(p: &Path, vobsub: bool, taken: &Taken) -> PathBuf {
    let stem = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let ext = p
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    let dir = p.parent().unwrap_or(Path::new(""));
    // เลขไม่มีวันหมด ค่าสำรองไม่ถูกใช้ · ถึงใช้ก็ไม่ทับไฟล์เดิม ตัวย้ายเป็นแบบไม่เขียนทับ
    (2u64..)
        .map(|n| dir.join(format!("{stem} {n}{ext}")))
        .find(|x| {
            finals_of(x, vobsub)
                .iter()
                .all(|f| !f.exists() && !taken.has(f))
        })
        .unwrap_or_else(|| p.to_path_buf())
}
