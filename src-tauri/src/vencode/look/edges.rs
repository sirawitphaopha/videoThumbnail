//! หาขอบดำสี่ด้านให้ตรงทุกจุดภาพ (BUGS ข้อ 1074 · รายงานข้อ 18.2.4)
//! ดู 24 เฟรมทั่วเรื่อง ไฟล์ยาวกระโดดไปหยิบเฟรมหลัก ไฟล์สั้นอ่านรอบเดียว · แต่ละด้านใช้เฉพาะเฟรมที่ภาพติดขอบด้านนั้นสว่างพอ แล้วเอาขอบแคบสุด ฉากมืดจึงทำให้ตัดเกินไม่ได้
//! ใช้ค่าเฉลี่ยทั้งแถว ไม่ใช้จุดสว่างสุด การบีบภาพทำให้มุมของภาพล้นเข้าขอบดำสองสามจุด
use std::path::Path;

use super::super::args::words;
use super::{FoundCrop, Hand, SHORT, Search, Stop, black_level, brightness};

const SPOTS: usize = 24;
/// เห็นน้อยช่วงกว่านี้ยังไม่กล้าบอกว่าแน่
const ENOUGH: usize = 3;
/// ค่าความสว่างทั้งหมดในไฟล์นี้เทียบเป็น 8 บิต · เหนือดำไม่เกินนี้คือแถวของขอบดำ
const DARK: f64 = 8.0;
/// ภาพข้างขอบสว่างเหนือดำอย่างน้อยเท่านี้ถึงเชื่อว่าเห็นขอบจริง
const LIT: f64 = 12.0;
/// ดูภาพข้างในกี่แถวถัดจากขอบ
const INSIDE: usize = 12;

/// ความสว่างเฉลี่ยของทุกแถวกับทุกคอลัมน์ หักสีดำออกแล้ว
pub(super) struct Lines {
    pub rows: Vec<f64>,
    pub cols: Vec<f64>,
}

impl Lines {
    /// data คือแผ่นความสว่าง bits คือบิตของภาพ black คือค่าของสีดำ
    pub fn of(data: &[u8], (w, h): (usize, usize), bits: u8, black: f64) -> Option<Self> {
        let stride = w * if bits > 8 { 2 } else { 1 };
        if stride == 0 || h == 0 || data.len() < stride * h {
            return None;
        }
        let mut cols = vec![0.0; w];
        let mut rows = Vec::with_capacity(h);
        for line in data.chunks_exact(stride).take(h) {
            let mut sum = 0.0;
            for (col, v) in cols.iter_mut().zip(brightness(line, bits)) {
                *col += v;
                sum += v;
            }
            rows.push(sum / w as f64 - black);
        }
        for c in &mut cols {
            *c = *c / h as f64 - black;
        }
        Some(Self { rows, cols })
    }
}

/// ขอบด้านหนึ่งที่เห็นในเฟรมหนึ่ง · None คือด้านนี้มืดจนดูไม่ได้
fn edge<'a>(lines: &(impl Iterator<Item = &'a f64> + Clone)) -> Option<u32> {
    let first = lines.clone().position(|v| *v > DARK)?;
    let inside: Vec<f64> = lines.clone().skip(first).take(INSIDE).copied().collect();
    let bright = inside.iter().sum::<f64>() / inside.len() as f64;
    if bright < LIT {
        return None;
    }
    // แถวสุดท้ายของขอบดำที่ภาพข้าง ๆ ล้นเข้ามา สว่างไม่ถึงหนึ่งในสี่ของภาพ ยังเป็นขอบ
    let spill = inside
        .iter()
        .take(3)
        .take_while(|v| **v < bright * 0.25)
        .count();
    u32::try_from(first + spill).ok()
}

/// ขอบทั้งสี่ด้านของเฟรมหนึ่ง บน ล่าง ซ้าย ขวา
type Sides = [Option<u32>; 4];

