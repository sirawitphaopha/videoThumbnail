//! ตัวกรองภาพก่อนเข้ารหัส ต่อกันเป็นกราฟของ ffmpeg (BUGS ข้อ 1068 1074 · รายงานข้อ 7.4 8.2 12.11 18.6)
//! shape.rs ทรงภาพ · pace.rs จำนวนเฟรม · clean.rs ทำความสะอาด · color.rs สี · draw.rs ซับ โลโก้ ข้อความ
//! ลำดับ แก้สลับเส้นหรือคืนฟิล์ม → แก้บล็อก → ตัดขอบ → ลบเฟรมซ้ำ → กันสั่น นอยส์ → แปลง HDR (ตัวที่ทำได้แค่ 8 บิตอยู่หลังแปลง) → หมุน → สัดส่วนกับย่อ
//! → สีเป็นขั้น คม สี LUT → เฟรมเรต → ซับ โลโก้ ข้อความ → เข้าออกจอดำ → เติมขอบ → รูปแบบภาพ → ป้ายสี
//! สองที่ต่างจากที่ตกลงไว้ แก้บล็อกมาก่อนตัดขอบเพราะรอยต่อบล็อกนับจากมุมภาพเดิม · เฟรมเรตมาก่อนซับเพราะตัวแทรกเฟรมทำตัวหนังสือบิด
//! 🔴 ปิดทุกตัวแล้วกราฟต้องเหมือนก่อนมีตัวกรองทุกตัวอักษร · ภาพตัวอย่างกับการลองคาดขนาดใช้กราฟเดียวกับตอนแปลงจริง ต่างแค่ Clock.lead
use crate::vencode::choice::Hdr;
use std::path::Path;

use super::codecs::Format;
use super::picture::{Borders, PictureSpec};
use super::source::VideoTrack;
use super::spec::VideoSpec;

mod clean;
mod color;
mod draw;
mod pace;
mod shape;

pub use draw::{Art, DrawnSubs, ImageSubs, ink, letter};
pub use pace::{NNEDI_WEIGHTS, Pace};
pub use shape::Size;

/// นาฬิกาของภาพที่ป้อนเข้าตัวกรอง หน่วยวินาที
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Clock {
    /// เฟรมแรกของไฟล์ใหม่อยู่ตรงไหนของต้นฉบับ นับจากต้นไฟล์
    pub origin: f64,
    /// ภาพที่ป้อนเริ่มหลังเฟรมแรกของไฟล์ใหม่เท่าไหร่ · แปลงจริงเป็น 0 ภาพตัวอย่างกับการลองคาดขนาดเริ่มกลางเรื่อง
    pub lead: f64,
    /// ไฟล์ใหม่ยาวเท่าไหร่
    pub secs: f64,
}

/// ภาพของต้นฉบับไปอยู่ตรงไหนในไฟล์ใหม่
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Placed {
    /// ส่วนที่ถูกตัดออก จุดภาพของต้นฉบับหลังหมุนตามป้าย
    pub gone: Borders,
    /// ย่อเหลือกี่เท่า กว้างกับสูง
    pub scale: [f64; 2],
    /// ขอบที่เติม จุดภาพของไฟล์ใหม่
    pub pad: Borders,
}

/// ภาพของงานหนึ่ง กับทุกค่าที่ทำให้มันเปลี่ยน
#[derive(Clone, Copy)]
pub struct Picture<'a> {
    pub video: &'a VideoSpec,
    pub spec: &'a PictureSpec,
    pub crop: Option<Borders>,
    /// มีซับที่จะฝัง
    pub burns: bool,
    pub src: &'a VideoTrack,
    pub format: &'a Format,
}

