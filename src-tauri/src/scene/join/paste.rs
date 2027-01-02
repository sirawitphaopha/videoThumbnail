//! ต่อชิ้นที่ตัดแล้วเป็นไฟล์เดียวโดยไม่เข้ารหัสใหม่ (BUGS ข้อ 1112 · แผน encode ชั้น 2.5)
//! บอก ffmpeg ว่าแต่ละชิ้นยาวเท่าภาพของชิ้นนั้น ไม่บอกแล้วมันใช้ความยาวทั้งไฟล์ซึ่งเสียงก้อนสุดท้ายยื่นเลยภาพ รอยต่อห่าง 123 มิลลิวินาทีแทน 42
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use serde_json::Value;

use super::super::cut::SLACK;
use super::super::cut::check::{prints, times, wrong};
use super::super::cut::copy::{Grumbles, attach, clean_tags, ffmpeg, text};
use super::super::cut::packets::PATIENCE;
use super::super::head::ask_tool;
use super::super::shots::Miss;
use crate::vencode::Ctx;
use crate::vencode::args::head;
use crate::vencode::args::words;
use crate::vencode::scratch::Scratch;

/// ชิ้นหนึ่งในโฟลเดอร์ชั่วคราว ภาพเริ่มที่ศูนย์
#[derive(Clone, Debug, PartialEq)]
pub struct Piece {
    pub file: PathBuf,
    /// ความยาวของภาพ
    pub seconds: f64,
}

/// ของที่ใส่เพิ่มในไฟล์รวม
#[derive(Default)]
pub struct Trim<'a> {
    /// หนังที่ให้ฟอนต์ กับเลขสตรีมของฟอนต์ที่เอาจากเรื่องนั้น
    pub fonts: Vec<(&'a Path, Vec<u64>)>,
    /// รูปที่เป็นปก
    pub cover: Option<&'a Path>,
}

/// รายชื่อชิ้นแบบที่ concat ของ ffmpeg อ่าน · inpoint บอกว่าชิ้นเริ่มที่ศูนย์ ชิ้นที่มีไม่กี่เฟรม ffmpeg เดาเวลาเริ่มผิดแล้วรอยต่อเลื่อน · ชิ้นอยู่โฟลเดอร์เดียวกับรายชื่อ อ้างด้วยชื่อสั้น ที่อยู่ภาษาไทยหรือมีเครื่องหมายไม่เป็นปัญหา
pub fn list(pieces: &[Piece]) -> String {
    let one = |piece: &Piece| {
        let name = piece.file.file_name().unwrap_or_default().to_string_lossy();
        let long = piece.seconds;
        format!("file '{name}'\ninpoint 0\nduration {long:.6}\n")
    };
    let all: String = pieces.iter().map(one).collect();
    format!("ffconcat version 1.0\n{all}")
}

pub fn run(
    pieces: &[Piece],
    trim: &Trim,
    (cx, scratch): (&Ctx, &Scratch),
    done: &dyn Fn(f64),
) -> Result<PathBuf, Miss> {
    let names = scratch.file("partial-list.txt").map_err(Miss::Broken)?;
    std::fs::write(&names, list(pieces))
        .map_err(|e| Miss::Broken(format!("เขียนไฟล์ชั่วคราวไม่ได้ {e}")))?;
    let out = scratch.file("partial-joined.mkv").map_err(Miss::Broken)?;
    let mut a = head();
    a.extend(words("-f concat -safe 0 -i"));
    a.push(text(&names));
    for (film, _) in &trim.fonts {
        a.extend(["-i".into(), text(film)]);
    }
    a.extend(words("-map 0:V -map 0:a? -map 0:s?"));
    let mut attached = 0;
    // ไฟล์ที่ 0 คือรายชื่อชิ้น
    for (input, (_, fonts)) in (1..).zip(&trim.fonts) {
        for font in fonts {
            a.extend(["-map".into(), format!("{input}:{font}")]);
        }
        attached += fonts.len();
    }
    // ทิ้งเฉพาะป้ายของทั้งไฟล์ · เขียน -1:g แทน ffmpeg ทิ้งป้ายของทุกแทร็กด้วย ภาษากับชื่อแทร็กหาย และหนังที่มีฟอนต์ต่อไม่ได้เลย (BUGS ข้อ 1532)
    a.extend(words("-map_metadata:g -1 -map_chapters -1 -c copy"));
    a.extend(clean_tags());
    if let Some(cover) = trim.cover {
        a.extend(attach(cover, "cover.jpg", "image/jpeg", attached));
    }
    a.extend(words("-f matroska"));
    a.push(text(&out));
    let seconds = pieces.iter().map(|p| p.seconds).sum();
    // ถอดภาพกับเสียงรอบทุกรอยต่อหลังจากนี้ (check)
    let Grumbles(_) = ffmpeg(&a, seconds, (cx, scratch), done)?;
    Ok(out)
}

