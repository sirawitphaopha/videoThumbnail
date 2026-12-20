//! เช็กก่อนรวมไฟล์ · แทร็กครบไหม MP4 รับได้ไหม ชื่อไฟล์ใหม่ ที่ว่างในไดรฟ์ · ไม่เขียนไฟล์ใดทั้งนั้น
//! แยกจาก apply ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เทสเรียกตรงได้ (ข้อ 840.5)
use super::*;
use crate::app::outfile::{drive_letter, fmt_gb, free_space};
use crate::app::precheck::must_have_space;
use crate::cover::rename::MAX_PATH_LEN;

/// เผื่อที่ว่างนอกจากขนาดไฟล์ที่คำนวณได้
const SPARE: u64 = 64 * 1024 * 1024;

/// ที่อยู่หนังที่หน้าจอส่งมา · แบบ / (เช่นจากหน้าแก้ซับหรือตัวตรวจ) ทำเป็น \ ก่อน ไม่งั้นเทียบกับไฟล์ใหม่ที่ต่อด้วย dir.join ไม่ตรง
/// (target_ready และใน finish_output) แล้วงานรวมไฟล์ชื่อเดิมตอบว่ามีไฟล์ชื่อนี้อยู่แล้ว (เจอ 14 พ.ย. 2569 ตอนทำใส่ซับกลับเข้าหนัง แผนหน้าแก้ซับ ขั้น 9)
pub(super) fn movie_path(p: &str) -> PathBuf {
    PathBuf::from(p.replace('/', "\\"))
}

/// ไฟล์ใหม่ต้องมีภาพ และไฟล์ที่เพิ่มต้องยังอยู่
pub(super) fn tracks_ready(req: &MergeReq, untouched: &str) -> Result<(), ApplyProblem> {
    if !req.tracks.iter().any(|t| t.keep && t.kind == "video") {
        return Err(fail(
            "other",
            "ไฟล์ใหม่ต้องมีภาพ",
            vec!["เอาแทร็กภาพกลับมาก่อน".into(), untouched.into()],
        ));
    }
    let gone = inputs_of(&req.movie, &req.tracks)
        .into_iter()
        .skip(1)
        .find(|s| !Path::new(s).exists());
    match gone {
        None => Ok(()),
        Some(file) => Err(fail(
            "other",
            "หาไฟล์ที่เพิ่มไม่เจอ",
            vec![file, "ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้าย".into(), untouched.into()],
        )),
    }
}

/// MP4 · แทร็กที่ใส่ไม่ได้ต้องเอาออกก่อน (หน้าจอถามแล้วเอาออกให้)
pub(super) fn mp4_ready(tracks: &[Track], untouched: &str) -> Result<(), ApplyProblem> {
    let mut bad: Vec<String> = tracks
        .iter()
        .filter(|t| t.keep && mp4_unfit(t))
        .map(|t| {
            let why = t.why.as_deref().unwrap_or("ใส่ใน MP4 ไม่ได้");
            format!("{} {} {why}", kind_word(&t.kind), t.codec)
        })
        .collect();
    if bad.is_empty() {
        return Ok(());
    }
    let title = format!("มีแทร็กที่ใส่ใน MP4 ไม่ได้ {} อัน", bad.len());
    bad.push(untouched.into());
    Err(fail("mp4", title, bad))
}

/// ที่อยู่ไฟล์ใหม่ · โฟลเดอร์กับชื่อเดิม นามสกุลตามที่เลือก
pub(super) fn target_of(src: &Path, output: &str) -> PathBuf {
    src.with_file_name(format!(
        "{}.{}",
        src.file_stem().unwrap_or_default().to_string_lossy(),
        if output == "mp4" { "mp4" } else { "mkv" }
    ))
}

