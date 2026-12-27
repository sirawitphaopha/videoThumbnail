//! ของที่วาดทับภาพ ซับที่ฝัง โลโก้ ข้อความ และรหัสเวลา (BUGS ข้อ 1074 · รายงานข้อ 7.4.14 18.6.6)
//! ซับตัวหนังสือกับข้อความวาดด้วย libass ตัวเดียวกับ mpv และ Aegisub ฟอนต์ที่ไม่มีอักษรนั้นหาตัวแทนให้เอง ไทยปนญี่ปุ่นจึงขึ้นครบ
//! ภาพ HDR ที่คงสีเดิม สีขาวของซับคือสว่างสุดที่จอทำได้ จ้าจนอ่านไม่ได้ จึงวาดบนผืนใสแล้วลดเหลือ 203 nit ก่อนวาง แบบเดียวกับหน้าเฟรม (grab/hdr.rs)
use super::super::picture::{LogoMark, TextMark};
use super::super::timing::Rational;
use super::shape::{Shape, Size};
use super::{escape, path_value, six_places};

/// ไฟล์กับสตรีมที่ตัววาดต้องใช้ เตรียมไว้ก่อนสร้างคำสั่ง (burn.rs)
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Art {
    pub subs: Option<DrawnSubs>,
    pub images: Option<ImageSubs>,
    /// ไฟล์ .ass ของข้อความที่ผู้ใช้พิมพ์
    pub text: Option<String>,
}

/// ซับตัวหนังสือในไฟล์ .ass
#[derive(Clone, Debug, PartialEq)]
pub struct DrawnSubs {
    pub file: String,
    /// โฟลเดอร์ของฟอนต์ที่แนบในหนัง
    pub fonts: Option<String>,
    /// เวลา 0 ในไฟล์ซับตรงกับวินาทีที่เท่าไหร่ของต้นฉบับ
    pub base: f64,
}

/// ซับภาพ PGS หรือ VobSub
#[derive(Clone, Debug, PartialEq)]
pub struct ImageSubs {
    /// ช่องในกราฟ เช่น 0:3 หรือ 1:0
    pub pad: String,
    /// ไฟล์นำเข้าเพิ่ม ว่างคืออ่านจากไฟล์หลัก
    pub input: Vec<String>,
    pub base: f64,
    /// ขนาดผืนที่ซับวาดไว้ ไม่รู้คือเท่าภาพของหนัง
    pub canvas: Option<(u32, u32)>,
}

/// ภาพที่กำลังวาดทับ
pub(super) struct Easel<'a> {
    pub shape: &'a Shape,
    /// รูปแบบที่ตัววางทับใช้ เช่น yuv420p10
    pub overlay: String,
    /// รูปแบบของผืนโปร่งใสที่เอามาวาง เช่น yuva420p10le
    pub plate: String,
    /// ตารางสีของภาพ ชื่อที่ตัวกรอง scale รู้จัก
    pub matrix: &'static str,
    pub full: bool,
    /// การแปลงแสงของภาพ HDR ที่คงสีเดิม ว่างคือภาพธรรมดา
    pub hdr: &'a str,
    pub rate: Option<Rational>,
    /// เฟรมแรกของไฟล์ใหม่อยู่วินาทีที่เท่าไหร่ของต้นฉบับ
    pub origin: f64,
}

