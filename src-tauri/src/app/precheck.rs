//! เช็กก่อนทำไฟล์ใหม่ข้างไฟล์หนัง · ไฟล์ยังอยู่ ไม่ถูกเปิดอยู่ ที่ว่างพอ อ่านได้จนจบ · ไม่แตะไฟล์หนัง · และเช็กก่อนวางไฟล์ใหม่ว่าหนังไม่ถูกแก้ระหว่างทำ
//! หน้าใส่โปสเตอร์กับหน้าเสียงและซับใช้ชุดเดียวกัน เดิมเขียนแยกกันสองที่ เนื้อเหมือนกัน แก้ที่หนึ่งแล้วลืมอีกที่ได้ (BUGS ข้อ 840.1)
use crate::app::finish::Trouble;
use std::ffi::OsString;
use std::path::Path;
use std::time::{Duration, Instant, SystemTime};

use crate::app::outfile::{
    ApplyProblem, Run, cancelled, drive_letter, eta, fail, fmt_gb, free_space, run_live,
};
use crate::app::reading;
use crate::app::tool_reason::is_time_note;

/// ตัวบอกความคืบหน้า (ขั้น เปอร์เซ็นต์ เวลาที่เหลือ ขั้นถัดไป)
pub type EmitFn<'a> = &'a dyn Fn(&str, f64, Option<f64>, Option<&str>);

/// ไฟล์หนังตอนเริ่มงาน · เทียบอีกครั้งก่อนย้ายไฟล์เดิมออก
#[derive(Clone, Copy, PartialEq)]
pub struct MovieSeen {
    pub size: u64,
    changed: Option<SystemTime>,
}

/// หาไฟล์ไม่เจอบอกเหตุที่น่าจะเป็น
pub fn movie_seen(src: &Path) -> Result<MovieSeen, ApplyProblem> {
    let facts = std::fs::metadata(src).map_err(|_| {
        fail(
            Trouble::Other,
            "หาไฟล์หนังไม่เจอ",
            vec!["ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว".into()],
        )
    })?;
    Ok(MovieSeen {
        size: facts.len(),
        changed: facts.modified().ok(),
    })
}

/// หนังยังเป็นไฟล์เดียวกับตอนเริ่ม · เปลี่ยนปกจากอีกหน้าระหว่างนั้น ไฟล์ใหม่ที่ทำไว้ไม่มีปกนั้น ลบทิ้งแล้วบอก
/// เดิมย้ายไฟล์ที่เพิ่งแก้ออกไป เหลือไฟล์ใหม่ที่ไม่มีของที่เพิ่งแก้ โดยไม่บอก (BUGS ข้อ 1532)
pub fn must_be_unchanged(src: &Path, seen: MovieSeen, partial: &Path) -> Result<(), ApplyProblem> {
    if movie_seen(src)? == seen {
        return Ok(());
    }
    let _ = std::fs::remove_file(partial);
    Err(fail(
        Trouble::Changed,
        "ไฟล์หนังถูกแก้ระหว่างทำ",
        vec![
            "ไฟล์ใหม่ไม่มีของที่เพิ่งแก้ จึงลบไฟล์ใหม่แล้ว กดทำอีกครั้งจะได้ของล่าสุด".into(),
            "ไฟล์หนังอยู่ที่เดิมพร้อมของที่เพิ่งแก้".into(),
        ],
    ))
}

/// ไฟล์ต้องไม่มีใครเปิดอยู่ ทั้งโปรแกรมอื่นและงานเบื้องหลังของโปรแกรมเอง
pub fn must_be_free(src: &Path, untouched: &str) -> Result<(), ApplyProblem> {
    if reading::is_free(src) {
        return Ok(());
    }
    let (title, advice) = reading::held(src);
    Err(fail(Trouble::InUse, title, vec![advice, untouched.into()]))
}

/// ที่ว่างในไดรฟ์ของโฟลเดอร์นี้ต้องพอ
pub fn must_have_space(dir: &Path, need: u64, untouched: &str) -> Result<(), ApplyProblem> {
    let free = free_space(dir);
    if free >= need {
        return Ok(());
    }
    Err(fail(
        Trouble::Space,
        format!("พื้นที่ในไดรฟ์ {} ไม่พอ", drive_letter(dir)),
        vec![
            format!("ต้องการ {} แต่เหลือ {}", fmt_gb(need), fmt_gb(free)),
            untouched.into(),
        ],
    ))
}