/// ปลายทางใช้ได้ไหม · ชื่อซ้ำกับไฟล์อื่นไม่เขียนทับ ชื่อเดียวกับต้นทางไม่นับ (ไฟล์เดิมย้ายออกตอนจบ) · เผื่อ .partial 8 ตัว
pub(super) fn target_ready(src: &Path, target: &Path, untouched: &str) -> Result<(), ApplyProblem> {
    let same = target.to_string_lossy().to_lowercase() == src.to_string_lossy().to_lowercase();
    if !same && target.exists() {
        return Err(fail(
            "exists",
            "มีไฟล์ชื่อนี้อยู่แล้ว ไม่เขียนทับ",
            vec![target.to_string_lossy().to_string(), untouched.into()],
        ));
    }
    if target.to_string_lossy().encode_utf16().count() + 8 > MAX_PATH_LEN {
        return Err(fail(
            "other",
            "ที่อยู่ไฟล์ยาวเกินไป",
            vec!["เปลี่ยนชื่อไฟล์ให้สั้นลงก่อน".into(), untouched.into()],
        ));
    }
    Ok(())
}

/// ที่ว่างที่งานนี้ต้องใช้ · หนัง ไฟล์ที่เพิ่ม รูปปก ฟอนต์ และเสียงที่แปลง
#[derive(Debug, PartialEq)]
pub(super) struct Space {
    /// ไฟล์ใหม่ข้างหนัง
    pub movie: u64,
    /// เสียงที่แปลง เขียนลงโฟลเดอร์ชั่วคราวของโปรแกรมก่อนรวม
    pub conv: u64,
}

impl Space {
    /// covers ขนาดรูปปกใหม่รวมกัน
    pub(super) fn of(req: &MergeReq, src_size: u64, covers: u64) -> Self {
        let size = |f: &String| std::fs::metadata(f).map(|m| m.len()).unwrap_or(0);
        let inputs = inputs_of(&req.movie, &req.tracks);
        let added: u64 = inputs.iter().skip(1).map(size).sum();
        let fonts: u64 = req.fonts.iter().map(size).sum();
        let conv = req
            .tracks
            .iter()
            .filter(|t| t.keep && t.kind == "audio")
            .filter_map(conv_estimate)
            .sum();
        Space {
            movie: src_size + added + covers + fonts + conv + SPARE,
            conv,
        }
    }

    /// dir โฟลเดอร์ของหนัง · work โฟลเดอร์ชั่วคราวของโปรแกรม (ไดรฟ์ C)
    pub(super) fn ready(
        &self,
        dir: &Path,
        work: &Path,
        untouched: &str,
    ) -> Result<(), ApplyProblem> {
        must_have_space(dir, self.movie, untouched)?;
        self.conv_ready(
            (&drive_letter(dir), free_space(dir)),
            (&drive_letter(work), free_space(work)),
            untouched,
        )
    }

    /// เสียงที่แปลงมีที่พอไหม (ไดรฟ์ ที่ว่าง) ของหนังกับของโฟลเดอร์ชั่วคราว
    /// ไดรฟ์เดียวกัน เสียงที่แปลงอยู่พร้อมไฟล์ใหม่ที่มีเสียงนี้ ต้องใช้สองเท่า (ผู้ช่วยตรวจขั้น 10 ข้อ 12)
    pub(super) fn conv_ready(
        &self,
        (movie_drive, movie_free): (&str, u64),
        (work_drive, work_free): (&str, u64),
        untouched: &str,
    ) -> Result<(), ApplyProblem> {
        if self.conv == 0 {
            return Ok(());
        }
        let (title, line) = if work_drive == movie_drive {
            let need = self.movie + self.conv;
            if movie_free >= need {
                return Ok(());
            }
            (
                format!("พื้นที่ในไดรฟ์ {movie_drive} ไม่พอ"),
                format!(
                    "ต้องการ {} (รวมไฟล์เสียงที่แปลงในโฟลเดอร์ชั่วคราว) แต่เหลือ {}",
                    fmt_gb(need),
                    fmt_gb(movie_free)
                ),
            )
        } else {
            let need = self.conv + SPARE;
            if work_free >= need {
                return Ok(());
            }
            (
                format!("พื้นที่ในไดรฟ์ {work_drive} ไม่พอสำหรับไฟล์เสียงที่แปลง"),
                format!("ต้องการ {} แต่เหลือ {}", fmt_gb(need), fmt_gb(work_free)),
            )
        };
        Err(fail("space", title, vec![line, untouched.into()]))
    }
}

#[cfg(test)]
#[path = "precheck_tests.rs"]
mod tests;
