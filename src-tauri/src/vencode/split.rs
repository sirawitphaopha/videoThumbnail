//! แบ่งไฟล์ที่ได้ตามขนาด (BUGS ข้อ 1170 · รายงานข้อ 8.2.9) · mkvmerge ตัดตรงเฟรมหลัก จึงไม่เข้ารหัสใหม่และเล่นต่อกันได้ไม่สะดุด
//! ทำหลังไฟล์เต็มตรวจผ่านแล้ว แล้วนับเฟรมของทุกไฟล์รวมกันต้องเท่าไฟล์เต็ม · ไม่ครบไม่ปล่อยออกไป
//! 🔴 แบ่งหรือตั้งชื่อไม่สำเร็จ ส่งไฟล์เต็มออกไปแทนพร้อมบอกเหตุ งานที่แปลงมาทั้งคืนต้องไม่หายเพราะขั้นสุดท้าย (BUGS ข้อ 1217)
//! ชื่อลงท้าย -001 -002 แบบเดียวกับ MKVToolNix เปิดไฟล์แรกแล้วต่อกลับให้เองได้
use crate::app::finish::Trouble;
use std::path::{Path, PathBuf};

use super::args::words;
use super::count;
use super::proc::{self, End};
use super::run::{self, Work};
use crate::app::finish::{ApplyProblem, fail};
use crate::cover::rename::{RenameProblem, move_no_replace};
use crate::vencode::text::size_of;

/// mkvmerge ตัดที่เฟรมหลักตัวแรกหลังถึงขนาดที่บอก และไม่นับสารบัญ ไฟล์จึงเกินที่ตั้งได้ถึงหนึ่งช่วงเฟรมหลัก
/// เผื่อไว้หนึ่งเปอร์เซ็นต์ ยังเกินค่อยเผื่อเพิ่มเท่าตัวแล้วตัดใหม่ · หนังทั่วไปผ่านตั้งแต่รอบแรก
const SPARE_SHARE: f64 = 0.01;
const MOST_TRIES: u32 = 6;

/// ไฟล์ที่ตั้งชื่อจริงแล้วเรียงตามเรื่อง · to คือโฟลเดอร์ ชื่อ และนามสกุล · ไม่ได้ตั้งให้แบ่งหรือเล็กพออยู่แล้วได้ไฟล์เดียว
pub fn deliver(
    w: &Work,
    whole: &Path,
    frames: u64,
    (dir, stem, ext): (&Path, &str, &str),
    commands: &mut Vec<String>,
) -> Result<Vec<PathBuf>, ApplyProblem> {
    let each = u64::from(w.spec.split_mb) * 1_000_000;
    if each > 0 && size_of(whole) > each && w.video.container.id == "mkv" {
        let before = commands.len();
        let made = cut(w, whole, (each, frames), commands)
            .and_then(|files| settle(&files, dir, stem, ext).map_err(|why| bad(w, why)));
        match made {
            Err(why) if why.kind != Trouble::Cancelled => {
                commands.truncate(before);
                let why = why.detail.into_iter().next().unwrap_or(why.title);
                w.note(format!("ได้ไฟล์เต็มไฟล์เดียว ยังไม่ได้แบ่งตามขนาด เพราะ{why}"));
            }
            made => return made,
        }
    }
    let named = run::settle(whole, dir, stem, ext);
    named.map(|to| vec![to]).map_err(|why| {
        fail(
            Trouble::Other,
            "เข้ารหัสไม่สำเร็จ",
            vec![why, w.untouched.into()],
        )
    })
}

/// ไฟล์พักที่แบ่งแล้วเรียงตามเรื่อง ไฟล์เต็มยังอยู่
fn cut(
    w: &Work,
    whole: &Path,
    (each, frames): (u64, u64),
    commands: &mut Vec<String>,
) -> Result<Vec<PathBuf>, ApplyProblem> {
    let bad = |why| bad(w, why);
    // ไฟล์พักของขั้นก่อนไม่ใช้แล้ว เอาออกก่อน จะได้ใช้ที่ไม่เกินสองเท่าเหมือนงานที่ไม่แบ่ง
    for old in std::fs::read_dir(w.scratch.dir())
        .into_iter()
        .flatten()
        .flatten()
    {
        if old.path() != whole && old.path().is_file() {
            let _ = std::fs::remove_file(old.path());
        }
    }
    let mut spare = SPARE_SHARE;
    let mut files = vec![];
    for turn in 0..MOST_TRIES {
        for old in &files {
            let _ = std::fs::remove_file(old);
        }
        let ask = (each as f64 * (1.0 - spare)) as u64;
        let (made, command) = cut_at(w, whole, ask)?;
        files = made;
        if turn + 1 == MOST_TRIES || !files.iter().any(|f| size_of(f) > each) {
            commands.push(command);
            break;
        }
        spare *= 2.0;
    }
    let mut found = 0;
    for file in &files {
        found += count::frames(w.cx, file).map_err(|miss| w.uncounted(miss, bad))?;
    }
    if found != frames {
        return Err(bad(format!(
            "แบ่งแล้วรวมได้ {found} เฟรม ไฟล์เต็มมี {frames} เฟรม"
        )));
    }
    if files.iter().any(|f| size_of(f) > each) {
        w.note("บางไฟล์ใหญ่กว่าที่ตั้ง เพราะตัดได้เฉพาะตรงเฟรมหลัก".into());
    }
    Ok(files)
}

