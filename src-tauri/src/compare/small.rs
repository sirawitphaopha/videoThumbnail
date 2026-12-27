//! ภาพเทาเล็กของช่วงหนึ่งในหนัง พร้อมเวลาจริงของทุกเฟรม (แผน encode ชั้น 4.1) · ใช้เลือกเฟรมกับหาเฟรมที่ตรงกัน
//! เวลาอ่านจาก showinfo ของเฟรมที่ถอดได้จริง ไม่ใช่เวลาที่ขอ
use super::film::Film;
use super::tool::{self, Miss, Tool};
use crate::app::tools::words;
use crate::grab::hdr::sdr_pre;

/// กว้างกี่จุด เล็กพอให้เกรนกับร่องรอยการบีบหายไป ใหญ่พอให้ขอบดำยังเห็นเป็นแถว
pub const WIDE: usize = 96;
/// ตัวถอด HEVC ให้เฟรมหลักออกมาสลับลำดับได้หนึ่งช่วง อ่านเลยท้ายไปเท่านี้แล้วคัดด้วยเวลาเอง ไม่งั้นเฟรมหลักท้ายช่วงหาย
const SHUFFLE: f64 = 25.0;

#[derive(Clone, Debug, PartialEq)]
pub struct Small {
    pub at: f64,
    /// ความสว่างทีละจุด 0 ถึง 255 เรียงทีละแถว
    pub light: Vec<u8>,
}

/// อ่านส่วนไหน
#[derive(Clone, Copy, Debug)]
pub enum Part {
    /// ทุกเฟรมตั้งแต่เวลาหนึ่ง นานกี่วินาที
    Every(f64, f64),
    /// เฉพาะเฟรมหลัก ไม่ต้องถอดเฟรมอื่น · แผ่นได้วินาทีละเฟรมแทน
    Keys(f64, f64),
    /// ไม่กี่เฟรมหลังเฟรมหลักที่ใกล้เวลานี้ เร็วสุดเพราะไม่ต้องถอดจนถึงเวลาที่ขอ · แผ่นได้ตั้งแต่เวลานั้นพอดี
    Near(f64, usize),
}

/// ภาพเล็กสูงกี่จุด
pub fn high(film: &Film) -> usize {
    let size = film.square();
    let high = WIDE as f64 * f64::from(size.height) / f64::from(size.width.max(1));
    (high.round() as usize).clamp(8, 4 * WIDE)
}

/// เรียงตามเวลา · threads จำกัดเธรดของตัวถอด 0 คือไม่จำกัด
pub fn read(tool: &Tool, film: &Film, part: Part, threads: usize) -> Result<Vec<Small>, Miss> {
    let mut args = words("-nostdin -hide_banner -nostats -v info");
    args.extend(words(&format!("-threads {threads}")));
    let at_time = |at: f64| tool::from(tool.dir, &film.path, at);
    // เวลาของเฟรมในไฟล์ = เวลาที่ showinfo บอก + zero
    let zero = match part {
        Part::Keys(from, seconds) if !film.untimed() => {
            let long = seconds + SHUFFLE;
            args.extend(words(&format!("-skip_frame nokey -t {long:.3}")));
            args.extend(at_time(from));
            from.max(0.0)
        }
        Part::Near(at, _) if !film.untimed() => {
            let at = at.max(0.0);
            args.extend(words(&format!("-copyts -noaccurate_seek -ss {at:.3} -i")));
            args.push(film.path.clone().into());
            args.extend(words("-map 0:V:0"));
            -film.info.start
        }
        Part::Every(from, _) | Part::Keys(from, _) | Part::Near(from, _) => {
            args.extend(at_time(from));
            from.max(0.0)
        }
    };
    let high = high(film);
    args.push("-vf".into());
    // ย่อก่อนแปลงแสง ภาพ 4K แปลงทั้งภาพช้ากว่าหลายสิบเท่า
    let light = if film.color().hdr {
        sdr_pre(&film.color())
    } else {
        String::new()
    };
    let sparse = match part {
        Part::Keys(..) if film.untimed() => {
            "select='isnan(prev_selected_t)+gte(t-prev_selected_t,1)',"
        }
        _ => "",
    };
    args.push(
        format!("{sparse}showinfo=checksum=0,scale={WIDE}:{high}:flags=area,{light}format=gray")
            .into(),
    );
    match part {
        Part::Near(_, count) => args.extend(words(&format!("-frames:v {count}"))),
        // เฟรมหลักที่ออกมาสลับลำดับ ตัวจับเวลาฝั่งผลเห็นเฟรมเลยท้ายก่อนแล้วเลิก เฟรมที่เหลือหาย
        Part::Keys(..) if !film.untimed() => {}
        Part::Every(_, seconds) | Part::Keys(_, seconds) => {
            args.extend(words(&format!("-t {seconds:.3}")));
        }
    }
    args.extend(words("-fps_mode passthrough -f rawvideo -"));
    let out = tool.ffmpeg(&args)?;
    let pictures = out.data.chunks_exact(WIDE * high);
    let mut frames: Vec<Small> = times(&out.log)
        .zip(pictures)
        .map(|(at, light)| Small {
            at: at + zero,
            light: light.to_vec(),
        })
        .collect();
    if let Part::Keys(from, seconds) = part {
        frames.retain(|f| f.at <= from + seconds);
    }
    frames.sort_by(|a, b| a.at.total_cmp(&b.at));
    Ok(frames)
}

/// เวลาของทุกเฟรมที่ผ่าน showinfo ตามลำดับที่ออก
fn times(log: &str) -> impl Iterator<Item = f64> + '_ {
    log.lines()
        .filter_map(|line| field(line, "pts_time:")?.parse().ok())
}

/// ค่าหลังชื่อช่องในบรรทัดของ showinfo
pub fn field<'a>(line: &'a str, name: &str) -> Option<&'a str> {
    let (_, rest) = line.split_once(&format!(" {name}"))?;
    rest.split_whitespace().next()
}

#[cfg(test)]
#[path = "small_tests.rs"]
mod tests;
