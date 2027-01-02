//! ตัวคิดของระบบเฟรมที่ไม่แตะไฟล์ ชื่อไฟล์ภาพ เวลาในชื่อ อ่านเลขเฟรมกลับจากชื่อ ช่วงเวลาไม่เกิน 10 วินาที ที่เก็บภาพ (BUGS ข้อ 170 ขั้น 1)
//! ช่วงยาวสุด 10 วินาทีหน้าจอคิดใน src/pages/framegrab/grabCalc.ts (ใช้ตารางเฟรมของหน้าจอ) ฝั่งนี้กันแค่จำนวนเฟรมเกินเพดาน
//! คำเคาะ ROADMAP 28.18 ชื่อหนัง เวลา และเลขเฟรมเป็นคำอังกฤษ ไม่มีวันที่ · 28.24.1 เลขเฟรมนับจากต้นเรื่อง
//! 28.24.2 เวลาเติมศูนย์ครบทุกช่อง เรียงในโฟลเดอร์แล้วไม่สลับ · 28.28.1 เก็บในโฟลเดอร์ย่อยของเรื่อง
use std::path::{Path, PathBuf};

/// เพดานจำนวนเฟรมต่อช่วง กันไฟล์เฟรมเรตสูงผิดปกติ (หนัง 120 เฟรมต่อวินาที 10 วินาทีได้ 1,200 ภาพ)
pub const MAX_FRAMES: u32 = 1_500;
/// ท้ายชื่อโฟลเดอร์ย่อยที่เก็บภาพของเรื่อง · ระบบจับคู่ปกข้ามโฟลเดอร์ที่ลงท้ายแบบนี้
pub const DIR_SUFFIX: &str = " frames";

/// เวลาในชื่อไฟล์ ชั่วโมง-นาที-วินาที.มิลลิวินาที เติมศูนย์ครบทุกช่อง เช่น 01-23-10.417 · Windows ห้ามมีทวิภาคในชื่อไฟล์จึงใช้ขีด
pub fn time_label(ms: i64) -> String {
    let ms = ms.max(0);
    let (h, rest) = (ms / 3_600_000, ms % 3_600_000);
    format!(
        "{h:02}-{:02}-{:02}.{:03}",
        rest / 60_000,
        rest % 60_000 / 1000,
        rest % 1000
    )
}

/// ชื่อไฟล์ภาพของเฟรม `<ชื่อหนัง> 01-23-10.417 frame 119583.png` · tag ส่วนต่อท้ายของภาพพร้อมซับ เช่น `sub tha` `sub tha (2)` ว่าง = ไม่มีซับ (BUGS ข้อ 170.5 ②)
pub fn frame_name(stem: &str, ms: i64, n: u32, tag: &str, ext: &str) -> String {
    if tag.is_empty() {
        format!("{stem} {} frame {n}.{ext}", time_label(ms))
    } else {
        format!("{stem} {} frame {n} {tag}.{ext}", time_label(ms))
    }
}

/// ส่วนต่อท้ายของภาพพร้อมซับที่ตั้งได้ · `sub` `sub tha` `sub (2)` `sub tha (2)` (ภาษาสามตัวอักษรเล็ก เลขในวงเล็บตั้งแต่ 2)
pub fn tag_ok(tag: &str) -> bool {
    let Some(rest) = tag.strip_prefix("sub") else {
        return false;
    };
    let lang_part = match rest.rsplit_once(" (") {
        Some((a, b)) => match b.strip_suffix(')').and_then(|d| {
            d.parse::<u32>()
                .ok()
                .filter(|v| *v >= 2 && d.bytes().all(|c| c.is_ascii_digit()))
        }) {
            Some(_) => a,
            None => return false,
        },
        None => rest,
    };
    lang_part.is_empty()
        || lang_part
            .strip_prefix(' ')
            .is_some_and(|l| l.len() == 3 && l.bytes().all(|c| c.is_ascii_lowercase()))
}