impl Easel<'_> {
    /// ผืนโปร่งใสเป็นรูปแบบสีเดียวกับภาพ พร้อมวางทับ
    fn onto(&self) -> String {
        let mut steps = vec![];
        if !self.hdr.is_empty() {
            steps.push(paper_white(self.hdr));
        }
        let range = if self.full { "pc" } else { "tv" };
        steps.push(format!(
            "scale=out_color_matrix={}:out_range={range}",
            self.matrix
        ));
        steps.push(format!("format={}", self.plate));
        steps.join(",")
    }

    /// ทำงานช่วงหนึ่งด้วยนาฬิกาของไฟล์ซับ แล้วกลับมานาฬิกาของไฟล์ใหม่ · ปัดเป็นหน่วยเวลาก่อนบวก บวกลบแล้วจึงได้เวลาเดิมเป๊ะ
    fn on_time(&self, base: f64, draw: String) -> Vec<String> {
        let ahead = self.origin - base;
        if ahead.abs() < 1e-6 {
            return vec![draw];
        }
        vec![
            format!("setpts=PTS+round({ahead:.6}/TB)"),
            draw,
            format!("setpts=PTS-round({ahead:.6}/TB)"),
        ]
    }

    /// ตัววาดซับ original_size คือขนาดที่เห็นบนจอ ภาพ DVD จุดไม่จัตุรัส ไม่บอกแล้วตัวหนังสือถูกยืด
    fn libass(&self, file: &str, fonts: Option<&str>) -> String {
        let Size { w, h } = self.shape.canvas.on_screen();
        let fonts = fonts.map_or(String::new(), |f| format!(":fontsdir={}", path_value(f)));
        format!(
            "subtitles=filename={}:original_size={w}x{h}{fonts}",
            path_value(file)
        )
    }

    fn drawn(&self, subs: &DrawnSubs) -> Vec<String> {
        let draw = self.libass(&subs.file, subs.fonts.as_deref());
        if self.hdr.is_empty() {
            return self.on_time(subs.base, draw);
        }
        let clear = self.on_time(subs.base, format!("{draw}:alpha=1")).join(",");
        vec![format!(
            "split[scene][blank];[blank]format=rgba,lutrgb=r=0:g=0:b=0:a=0,{clear},{}[lines];[scene][lines]overlay=format={}",
            self.onto(),
            self.overlay
        )]
    }

    /// ซับภาพทั้งผืนย่อให้พอดีภาพที่เหลือ อยู่กลาง · ตัดขอบดำแล้วซับที่วางไว้ในขอบต้องยังอยู่ครบและไม่บี้
    fn images(&self, subs: &ImageSubs) -> String {
        let (whole_w, whole_h) = self.shape.whole.shown();
        let canvas = self.shape.canvas;
        let (shown_w, shown_h) = canvas.shown();
        let zoom = (shown_w / whole_w).min(shown_h / whole_h);
        let fit = (
            (whole_w * zoom / canvas.sar).round() as u32,
            (whole_h * zoom).round() as u32,
        );
        let resize = if subs.canvas == Some(fit) {
            String::new()
        } else {
            format!("scale={}:{}:flags=lanczos,", fit.0.max(2), fit.1.max(2))
        };
        // ผืนซับเปลี่ยนเฉพาะตอนมีซับ ทำให้มีทุกช่องเวลาและไม่มีวันจบ แล้วจบตามภาพ ไม่งั้นได้เฟรมเกินหลังจบเรื่อง (ลองแล้ว)
        let rate = self.rate.unwrap_or(Rational { num: 60, den: 1 });
        let ahead = self.origin - subs.base;
        format!(
            "null[film];[{}]setpts=PTS-round({ahead:.6}/TB),{resize}format=rgba,{},fps=fps={rate}:round=up,tpad=stop=-1:stop_mode=clone[plate];\
             [film][plate]overlay=x=(W-w)/2:y=(H-h)/2:shortest=1:format={}",
            subs.pad,
            self.onto(),
            self.overlay
        )
    }

    fn logo(&self, logo: &LogoMark) -> String {
        let canvas = self.shape.canvas;
        let part = if logo.size.is_finite() && logo.size > 0.0 {
            logo.size.min(100.0) / 100.0
        } else {
            0.1
        };
        let w = (canvas.w * part).round().max(2.0);
        let alpha = if logo.alpha.is_finite() {
            logo.alpha.clamp(0.0, 1.0)
        } else {
            1.0
        };
        let (x, y) = self.corner(&logo.corner, "w", "h");
        format!(
            "null[shot];movie=filename={},format=rgba,scale={w}:round({w}*{}/a):flags=lanczos,setsar=1,colorchannelmixer=aa={},{}[logo];\
             [shot][logo]overlay=x={x}:y={y}:format={}",
            path_value(logo.path.trim()),
            six_places(canvas.sar),
            six_places(alpha),
            self.onto(),
            self.overlay
        )
    }

    /// ตำแหน่งของของขนาด w กับ h เว้นขอบสามในร้อยของด้านสั้น
    fn corner(&self, corner: &str, w: &str, h: &str) -> (String, String) {
        let canvas = self.shape.canvas;
        let edge = (canvas.w.min(canvas.h) * 0.03).round();
        let side = |all: &str, own: &str, first: bool| {
            if first {
                six_places(edge)
            } else {
                format!("{all}-{own}-{}", six_places(edge))
            }
        };
        if corner == "center" {
            return (format!("(W-{w})/2"), format!("(H-{h})/2"));
        }
        (
            side("W", w, corner.ends_with('l')),
            side("H", h, corner.starts_with('t')),
        )
    }

    /// เวลาในต้นฉบับ ชั่วโมงถึงมิลลิวินาที เดินไปกับภาพ
    fn timecode(&self, mark: &TextMark) -> String {
        let size = self.letter(mark);
        let (x, y) = self.corner(&mark.corner, "tw", "th");
        // มีข้อความด้วย รหัสเวลาอยู่ถัดเข้ามาหนึ่งบรรทัด
        let y = match (mark.value.trim().is_empty(), mark.corner.starts_with('b')) {
            (true, _) => y,
            (_, true) => format!("{y}-{}", six_places((size * 1.3).round())),
            _ => format!("{y}+{}", six_places((size * 1.3).round())),
        };
        let clock = format!("%{{pts:hms:{:.6}}}", self.origin);
        // ตัวเลขกว้างเท่ากันทุกตัว รหัสเวลาไม่ขยับไปมา
        let font = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
        format!(
            "drawtext=fontfile={}:text={}:fontsize={}:fontcolor={}:borderw={}:bordercolor=black:x={}:y={}",
            path_value(&format!("{font}\\Fonts\\consola.ttf")),
            escape(&clock),
            six_places(size),
            ink(self.hdr),
            six_places((size / 14.0).round().max(1.0)),
            x.replace('W', "w"),
            y.replace('H', "h"),
        )
    }

    fn letter(&self, mark: &TextMark) -> f64 {
        letter(mark, self.shape.canvas.h)
    }

    pub fn steps(
        &self,
        art: &Art,
        logo: Option<&LogoMark>,
        text: Option<&TextMark>,
    ) -> Vec<String> {
        let mut steps = vec![];
        if let Some(subs) = &art.subs {
            steps.extend(self.drawn(subs));
        }
        if let Some(subs) = &art.images {
            steps.push(self.images(subs));
        }
        if let Some(logo) = logo {
            steps.push(self.logo(logo));
        }
        if let Some(file) = &art.text {
            steps.push(self.libass(file, None));
        }
        if let Some(mark) = text.filter(|t| t.timecode) {
            steps.push(self.timecode(mark));
        }
        steps
    }
}