/// ถอดภาพดูรอบรอยต่อข้างละเท่านี้เฟรม ตัวถอดจำภาพไว้จัดลำดับได้ไม่เกินสิบหกภาพ
const AROUND: usize = 16;

/// ฟังหลังรอยต่อเท่านี้วินาที
const LISTEN: f64 = 2.0;

/// ก้อนเสียงที่ถอดออกมาได้จริงของแต่ละแทร็ก ตั้งแต่วินาทีนี้ไป LISTEN วินาที · ก้อนที่ถอดไม่ได้ไม่นับ
/// เปิดไฟล์ไม่ได้คือตรวจไม่ได้ ไม่ใช่ไม่มีแทร็ก · เดิม ffprobe ตอบก้อนว่างแล้วถือว่าผ่าน (BUGS ข้อ 1532)
fn heard(tools: &Path, file: &Path, from: f64) -> Result<Vec<u64>, Miss> {
    let line = format!(
        "-v error -of json -count_frames -select_streams a -read_intervals {from:.6}%+{LISTEN} -show_entries stream=nb_read_frames"
    );
    let mut args: Vec<OsString> = words(&line).into_iter().map(OsString::from).collect();
    args.push(file.into());
    let out = ask_tool(tools, "ffprobe", &args, PATIENCE, "ถอดเสียงมาตรวจไม่ได้")?;
    let read: Value = serde_json::from_slice(&out.stdout)
        .map_err(|e| Miss::Broken(format!("ถอดเสียงมาตรวจไม่ได้ {e}")))?;
    let tracks = read["streams"].as_array().into_iter().flatten();
    let count = |track: &Value| {
        track["nb_read_frames"]
            .as_str()
            .and_then(|n| n.parse().ok())
    };
    Ok(tracks.map(|track| count(track).unwrap_or(0)).collect())
}

/// เสียงหลังรอยต่อถอดได้พอ ๆ กับในชิ้น · ก้อนที่คร่อมรอยต่อกับที่ตัวถอดต้องตั้งหลักใหม่หายได้ จึงยอมให้ขาดหนึ่งในสี่
fn check_sound(tools: &Path, pieces: &[Piece], made: &Path) -> Result<(), Miss> {
    let mut start = 0.0;
    for (n, piece) in pieces.iter().enumerate() {
        if n > 0 {
            let (own, got) = (heard(tools, &piece.file, 0.0)?, heard(tools, made, start)?);
            for (track, want) in own.iter().enumerate() {
                let got = got.get(track).copied().unwrap_or(0);
                if got * 4 < want * 3 {
                    let (scene, track) = (n + 1, track + 1);
                    return Err(wrong(&format!(
                        "เสียงแทร็กที่ {track} ของฉากที่ {scene} ในไฟล์รวมหาย"
                    )));
                }
            }
        }
        start += piece.seconds;
    }
    Ok(())
}

/// ไฟล์รวมมีทุกเฟรมของทุกชิ้น เวลาต่อเนื่อง และรอยต่อถอดออกมาเป็นภาพเดียวกับในชิ้น ตามลำดับเดิม เสียงหลังรอยต่อไม่หาย
pub fn check(tools: &Path, pieces: &[Piece], made: &Path) -> Result<Vec<f64>, Miss> {
    let whole = times(tools, made)?;
    let mut want = vec![];
    let mut seams = vec![];
    let mut start = 0.0;
    for piece in pieces {
        let own = times(tools, &piece.file)?;
        seams.push((start, own.clone()));
        want.extend(own.iter().map(|at| at + start));
        start += piece.seconds;
    }
    if whole.len() != want.len() {
        return Err(wrong(&format!(
            "ไฟล์รวมมี {} เฟรม ต้องมี {} เฟรม",
            whole.len(),
            want.len()
        )));
    }
    // เวลาใน MKV ปัดเป็นมิลลิวินาที ปัดในชิ้นแล้วปัดในไฟล์รวมอีกครั้ง
    if whole
        .iter()
        .zip(&want)
        .any(|(a, b)| (a - b).abs() > 2.0 * SLACK)
    {
        return Err(wrong("จังหวะของภาพในไฟล์รวมไม่ต่อเนื่อง"));
    }
    let mut place = 0;
    for (pair, near) in pieces.windows(2).zip(seams.windows(2)) {
        let [(_, before), (_, after)] = near else {
            continue;
        };
        let [one, two] = pair else { continue };
        place += before.len();
        let back = before.len().min(AROUND);
        let on = after.len().min(AROUND);
        let from = |all: &[f64], at: usize| all.get(at).copied().unwrap_or(0.0);
        let mut expect = prints(tools, &one.file, from(before, before.len() - back), back)?;
        expect.extend(prints(tools, &two.file, 0.0, on)?);
        if prints(tools, made, from(&whole, place - back), back + on)? != expect {
            return Err(wrong("ภาพตรงรอยต่อไม่ตรงกับในฉาก"));
        }
    }
    check_sound(tools, pieces, made)?;
    Ok(whole)
}

#[cfg(test)]
#[path = "paste_tests.rs"]
mod tests;