impl Picture<'_> {
    /// ขนาดภาพของไฟล์ใหม่
    pub fn size(&self) -> Size {
        self.shape().size
    }

    fn shape(&self) -> shape::Shape {
        shape::shape(self.spec, self.crop, self.src, self.format)
    }

    pub fn pace(&self) -> Pace {
        Pace::of(&self.spec.filters, self.src)
    }

    /// แปลงเป็นภาพธรรมดาจริงไหม ต้นฉบับไม่ใช่ HDR ไม่ต้องทำอะไร
    pub fn makes_sdr(&self) -> bool {
        self.video.hdr == Hdr::Sdr && self.src.is_hdr()
    }

    /// ช่วงของกราฟที่แปลง HDR เป็นภาพธรรมดา ว่างคือไม่ได้แปลง
    pub fn sdr_steps(&self) -> String {
        if self.makes_sdr() {
            color::to_sdr(self.src, self.format).join(",")
        } else {
            String::new()
        }
    }

    /// ค่าของจุดภาพหรือจำนวนเฟรมต่างจากต้นฉบับได้ · ใช้ตัดสินว่าเทียบทุกจุดกับต้นฉบับได้ไหม
    pub fn touched(&self) -> bool {
        self.makes_sdr() || self.shape().any() || self.burns || self.spec.filters.any()
    }

    /// สัดส่วนบนจอเพี้ยนกี่เปอร์เซ็นต์เพราะปัดเป็นเลขคู่
    pub fn stretch(&self) -> f64 {
        shape::stretch(self.spec, &self.shape())
    }

    /// ส่วนของต้นฉบับที่ไม่เหลือในไฟล์ใหม่ · หมุนหรือกลับด้านแล้วเทียบตำแหน่งกับต้นฉบับไม่ได้ ได้ None
    pub fn cut_away(&self) -> Option<Borders> {
        let turned = self.spec.filters.rotate != 0 || !self.spec.filters.flip.is_empty();
        let gone = self.shape().gone;
        (!turned && gone.any()).then_some(gone)
    }

    /// ใช้แก้ตำแหน่งที่จดไว้ในข้อมูลของภาพ เช่นขอบดำของ Dolby Vision
    pub fn placed(&self) -> Placed {
        let s = self.shape();
        let left = |whole: f64, gone: u32| (whole - f64::from(gone)).max(1.0);
        Placed {
            scale: [
                s.canvas.w / left(s.whole.w, s.gone.across()),
                s.canvas.h / left(s.whole.h, s.gone.down()),
            ],
            gone: s.gone,
            pad: self.spec.filters.pad,
        }
    }

    /// ความกว้างของหนึ่งจุดภาพเทียบกับความสูงในไฟล์ใหม่ · DVD ไม่เท่ากัน
    pub fn pixel_ratio(&self) -> f64 {
        self.shape().canvas.sar
    }

    /// ผืนที่ซับกับข้อความวาดลง ขนาดที่เห็นบนจอ ยังไม่รวมขอบที่เติม
    pub fn canvas(&self) -> Size {
        self.shape().canvas.on_screen()
    }

    /// ภาพก่อนตัดขอบ จุดภาพของต้นฉบับหลังหมุนตามป้าย
    pub fn whole(&self) -> Size {
        let whole = self.shape().whole;
        Size {
            w: whole.w as u32,
            h: whole.h as u32,
        }
    }

    /// การแปลงแสงของภาพตอนวาดทับ ว่างคือภาพธรรมดา
    pub fn light(&self) -> &str {
        let hdr = self.src.is_hdr() && !self.makes_sdr();
        if hdr { &self.src.transfer } else { "" }
    }

    /// ตัวกรองที่ทำให้ภาพเกิน 8 บิตเหลือ 8 บิต
    pub fn eight_bit_only(&self) -> Vec<&'static str> {
        clean::eight_bit_only(&self.spec.filters)
    }

    /// กราฟทั้งชุด · tools คือโฟลเดอร์เครื่องมือ
    pub fn graph(&self, clock: Clock, art: &Art, tools: &Path) -> String {
        let (f, v) = (&self.spec.filters, self.src);
        let shape = self.shape();
        let mut steps = vec![start(clock.lead)];
        steps.extend(self.turn_rgb());
        steps.extend(pace::scan(f, v, tools));
        steps.extend(clean::deblock(f));
        steps.extend(shape.crop.clone());
        steps.extend(pace::dedup(f, v));
        steps.extend(clean::around(f, self.sdr_steps()));
        steps.extend(shape.turn.iter().cloned());
        steps.extend(shape.fit.iter().cloned());
        steps.extend(self.painted(&shape, clock, art));
        steps.extend(self.fades(clock));
        steps.extend(shape.pad.clone());
        steps.push(format!("format={}", self.format.pix));
        steps.extend(color::relabel(&self.video.color));
        steps.join(",")
    }

    /// ช่วงที่แตะสีกับวาดทับ · ต้องรู้บิตกับตารางสีของภาพแน่นอนก่อนเข้า
    fn painted(&self, shape: &shape::Shape, clock: Clock, art: &Art) -> Vec<String> {
        let (f, v) = (&self.spec.filters, self.src);
        // ภาพ 8 บิตที่จะเก็บเป็น 10 บิต ยกบิตก่อนเกลี่ยสี ไม่งั้นที่เกลี่ยมาถูกปัดทิ้ง
        let bits = if self.makes_sdr() {
            self.format.bits
        } else {
            v.bits.max(self.format.bits)
        };
        let chroma = if self.makes_sdr() {
            &self.format.chroma
        } else {
            &v.chroma
        };
        let pix = planar(bits, chroma);
        let mut tone = clean::finish(f);
        tone.extend(color::adjust(
            &f.color,
            &f.lut,
            color::Tone {
                pix: &pix,
                bits,
                full: self.full(),
            },
        ));
        if !tone.is_empty() {
            tone.insert(0, format!("format={pix}"));
        }
        let known = self.makes_sdr() || self.turned_rgb().is_some();
        let unknown = color::missing_matrix(v).filter(|_| !known);
        let easel = draw::Easel {
            shape,
            overlay: overlay_format(self.format),
            plate: plate_format(self.format),
            matrix: self.matrix(unknown),
            full: self.full(),
            hdr: self.light(),
            rate: self.pace().grid,
            origin: clock.origin,
        };
        let drawn = easel.steps(art, f.logo.as_ref(), f.text.as_ref());
        let guess = unknown.filter(|_| !(tone.is_empty() && drawn.is_empty()));
        let mut steps = vec![];
        // ไฟล์ไม่ติดป้ายตารางสี ffmpeg ใช้ BT.601 เสมอ สีของซับกับ LUT จะเพี้ยนบนภาพ HD · บอกระหว่างทำแล้วเอาป้ายออก
        steps.extend(guess.map(|m| format!("setparams=colorspace={m}")));
        steps.extend(tone);
        steps.extend(pace::frame_rate(f, v));
        steps.extend(drawn);
        steps.extend(guess.map(|_| "setparams=colorspace=unknown".to_string()));
        steps
    }

    /// ชื่อตารางสีที่ตัวกรอง scale รู้จัก
    fn matrix(&self, guess: Option<&'static str>) -> &'static str {
        if self.makes_sdr() {
            return "bt709";
        }
        match guess.or(self.turned_rgb()).unwrap_or(&self.src.matrix) {
            "bt2020nc" | "bt2020c" => "bt2020",
            "smpte170m" | "bt470bg" => "bt601",
            "smpte240m" => "smpte240m",
            "fcc" => "fcc",
            _ => "bt709",
        }
    }

    /// ค่อย ๆ สว่างจากจอดำและมืดลง เฟรมแรกกับเฟรมสุดท้ายดำสนิท (ข้อ 8.2.6)
    fn fades(&self, clock: Clock) -> Vec<String> {
        let f = &self.spec.filters;
        let long = |v: f64| Some(v).filter(|v| v.is_finite() && *v > 0.0);
        let mut steps = vec![];
        if let Some(d) = long(f.fade_in) {
            steps.push(format!("fade=t=in:st=0:d={}", six_places(d)));
        }
        if let Some(d) = long(f.fade_out) {
            let frame = 1.0 / self.pace().avg.max(1.0);
            let from = (clock.secs - d - frame).max(0.0);
            steps.push(format!("fade=t=out:st={from:.6}:d={}", six_places(d)));
        }
        steps
    }
}

