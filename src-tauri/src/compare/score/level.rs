//! ปรับสองข้างให้ขนาด สี และแสงเท่ากันก่อนวัด พร้อมข้อความบอกว่าทำอะไรไป (แผน encode ชั้น 4.2)
//! ขนาดไม่เท่าย่อข้างที่ใหญ่กว่าลงมา ไม่ขยาย ภาพที่ขยายแล้วดูต่างทั้งภาพ · สัดส่วนไม่เท่าคือข้างหนึ่งถูกตัดขอบดำ วัดเฉพาะส่วนที่มีภาพทั้งคู่
//! 🔴 ทั้งสองข้างผ่านตัวแปลงสีตัวเดียวกัน (zscale) ด้วยค่าที่เขียนครบทุกตัว · ให้ ffmpeg เดาเองแล้วภาพ 8 บิตกับ 10 บิตได้สีต่างกันหนึ่งถึงสองระดับ
use super::super::Size;
use super::super::look::lost_pillars;
use super::side::{Light, Paint, Side};
use crate::grab::hdr::{ColorInfo, sdr_pre};

/// สัดส่วนต่างกันไม่เกินนี้คือปัดขนาดให้เป็นเลขคู่ ไม่ใช่ตัดขอบ
const ROUNDING: f64 = 0.006;

/// ข้างหนึ่งมีขอบที่อีกข้างไม่มี
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Trim {
    /// ข้างที่ต้องตัดคือต้นฉบับ
    pub of_base: bool,
    /// ตัดบนล่าง ไม่ใช่ซ้ายขวา
    pub tall: bool,
    /// เหลือเท่านี้ จุดภาพของข้างที่ตัด
    pub kept: Size,
    /// ส่วนที่เหลือเริ่มห่างจากขอบบนหรือซ้ายกี่จุด
    pub skip: u32,
}

/// ทำอะไรกับภาพข้างหนึ่ง
#[derive(Clone, Copy, Debug, Default)]
struct Fit {
    crop: Option<Trim>,
    resize: bool,
}

impl Fit {
    /// ตัดขอบอย่างเดียวที่เลขคู่ สีที่เก็บครึ่งความละเอียดยังอยู่จุดเดิม ไม่ต้องขยายสีแล้วย่อกลับซึ่งทำให้ข้างนี้เสียสีไปข้างเดียว
    fn keeps_colour(self) -> bool {
        let even = |t: Trim| {
            [t.skip, t.kept.width, t.kept.height]
                .iter()
                .all(|n| n.is_multiple_of(2))
        };
        !self.resize && self.crop.is_none_or(even)
    }
}

#[derive(Clone, Debug)]
pub struct Level {
    /// ขนาดที่วัด
    pub size: Size,
    pub light: Light,
    /// ข้างไหนเกิน 8 บิต วัดที่ 16 บิตทั้งคู่
    pub deep: bool,
    pub notes: Vec<String>,
    base: Fit,
    film: Fit,
    /// แปลงต้นฉบับ HDR เป็นภาพธรรมดาก่อน
    tone: bool,
    film_paint: Paint,
}

/// ข้างไหน
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Which {
    Base,
    Film,
}

fn shown(side: &Side) -> f64 {
    f64::from(side.size.width) * side.sar / f64::from(side.size.height.max(1))
}

fn dots(size: Size) -> u64 {
    u64::from(size.width) * u64::from(size.height)
}

/// ข้างไหนถูกตัดขอบ · ตำแหน่งตั้งต้นคือกลางภาพ place.rs หาตำแหน่งจริงให้
pub fn trim(base: &Side, film: &Side) -> Option<Trim> {
    let (a, b) = (base.size, film.size);
    if a == b {
        return None;
    }
    let (wide, narrow) = (shown(base), shown(film));
    let same_dots = (base.sar - film.sar).abs() < 0.01;
    // กว้างเท่ากันแต่สูงไม่เท่า ถูกตัดแน่ แม้ต่างกันไม่กี่จุด
    let clear = same_dots && (a.width == b.width || a.height == b.height);
    if !clear && (wide / narrow - 1.0).abs() <= ROUNDING {
        return None;
    }
    // ขอบซ้ายขวาหายไป เหลือภาพสี่ต่อสาม
    let pillars = lost_pillars(narrow, wide);
    // ต้นฉบับเองเป็นสี่ต่อสาม อีกไฟล์ยังมีขอบดำซ้ายขวา (BUGS ข้อ 1526)
    let extra = lost_pillars(wide, narrow);
    let (of_base, tall) = if pillars || (clear && a.height == b.height && a.width > b.width) {
        (true, false)
    } else if extra || (clear && a.height == b.height) {
        (false, false)
    } else {
        (wide < narrow, true)
    };
    let (big, aim) = if of_base {
        (base, narrow)
    } else {
        (film, wide)
    };
    let Size { width, height } = big.size;
    let kept = if tall {
        let height_left = (f64::from(width) * big.sar / aim).round() as u32;
        Size {
            width,
            height: height_left.clamp(1, height),
        }
    } else {
        let width_left = (f64::from(height) * aim / big.sar).round() as u32;
        Size {
            width: width_left.clamp(1, width),
            height,
        }
    };
    let spare = (width - kept.width) + (height - kept.height);
    Some(Trim {
        of_base,
        tall,
        kept,
        skip: spare / 2,
    })
}

