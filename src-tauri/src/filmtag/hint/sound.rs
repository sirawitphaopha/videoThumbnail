//! ถอดเสียงของหนังเป็นช่องเดียว 16 kHz ทีละก้อน ใช้ร่วมกันทั้งตัวถอดคำพูดกับตัวฟังชนิดเสียง (BUGS ข้อ 1231) · อ่านไฟล์หนังอย่างเดียว
use std::ffi::OsString;
use std::path::Path;
use std::time::Duration;

use super::Miss;
use super::pipe::Blocks;
use crate::app::tools::tool_command;
use crate::scene::head::head_of;

pub const RATE: usize = 16_000;
/// กระโดดไปก่อนจุดที่ขอเท่านี้ ไฟล์ .ts กระโดดแล้วเลยจุดที่ขอได้หลายวินาที
const EARLY: f64 = 20.0;
const PATIENCE: Duration = Duration::from_secs(60);

/// เสียงตั้งแต่วินาทีที่ from เป็นก้อน size บอกว่าก้อนที่ n ยาวกี่ไบต์ · ช่วงที่ไฟล์ไม่มีเสียงเป็นความเงียบ เวลาจึงไม่เลื่อน
/// ตัวเลข 16 บิต · รวมสองช่องแบบหารสอง (-ac 1) เสียงไม่ดังเกินจนแตก
pub fn listen(
    tools: &Path,
    film: &Path,
    from: f64,
    size: impl Fn(usize) -> usize + Send + 'static,
) -> Result<Blocks, Miss> {
    if !head_of(tools, film, PATIENCE)?.sound {
        return Err(Miss::Broken("ไฟล์นี้ไม่มีเสียงให้ฟัง".into()));
    }
    let words = |text: &str| text.split(' ').map(OsString::from).collect::<Vec<_>>();
    let start = (from - EARLY).max(0.0);
    let mut args = words("-nostdin -v error");
    if start > 0.0 {
        args.extend(words(&format!("-ss {start:.3}")));
    }
    args.push("-i".into());
    args.push(film.into());
    args.extend(words("-map 0:a:0 -vn -sn -af"));
    args.push(
        format!(
            "aresample=async=1:first_pts=0,atrim=start={:.6}",
            from - start
        )
        .into(),
    );
    args.extend(words(&format!(
        "-ac 1 -ar {RATE} -c:a pcm_s16le -f s16le -"
    )));
    Blocks::start(tool_command(tools, "ffmpeg", args), size)
}
