//! ขนาดกับสีของภาพที่เอามาเทียบ และข้อความบอกว่าทำอะไรกับภาพไปบ้าง (แผน encode ชั้น 4.1 · รายงานข้อ 14.10.6 17.6.4 17.6.5 18.7.2)
//! 🔴 ขนาดเท่ากันไม่แตะภาพเลย แปลงเป็น RGB ครั้งเดียวแล้วบันทึก
//! ขนาดไม่เท่ากันแปลงเป็น RGB ด้วยทางเดียวกันก่อนแล้วย่อขยายด้วย zimg · ให้ตัวกรอง scale ทำสองอย่างพร้อมกันภาพมืดลงหนึ่งถึงสองระดับ
//! ไฟล์ที่ถูกขยายจึงดูต่างจากต้นฉบับทั้งภาพ ทั้งที่ภาพเหมือนกัน
use super::Size;
use super::film::Film;
use super::glow::Glow;
use crate::grab::hdr::sdr_pre;
use crate::vencode::dynamic::plan::odd_colors;

/// ภาพกว้างกว่านี้ต่อความสูงคือจอกว้าง แคบกว่า SQUARE คือหนังสี่ต่อสาม
const WIDESCREEN: f64 = 1.7;
const SQUARE: f64 = 1.4;

pub struct Look {
    pub shown: Size,
    /// ตัวกรองต่อท้าย showinfo
    pub filter: String,
    pub notes: Vec<String>,
}

/// ภาพแคบเป็นสี่ต่อสามแต่อีกไฟล์จอกว้าง คือขอบดำซ้ายขวาถูกตัด ไม่ใช่ขอบบนล่าง · หน้าเทียบกับคะแนนตัดสินที่นี่ที่เดียว
pub fn lost_pillars(narrow: f64, wide: f64) -> bool {
    narrow < SQUARE && wide > WIDESCREEN
}

fn aspect(size: Size) -> f64 {
    f64::from(size.width) / f64::from(size.height.max(1))
}

/// ปรับให้เนื้อภาพใหญ่เท่ากัน สัดส่วนเดิม · ไฟล์ที่ตัดขอบดำบนล่างกว้างเท่ากันแล้วเตี้ยกว่า ไม่ยืดให้เต็ม
/// ข้างหนึ่งจอกว้างอีกข้างสี่ต่อสาม คือขอบดำซ้ายขวาถูกตัด จึงปรับที่ความสูงแทน · ต้นฉบับเป็นข้างไหนก็ได้ (BUGS ข้อ 1526)
pub fn fitted(own: Size, base: Size) -> Size {
    let (ours, theirs) = (aspect(own), aspect(base));
    let by_height = lost_pillars(ours, theirs) || lost_pillars(theirs, ours);
    let scaled = |side: u32, to: u32, from: u32| {
        (f64::from(side) * f64::from(to) / f64::from(from.max(1))).round() as u32
    };
    if by_height {
        Size {
            width: scaled(own.width, base.height, own.height),
            height: base.height,
        }
    } else {
        Size {
            width: base.width,
            height: scaled(own.height, base.width, own.width),
        }
    }
}

impl Look {
    /// base ขนาดของต้นฉบับ ไม่มีคือไม่ต้องปรับให้เท่าใคร
    pub fn new(film: &Film, base: Option<Size>, glow: Glow) -> Self {
        let (stored, square) = (film.size(), film.square());
        let shown = base.map_or(square, |base| fitted(square, base));
        let mut notes = vec![];
        if square != stored {
            notes.push(format!(
                "จุดภาพในไฟล์ไม่เป็นจัตุรัส ยืดจาก {stored} เป็น {square} ให้สัดส่วนถูก"
            ));
        }
        if shown != square {
            let grown = shown.width > square.width;
            notes.push(format!(
                "{}จาก {square} เป็น {shown} ด้วย lanczos ให้เท่าต้นฉบับ",
                if grown { "ขยาย" } else { "ย่อ" }
            ));
        }
        if let Some(base) = base.filter(|base| *base != shown) {
            let side = if base.width == shown.width {
                "สูง"
            } else {
                "กว้าง"
            };
            notes.push(format!(
                "ภาพ{side}ไม่เท่าต้นฉบับ {shown} กับ {base} วางกลางตรงกัน"
            ));
        }
        notes.extend(glow.note(film));
        // ชั้นภาพของโปรไฟล์พวกนี้ไม่ใช่สีแบบ HDR10 ต้องใช้ข้อมูล Dolby Vision แปลง ซึ่งตัวถอดที่แนบมาไม่ได้ทำ
        if let Some(why) = odd_colors(&film.info.video.dv) {
            notes.push(format!("{why} สีจึงเพี้ยนจากตอนเล่นบนเครื่องที่รองรับ"));
        }
        Self {
            shown,
            filter: filter(film, shown, glow),
            notes,
        }
    }
}

/// ตัวแปลงสีเป็นตัวเดียวกับภาพเฟรมที่โปรแกรมบันทึก (grab/hdr.rs) รวมไฟล์ที่ไม่ติดป้ายสี
fn filter(film: &Film, shown: Size, glow: Glow) -> String {
    let color = film.color();
    let light = if color.hdr && !glow.is_real() {
        String::new()
    } else {
        sdr_pre(&color)
    };
    let resize = if shown == film.size() {
        String::new()
    } else {
        let Size { width, height } = shown;
        format!(",format=gbrp,zscale=w={width}:h={height}:filter=lanczos")
    };
    format!("{light}format=rgb24{resize},setsar=1,format=rgb24")
}

#[cfg(test)]
#[path = "look_tests.rs"]
mod tests;
