//! ทรงของภาพ ตัดขอบ หมุน สัดส่วน ย่อ และเติมขอบ (BUGS ข้อ 1068 1074 · รายงานข้อ 7.4.1 ถึง 7.4.3 12.11 18.6.5)
//! 🔴 ไม่ขยายภาพนอกจากผู้ใช้เปิดเอง ด้านที่เลือกคือด้านสั้น วิดีโอแนวตั้งจึงใช้เลขเดียวกับแนวนอน
use super::super::codecs::Format;
use super::super::picture::{Borders, PictureSpec};
use super::super::source::VideoTrack;
use crate::vencode::choice::Fit;

/// ขนาดภาพที่คำนวณแล้ว หน่วยจุดภาพ
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Size {
    pub w: u32,
    pub h: u32,
}

impl Size {
    pub fn short(self) -> u32 {
        self.w.min(self.h)
    }
}

/// ขนาดภาพกับอัตราส่วนจุดภาพ ตามที่ตัวกรองเห็นหลังหมุนตามป้าย
#[derive(Clone, Copy, Debug)]
pub(super) struct Frame {
    pub w: f64,
    pub h: f64,
    /// ความกว้างของหนึ่งจุดเทียบกับความสูง
    pub sar: f64,
}

impl Frame {
    pub fn of(v: &VideoTrack) -> Self {
        let sar = v
            .sar
            .split_once(':')
            .and_then(|(a, b)| Some(a.parse::<f64>().ok()? / b.parse::<f64>().ok()?))
            .filter(|s| s.is_finite() && *s > 0.0)
            .unwrap_or(1.0);
        let upright = Self {
            w: f64::from(v.width),
            h: f64::from(v.height),
            sar,
        };
        if v.rotation.rem_euclid(180) == 90 {
            upright.on_its_side()
        } else {
            upright
        }
    }
    fn on_its_side(self) -> Self {
        Self {
            w: self.h,
            h: self.w,
            sar: 1.0 / self.sar,
        }
    }
    fn square(self) -> bool {
        (self.sar - 1.0).abs() < 1e-6
    }
    /// ขนาดที่เห็นบนจอ
    pub fn shown(self) -> (f64, f64) {
        (self.w * self.sar, self.h)
    }
    /// ขนาดที่เห็นบนจอ ปัดเป็นจุดเต็ม
    pub fn on_screen(self) -> Size {
        let (w, h) = self.shown();
        Size {
            w: w.round() as u32,
            h: h.round() as u32,
        }
    }
    /// ตัดจนไม่เหลือภาพ problems.rs ไม่ให้เริ่ม ที่นี่แค่ไม่ให้เลขติดลบ
    fn without(self, b: Borders) -> Self {
        Self {
            w: (self.w - f64::from(b.across())).max(2.0),
            h: (self.h - f64::from(b.down())).max(2.0),
            ..self
        }
    }
}

/// เลขคู่ที่ไม่เกินค่าที่ให้
fn even_down(v: f64) -> u32 {
    ((v / 2.0 + 1e-6).floor() as u32 * 2).max(2)
}

/// เลขคู่ที่ใกล้สุด
fn even(v: f64) -> u32 {
    ((v / 2.0).round() as u32 * 2).max(2)
}

/// 9:16 เป็นความกว้างต่อความสูง
fn ratio(text: &str) -> Option<f64> {
    let (a, b) = text.split_once(':')?;
    let r = a.trim().parse::<f64>().ok()? / b.trim().parse::<f64>().ok()?;
    (r.is_finite() && r > 0.05 && r < 20.0).then_some(r)
}

/// ทรงของภาพทุกขั้น จากต้นฉบับถึงไฟล์ใหม่
pub(super) struct Shape {
    /// ภาพก่อนตัดขอบ
    pub whole: Frame,
    /// ภาพที่ตัวกรองหลังย่อเห็น ยังไม่เติมขอบ
    pub canvas: Frame,
    /// ส่วนของต้นฉบับที่ถูกตัดออกทั้งหมด รวมที่ตัดให้ได้สัดส่วน
    pub gone: Borders,
    /// ขนาดของไฟล์ใหม่
    pub size: Size,
    pub crop: Option<String>,
    pub turn: Vec<String>,
    pub fit: Vec<String>,
    pub pad: Option<String>,
}

impl Shape {
    /// มีขั้นไหนแตะภาพไหม
    pub fn any(&self) -> bool {
        self.crop.is_some() || !self.turn.is_empty() || !self.fit.is_empty() || self.pad.is_some()
    }
}