/// งานตรวจไฟล์ต้นทางก่อนลงมือ
pub struct SourceCheck<'a> {
    pub tools: &'a Path,
    pub src: &'a Path,
    /// ความยาวหนังเป็นวินาที · ไม่รู้ใส่ 0 จะไม่มีเปอร์เซ็นต์
    pub seconds: f64,
    /// ชื่อขั้นถัดไปที่หน้าจอแสดง
    pub next: &'a str,
    /// บอกวิธีทำต่อเมื่อไฟล์เสีย
    pub skip_hint: &'a str,
    pub untouched: &'a str,
}

/// อ่านไฟล์ต้นทางจนจบ จับไฟล์ที่โครงเสียหรือขาดท้าย (ตรวจละเอียดจริงอยู่หน้าตรวจไฟล์ ขั้น 6)
pub fn must_read_to_end(
    c: &SourceCheck,
    stop: &dyn Fn() -> bool,
    emit: EmitFn,
) -> Result<(), ApplyProblem> {
    const PHASE: &str = "กำลังตรวจไฟล์ต้นทาง";
    emit(PHASE, 0.0, None, Some(c.next));
    let t0 = Instant::now();
    let read = read_all(c.tools, c.src, c.seconds, stop, &mut |pct| {
        emit(PHASE, pct, eta(t0, pct), Some(c.next))
    })
    .map_err(|e| {
        fail(
            Trouble::Tool,
            "ตรวจไฟล์ต้นทางไม่สำเร็จ",
            vec![e, c.untouched.into()],
        )
    })?;
    match read {
        ReadAll::Clean => Ok(()),
        ReadAll::Cancelled => Err(cancelled(c.untouched, None)),
        ReadAll::Bad(first) => Err(fail(
            Trouble::BadSource,
            "ไฟล์ต้นทางมีที่เสียอยู่แล้ว",
            vec![first, c.skip_hint.into(), c.untouched.into()],
        )),
    }
}

/// ผลอ่านทุกแพ็กเก็ตของไฟล์
pub enum ReadAll {
    Clean,
    Bad(String),
    Cancelled,
}

/// อ่านทุกแพ็กเก็ตโดยไม่ถอดภาพ (ffmpeg -c copy -f null) จับไฟล์ที่โครงเสียหรือขาดท้าย
/// ใช้ทั้งตรวจไฟล์ต้นทางก่อนรวมไฟล์กับใส่โปสเตอร์ และตรวจหลังเปลี่ยนปกในไฟล์เดิม
/// แยกจากก้อนตรวจไฟล์ต้นทางเดิมตอนทำ AUDIT-2026-12-12 ข้อ 78 (BUGS ข้อ 482.3) เนื้อเดิม
pub fn read_all(
    tools: &Path,
    file: &Path,
    total: f64,
    stop: &dyn Fn() -> bool,
    on_pct: &mut dyn FnMut(f64),
) -> Result<ReadAll, String> {
    let args: Vec<OsString> = [
        "-hide_banner",
        "-nostdin",
        "-v",
        "error",
        "-progress",
        "pipe:1",
        "-nostats",
        "-i",
    ]
    .iter()
    .map(OsString::from)
    .chain([file.as_os_str().to_owned()])
    .chain(
        ["-map", "0", "-c", "copy", "-f", "null", "-"]
            .iter()
            .map(OsString::from),
    )
    .collect();
    let mut last = Instant::now() - Duration::from_secs(1);
    let r = run_live(tools, "ffmpeg", &args, stop, &mut |l| {
        if let Some(us) = l
            .strip_prefix("out_time_us=")
            .and_then(|v| v.parse::<f64>().ok())
            && total > 0.0
            && last.elapsed() >= Duration::from_millis(100)
        {
            last = Instant::now();
            on_pct((us / 1e6 / total * 100.0).clamp(0.0, 100.0));
        }
    })?;
    Ok(match r {
        Run::Cancelled => ReadAll::Cancelled,
        Run::Done(status, stderr) => {
            // คำเตือนเรื่องลำดับเวลาของตัวเขียนทดสอบ (null) ไม่ใช่ไฟล์เสีย · ไฟล์ VOB MPG TS ที่ดีขึ้นแบบนี้เป็นปกติ (ผลเทสขั้น 4)
            let errs: Vec<&str> = stderr
                .lines()
                .map(str::trim)
                .filter(|l| !l.is_empty() && !is_time_note(l))
                .collect();
            if status.success() && errs.is_empty() {
                ReadAll::Clean
            } else {
                ReadAll::Bad(
                    errs.first()
                        .map_or_else(|| "อ่านไฟล์ไม่จบ".into(), |e| e.chars().take(120).collect()),
                )
            }
        }
    })
}

#[cfg(test)]
#[path = "precheck_tests.rs"]
mod tests;
