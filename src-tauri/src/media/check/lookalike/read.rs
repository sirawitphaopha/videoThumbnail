//! อ่านภาพจากไฟล์หนังมาทำลาย ช่วงนาทีที่สามถึงเจ็ด เฉพาะคีย์เฟรม (แผน encode ชั้น 6.2 · BUGS ข้อ 1186)
//! ถอดเฉพาะคีย์เฟรมเร็วกว่าถอดทุกเฟรมหลายสิบเท่า ไฟล์ที่คีย์เฟรมห่างเกินไปค่อยถอดทุกเฟรม · อ่านอย่างเดียว ไม่เขียนอะไร
use std::ffi::OsString;
use std::path::Path;
use std::time::Duration;

use super::looks::kinds;
use super::looks::{H, Look, PIXELS, W, looks_of};
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded, torn};
use crate::scene::shots::times_of;

/// พ้นโลโก้ค่ายกับคำเตือนหน้าแผ่น วินาที
const FROM: f64 = 180.0;
const LONG: f64 = 240.0;
/// ภาพห่างกันเกินนี้เทียบไม่ได้
const SPARSE: f64 = 8.0;
/// คีย์เฟรมที่ถี่กว่านี้ข้ามไป วินาที
const APART: f64 = 1.0;
/// เฟรมจากไฟล์ที่ถอดทุกเฟรม
const EVERY: f64 = 2.0;
/// ไฟล์ปกติไม่กี่วินาที ฮาร์ดดิสก์ที่กำลังหมุนขึ้นหรือไฟล์ 4K ช้ากว่านั้นมาก
const PATIENCE: Duration = Duration::from_secs(300);

/// ภาพต่างกันจริงน้อยกว่านี้คือกล้องนิ่ง ช่วงนั้นบอกไม่ได้ว่าเป็นเรื่องไหน ดูกลางเรื่องเพิ่ม (AUDIT encode ข้อ 58)
/// หนังจริง 180 เรื่องมีสามเรื่องที่ได้ 1 ถึง 3 ภาพ เรื่องอื่นได้ตั้งแต่ 8 ภาพ
const LIVELY: usize = 8;

/// อ่านไม่ได้เพราะอะไร
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Unread {
    pub why: String,
    /// ไดรฟ์หลุดหรือเครื่องไม่ตอบ ลองใหม่แล้วอาจได้ · ไม่ใช่คือไฟล์เสีย ลองอีกก็ได้เท่าเดิม
    pub again: bool,
}

/// เริ่มตรงไหน ยาวเท่าไหร่ · หนังสั้นใช้เกือบทั้งเรื่อง
fn window(duration: f64) -> [f64; 2] {
    let from = FROM.min(duration * 0.15);
    [from, LONG.min(duration * 0.8)]
}

/// ลายของหนังหนึ่งเรื่อง
pub fn read(tools: &Path, film: &Path, duration: f64) -> Result<Vec<Look>, Unread> {
    let [from, long] = window(duration);
    let mut looks = look_at(tools, film, [from, long])?;
    let middle = duration / 2.0;
    if kinds(looks.iter()) < LIVELY && middle >= from + long && middle + long <= duration {
        looks.extend(look_at(tools, film, [middle, long])?);
    }
    Ok(looks)
}

fn look_at(tools: &Path, film: &Path, [from, long]: [f64; 2]) -> Result<Vec<Look>, Unread> {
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
) -> Result<Vec<(f64, Vec<u8>)>, Unread> {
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
        // ไฟล์ที่ทุกเฟรมเป็นคีย์เฟรม (MJPEG DV ProRes) ไม่งั้นได้เป็นหมื่นภาพ กินแรมหลายร้อย MB (BUGS ข้อ 1534)
        format!("select='isnan(prev_selected_t)+gte(t-prev_selected_t\\,{APART})',")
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
    let out = run_tool_timeout(tools, "ffmpeg", &args, PATIENCE)
        .map_err(|why| Unread { why, again: true })?;
    let said = String::from_utf8_lossy(&out.stderr);
    if torn(said.lines()) {
        return Err(Unread {
            why: "อ่านไฟล์ไม่จบ ไดรฟ์อาจหลุดระหว่างอ่าน".into(),
            again: true,
        });
    }
    if !tool_succeeded("ffmpeg", &out.status) && out.stdout.is_empty() {
        return Err(Unread {
            why: output_fail("ffmpeg", &out, true),
            // กำลังคัดลอกเข้าคลังอยู่ก็เปิดไม่ได้ ไม่ใช่ไฟล์เสีย (BUGS ข้อ 1534)
            again: said.contains("Permission denied") || std::fs::File::open(film).is_err(),
        });
    }
    let pictures = out.stdout.as_chunks::<PIXELS>().0.iter();
    let timed = times_of(&said).zip(pictures);
    Ok(timed
        .filter_map(|(at, picture)| Some((from + at?, picture.to_vec())))
        .collect())
}

#[cfg(test)]
#[path = "read_tests.rs"]
mod tests;
