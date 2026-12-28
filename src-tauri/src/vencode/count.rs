//! นับเฟรมกับเวลาของเฟรมทั้งไฟล์ (BUGS ข้อ 1235 · AUDIT encode ข้อ 21) อ่านแค่หัวแพ็กเก็ต ไม่ถอดภาพ
//! หนัง 50 GB บนฮาร์ดดิสก์อ่านหลายนาที จึงเรียกผ่าน proc.rs ที่กดหยุดได้ และไม่ตั้งเวลาหมด ไฟล์ใหญ่ไม่ใช่ความผิดของไฟล์
use std::ffi::OsString;
use std::path::Path;

use super::Ctx;
use super::args::words;
use super::proc::{self, End};
use super::timing::{Sampled, runs, shown_args};

#[derive(Debug, PartialEq, Eq)]
pub enum Miss {
    /// ผู้ใช้กดหยุดหรือกำลังปิดโปรแกรม
    Stopped,
    Failed(String),
}

fn ask(
    cx: &Ctx,
    args: &[OsString],
    on_line: &mut dyn FnMut(&str) -> Result<(), String>,
) -> Result<(), Miss> {
    let mut strange = Ok(());
    let end = proc::run(cx, cx.work, "ffprobe", args, &mut |line| {
        let line = line.trim().trim_end_matches(',');
        if !line.is_empty() && strange.is_ok() {
            strange = on_line(line);
        }
    });
    match end.map_err(Miss::Failed)? {
        // คนเรียกเทียบจำนวนกับที่ควรได้อยู่แล้ว
        End::Clean(_) | End::Flawed(_) => strange.map_err(Miss::Failed),
        End::Cancelled => Err(Miss::Stopped),
        End::Failed(why) => Err(Miss::Failed(why.line())),
    }
}

/// จำนวนเฟรมในไฟล์ · ไฟล์ที่มีแต่หัว ffprobe จบสำเร็จแต่ไม่ตอบอะไร คือศูนย์
pub fn frames(cx: &Ctx, file: &Path) -> Result<u64, Miss> {
    let asked = "-v error -select_streams V:0 -count_packets -show_entries stream=nb_read_packets -of csv=p=0";
    let mut args: Vec<OsString> = words(asked).into_iter().map(OsString::from).collect();
    args.push(file.into());
    let mut count = 0;
    ask(cx, &args, &mut |line| {
        let bad = |_| format!("นับเฟรมในไฟล์ไม่ได้ ได้คำตอบว่า {line:?}");
        count = line.parse().map_err(bad)?;
        Ok(())
    })?;
    Ok(count)
}

/// เวลาแสดงของทุกเฟรมตามลำดับที่เก็บ
fn shown(cx: &Ctx, file: &Path) -> Result<Vec<f64>, Miss> {
    let mut times = vec![];
    ask(cx, &shown_args(file, "%+999999"), &mut |line| {
        // เฟรมที่ไม่มีเวลาแสดง ffprobe ตอบ N/A
        times.extend(line.parse::<f64>().ok());
        Ok(())
    })?;
    Ok(times)
}

/// มีกี่เวลาที่ไม่ซ้ำกันทั้งไฟล์ · จำนวนเฟรมครบแต่เวลาซ้ำหรือหาย ภาพจะไม่ตรงเสียง
pub fn times(cx: &Ctx, file: &Path) -> Result<u64, Miss> {
    let mut all = shown(cx, file)?;
    all.sort_by(f64::total_cmp);
    all.dedup();
    Ok(all.len() as u64)
}

/// เฟรมเรตของช่วงที่เร็วสุดทั้งเรื่อง ใช้เฉพาะเมื่อสุ่มดูแล้วพลาด
pub fn peak(cx: &Ctx, file: &Path) -> Result<Option<f64>, Miss> {
    Ok(Sampled(runs(shown(cx, file)?.into_iter())).peak())
}

#[cfg(test)]
#[path = "count_tests.rs"]
mod tests;
