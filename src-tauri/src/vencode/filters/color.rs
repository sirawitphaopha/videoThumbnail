//! สีของภาพ แปลง HDR ปรับแสงและสี LUT และป้ายสี (BUGS ข้อ 1068 1074 · รายงานข้อ 7.4.12 8.2.5 18.6.1)
//! แสงกับความสดปรับบน YUV ตรง ๆ ด้วย lutyuv · ตัวกรอง eq ให้ผลเท่ากันแต่รับแค่ 8 บิต ภาพ 10 บิตถูกลดเงียบ ๆ (ลองแล้ว)
//! อุณหภูมิสี เกรดสามส่วน และ LUT ต้องเป็น RGB แปลงไปกลับที่ 16 บิตรอบเดียว
use super::super::codecs::Format;
use super::super::picture::ColorAdjust;
use super::super::source::VideoTrack;
use super::super::spec::ColorTag;
use super::{escape, path_value, six_places};

/// แปลง HDR เป็นภาพธรรมดา สูตรเดียวกับหน้าเฟรม (grab/hdr.rs) ต่างแค่ช่วงท้าย
/// ของหน้าเฟรมจบที่ RGB 8 บิตช่วงเต็มไว้บันทึกรูป ของวิดีโอต้องเป็น YUV ช่วงทีวีตามบิตที่เลือก
pub(super) fn to_sdr(v: &VideoTrack, format: &Format) -> Vec<String> {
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
pub(super) fn relabel(c: &ColorTag) -> Option<String> {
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

/// ส่วนของ 1 ที่ตั้งไว้ -100 ถึง 100 · ค่าเพี้ยนนับเป็นไม่แตะ
fn share(v: f64) -> f64 {
    if v.is_finite() {
        v.clamp(-100.0, 100.0) / 100.0
    } else {
        0.0
    }
}

/// ภาพที่กำลังปรับสี บิตกับช่วงของค่า
#[derive(Clone, Copy)]
pub(super) struct Tone<'a> {
    /// ชื่อรูปแบบภาพระหว่างปรับ
    pub pix: &'a str,
    pub bits: u8,
    /// ค่าดำถึงขาวเต็ม 0 ถึงสูงสุด
    pub full: bool,
}

/// ปรับแสง ความสด อุณหภูมิ เกรดสามส่วน แล้วใส่ LUT
pub(super) fn adjust(c: &ColorAdjust, lut: &str, tone: Tone) -> Vec<String> {
    let mut steps: Vec<String> = levels(c, tone).into_iter().collect();
    let mut rgb = vec![];
    let warm = share(c.temperature);
    if warm != 0.0 {
        // 6500 K คือแสงขาวของจอ เลขน้อยอุ่น เลขมากเย็น
        let kelvin = if warm > 0.0 {
            6500.0 - 3000.0 * warm
        } else {
            6500.0 - 5500.0 * warm
        };
        rgb.push(format!("colortemperature={kelvin:.0}:pl=1"));
    }
    rgb.extend(grade(c));
    if !lut.trim().is_empty() {
        rgb.push(format!("lut3d=file={}", path_value(lut.trim())));
    }
    if !rgb.is_empty() {
        // ขยายกับย่อสีแบบไม่เกลี่ย ภาพที่ไม่ได้ปรับต้องกลับมาเท่าเดิม แบบที่ ffmpeg ใส่ให้เองสีเบลอทั้งภาพ
        steps.push("scale=flags=neighbor+accurate_rnd,format=gbrp16le".into());
        steps.extend(rgb);
        steps.push(format!(
            "scale=flags=area+accurate_rnd+full_chroma_int,format={}",
            tone.pix
        ));
    }
    steps
}

/// เกรดสามส่วนแยกแดง เขียว น้ำเงิน · ส่วนมืดมีผลเต็มที่ดำ ส่วนกลางที่เทา ส่วนสว่างที่ขาว ซ้อนกันแบบนุ่ม
/// ไม่ใช้ colorbalance ของ ffmpeg มันแบ่งส่วนผิด ค่ากลางไม่มีผลกับเทากลางเลย (วัดแล้ว)
fn grade(c: &ColorAdjust) -> Option<String> {
    let inks: Vec<String> = ["r", "g", "b"]
        .into_iter()
        .enumerate()
        .filter_map(|(i, ink)| {
            let [low, mid, high] = [c.shadows[i], c.mids[i], c.highs[i]].map(|v| share(v) * 0.25);
            let v = "val/65535";
            let parts: Vec<String> = [
                (low, format!("(1-{v})*(1-{v})")),
                (mid, format!("3*{v}*(1-{v})")),
                (high, format!("{v}*{v}")),
            ]
            .into_iter()
            .filter(|(by, _)| *by != 0.0)
            .map(|(by, shape)| format!("({})*{shape}", six_places(by)))
            .collect();
            let sum = parts.join("+");
            (!parts.is_empty()).then(|| format!("{ink}={}", escape(&format!("val+65535*({sum})"))))
        })
        .collect();
    (!inks.is_empty()).then(|| format!("lutrgb={}", inks.join(":")))
}

/// ความสว่าง คอนทราสต์ แกมมา ความสด และขาวดำ
fn levels(c: &ColorAdjust, tone: Tone) -> Option<String> {
    let step = f64::from(1u32 << (tone.bits.clamp(8, 16) - 8));
    let (low, high) = if tone.full {
        (0.0, 256.0 * step - 1.0)
    } else {
        (16.0 * step, 235.0 * step)
    };
    let (bright, contrast, gamma) = (share(c.brightness), share(c.contrast), share(c.gamma));
    let mut parts = vec![];
    if [bright, contrast, gamma].iter().any(|v| *v != 0.0) {
        let span = six_places(high - low);
        let mut light = format!("(val-{})/{span}", six_places(low));
        light = format!(
            "({light}-0.5)*{}+{}",
            six_places(1.0 + contrast),
            six_places(0.5 + bright * 0.5)
        );
        if gamma != 0.0 {
            light = format!("pow(clip({light},0,1),{})", six_places(2f64.powf(-gamma)));
        }
        parts.push(format!(
            "y={}",
            escape(&format!("({light})*{span}+{}", six_places(low)))
        ));
    }
    let vivid = if c.gray {
        0.0
    } else {
        1.0 + share(c.saturation)
    };
    if (vivid - 1.0).abs() > 1e-9 {
        let mid = six_places(128.0 * step);
        let ink = escape(&format!("(val-{mid})*{}+{mid}", six_places(vivid)));
        parts.extend([format!("u={ink}"), format!("v={ink}")]);
    }
    (!parts.is_empty()).then(|| format!("lutyuv={}", parts.join(":")))
}

/// ตารางที่ใช้แปลงภาพ RGB เป็น YUV ชื่อเดียวกับป้ายในไฟล์ · ไม่บอก ffmpeg แล้วมันใช้ BT.601 และไม่ติดป้าย
/// ตัวเล่นเดาว่าภาพ HD เป็น BT.709 แดงกับเขียวจึงเพี้ยนทั้งเรื่อง (AUDIT encode ข้อ 68)
/// typed คือป้ายที่ผู้ใช้ตั้ง แปลงตามป้ายนั้นให้ป้ายตรงกับภาพ
pub(super) fn rgb_matrix(v: &VideoTrack, typed: &str) -> &'static str {
    match typed {
        "bt709" => "bt709",
        "smpte170m" | "bt470bg" => "bt470bg",
        "smpte240m" => "smpte240m",
        "fcc" => "fcc",
        "bt2020nc" => "bt2020nc",
        _ if v.is_hdr() || v.primaries == "bt2020" => "bt2020nc",
        _ if guessed(v) == "bt709" => "bt709",
        _ => "bt470bg",
    }
}

/// ตารางสีของไฟล์ที่ไม่ได้ติดป้าย เดาแบบเดียวกับตัวเล่น · ติดป้ายแล้วได้ None
pub(super) fn missing_matrix(v: &VideoTrack) -> Option<&'static str> {
    v.matrix.is_empty().then(|| guessed(v))
}

fn guessed(v: &VideoTrack) -> &'static str {
    let size = crate::grab::hdr::ColorInfo {
        width: v.width,
        height: v.height,
        ..Default::default()
    };
    match crate::grab::hdr::guess_matrix(&size) {
        "bt709" => "bt709",
        _ => "smpte170m",
    }
}

#[cfg(test)]
#[path = "color_tests.rs"]
mod tests;