/// ส่วนต่อท้ายของภาพพร้อมซับ ชั้นที่ k (1 = ไม่มีเลข) · lang ว่าง = ไม่รู้ภาษา
pub fn sub_tag(lang: &str, k: u32) -> String {
    let base = if lang.is_empty() {
        "sub".to_string()
    } else {
        format!("sub {lang}")
    };
    if k <= 1 {
        base
    } else {
        format!("{base} ({k})")
    }
}

/// เลขเฟรมกับส่วนต่อท้ายจากชื่อไฟล์ที่ตั้งตามแบบนี้ · ชื่อแบบอื่นได้ None
pub fn parse_frame_tag(name: &str) -> Option<(u32, String)> {
    let stem = name.rsplit_once('.').map_or(name, |x| x.0);
    let (_, rest) = stem.rsplit_once(" frame ")?;
    let (num, tag) = match rest.split_once(' ') {
        Some((a, b)) => (a, b),
        None => (rest, ""),
    };
    if num.is_empty() || !num.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if !tag.is_empty() && !tag_ok(tag) {
        return None;
    }
    Some((num.parse().ok()?, tag.to_string()))
}

/// เลขเฟรมจากชื่อไฟล์ที่ตั้งตามแบบนี้ (คำว่า frame ตามด้วยตัวเลข แล้วส่วนต่อท้ายของซับถ้ามี ก่อนนามสกุล) · ชื่อแบบอื่นได้ None
pub fn parse_frame(name: &str) -> Option<u32> {
    parse_frame_tag(name).map(|x| x.0)
}

/// เลขเฟรมจากชื่อไฟล์ เฉพาะไฟล์ของหนังเรื่องนี้ (ชื่อขึ้นต้นด้วยชื่อหนังตามด้วยเว้นวรรค) · ไฟล์ของเรื่องอื่นที่อยู่โฟลเดอร์เดียวกันไม่นับ (ผู้ช่วยตรวจทาน ข้อ 4)
pub fn parse_frame_of(stem: &str, name: &str) -> Option<u32> {
    // หลังชื่อหนังต้องเป็นเวลาแบบ time_label ทันที (ชื่อ "หนัง 2" จึงไม่นับเป็นของ "หนัง")
    let rest = name.strip_prefix(stem)?.strip_prefix(' ')?;
    let (time, tail) = rest.split_once(' ')?;
    let mut parts = time.splitn(3, '-');
    let (h, m, sms) = (parts.next()?, parts.next()?, parts.next()?);
    let (sec, ms) = sms.split_once('.')?;
    let digits = |x: &str, n: usize| x.len() >= n && x.bytes().all(|b| b.is_ascii_digit());
    if !(digits(h, 2)
        && m.len() == 2
        && digits(m, 2)
        && sec.len() == 2
        && digits(sec, 2)
        && ms.len() == 3
        && digits(ms, 3))
    {
        return None;
    }
    if !tail.starts_with("frame ") {
        return None;
    }
    parse_frame(name)
}

/// เลขเฟรมกับส่วนต่อท้ายจากชื่อไฟล์ เฉพาะไฟล์ของหนังเรื่องนี้
pub fn parse_frame_tag_of(stem: &str, name: &str) -> Option<(u32, String)> {
    parse_frame_of(stem, name)?;
    parse_frame_tag(name)
}

/// สองที่อยู่เป็นที่เดียวกันบน Windows (ไม่สนตัวพิมพ์เล็กใหญ่ / กับ \ เท่ากัน ไม่สนทับท้าย)
pub fn same_path(a: &Path, b: &Path) -> bool {
    let k = |p: &Path| {
        p.to_string_lossy()
            .replace('/', "\\")
            .trim_end_matches('\\')
            .to_lowercase()
    };
    k(a) == k(b)
}

/// ยาวสุดของส่วนที่ต่อท้ายชื่อหนัง เช่น ` 01-23-10.417 frame 1195830 sub tha (12).heic`
const FRAME_TAIL: usize = 48;

