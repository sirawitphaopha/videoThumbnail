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
    format!("{h:02}-{:02}-{:02}.{:03}", rest / 60_000, rest % 60_000 / 1000, rest % 1000)
}

/// ชื่อไฟล์ภาพของเฟรม `<ชื่อหนัง> 01-23-10.417 frame 119583.png`
pub fn frame_name(stem: &str, ms: i64, n: u32, ext: &str) -> String {
    format!("{stem} {} frame {n}.{ext}", time_label(ms))
}

/// เลขเฟรมจากชื่อไฟล์ที่ตั้งตามแบบนี้ (คำว่า frame ตามด้วยตัวเลขก่อนนามสกุล) · ชื่อแบบอื่นได้ None
pub fn parse_frame(name: &str) -> Option<u32> {
    let stem = name.rsplit_once('.').map(|x| x.0).unwrap_or(name);
    let (_, num) = stem.rsplit_once(" frame ")?;
    if num.is_empty() || !num.bytes().all(|b| b.is_ascii_digit()) { return None; }
    num.parse().ok()
}

/// ชื่อโฟลเดอร์ย่อยของเรื่อง
pub fn dir_name(stem: &str) -> String { format!("{stem}{DIR_SUFFIX}") }

/// โฟลเดอร์ที่เป็นที่เก็บภาพเฟรม (ระบบจับคู่ปกไม่เอารูปในนี้เป็นปก)
pub fn is_frames_dir(name: &str) -> bool { name.len() > DIR_SUFFIX.len() && name.ends_with(DIR_SUFFIX) }

/// ที่เก็บภาพของหนังเรื่องหนึ่ง · folder ว่าง = ข้างไฟล์หนัง (ค่าตั้งต้น 28.17) · ไม่ว่าง = ในโฟลเดอร์นั้น แยกโฟลเดอร์ละเรื่องเหมือนกัน
pub fn save_dir(movie: &Path, folder: Option<&Path>) -> PathBuf {
    let stem = movie.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| "video".into());
    let base = folder.map(Path::to_path_buf).unwrap_or_else(|| movie.parent().map(Path::to_path_buf).unwrap_or_default());
    base.join(dir_name(&stem))
}

/// ชื่อรอบของแคช ตัวอักษรอังกฤษ ตัวเลข ขีด ไม่เกิน 40 ตัว · กันที่อยู่หลุดออกนอกโฟลเดอร์แคช
pub fn run_ok(run: &str) -> bool {
    !run.is_empty() && run.len() <= 40 && run.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

/// ขนาดภาพเต็มหลังแก้จุดภาพไม่จัตุรัส ขยายด้านเดียว ไม่ย่อ (28.27.6) · คืนตัวกรอง scale ของ ffmpeg
pub fn full_filter() -> &'static str {
    "scale='trunc(if(gt(sar,1),iw*sar,iw)/2)*2':'trunc(if(gt(sar,1),ih,ih/sar)/2)*2',setsar=1"
}
