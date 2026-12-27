//! อ่านไฟล์หนังให้ตัวหาเพลง ลายนิ้วมือเสียง บทที่ตั้งชื่อไว้ และเฟรมที่ภาพตัด (แผน encode ชั้น 6.1 · BUGS ข้อ 1185)
//! อ่านอย่างเดียว ไม่เขียนอะไรข้างไฟล์หนัง · ใช้ Chromaprint ที่อยู่ใน ffmpeg ที่แนบมา
use std::path::Path;
use std::time::Duration;

use super::find::{LONGEST, STEP};
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded, torn, words};
use crate::media::chapters::Chapter;
use crate::scene::head::head_of;
use crate::scene::shots::Miss;

/// ฟังต้นเรื่องกับท้ายเรื่องข้างละเท่านี้ วินาที
const WINDOW: f64 = 600.0;
/// ตอนสั้นฟังไม่เกินครึ่งเรื่อง เพลงเปิดจะได้ไม่ไปโผล่เป็นเพลงปิด
const HALF: f64 = 0.5;
/// ขยับปลายเพลงไปหาเฟรมที่ภาพตัดได้ไม่เกินเท่านี้
const SNAP: f64 = 0.5;
/// ไดรฟ์ USB กับเครือข่ายอ่านช้า สิบนาทีของหนังใหญ่ราวหนึ่ง GB
pub const PATIENCE: Duration = Duration::from_secs(240);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Side {
    Head,
    Tail,
}

/// ลายนิ้วมือของช่วงหนึ่ง at คือเวลาในไฟล์ของตัวแรก
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Heard {
    pub at: f64,
    pub print: Vec<u32>,
}

/// ลายนิ้วมือหนึ่งตัวฟังเสียงยาวราว 2.7 วินาที ตัวแรกที่เหมือนกันจึงเริ่มก่อนเพลง ตัวท้ายเริ่มก่อนเพลงจบ
/// ค่าวัดจากเพลงหกช่วงที่รู้คำตอบเป็นเฟรม ต้นคลาด 0.57 ถึง 0.62 ท้ายคลาด 1.16 ถึง 1.44 ที่เหลือตัวหาภาพตัดเก็บให้
const LEAD: f64 = 0.6;
const LAG: f64 = 1.3;
/// ลายนิ้วมือตัวท้ายสุดของไฟล์จบพร้อมไฟล์ จึงนับเต็มความยาวที่มันฟัง
const WHOLE: f64 = 2.7;

impl Heard {
    /// ช่วงของลายนิ้วมือเป็นวินาทีในไฟล์ · edge คือปลายที่ไฟล์หมดก่อนเพลง (Same::edge)
    pub fn secs(&self, [from, to]: [usize; 2], edge: [bool; 2]) -> [f64; 2] {
        let at = |n: usize, late: f64| self.at + n as f64 * STEP + late;
        [
            at(from, if edge[0] { 0.0 } else { LEAD }),
            at(to, if edge[1] { WHOLE } else { LAG }),
        ]
    }
}

pub fn hear(tools: &Path, film: &Path, side: Side) -> Result<Heard, String> {
    let head = head_of(tools, film, PATIENCE).map_err(|miss| match miss {
        Miss::Broken(why) => why,
        Miss::Slow => "เครื่องหรือไดรฟ์ไม่ตอบ".into(),
        Miss::Stopped => "หยุดแล้ว".into(),
    })?;
    let long = WINDOW.min(head.duration * HALF);
    if !head.sound || long < LONGEST {
        return Ok(Heard::default());
    }
    let from = match side {
        Side::Head => 0.0,
        Side::Tail => head.duration - long,
    };
    // เวลาในไฟล์ .ts ffmpeg นับจากแทร็กที่ถอดเท่านั้น จึงเลื่อนเอง · เสียงเริ่มช้ากว่าภาพ เติมเงียบข้างหน้า
    // ลายนิ้วมือตัวแรกตรงกับต้นช่วงเสมอ (AUDIT encode ข้อ 101)
    let sound = format!(
        "asetpts=PTS-{:.6}/TB,atrim=end={long:.3},aresample=async=1:min_comp=0.1:first_pts=0",
        head.start + from
    );
    let mut args = words(&format!("-v error -nostdin -copyts -ss {from:.3} -i"));
    args.push(film.into());
    args.extend(words("-map 0:a:0 -vn -sn -dn -af"));
    args.push(sound.into());
    args.extend(words("-ac 2 -f chromaprint -fp_format raw -"));
    let out = run_tool_timeout(tools, "ffmpeg", &args, PATIENCE)?;
    if !tool_succeeded("ffmpeg", &out.status) {
        return Err(output_fail("ffmpeg", &out, true));
    }
    if torn(String::from_utf8_lossy(&out.stderr).lines()) {
        return Err("อ่านไฟล์หนังต่อไม่ได้กลางทาง ไดรฟ์อาจหลุดหรือถูกถอดออก".into());
    }
    let print = out.stdout.as_chunks::<4>().0;
    Ok(Heard {
        at: head.start + from,
        print: print.iter().map(|b| u32::from_le_bytes(*b)).collect(),
    })
}