/// ชื่อหนังที่ใช้ขึ้นต้นไฟล์ภาพเฟรมในโฟลเดอร์นี้ · ชื่อยาวย่อให้ที่อยู่ไฟล์ไม่เกินที่ Windows รับ (BUGS ข้อ 1377)
pub fn frame_stem(dir: &Path, stem: &str) -> String {
    crate::cover::rename::fit_stem(dir, stem, FRAME_TAIL)
}

/// ที่อยู่ที่ ffmpeg เขียนภาพทีละไฟล์ · name มีรูปแบบเลขเช่น %d.png ส่วน % ในชื่อโฟลเดอร์ของผู้ใช้ไม่ใช่รูปแบบ (BUGS ข้อ 1526)
pub fn numbered_out(dir: &Path, name: &str) -> std::ffi::OsString {
    let folder = dir.to_string_lossy().replace('%', "%%");
    format!("{}\\{name}", folder.trim_end_matches('\\')).into()
}

/// ชื่อโฟลเดอร์ย่อยของเรื่อง
pub fn dir_name(stem: &str) -> String {
    format!("{stem}{DIR_SUFFIX}")
}

/// โฟลเดอร์ที่เป็นที่เก็บภาพเฟรม (ระบบจับคู่ปกไม่เอารูปในนี้เป็นปก)
pub fn is_frames_dir(name: &str) -> bool {
    name.len() > DIR_SUFFIX.len() && name.ends_with(DIR_SUFFIX)
}

/// ที่เก็บภาพของหนังเรื่องหนึ่ง · folder ว่าง = ข้างไฟล์หนัง (ค่าตั้งต้น 28.17) · ไม่ว่าง = ในโฟลเดอร์นั้น แยกโฟลเดอร์ละเรื่องเหมือนกัน
pub fn save_dir(movie: &Path, folder: Option<&Path>) -> PathBuf {
    let stem = movie
        .file_stem()
        .map_or_else(|| "video".into(), |s| s.to_string_lossy().to_string());
    let base = folder.map_or_else(
        || movie.parent().map(Path::to_path_buf).unwrap_or_default(),
        Path::to_path_buf,
    );
    let whole = base.join(dir_name(&stem));
    // ชื่อหนังยาวเต็มที่แล้วสร้างโฟลเดอร์ไม่ได้ หรือไฟล์ข้างในยาวจนโปรแกรมอื่นเปิดไม่ได้ · เผื่อชื่อไฟล์สั้นสุดไว้ (BUGS ข้อ 1526)
    let inside = DIR_SUFFIX.len() + 1 + crate::cover::rename::SHORT_STEM + FRAME_TAIL;
    let short = crate::cover::rename::fit_stem(&base, &stem, inside);
    // ภาพที่เคยบันทึกไว้ในโฟลเดอร์ชื่อเต็มยังอยู่ที่เดิม
    if short == stem || whole.is_dir() {
        whole
    } else {
        base.join(dir_name(&short))
    }
}

/// ชื่อรอบของแคช ตัวอักษรอังกฤษ ตัวเลข ขีด ไม่เกิน 40 ตัว · กันที่อยู่หลุดออกนอกโฟลเดอร์แคช
pub fn run_ok(run: &str) -> bool {
    !run.is_empty()
        && run.len() <= 40
        && run.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

/// ขนาดภาพเต็มหลังแก้จุดภาพไม่จัตุรัส ขยายด้านเดียว ไม่ย่อ (28.27.6) · คืนตัวกรอง scale ของ ffmpeg
/// จุดภาพจัตุรัสอยู่แล้วได้ขนาดเดิมเป๊ะ (PNG ไม่ต้องใช้เลขคู่ เดิมตัดเศษให้เป็นเลขคู่จนภาพเลขคี่ถูกย่อ ผู้ช่วยตรวจทาน ข้อ 6)
pub fn full_filter() -> &'static str {
    "scale='round(if(gt(sar,1),iw*sar,iw))':'round(if(lt(sar,1),ih/sar,ih))',setsar=1"
}
