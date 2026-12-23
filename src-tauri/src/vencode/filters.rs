//! ตัวกรองภาพก่อนเข้ารหัส เป็นค่าของ -vf (BUGS ข้อ 1068 · รายงานข้อ 12.11 18.6.1 18.6.5)
//! ลำดับ เริ่มเวลาที่ 0 → แปลง HDR เป็นภาพธรรมดา → ตัดหรือเติมให้ได้สัดส่วน → ย่อ → รูปแบบภาพ → ป้ายสี
//! 🔴 ไม่ขยายภาพ ด้านที่เลือกคือด้านสั้น วิดีโอแนวตั้งจึงใช้เลขเดียวกับแนวนอน · ตัวกรองอื่นเติมในชั้น 1.3
use super::codecs::Format;
use super::source::VideoTrack;
use super::spec::{ColorTag, PictureSpec, VideoSpec};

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

/// ขนาดภาพหลังหมุนกับอัตราส่วนจุดภาพ ตามที่ตัวกรองเห็น
#[derive(Clone, Copy, Debug)]
struct Frame {
    w: f64,
    h: f64,
    /// ความกว้างของหนึ่งจุดเทียบกับความสูง
    sar: f64,
}

impl Frame {
    fn of(v: &VideoTrack) -> Self {
        let sar = v
            .sar
            .split_once(':')
            .and_then(|(a, b)| Some(a.parse::<f64>().ok()? / b.parse::<f64>().ok()?))
            .filter(|s| s.is_finite() && *s > 0.0)
            .unwrap_or(1.0);
        let (w, h) = (f64::from(v.width), f64::from(v.height));
        if v.rotation.rem_euclid(180) == 90 {
            Self {
                w: h,
                h: w,
                sar: 1.0 / sar,
            }
        } else {
            Self { w, h, sar }
        }
    }
    fn square(self) -> bool {
        (self.sar - 1.0).abs() < 1e-6
    }
    /// ขนาดที่เห็นบนจอ
    fn shown(self) -> (f64, f64) {
        (self.w * self.sar, self.h)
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

/// ภาพปลายทางกับตัวกรองที่พาไปถึง
struct Plan {
    size: Size,
    steps: Vec<String>,
}

fn scale(s: Size) -> String {
    format!("scale={}:{}:flags=lanczos", s.w, s.h)
}

/// ด้านสั้นที่ใช้จริง ไม่เกินของเดิม
fn limit(short: u32, natural: f64) -> f64 {
    if short == 0 {
        natural
    } else {
        f64::from(short).min(natural)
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

fn plan(p: &PictureSpec, v: &VideoTrack, format: &Format) -> Plan {
    let f = Frame::of(v);
    let (sw, sh) = f.shown();
    if let Some(r) = ratio(&p.aspect) {
        return match p.aspect_fit.as_str() {
            "pad" | "blur" => fit_inside(p, f, r, format),
            _ => crop_to(p, f, r),
        };
    }
    let natural = sw.min(sh);
    if p.short > 0 && f64::from(p.short) < natural {
        let size = with_short(sw / sh, f64::from(p.short));
        return Plan {
            size,
            steps: vec![scale(size), "setsar=1".into()],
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
            steps: vec![format!("crop={}:{}:0:0", size.w, size.h)],
        };
    }
    Plan {
        size: kept,
        steps: vec![],
    }
}

/// ตัดข้างหรือบนล่างจากกลางภาพให้ได้สัดส่วน แล้วย่อ
fn crop_to(p: &PictureSpec, f: Frame, r: f64) -> Plan {
    // หน่วยเป็นจุดภาพของต้นฉบับ
    let w = f.w.min(f.h * r / f.sar);
    let h = f.h.min(f.w * f.sar / r);
    let cut = Size {
        w: even_down(w),
        h: even_down(h),
    };
    let mut steps = vec![format!("crop={}:{}", cut.w, cut.h)];
    let natural = (w * f.sar).min(h);
    let short = limit(p.short, natural);
    let size = if f.square() && short >= natural {
        cut
    } else {
        with_short(r, short)
    };
    if size != cut {
        steps.push(scale(size));
    }
    if !f.square() {
        steps.push("setsar=1".into());
    }
    Plan { size, steps }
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
    let size = with_short(r, limit(p.short, f64::from(natural.short())));
    let zoom = (f64::from(size.w) / sw).min(f64::from(size.h) / sh);
    let inner = Size {
        w: even(sw * zoom).min(size.w),
        h: even(sh * zoom).min(size.h),
    };
    let steps = if p.aspect_fit == "blur" {
        // ความเบลอคิดตามขนาดภาพ ภาพเล็กกับภาพใหญ่จะเบลอเท่ากันในสายตา
        let sigma = (size.short() / 40).max(2);
        // overlay ใช้ชื่อรูปแบบภาพสั้นกว่าของ ffmpeg ไม่บอกแล้วจะลดเหลือ 8 บิต
        let depth = if format.bits > 8 { "10" } else { "" };
        let chroma = if format.chroma == "422" || format.chroma == "444" {
            format.chroma.as_str()
        } else {
            "420"
        };
        let (w, h) = (size.w, size.h);
        vec![
            format!("split[back][front];[back]scale={w}:{h}:force_original_aspect_ratio=increase"),
            format!("crop={w}:{h}"),
            format!("gblur=sigma={sigma}"),
            format!("setsar=1[soft];[front]{}", scale(inner)),
            format!(
                "setsar=1[sharp];[soft][sharp]overlay=(W-w)/2:(H-h)/2:format=yuv{chroma}p{depth}"
            ),
        ]
    } else {
        vec![
            scale(inner),
            "setsar=1".into(),
            format!("pad={}:{}:(ow-iw)/2:(oh-ih)/2", size.w, size.h),
        ]
    };
    Plan { size, steps }
}

/// ขนาดภาพของไฟล์ใหม่
pub fn out_size(p: &PictureSpec, v: &VideoTrack, format: &Format) -> Size {
    plan(p, v, format).size
}

/// ภาพถูกเปลี่ยนขนาด ตัด หรือเติม · ใช้ตัดสินว่าเทียบทุกจุดกับต้นฉบับได้ไหม
pub fn reshapes(p: &PictureSpec, v: &VideoTrack, format: &Format) -> bool {
    !plan(p, v, format).steps.is_empty()
}

/// แปลง HDR เป็นภาพธรรมดา สูตรเดียวกับหน้าเฟรม (grab/hdr.rs) ต่างแค่ช่วงท้าย
/// ของหน้าเฟรมจบที่ RGB 8 บิตช่วงเต็มไว้บันทึกรูป ของวิดีโอต้องเป็น YUV ช่วงทีวีตามบิตที่เลือก
fn to_sdr(v: &VideoTrack, format: &Format) -> Vec<String> {
    let color = crate::grab::hdr::ColorInfo {
        transfer: v.transfer.clone(),
        hdr: true,
        ..Default::default()
    };
    let shared = crate::grab::hdr::sdr_pre(&color);
    let tone = shared
        .split_once(",zscale=t=bt709")
        .map_or(shared.trim_end_matches(','), |(head, _)| head)
        .to_string();
    vec![
        tone,
        format!("zscale=t=bt709:m=bt709:r=tv,format={}", format.pix),
        // ป้ายข้อมูลจอไม่หายเองตอนแปลง ทีวีจะเข้าใจว่าไฟล์ยังเป็น HDR
        "sidedata=mode=delete:type=MASTERING_DISPLAY_METADATA".into(),
        "sidedata=mode=delete:type=CONTENT_LIGHT_LEVEL".into(),
    ]
}

/// แก้ป้ายสีอย่างเดียว ไม่แปลงภาพ
fn relabel(c: &ColorTag) -> Option<String> {
    let parts: Vec<String> = [
        ("color_primaries", &c.primaries),
        ("color_trc", &c.transfer),
        ("colorspace", &c.matrix),
        ("range", &c.range),
    ]
    .into_iter()
    .filter(|(_, v)| !v.is_empty())
    .map(|(k, v)| format!("{k}={v}"))
    .collect();
    (!parts.is_empty()).then(|| format!("setparams={}", parts.join(":")))
}

/// แปลงเป็นภาพธรรมดาจริงไหม ต้นฉบับไม่ใช่ HDR ไม่ต้องทำอะไร
pub fn makes_sdr(video: &VideoSpec, v: &VideoTrack) -> bool {
    video.hdr == "sdr" && v.is_hdr()
}

/// ค่าของ -vf ทั้งชุด
pub fn chain(video: &VideoSpec, picture: &PictureSpec, v: &VideoTrack, format: &Format) -> String {
    // เวลาเริ่มจริงของภาพใส่คืนตอนรวมไฟล์ (mux.rs) ภาพในไฟล์ชั่วคราวเริ่มที่ 0 เสมอ
    let mut steps = vec!["setpts=PTS-STARTPTS".to_string()];
    if makes_sdr(video, v) {
        steps.extend(to_sdr(v, format));
    }
    steps.extend(plan(picture, v, format).steps);
    steps.push(format!("format={}", format.pix));
    steps.extend(relabel(&video.color));
    steps.join(",")
}

#[cfg(test)]
#[path = "filters_tests.rs"]
mod tests;
