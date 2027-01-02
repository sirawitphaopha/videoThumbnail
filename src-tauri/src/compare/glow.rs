//! ไฟล์ที่ติดป้าย HDR ข้างในเป็น HDR จริงไหม วัดจากภาพ (แผน encode ชั้น 4.1 · รายงานข้อ 17.6.6) · ใช้ได้ทั้งหน้าเทียบและตอนใส่ไฟล์เข้าคิว encode
//! สองแบบที่เจอ ① ภาพธรรมดาที่ติดป้ายผิด ค่าขาวธรรมดาอ่านแบบ PQ แล้วสว่างเกินที่หนังเรื่องไหนทำ แปลงแสงแล้วภาพพัง จึงไม่แปลง
//! ② แปลงมาถูกแบบแต่ไม่มีส่วนไหนสว่างเกินภาพธรรมดา เจอในอนิเมะของ Netflix ยังต้องแปลงแสงเพราะค่าเป็นแบบ PQ อยู่
use super::film::Film;
use super::tool::{Miss, Tool, many};
use crate::app::tools::words;
use crate::grab::hdr::pq_light;

/// ดูกี่จุดทั่วเรื่อง
const SPOTS: usize = 12;
/// ขาวของภาพธรรมดาบน HDR ตาม BT.2408 หน่วย nit · เผื่อการบีบให้คลาดได้นิดเดียว
const PAPER: f64 = 203.0;
const LEEWAY: f64 = 1.08;
/// หนังทำสว่างสุดราวหนึ่งพันถึงสี่พัน nit พื้นที่หนึ่งในร้อยของภาพสว่างเกินนี้แปลว่าไม่ใช่ค่าแบบ PQ
const ABSURD: f64 = 5000.0;
/// สัญญาณของขาวธรรมดาใน HLG ตาม BT.2408
const HLG_PAPER: f64 = 0.75;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Glow {
    /// ตามป้าย
    #[default]
    Real,
    /// ค่าเป็นของภาพธรรมดา ป้ายผิด
    Mislabelled,
    /// ค่าเป็น HDR แต่สว่างไม่เกินภาพธรรมดา
    Dim,
}

impl Glow {
    pub fn is_real(self) -> bool {
        self != Self::Mislabelled
    }

    pub fn note(self, film: &Film) -> Option<String> {
        if !film.color().hdr {
            return None;
        }
        let name = hdr_name(&film.info.video.hdr);
        Some(match self {
            Self::Real => format!("แปลงจาก {name} เป็นภาพธรรมดาด้วยสูตรเดียวกันทุกไฟล์"),
            Self::Mislabelled => {
                format!("ป้ายของไฟล์บอกว่าเป็น {name} แต่ภาพข้างในเป็นช่วงธรรมดา จึงไม่ได้แปลง")
            }
            Self::Dim => format!(
                "ป้ายของไฟล์บอกว่าเป็น {name} แต่ดู {SPOTS} จุดทั่วเรื่องแล้วไม่มีส่วนไหนสว่างเกินภาพธรรมดา แปลงด้วยสูตรเดียวกันทุกไฟล์"
            ),
        })
    }
}

pub fn hdr_name(hdr: &str) -> &str {
    match hdr {
        "hdr10" | "pq" => "HDR10",
        "hdr10plus" => "HDR10+",
        "hlg" => "HLG",
        "dv" => "Dolby Vision",
        other => other,
    }
}