pub(super) fn shape(
    p: &PictureSpec,
    crop: Option<Borders>,
    v: &VideoTrack,
    format: &Format,
) -> Shape {
    let whole = Frame::of(v);
    let crop = crop.filter(|b| b.any());
    let kept = crop.map_or(whole, |b| whole.without(b));
    let f = &p.filters;
    let turned = if f.rotate % 180 == 90 {
        kept.on_its_side()
    } else {
        kept
    };
    let plan = plan(p, turned, format);
    let mut gone = crop.unwrap_or_default();
    if let Some(cut) = plan.gone {
        gone.top += cut.top;
        gone.bottom += cut.bottom;
        gone.left += cut.left;
        gone.right += cut.right;
    }
    let pad = f.pad;
    let size = Size {
        w: plan.size.w + pad.across(),
        h: plan.size.h + pad.down(),
    };
    Shape {
        whole,
        canvas: Frame {
            w: f64::from(plan.size.w),
            h: f64::from(plan.size.h),
            sar: plan.sar,
        },
        gone,
        size,
        crop: crop.map(|b| format!("crop={}:{}:{}:{}", kept.w, kept.h, b.left, b.top)),
        turn: turn(f.rotate, &f.flip, v),
        fit: plan.steps,
        pad: pad
            .any()
            .then(|| format!("pad={}:{}:{}:{}", size.w, size.h, pad.left, pad.top)),
    }
}

/// หมุนตามเข็มแล้วกลับด้าน · สี 4:2:2 ตั้งฉากแล้วเป็นแบบที่ไม่มีชื่อ ต้องขยายสีเป็น 4:4:4 ก่อน
fn turn(rotate: u32, flip: &str, v: &VideoTrack) -> Vec<String> {
    let mut steps: Vec<String> = vec![];
    if rotate % 180 == 90 && v.chroma == "422" {
        steps.push(format!("format={}", super::planar(v.bits, "444")));
    }
    match rotate {
        90 => steps.push("transpose=clock".into()),
        180 => steps.extend(["hflip".into(), "vflip".into()]),
        270 => steps.push("transpose=cclock".into()),
        _ => {}
    }
    match flip {
        "h" => steps.push("hflip".into()),
        "v" => steps.push("vflip".into()),
        _ => {}
    }
    steps
}

/// ภาพหลังจัดสัดส่วนกับย่อ พร้อมตัวกรองที่พาไปถึง
struct Plan {
    size: Size,
    sar: f64,
    steps: Vec<String>,
    /// ที่ตัดให้ได้สัดส่วน
    gone: Option<Borders>,
}

/// วิธีย่อที่ ffmpeg รู้จัก ไม่รู้จักใช้ lanczos
fn scale(s: Size, scaler: &str) -> String {
    let how = match scaler {
        "bicubic" | "spline" | "bilinear" | "area" => scaler,
        _ => "lanczos",
    };
    format!("scale={}:{}:flags={how}", s.w, s.h)
}

/// ด้านสั้นที่ใช้จริง ไม่เกินของเดิมนอกจากผู้ใช้เปิดให้ขยาย
fn limit(p: &PictureSpec, natural: f64) -> f64 {
    match f64::from(p.short) {
        0.0 => natural,
        short if p.filters.enlarge => short,
        short => short.min(natural),
    }
}

/// ขนาดของสัดส่วนที่ต้องการเมื่อรู้ด้านสั้น
fn with_short(ratio: f64, short: f64) -> Size {
    if ratio < 1.0 {
        Size {
            w: even(short),
            h: even(short / ratio),
        }
    } else {
        Size {
            w: even(short * ratio),
            h: even(short),
        }
    }
}

fn plan(p: &PictureSpec, f: Frame, format: &Format) -> Plan {
    let (sw, sh) = f.shown();
    if let Some(r) = ratio(&p.aspect) {
        return match &p.aspect_fit {
            Fit::Pad | Fit::Blur => fit_inside(p, f, r, format),
            _ => crop_to(p, f, r),
        };
    }
    let natural = sw.min(sh);
    let short = limit(p, natural);
    if (short - natural).abs() > 1e-6 {
        let size = with_short(sw / sh, short);
        return Plan {
            size,
            sar: 1.0,
            steps: vec![scale(size, &p.filters.scaler), "setsar=1".into()],
            gone: None,
        };
    }
    let kept = Size {
        w: f.w as u32,
        h: f.h as u32,
    };
    // สีที่เก็บครึ่งความละเอียดต้องใช้ด้านเป็นเลขคู่ · ตัดจุดสุดท้ายทิ้ง ไม่ย่อภาพ · 4:4:4 กับ FFV1 ไม่ต้องตัด
    let halved = matches!(format.chroma.as_str(), "420" | "422");
    if halved && (kept.w % 2 == 1 || kept.h % 2 == 1) {
        let size = Size {
            w: even_down(f.w),
            h: even_down(f.h),
        };
        return Plan {
            size,
            sar: f.sar,
            steps: vec![format!("crop={}:{}:0:0", size.w, size.h)],
            gone: None,
        };
    }
    Plan {
        size: kept,
        sar: f.sar,
        steps: vec![],
        gone: None,
    }
}

