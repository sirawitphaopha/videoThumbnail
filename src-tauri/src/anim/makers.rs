//! คำสั่งของเครื่องมือที่ทำไฟล์แต่ละชนิด (BUGS ข้อ 1113 · รายงานข้อ 10.14.11 14.17.6)
//! GIF ปกติใช้ gifski ซึ่งเลือกสีกับไล่สีเอง · กำหนดจำนวนสีหรือวิธีไล่สีเอง หรือไม่มี gifski ใช้ palettegen กับ paletteuse ของ ffmpeg
//! 🔴 สามกับดักของ gifski ① ไม่บอกความกว้างแล้วภาพใหญ่ถูกย่อเอง ② เกิน 50 เฟรมต่อวินาทีแล้วภาพยืดช้าลง (pace.rs คุม) ③ ไม่บอกตารางสีแล้วภาพเล็กสีเพี้ยน
use crate::vencode::args::words;
use std::path::Path;

use super::feed::Lens;
use super::press::Machine;
use super::roll::{Roll, os};
use super::sizing::Size;
use super::spec::{AnimSpec, Kind, MOST_COLORS};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Maker {
    Gifski,
    Palette,
    Webp,
    Avif,
}

/// ค่าที่ลดได้เมื่อไฟล์ใหญ่เกินที่จำกัด
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Dial {
    /// คุณภาพ หรือจำนวนสีเมื่อทำด้วย Palette
    pub level: u32,
    pub width: u32,
}

impl Maker {
    pub fn of(spec: &AnimSpec, tools: &Path) -> Self {
        match spec.kind {
            Kind::Webp => Self::Webp,
            Kind::Avif => Self::Avif,
            Kind::Gif if wants_palette(spec) || !tools.join("gifski.exe").is_file() => {
                Self::Palette
            }
            Kind::Gif => Self::Gifski,
        }
    }

    /// ค่าเริ่มต้นของตัวที่ลดได้ กับต่ำสุดที่ยังดูรู้เรื่อง · WebP แบบไม่เสียคุณภาพไม่มีคุณภาพให้ลด
    pub fn levels(self, spec: &AnimSpec) -> (u32, u32) {
        let (start, least) = match self {
            Self::Palette => (spec.colors, 32),
            Self::Gifski => (spec.quality, 40),
            Self::Webp if spec.lossless => (spec.quality, spec.quality),
            Self::Webp => (spec.quality, 30),
            Self::Avif => (spec.quality, 25),
        };
        (start, least.min(start))
    }

    /// จำนวนจุดภาพรวมทุกเฟรมที่ทำเสร็จในสองสามวินาทีบนคอมบ้าน เกินนี้ลองแค่บางส่วน · gifski ช้าสุด กว้าง 640 ราว 14 เฟรมต่อวินาที
    pub fn brisk(self) -> u64 {
        match self {
            Self::Gifski => 10_000_000,
            Self::Webp => 14_000_000,
            Self::Palette | Self::Avif => 40_000_000,
        }
    }

    /// ชื่อของค่าที่ลดได้
    pub fn level_name(self) -> &'static str {
        if self == Self::Palette {
            "จำนวนสี"
        } else {
            "คุณภาพ"
        }
    }

    /// เครื่องมือที่ต้องรันตามลำดับ ตัวสุดท้ายเขียนไฟล์ out
    pub fn machines(self, spec: &AnimSpec, roll: &Roll, dial: Dial, out: &Path) -> Vec<Machine> {
        let job = Job {
            spec,
            roll,
            dial,
            size: roll.size.at_width(dial.width, spec.kind),
            out: out.to_string_lossy().into(),
        };
        match self {
            Self::Gifski => vec![job.gifski()],
            Self::Palette => job.palette(),
            Self::Webp => vec![job.webp()],
            Self::Avif => vec![job.avif()],
        }
    }
}

pub fn wants_palette(spec: &AnimSpec) -> bool {
    spec.colors < MOST_COLORS || !spec.dither.is_empty()
}

/// คุณภาพ 1 ถึง 100 เป็น crf 63 ถึง 1 · crf 0 ของ ffmpeg แปลว่าไม่ได้ตั้ง ได้ 35 แทน
fn crf(quality: u32) -> u32 {
    let share = f64::from(100 - quality.min(100)) / 99.0;
    (1.0 + share * 62.0).round().min(63.0) as u32
}

struct Job<'a> {
    spec: &'a AnimSpec,
    roll: &'a Roll,
    dial: Dial,
    size: Size,
    out: String,
}

