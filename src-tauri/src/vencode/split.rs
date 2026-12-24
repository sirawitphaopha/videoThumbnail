//! แบ่งไฟล์ที่ได้ตามขนาด (BUGS ข้อ 1170 · รายงานข้อ 8.2.9) · mkvmerge ตัดตรงเฟรมหลัก จึงไม่เข้ารหัสใหม่และเล่นต่อกันได้ไม่สะดุด
//! ทำหลังไฟล์เต็มตรวจผ่านแล้ว แล้วนับเฟรมของทุกไฟล์รวมกันต้องเท่าไฟล์เต็ม · ไม่ครบไม่ปล่อยออกไป
//! ชื่อลงท้าย -001 -002 แบบเดียวกับ MKVToolNix เปิดไฟล์แรกแล้วต่อกลับให้เองได้
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use super::args::words;
use super::proc::{self, End};
use super::run::{self, Work};
use super::source::count_packets;
use crate::app::finish::{ApplyProblem, fail};

/// mkvmerge ตัดที่เฟรมหลักตัวแรกหลังถึงขนาดที่บอก และไม่นับสารบัญ ไฟล์จึงเกินที่ตั้งได้ถึงหนึ่งช่วงเฟรมหลัก
/// เผื่อไว้หนึ่งเปอร์เซ็นต์ ยังเกินค่อยเผื่อเพิ่มเท่าตัวแล้วตัดใหม่ · หนังทั่วไปผ่านตั้งแต่รอบแรก
const SPARE: f64 = 0.01;
const MOST_TRIES: u32 = 6;

/// ไฟล์ทั้งหมดเรียงตามเรื่อง · ไม่ได้ตั้งไว้หรือเล็กพออยู่แล้วได้ไฟล์เดิม
pub fn cut(
    w: &Work,
    whole: &Path,
    frames: u64,
    commands: &mut Vec<String>,
) -> Result<Vec<PathBuf>, ApplyProblem> {
    let bad = |why| bad(w, why);
    let each = u64::from(w.spec.split_mb) * 1_000_000;
    let size = size_of(whole);
    if each == 0 || size <= each || w.video.container.id != "mkv" {
        return Ok(vec![whole.to_path_buf()]);
    }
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
    let mut spare = SPARE;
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
        found += count_packets(w.cx.tools, file).map_err(bad)?;
    }
    if found != frames {
        return Err(bad(format!(
            "แบ่งแล้วรวมได้ {found} เฟรม ไฟล์เต็มมี {frames} เฟรม"
        )));
    }
    if files.iter().any(|f| size_of(f) > each) {
        w.note("บางไฟล์ใหญ่กว่าที่ตั้ง เพราะตัดได้เฉพาะตรงเฟรมหลัก".into());
    }
    let _ = std::fs::remove_file(whole);
    Ok(files)
}

fn bad(w: &Work, why: String) -> ApplyProblem {
    fail("tool", "แบ่งไฟล์ไม่สำเร็จ", vec![why, w.untouched.into()])
}

fn size_of(file: &Path) -> u64 {
    std::fs::metadata(file).map_or(0, |m| m.len())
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
    let args: Vec<OsString> = args.into_iter().map(OsString::from).collect();
    let end = proc::run(w.cx, w.scratch.cwd(), "mkvmerge", &args, &mut |line| {
        if line.starts_with("#GUI#progress ") {
            w.meter.show(phase, w.meter.mux, 1.0, None, 0);
        }
    });
    match end.map_err(|e| bad(w, e))? {
        End::Done(_) => {}
        End::Cancelled => return Err(w.stopped()),
        End::Failed(why) => return Err(bad(w, why.line())),
    }
    let files = (1..)
        .map(|n| name.with_file_name(format!("partial-cut-{n:03}.mkv")))
        .take_while(|file| file.exists())
        .collect();
    Ok((files, command))
}

/// ตั้งชื่อจริงให้ทุกไฟล์ · ไฟล์ไหนตั้งไม่ได้ ลบที่ตั้งไปแล้วทิ้ง ไม่เหลือเรื่องที่มีไม่ครบ
pub fn settle(
    files: &[PathBuf],
    dir: &Path,
    stem: &str,
    ext: &str,
) -> Result<Vec<PathBuf>, String> {
    if let [one] = files {
        return run::settle(one, dir, stem, ext).map(|to| vec![to]);
    }
    let base = (1..)
        .map(|n| {
            if n == 1 {
                stem.into()
            } else {
                format!("{stem} ({n})")
            }
        })
        .find(|base: &String| !(1..=files.len()).any(|n| named(dir, base, n, ext).exists()))
        .unwrap_or_default();
    let mut done: Vec<PathBuf> = vec![];
    for (i, from) in files.iter().enumerate() {
        let to = named(dir, &base, i + 1, ext);
        if let Err(p) = crate::cover::rename::move_no_replace(from, &to) {
            for file in done {
                let _ = std::fs::remove_file(file);
            }
            return Err(format!("ตั้งชื่อไฟล์ใหม่ไม่ได้ {}", p.title));
        }
        done.push(to);
    }
    Ok(done)
}

fn named(dir: &Path, base: &str, n: usize, ext: &str) -> PathBuf {
    dir.join(format!("{base}-{n:03}.{ext}"))
}

#[cfg(test)]
#[path = "split_tests.rs"]
mod tests;