/// ป้ายกับตารางสีของภาพที่ออกจากกราฟ
impl<'a> Picture<'a> {
    /// ตารางที่ใช้แปลงต้นฉบับ RGB เป็น YUV ไม่ได้แปลงได้ None · FFV1 เก็บ RGB ได้ตรงตัว และขั้นแปลง HDR มีตารางของมันเอง
    pub fn turned_rgb(self) -> Option<&'static str> {
        let turns = self.src.chroma == "rgb" && self.format.chroma != "rgb" && !self.makes_sdr();
        turns.then(|| color::rgb_matrix(self.src, &self.video.color.matrix))
    }

    /// ป้ายตารางสีของภาพที่ออกจากกราฟ ว่างคือไม่รู้
    pub fn matrix_label(self) -> &'a str {
        let typed = self.video.color.matrix.as_str();
        match self.turned_rgb() {
            _ if !typed.is_empty() => typed,
            _ if self.makes_sdr() => "bt709",
            Some(matrix) => matrix,
            None => &self.src.matrix,
        }
    }

    /// ป้ายช่วงค่าของภาพที่ออกจากกราฟ tv หรือ pc ว่างคือไม่รู้
    pub fn range_label(self) -> &'a str {
        let typed = self.video.color.range.as_str();
        if !typed.is_empty() {
            typed
        } else if self.makes_sdr() || self.turned_rgb().is_some() {
            "tv"
        } else {
            &self.src.range
        }
    }

    /// ค่าดำถึงขาวเต็มช่วงระหว่างแตะสี · ภาพ YUV ป้ายที่ผู้ใช้ตั้งไม่ได้แปลงค่า จึงดูจากต้นฉบับ
    fn full(self) -> bool {
        if self.turned_rgb().is_some() {
            self.range_label() == "pc"
        } else {
            self.src.range == "pc" && !self.makes_sdr()
        }
    }

    /// แปลง RGB เป็น YUV ก่อนตัวกรองอื่น ตัวกรองกับป้ายถัดไปจะได้รู้ตารางสีแน่นอน
    fn turn_rgb(self) -> Option<String> {
        let matrix = self.turned_rgb()?;
        let pix = planar(self.src.bits.max(self.format.bits), "444");
        let range = self.range_label();
        Some(format!(
            "scale=out_color_matrix={matrix}:out_range={range},format={pix}"
        ))
    }
}