fn sides(l: &Lines) -> Sides {
    [
        edge(&l.rows.iter()),
        edge(&l.rows.iter().rev()),
        edge(&l.cols.iter()),
        edge(&l.cols.iter().rev()),
    ]
}

/// ขอบแคบสุดของด้านหนึ่ง กับว่าทุกช่วงเห็นตรงกันไหม
/// ภาพที่ขอบมืดเป็นบางเฟรมได้ขอบกว้างไม่ซ้ำกัน ไม่นับว่าขัดกัน · ค่าเดียวกันซ้ำหลายช่วงคือสัดส่วนภาพเปลี่ยนจริง
fn narrowest(seen: &[u32]) -> Option<(u32, bool)> {
    let least = *seen.iter().min()?;
    let wider: Vec<u32> = seen.iter().copied().filter(|v| *v > least + 2).collect();
    let same = wider
        .iter()
        .map(|v| wider.iter().filter(|o| o.abs_diff(*v) <= 1).count())
        .max()
        .unwrap_or(0);
    let split = same >= 3 && same * 6 >= seen.len();
    Some((least, !split))
}

/// สีที่เก็บครึ่งความละเอียดตัดได้ทีละสองจุด ปัดลงให้เหลือเส้นดำดีกว่ากินภาพ
fn fit_chroma(v: u32, halved: bool) -> u32 {
    if halved { v - v % 2 } else { v }
}

pub(super) fn conclude(all: &[Sides], chroma: &str, (w, h): (u32, u32)) -> Option<FoundCrop> {
    let used = all.iter().filter(|s| s.iter().any(Option::is_some)).count();
    let side = |i: usize| -> Option<(u32, bool)> {
        let seen: Vec<u32> = all.iter().filter_map(|s| s[i]).collect();
        narrowest(&seen)
    };
    if used == 0 {
        return None;
    }
    // ด้านที่มืดทุกช่วง ไม่รู้ว่ามีขอบไหม ไม่ตัด
    let [top, bottom, left, right] = [0, 1, 2, 3].map(|i| side(i).unwrap_or((0, false)));
    let (tall, wide) = (chroma == "420", matches!(chroma, "420" | "422"));
    let found = FoundCrop {
        top: fit_chroma(top.0, tall),
        bottom: fit_chroma(bottom.0, tall),
        left: fit_chroma(left.0, wide),
        right: fit_chroma(right.0, wide),
        sure: used >= ENOUGH && top.1 && bottom.1 && left.1 && right.1,
        samples: u32::try_from(used).unwrap_or(u32::MAX),
    };
    // เหลือภาพไม่ถึงสามส่วนสิบของด้านไหน น่าจะเป็นดวงไฟกลางจอมืดทั้งเรื่อง ไม่ใช่ขอบ
    let sane = (found.left + found.right) * 10 < w * 7 && (found.top + found.bottom) * 10 < h * 7;
    sane.then_some(found)
}

pub(super) fn find(s: &Search, span: (f64, f64)) -> Result<Option<FoundCrop>, Stop> {
    let v = &s.src.video;
    let turned = v.rotation.rem_euclid(180) == 90;
    let size = if turned {
        (v.height, v.width)
    } else {
        (v.width, v.height)
    };
    let files = (0..SPOTS)
        .map(|i| s.scratch.file(&format!("partial-edge{i}.gray")))
        .collect::<Result<Vec<_>, _>>()?;
    let lines = |file: &Path| -> Result<Lines, Stop> {
        let data = std::fs::read(file).map_err(|e| Stop::Why(e.to_string()))?;
        // 4K หนึ่งเฟรมสิบกว่า MB อ่านแล้วลบเลย ไม่รอจบทั้งงาน
        let _ = std::fs::remove_file(file);
        let dims = (size.0 as usize, size.1 as usize);
        Lines::of(&data, dims, v.bits, black_level(v)).ok_or_else(|| Stop::Why("ถอดภาพไม่ได้".into()))
    };
    let all: Vec<Lines> = if s.src.duration <= SHORT {
        match spread(&s.hand()) {
            Err(Stop::Why(_)) => return Ok(None),
            made => made?,
        }
        s.show(span.1);
        let made = files.iter().filter(|f| f.is_file());
        made.filter_map(|f| lines(f).ok()).collect()
    } else {
        let spots = s.spots(SPOTS);
        let made = s.each(SPOTS, span, |i, hand| {
            let shown = one_frame(hand, spots[i], &files[i])?;
            Ok((shown, lines(&files[i])?))
        })?;
        let mut made: Vec<(f64, Lines)> = made.into_iter().flatten().collect();
        // หลายจุดตกที่เฟรมหลักเดียวกัน นับครั้งเดียว ไม่งั้นไฟล์ที่มีเฟรมหลักน้อยดูมั่นใจเกินจริง
        made.dedup_by(|a, b| (a.0 - b.0).abs() < 0.001);
        made.into_iter().map(|(_, l)| l).collect()
    };
    let all: Vec<Sides> = all.iter().map(sides).collect();
    Ok(conclude(&all, &v.chroma, size))
}