impl Level {
    /// trim จากฟังก์ชันข้างบน ตำแหน่งแก้แล้ว · ทำให้เท่ากันไม่ได้คืนเหตุผล
    pub fn new(base: &Side, film: &Side, trim: Option<Trim>) -> Result<Self, String> {
        let (from, to) = (base.paint.light(), film.paint.light());
        let tone = from.is_hdr() && to == Light::Sdr;
        if from != to && !tone {
            return Err(format!(
                "ต้นฉบับเป็น{} ไฟล์ที่เทียบเป็น{} แสงคนละแบบ ยังวัดเทียบกันไม่ได้",
                from.title(),
                to.title()
            ));
        }
        let mut notes = vec![];
        let own = |of_base: bool| trim.filter(|t| t.of_base == of_base);
        let kept = |side: &Side, of_base| own(of_base).map_or(side.size, |t| t.kept);
        let (a, b) = (kept(base, true), kept(film, false));
        let size = if dots(b) <= dots(a) { b } else { a };
        if let Some(trim) = trim {
            notes.push(trim_note(&trim));
        }
        for (name, own) in [("ต้นฉบับ", a), ("ไฟล์ที่เทียบ", b)]
        {
            if own != size {
                notes.push(format!("ย่อ{name}จาก {own} เป็น {size}"));
            }
        }
        if tone {
            notes.push(format!(
                "แปลงต้นฉบับจาก {} เป็นภาพธรรมดาด้วยสูตรเดียวกับตอนแปลงไฟล์",
                from.title()
            ));
        }
        let seen = if tone {
            Paint::screen()
        } else {
            base.paint.clone()
        };
        // ภาพ RGB ไม่มีตารางสีให้ยืม
        let film_paint = if film.named || !base.named || seen.matrix == "gbr" {
            film.paint.clone()
        } else {
            notes.push("ไฟล์ที่เทียบไม่ได้ติดป้ายสี อ่านสีแบบเดียวกับต้นฉบับ".into());
            Paint {
                full: film.paint.full,
                ..seen.clone()
            }
        };
        if !tone {
            notes.extend(paint_note(&seen, &film_paint));
        }
        Ok(Self {
            size,
            light: to,
            deep: base.deep || film.deep || to.is_hdr(),
            notes,
            base: Fit {
                crop: own(true),
                resize: a != size,
            },
            film: Fit {
                crop: own(false),
                resize: b != size,
            },
            tone,
            film_paint,
        })
    }