fn bad(w: &Work, why: String) -> ApplyProblem {
    fail(
        Trouble::Tool,
        "แบ่งไฟล์ไม่สำเร็จ",
        vec![why, w.untouched.into()],
    )
}

/// ตัดหนึ่งรอบ ask คือขนาดที่บอก mkvmerge · คืนไฟล์ที่ได้กับคำสั่งที่ใช้
fn cut_at(w: &Work, whole: &Path, ask: u64) -> Result<(Vec<PathBuf>, String), ApplyProblem> {
    let name = w.scratch.dir().join("partial-cut-%03d.mkv");
    let mut args = words("--gui-mode --output");
    args.push(name.to_string_lossy().to_string());
    args.extend(["--split".into(), format!("size:{ask}")]);
    args.push(whole.to_string_lossy().to_string());
    let command = w.readable("mkvmerge", &args);
    let phase = "กำลังแบ่งไฟล์";
    let end = proc::run(w.cx, w.scratch.cwd(), "mkvmerge", &args, &mut |line| {
        if line.starts_with("#GUI#progress ") {
            w.meter.show(phase, w.meter.mux, 1.0, None, 0);
        }
    });
    match end.map_err(|e| bad(w, e))? {
        End::Clean(_) => {}
        End::Flawed(log) => w.note_errors("แบ่งไฟล์", &log),
        End::Cancelled => return Err(w.stopped()),
        End::Failed(why) => return Err(bad(w, why.line())),
    }
    let files = (1..)
        .map(|n| name.with_file_name(format!("partial-cut-{n:03}.mkv")))
        .take_while(|file| file.exists())
        .collect();
    Ok((files, command))
}

/// ตั้งชื่อจริงให้ทุกไฟล์ · มีไฟล์ชื่อนี้เกิดขึ้นพอดีระหว่างตั้ง ลองชื่อถัดไป
fn settle(files: &[PathBuf], dir: &Path, stem: &str, ext: &str) -> Result<Vec<PathBuf>, String> {
    let bases = (1..).map(|n| {
        if n == 1 {
            stem.into()
        } else {
            format!("{stem} ({n})")
        }
    });
    let free = |base: &String| !(1..=files.len()).any(|n| named(dir, base, n, ext).exists());
    for base in bases.filter(free).take(20) {
        let names = (1..=files.len()).map(|n| named(dir, &base, n, ext));
        match move_all(files, names.collect()) {
            Ok(done) => return Ok(done),
            Err(p) if p.kind == "duplicate" => {}
            Err(p) => return Err(format!("ตั้งชื่อไฟล์ใหม่ไม่ได้ {}", p.title)),
        }
    }
    Err("ตั้งชื่อไฟล์ใหม่ไม่ได้ มีไฟล์ชื่อนี้เกิดขึ้นตลอด".into())
}

/// ย้ายครบทุกไฟล์หรือไม่ย้ายเลย ไม่เหลือเรื่องที่มีไม่ครบ
fn move_all(files: &[PathBuf], names: Vec<PathBuf>) -> Result<Vec<PathBuf>, RenameProblem> {
    for (n, (from, to)) in files.iter().zip(&names).enumerate() {
        if let Err(why) = move_no_replace(from, to) {
            for (from, to) in files.iter().zip(&names).take(n) {
                let _ = move_no_replace(to, from);
            }
            return Err(why);
        }
    }
    Ok(names)
}

fn named(dir: &Path, base: &str, n: usize, ext: &str) -> PathBuf {
    dir.join(format!("{base}-{n:03}.{ext}"))
}

#[cfg(test)]
#[path = "split_tests.rs"]
mod tests;