/// วัดจากภาพ · None คือถอดไม่ได้สักจุด เช่น ไดรฟ์เพิ่งตื่น ใช้ตามป้ายไปก่อนแต่ห้ามจำ (BUGS ข้อ 1534)
pub fn measure(tool: &Tool, film: &Film) -> Result<Option<Glow>, Miss> {
    let hlg = match film.info.video.transfer.as_str() {
        "smpte2084" => false,
        "arib-std-b67" => true,
        _ => return Ok(Some(Glow::Real)),
    };
    let one = |n: usize| {
        let at = film.duration() * (n as f64 + 0.5) / SPOTS as f64;
        brightest(tool, film, at)
    };
    match many(SPOTS, one) {
        Ok(seen) => {
            let seen: Vec<_> = seen.into_iter().flatten().collect();
            Ok((!seen.is_empty()).then(|| judge(&seen, hlg)))
        }
        Err(Miss::Stopped) => Err(Miss::Stopped),
        Err(Miss::Broken(why)) => {
            crate::app::actlog::note("ดูว่าไฟล์เป็น HDR จริงไหมไม่ได้", &why);
            Ok(None)
        }
    }
}

/// สัญญาณ 0 ถึง 1 ของเฟรมหนึ่ง
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bright {
    /// หนึ่งในพันของภาพสว่างกว่านี้
    pub peak: f64,
    /// หนึ่งในร้อย
    pub area: f64,
}

pub fn judge(seen: &[Bright], hlg: bool) -> Glow {
    if seen.is_empty() {
        return Glow::Real;
    }
    if hlg {
        // HLG ทำมาให้จอธรรมดาแสดงได้อยู่แล้ว ป้ายผิดหรือไม่ดูจากค่าไม่ออก
        let dim = seen.iter().all(|b| b.peak <= HLG_PAPER * LEEWAY);
        return if dim { Glow::Dim } else { Glow::Real };
    }
    let absurd = seen.iter().filter(|b| nits(b.area) > ABSURD).count();
    if absurd * 8 >= seen.len() {
        return Glow::Mislabelled;
    }
    if seen.iter().all(|b| nits(b.peak) <= PAPER * LEEWAY) {
        Glow::Dim
    } else {
        Glow::Real
    }
}

/// ความสว่างจากสัญญาณ PQ
fn nits(signal: f64) -> f64 {
    10_000.0 * pq_light(signal)
}

/// ค่าความสว่างดิบของเฟรมหลักใกล้เวลานี้ · หยิบทุกจุดที่สี่ไม่เฉลี่ย เฉลี่ยแล้วประกายเล็ก ๆ หายไป
fn brightest(tool: &Tool, film: &Film, at: f64) -> Result<Option<Bright>, Miss> {
    // เฟรมหลักอย่างเดียว ไม่งั้นตัวถอด HEVC ต้องถอดเฟรมถัดไปหลายเฟรมก่อนจึงให้เฟรมแรก
    let mut args = words("-nostdin -hide_banner -v error -threads 2");
    args.extend(words("-skip_frame nokey"));
    args.extend(words(&format!("-noaccurate_seek -ss {at:.3} -i")));
    args.push(film.path.clone().into());
    args.extend(words("-map 0:V:0 -frames:v 1 -vf"));
    args.push("scale=trunc(iw/8)*2:trunc(ih/8)*2:flags=neighbor,format=yuv420p10le".into());
    args.extend(words("-f rawvideo -"));
    let out = tool.ffmpeg(&args)?;
    // ความสว่างอยู่ก่อน แล้วตามด้วยสีสองแผ่นรวมกันครึ่งหนึ่งของความสว่าง
    let light = out.data.len() / 3 * 2;
    let (dots, _) = out.data[..light].as_chunks::<2>();
    let mut all: Vec<u16> = dots.iter().map(|b| u16::from_le_bytes(*b)).collect();
    if all.is_empty() {
        return Ok(None);
    }
    all.sort_unstable();
    let (low, range) = if film.info.video.range == "pc" {
        (0.0, 1023.0)
    } else {
        (64.0, 876.0)
    };
    let top = |part: usize| {
        let value = all.get(all.len() - 1 - all.len() / part).copied();
        ((f64::from(value.unwrap_or(0)) - low) / range).clamp(0.0, 1.0)
    };
    Ok(Some(Bright {
        peak: top(1000),
        area: top(100),
    }))
}

#[cfg(test)]
#[path = "glow_tests.rs"]
mod tests;