    fn part<'a>(&'a self, side: &'a Side, which: Which) -> (Fit, Paint, Option<String>) {
        match which {
            Which::Film => (self.film, self.film_paint.clone(), None),
            Which::Base if self.tone => {
                let color = ColorInfo {
                    transfer: side.paint.transfer.clone(),
                    hdr: true,
                    ..ColorInfo::default()
                };
                let steps = sdr_pre(&color).trim_end_matches(',').to_string();
                (self.base, Paint::screen(), Some(steps))
            }
            Which::Base => (self.base, side.paint.clone(), None),
        }
    }

    /// ตัวกรองที่ได้ภาพ RGB ช่วงเต็ม ของ SSIMULACRA2 กับ Butteraugli
    pub fn rgb(&self, side: &Side, which: Which) -> String {
        let (primaries, transfer) = match self.light {
            Light::Sdr => ("bt709", "bt709"),
            Light::Pq => ("bt2020", "smpte2084"),
            Light::Hlg => ("bt2020", "arib-std-b67"),
        };
        let to = Paint {
            primaries: primaries.into(),
            transfer: transfer.into(),
            ..Paint::screen()
        };
        let (planar, packed) = if self.deep {
            ("gbrp16le", "rgb48le")
        } else {
            ("gbrp", "rgb24")
        };
        let mut steps = self.steps(side, which, &to, "gbrp16le", planar);
        steps.push(format!("format={packed}"));
        steps.join(",")
    }

    /// ตัวกรองที่ได้ภาพ YUV 4:2:0 10 บิต ของตัววัดใน ffmpeg · สีแบบต้นฉบับ
    pub fn yuv(&self, base: &Side, side: &Side, which: Which) -> String {
        let own = if self.tone {
            Paint::screen()
        } else {
            base.paint.clone()
        };
        let to = Paint {
            matrix: match own.matrix.as_str() {
                "gbr" => "bt709".into(),
                _ => own.matrix,
            },
            full: false,
            ..own
        };
        let fit = match which {
            Which::Base => self.base,
            Which::Film => self.film,
        };
        let end = "yuv420p10le";
        let wide = if fit.keeps_colour() {
            end
        } else {
            "yuv444p10le"
        };
        self.steps(side, which, &to, wide, end).join(",")
    }

    /// wide รูปแบบระหว่างตัดกับย่อ ต้องเก็บสีครบทุกจุด ตัดที่เลขคี่ได้โดยสีไม่เลื่อน
    fn steps(&self, side: &Side, which: Which, to: &Paint, wide: &str, end: &str) -> Vec<String> {
        let (fit, from, tone) = self.part(side, which);
        let mut steps: Vec<String> = tone.into_iter().collect();
        // ไม่บอกแล้วภาพที่ติดป้ายสลับเส้นถูกแปลงสีทีละครึ่งภาพ อีกข้างที่ไม่ติดป้ายแปลงทั้งภาพ
        steps.push("setfield=prog".into());
        steps.push(format!(
            "zscale=matrixin={}:rangein={}:primariesin={}:transferin={}:chromalin=left:matrix={}:range={}:primaries={}:transfer={}",
            from.matrix,
            from.range(),
            from.primaries,
            from.transfer,
            to.matrix,
            to.range(),
            to.primaries,
            to.transfer
        ));
        if fit.crop.is_some() || fit.resize {
            steps.push(format!("format={wide}"));
        }
        if let Some(Trim {
            tall, kept, skip, ..
        }) = fit.crop
        {
            let (x, y) = if tall { (0, skip) } else { (skip, 0) };
            let Size { width, height } = kept;
            steps.push(format!("crop={width}:{height}:{x}:{y}:exact=1"));
        }
        if fit.resize {
            let Size { width, height } = self.size;
            steps.push(format!("zscale=w={width}:h={height}:filter=lanczos"));
        }
        steps.push(format!("format={end}"));
        steps
    }
}

fn trim_note(trim: &Trim) -> String {
    let Trim {
        of_base,
        tall,
        kept,
        skip,
    } = trim;
    let (big, small) = if *of_base {
        ("ต้นฉบับ", "ไฟล์ที่เทียบ")
    } else {
        ("ไฟล์ที่เทียบ", "ต้นฉบับ")
    };
    let (edges, from) = if *tall {
        ("บนล่าง", "บน")
    } else {
        ("ซ้ายขวา", "ซ้าย")
    };
    format!("{small}ไม่มีขอบ{edges} วัดเฉพาะ {kept} ของ{big} ห่างจากขอบ{from} {skip} จุด")
}

fn paint_note(base: &Paint, film: &Paint) -> Option<String> {
    if base == film {
        return None;
    }
    let name = |p: &Paint| {
        let range = if p.full {
            "ช่วงเต็ม"
        } else {
            "ช่วงทีวี"
        };
        // แม่สีกับการแปลงแสงที่เหมือนกันไม่ต้องเขียน เหลือเฉพาะที่ต่าง
        let mut parts = vec![p.matrix.clone()];
        if base.primaries != film.primaries {
            parts.push(p.primaries.clone());
        }
        if base.transfer != film.transfer {
            parts.push(p.transfer.clone());
        }
        parts.push(range.into());
        parts.join(" ")
    };
    Some(format!(
        "ป้ายสีไม่เท่ากัน ต้นฉบับ {} ไฟล์ที่เทียบ {} แปลงเป็นสีเดียวกันก่อนวัด",
        name(base),
        name(film)
    ))
}

#[cfg(test)]
#[path = "level_tests.rs"]
mod tests;
