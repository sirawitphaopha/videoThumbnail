//! อ่านภาพจากไฟล์หนังมาทำลาย ช่วงนาทีที่สามถึงเจ็ด เฉพาะคีย์เฟรม (แผน encode ชั้น 6.2 · BUGS ข้อ 1186)
//! ถอดเฉพาะคีย์เฟรมเร็วกว่าถอดทุกเฟรมหลายสิบเท่า ไฟล์ที่คีย์เฟรมห่างเกินไปค่อยถอดทุกเฟรม · อ่านอย่างเดียว ไม่เขียนอะไร
use std::ffi::OsString;
use std::path::Path;
use std::time::Duration;

use super::looks::{H, Look, PIXELS, W, looks_of};
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded};

/// พ้นโลโก้ค่ายกับคำเตือนหน้าแผ่น วินาที
const FROM: f64 = 180.0;
const LONG: f64 = 240.0;
/// ภาพห่างกันเกินนี้เทียบไม่ได้
const SPARSE: f64 = 8.0;
/// เฟรมจากไฟล์ที่ถอดทุกเฟรม
const EVERY: f64 = 2.0;
/// ไฟล์ปกติไม่กี่วินาที ฮาร์ดดิสก์ที่กำลังหมุนขึ้นหรือไฟล์ 4K ช้ากว่านั้นมาก
const PATIENCE: Duration = Duration::from_secs(300);

/// เริ่มตรงไหน ยาวเท่าไหร่ · หนังสั้นใช้เกือบทั้งเรื่อง
fn window(duration: f64) -> [f64; 2] {
    let from = FROM.min(duration * 0.15);
    [from, LONG.min(duration * 0.8)]
}

/// ลายของหนังหนึ่งเรื่อง
pub fn read(tools: &Path, film: &Path, duration: f64) -> Result<Vec<Look>, String> {
    let [from, long] = window(duration);
    let keys = frames(tools, film, [from, long], true)?;
    let keys = if (keys.len() as f64) < long / SPARSE {
        frames(tools, film, [from, long], false)?
    } else {
        keys
    };
    let timed: Vec<(f64, &[u8])> = keys.iter().map(|(at, f)| (*at, f.as_slice())).collect();
    Ok(looks_of(&timed))
}

/// ภาพเทาขนาด W × H พร้อมวินาทีนับจากต้นเรื่อง
fn frames(
    tools: &Path,
    film: &Path,
    [from, long]: [f64; 2],
    keys: bool,
) -> Result<Vec<(f64, Vec<u8>)>, String> {
    let mut args: Vec<OsString> = ["-hide_banner", "-nostdin"]
        .iter()
        .map(Into::into)
        .collect();
    if keys {
        args.extend(["-skip_frame".into(), "nokey".into()]);
    }
    // เวลาที่ตัวกรองเห็นเริ่มนับจากจุดที่สั่งไป ไม่ใช่จากคีย์เฟรมที่ถอยไปหา
    let (at, span) = (format!("{from:.3}"), format!("{long:.3}"));
    args.extend(["-ss", &at, "-t", &span, "-i"].iter().map(Into::into));
    args.push(film.into());
    let every = if keys {
        String::new()
    } else {
        format!("fps=1/{EVERY},")
    };
    let filter = format!("{every}scale={W}:{H}:flags=area,format=gray,showinfo");
    args.extend(
        ["-map", "0:V:0", "-an", "-sn", "-dn", "-vf", &filter]
            .iter()
            .map(Into::into),
    );
    args.extend(
        ["-fps_mode", "passthrough", "-f", "rawvideo", "-"]
            .iter()
            .map(Into::into),
    );
    let out = run_tool_timeout(tools, "ffmpeg", &args, PATIENCE)?;
    if !tool_succeeded("ffmpeg", &out.status) && out.stdout.is_empty() {
        return Err(output_fail("ffmpeg", &out, true));
    }
    let said = String::from_utf8_lossy(&out.stderr);
    let times = said.lines().filter_map(|l| {
        let t = l.split("pts_time:").nth(1)?.split_whitespace().next()?;
        t.parse::<f64>().ok()
    });
    let pictures = out.stdout.as_chunks::<PIXELS>().0.iter();
    let pictures = pictures.map(|p| p.to_vec());
    Ok(times.map(|t| from + t).zip(pictures).collect())
}

#[cfg(test)]
#[path = "read_tests.rs"]
mod tests;