/// เพลงจากชื่อบท คนทำแผ่นหรือกลุ่มแปลตั้งไว้แล้ว แม่นกว่าที่หาเอง
/// 🔴 เฉพาะชื่อที่แปลว่าเพลงแน่ ๆ · Intro Outro Credits ของหนังฝรั่งคือฉากเปิดเรื่องกับท้ายเรื่อง เดิมนับด้วยแล้วข้ามเนื้อเรื่องได้ถึงห้านาที (AUDIT encode ข้อ 55)
/// อนิเมะที่ใช้ชื่อพวกนั้นยังหาเจอจากเสียงที่ซ้ำกันระหว่างตอน
pub fn from_chapters(chapters: &[Chapter], end: f64) -> [Option<[f64; 2]>; 2] {
    const OPENING: [&str; 4] = ["op", "opening", "オープニング", "เพลงเปิด"];
    const ENDING: [&str; 4] = ["ed", "ending", "エンディング", "เพลงปิด"];
    /// เพลงเต็มของตอนพิเศษยาวกว่าปกติได้
    const SONG: std::ops::RangeInclusive<f64> = 20.0..=150.0;
    let find = |names: &[&str]| {
        let named = |title: &str| {
            let low = title.trim().to_lowercase();
            // OP1 กับ ED 2 ยังใช่ Episode กับ Edward ไม่ใช่
            let word = low.trim_end_matches(|c: char| c.is_ascii_digit() || c == ' ');
            names.contains(&word)
        };
        let n = chapters.iter().position(|c| named(&c.title))?;
        let from = chapters.get(n)?.start;
        let to = chapters.get(n + 1).map_or(end, |c| c.start);
        SONG.contains(&(to - from)).then_some([from, to])
    };
    [find(&OPENING), find(&ENDING)]
}

/// เฟรมที่ภาพตัดใกล้เวลานี้ที่สุด ไม่มีได้เวลาเดิม
pub fn snap(tools: &Path, film: &Path, at: f64) -> f64 {
    cut_near(tools, film, at).unwrap_or(at)
}

fn cut_near(tools: &Path, film: &Path, at: f64) -> Option<f64> {
    let start = head_of(tools, film, PATIENCE).ok()?.start;
    // เผื่อหนึ่งเฟรมก่อนหน้าให้ตัวเทียบมีภาพก่อน
    let from = (at - start - SNAP - 0.2).max(0.0);
    let (from_text, long) = (format!("{from:.3}"), format!("{:.3}", 2.0 * SNAP + 0.4));
    let mut args: Vec<std::ffi::OsString> = [
        "-hide_banner",
        "-nostdin",
        "-ss",
        &from_text,
        "-t",
        &long,
        "-i",
    ]
    .iter()
    .map(Into::into)
    .collect();
    args.push(film.into());
    let rest = "-map 0:V:0 -an -sn -vf scale=160:-2,select='gt(scene\\,0.3)',showinfo -f null -";
    args.extend(rest.split(' ').map(Into::into));
    let out = run_tool_timeout(tools, "ffmpeg", &args, PATIENCE).ok()?;
    let said = String::from_utf8_lossy(&out.stderr).to_string();
    let cuts = said.lines().filter_map(|l| {
        let after = l.split("pts_time:").nth(1)?;
        let t: f64 = after.split_whitespace().next()?.parse().ok()?;
        Some(start + from + t)
    });
    cuts.filter(|t| (t - at).abs() <= SNAP)
        .min_by(|a, b| (a - at).abs().total_cmp(&(b - at).abs()))
}

#[cfg(test)]
#[path = "listen_tests.rs"]
mod tests;