/// แผ่นความสว่าง ค่าดิบไม่แปลงช่วง
fn luma(hand: &Hand) -> &'static str {
    if hand.src.video.chroma == "rgb" {
        "format=yuv444p,extractplanes=y"
    } else {
        "extractplanes=y"
    }
}

/// อ่านรอบเดียวทั้งไฟล์ เก็บเฟรมห่างเท่ากันทั่วเรื่อง partial-edge0.gray เป็นต้นไป
fn spread(hand: &Hand) -> Result<(), Stop> {
    let step = hand.src.duration / SPOTS as f64;
    let mut args = words("-hide_banner -nostdin -loglevel level+error -n");
    args.extend(["-i".into(), hand.src.path.clone()]);
    args.extend(["-map".into(), format!("0:{}", hand.src.video.stream)]);
    args.extend([
        "-vf".into(),
        format!("select='gte(t,{step:.4}*(selected_n+0.5))',{}", luma(hand)),
    ]);
    args.extend(["-frames:v".into(), SPOTS.to_string()]);
    args.extend(words(
        "-fps_mode passthrough -f image2 -c:v rawvideo -start_number 0 partial-edge%d.gray",
    ));
    hand.ffmpeg(args, &mut |_| {})
}

/// เฟรมหลักก่อนเวลานี้ คืนเวลาจริงของมัน · เวลาของมันอยู่ก่อนจุดที่ค้น ไม่บอก passthrough แล้ว ffmpeg ทิ้ง ไฟล์ที่ไม่มีเฟรมหลักถัดไปจะไม่ได้ภาพเลย
fn one_frame(hand: &Hand, at: f64, out: &Path) -> Result<f64, Stop> {
    let mut args =
        words("-hide_banner -nostdin -loglevel level+error -n -noaccurate_seek -skip_frame nokey");
    args.extend([
        "-ss".into(),
        format!("{at:.3}"),
        "-i".into(),
        hand.src.path.clone(),
    ]);
    args.extend(["-map".into(), format!("0:{}", hand.src.video.stream)]);
    // เฟรมที่ไม่มีข้อมูลแนบ ตัวพิมพ์ไม่พิมพ์ จึงแนบให้หนึ่งช่องก่อน
    let tell = "metadata=add:key=spot:value=1,metadata=print:file=-";
    args.extend(["-vf".into(), format!("{},{tell}", luma(hand))]);
    args.extend(words("-frames:v 1 -fps_mode passthrough -f rawvideo"));
    args.push(out.to_string_lossy().into());
    let mut shown = None;
    hand.ffmpeg(args, &mut |line| {
        let time = line
            .split_once("pts_time:")
            .map(|(_, t)| t.trim().parse::<f64>());
        shown = shown.or(time.and_then(Result::ok));
    })?;
    Ok(at + shown.unwrap_or(0.0))
}

#[cfg(test)]
#[path = "edges_tests.rs"]
mod tests;