/// ความสูงตัวหนังสือเป็นจุดภาพ
pub fn letter(mark: &TextMark, height: f64) -> f64 {
    let part = if mark.size.is_finite() && mark.size > 0.0 {
        mark.size.min(50.0)
    } else {
        5.0
    };
    (height * part / 100.0).round().max(8.0)
}

/// สีขาวของตัวหนังสือที่เขียนลงภาพตรง ๆ · ภาพ HDR ใช้ค่าที่จอแสดงราว 203 nit
pub fn ink(hdr: &str) -> &'static str {
    match hdr {
        "" => "0xFFFFFF",
        "arib-std-b67" => "0xBFBFBF",
        _ => "0x949494",
    }
}

/// สี sRGB บนผืนโปร่งใสเป็นค่าของภาพ HDR ที่ความสว่างขาวมาตรฐาน · สูตรเดียวกับ sub_px ของ grab/hdr.rs
fn paper_white(transfer: &str) -> String {
    let light = "65535*if(lte(val/65535,0.04045),val/65535/12.92,pow((val/65535+0.055)/1.055,2.4))";
    let signal = if transfer == "arib-std-b67" {
        "65535*if(lte(val/65535*0.26496,1/12),sqrt(3*val/65535*0.26496),0.17883277*log(12*val/65535*0.26496-0.28466892)+0.55991073)"
    } else {
        "65535*pow((0.8359375+18.8515625*pow(val/65535*0.0203,0.1593017578125))/(1+18.6875*pow(val/65535*0.0203,0.1593017578125)),78.84375)"
    };
    let each = |e: &str| {
        let e = escape(e);
        format!("lutrgb=r={e}:g={e}:b={e}")
    };
    format!(
        "format=rgba64le,{},colorchannelmixer=0.6274:0.3293:0.0433:0:0.0691:0.9195:0.0114:0:0.0164:0.0880:0.8956,{}",
        each(light),
        each(signal)
    )
}

#[cfg(test)]
#[path = "draw_tests.rs"]
mod tests;