/// ภาพในไฟล์ชั่วคราวเริ่มที่ 0 เสมอ เวลาเริ่มจริงของภาพใส่คืนตอนรวมไฟล์ (mux.rs)
fn start(lead: f64) -> String {
    if lead == 0.0 {
        "setpts=PTS-STARTPTS".into()
    } else {
        format!("setpts=round(PTS-STARTPTS+{lead:.6}/TB)")
    }
}

/// รูปแบบภาพ YUV แบบแยกแผ่น เช่น yuv420p10le · สีแบบที่ตัวกรองส่วนใหญ่ไม่รับใช้ 4:4:4 แทน
fn planar(bits: u8, chroma: &str) -> String {
    let chroma = match chroma {
        "420" | "422" => chroma,
        "gray" => "420",
        _ => "444",
    };
    match bits {
        0..=8 => format!("yuv{chroma}p"),
        9 | 10 => format!("yuv{chroma}p10le"),
        _ => format!("yuv{chroma}p12le"),
    }
}

/// รูปแบบที่ overlay ใช้ เป็นชื่อเฉพาะของมันเอง 8 บิตไม่มี p · ไม่บอกแล้วภาพ 10 บิตลดเหลือ 8
fn overlay_format(format: &Format) -> String {
    let depth = if format.bits > 8 { "p10" } else { "" };
    format!("yuv{}{depth}", overlay_chroma(format))
}

/// ผืนโปร่งใสที่วางบนภาพรูปแบบข้างบน
fn plate_format(format: &Format) -> String {
    let depth = if format.bits > 8 { "10le" } else { "" };
    format!("yuva{}p{depth}", overlay_chroma(format))
}

fn overlay_chroma(format: &Format) -> &str {
    match format.chroma.as_str() {
        "422" | "444" => &format.chroma,
        _ => "420",
    }
}

/// ค่าในคำสั่งตัวกรอง ffmpeg ถอดสองชั้น ชั้นค่าของตัวเลือกแล้วชั้นกราฟ จึงใส่ \ สองรอบ
pub fn escape(value: &str) -> String {
    let guard = |text: &str, special: &str| {
        let mut out = String::with_capacity(text.len() + 8);
        for c in text.chars() {
            if special.contains(c) {
                out.push('\\');
            }
            out.push(c);
        }
        out
    };
    guard(&guard(value, "\\':"), "\\'[],;")
}

/// ที่อยู่ไฟล์ในตัวกรอง ใช้ / แทน \
pub fn path_value(path: &str) -> String {
    escape(&path.replace('\\', "/"))
}

/// เลขที่ไม่มีทศนิยมเขียนแบบไม่มีจุด ทศนิยมเหลือไม่เกินหกตำแหน่ง
fn six_places(v: f64) -> String {
    let text = format!("{v:.6}");
    text.trim_end_matches('0').trim_end_matches('.').to_string()
}

#[cfg(test)]
mod effect_tests;
#[cfg(test)]
mod real_tests;
#[cfg(test)]
mod tests;