impl Job<'_> {
    fn lens(&self, pix: &'static str, matrix: Option<&'static str>) -> Lens {
        Lens {
            size: self.size,
            pix,
            matrix,
        }
    }

    fn gifski(&self) -> Machine {
        let quality = self.dial.level;
        let mut args = words("--quiet --y4m-color-override bt709");
        let mut set = |name: &str, value: String| args.extend([format!("--{name}"), value]);
        set("fps", format!("{:.6}", self.roll.rate.fps()));
        set("width", self.size.w.to_string());
        set("height", self.size.h.to_string());
        set("quality", quality.to_string());
        // ปกติสองค่านี้ตามคุณภาพรวม ตั้งต่ำกว่าได้ ลดคุณภาพรวมแล้วต้องลดตาม
        set(
            "motion-quality",
            self.spec.motion.clamp(1, quality).to_string(),
        );
        set(
            "lossy-quality",
            self.spec.lossy.clamp(1, quality).to_string(),
        );
        set("repeat", self.repeats().to_string());
        match self.spec.effort {
            0 => args.push("--fast".into()),
            1 => {}
            _ => args.push("--extra".into()),
        }
        args.extend(["--output".into(), self.out.clone(), "-".into()]);
        Machine {
            tool: "gifski",
            args: os(args),
            lens: self.lens("yuv444p", Some("bt709")),
            y4m: true,
        }
    }

    /// GIF จดว่าเล่นซ้ำอีกกี่รอบ ไม่ใช่เล่นทั้งหมดกี่รอบ · -1 คือไม่จด เล่นรอบเดียว
    fn repeats(&self) -> i32 {
        match self.spec.rounds {
            0 => 0,
            1 => -1,
            n => i32::from(n) - 1,
        }
    }

    /// หาชุดสีจากทุกเฟรมก่อน แล้วค่อยทำไฟล์ · รอบเดียวจบต้องกางทุกเฟรมไว้ในแรม
    fn palette(&self) -> Vec<Machine> {
        const COLORS: &str = "partial-palette.png";
        // ช่องหนึ่งเก็บสีใส ใช้กับจุดที่ไม่เปลี่ยนจากเฟรมก่อน ไฟล์จึงเล็กลงมาก
        let slots = (self.dial.level + 1).min(MOST_COLORS);
        let dither = match self.spec.dither.as_str() {
            "" => "sierra2_4a",
            name => name,
        };
        let lens = self.lens("rgb24", None);
        let find = self.raw(
            &lens,
            &format!("-vf palettegen=max_colors={slots} -frames:v 1 -update 1 {COLORS}"),
        );
        let mut make = self.raw(
            &lens,
            &format!(
                "-i {COLORS} -filter_complex paletteuse=dither={dither}:diff_mode=rectangle -c:v gif -loop {} -f gif",
                self.repeats()
            ),
        );
        make.push(self.out.clone());
        [find, make]
            .map(|args| Machine {
                tool: "ffmpeg",
                args: os(args),
                lens: lens.clone(),
                y4m: false,
            })
            .into()
    }

    fn webp(&self) -> Machine {
        // WebP เก็บสีตาม BT.601 เสมอ ไม่มีป้ายบอกแบบอื่น
        let (lens, how) = if self.spec.lossless {
            (self.lens("bgra", None), "-lossless 1".to_string())
        } else {
            let how = format!("-quality {}", self.dial.level);
            (self.lens("yuv420p", Some("bt601")), how)
        };
        let effort = self.spec.effort.min(6);
        self.whole(
            lens,
            &format!(
                "-c:v libwebp_anim {how} -compression_level {effort} -loop {} -f webp",
                self.spec.rounds
            ),
        )
    }

    fn avif(&self) -> Machine {
        let pix = if self.spec.bits > 8 {
            "yuv420p10le"
        } else {
            "yuv420p"
        };
        let preset = 13 - self.spec.effort.min(13);
        self.whole(
            self.lens(pix, Some("bt709")),
            &format!(
                "-vf setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709 \
                 -c:v libsvtav1 -preset {preset} -crf {} -loop {} -f avif",
                crf(self.dial.level),
                self.spec.rounds
            ),
        )
    }

    fn whole(&self, lens: Lens, how: &str) -> Machine {
        let mut args = self.raw(&lens, how);
        args.push(self.out.clone());
        Machine {
            tool: "ffmpeg",
            args: os(args),
            lens,
            y4m: false,
        }
    }

    /// ffmpeg ที่รับภาพดิบทางท่อ
    fn raw(&self, lens: &Lens, rest: &str) -> Vec<String> {
        let mut args = words("-hide_banner -v error -y -f rawvideo");
        args.extend(["-pix_fmt".into(), lens.pix.into()]);
        args.extend(["-s".into(), format!("{}x{}", self.size.w, self.size.h)]);
        args.extend(["-r".into(), self.roll.rate.to_string()]);
        args.extend(words("-i pipe:0"));
        args.extend(words(rest));
        args
    }
}

#[cfg(test)]
#[path = "makers_tests.rs"]
mod tests;