/// ตัดข้างหรือบนล่างให้ได้สัดส่วน แล้วย่อ · ไม่ได้เลือกส่วนคือเอากลางภาพ
fn crop_to(p: &PictureSpec, f: Frame, r: f64) -> Plan {
    // หน่วยเป็นจุดภาพของต้นฉบับ
    let w = f.w.min(f.h * r / f.sar);
    let h = f.h.min(f.w * f.sar / r);
    let cut = Size {
        w: even_down(w),
        h: even_down(h),
    };
    let part = p.filters.aspect_x;
    let part = if part.is_finite() {
        part.clamp(0.0, 1.0)
    } else {
        0.5
    };
    let at = |whole: f64, kept: u32| {
        let free = (whole - f64::from(kept)).max(0.0);
        ((free * part / 2.0).round() * 2.0).min(free) as u32
    };
    let (x, y) = (at(f.w, cut.w), at(f.h, cut.h));
    let centered = (part - 0.5).abs() < 1e-9;
    let mut steps = vec![if centered {
        format!("crop={}:{}", cut.w, cut.h)
    } else {
        format!("crop={}:{}:{x}:{y}", cut.w, cut.h)
    }];
    let natural = (w * f.sar).min(h);
    let short = limit(p, natural);
    let size = if f.square() && (short - natural).abs() < 1e-6 {
        cut
    } else {
        with_short(r, short)
    };
    if size != cut {
        steps.push(scale(size, &p.filters.scaler));
    }
    if !f.square() {
        steps.push("setsar=1".into());
    }
    Plan {
        size,
        sar: 1.0,
        steps,
        gone: Some(Borders {
            top: y,
            bottom: (f.h as u32).saturating_sub(y + cut.h),
            left: x,
            right: (f.w as u32).saturating_sub(x + cut.w),
        }),
    }
}

/// ภาพเต็มวางกลางผืนใหม่ พื้นหลังดำหรือเป็นภาพเดียวกันแบบเบลอ
fn fit_inside(p: &PictureSpec, f: Frame, r: f64, format: &Format) -> Plan {
    let (sw, sh) = f.shown();
    let natural = if r < sw / sh {
        // ภาพกว้างกว่าผืน ความกว้างของภาพคือความกว้างของผืน
        with_short(r, sw * if r < 1.0 { 1.0 } else { 1.0 / r })
    } else {
        with_short(r, sh * if r < 1.0 { r } else { 1.0 })
    };
    let size = with_short(r, limit(p, f64::from(natural.short())));
    let zoom = (f64::from(size.w) / sw).min(f64::from(size.h) / sh);
    let inner = Size {
        w: even(sw * zoom).min(size.w),
        h: even(sh * zoom).min(size.h),
    };
    let inner = scale(inner, &p.filters.scaler);
    let (w, h) = (size.w, size.h);
    let steps = if p.aspect_fit == Fit::Blur {
        // ความเบลอคิดตามขนาดภาพ ภาพเล็กกับภาพใหญ่จะเบลอเท่ากันในสายตา
        let sigma = (size.short() / 40).max(2);
        vec![
            format!("split[back][front];[back]scale={w}:{h}:force_original_aspect_ratio=increase"),
            format!("crop={w}:{h}"),
            format!("gblur=sigma={sigma}"),
            format!("setsar=1[soft];[front]{inner}"),
            format!(
                "setsar=1[sharp];[soft][sharp]overlay=(W-w)/2:(H-h)/2:format={}",
                super::overlay_format(format)
            ),
        ]
    } else {
        vec![
            inner,
            "setsar=1".into(),
            format!("pad={w}:{h}:(ow-iw)/2:(oh-ih)/2"),
        ]
    };
    Plan {
        size,
        sar: 1.0,
        steps,
        gone: None,
    }
}

/// สัดส่วนบนจอเพี้ยนจากต้นฉบับกี่เปอร์เซ็นต์ เพราะด้านต้องเป็นเลขคู่ (ข้อ 8.2.3) · บวกคือกว้างขึ้น
pub(super) fn stretch(p: &PictureSpec, s: &Shape) -> f64 {
    let scaled = s.fit.iter().any(|step| step.starts_with("scale="));
    if !scaled || ratio(&p.aspect).is_some() {
        return 0.0;
    }
    let mut from = s.whole.without(s.gone);
    if p.filters.rotate % 180 == 90 {
        from = from.on_its_side();
    }
    let (w, h) = from.shown();
    let (cw, ch) = s.canvas.shown();
    ((cw / ch) / (w / h) - 1.0) * 100.0
}

#[cfg(test)]
#[path = "shape_tests.rs"]
mod tests;
