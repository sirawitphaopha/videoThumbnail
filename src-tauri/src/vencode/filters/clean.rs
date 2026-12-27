//! ตัวกรองทำความสะอาดภาพ บล็อก นอยส์ สั่น วูบวาบ สีเป็นขั้น และความคม (BUGS ข้อ 1074 · รายงานข้อ 7.4.9 ถึง 7.4.11 8.2.4)
//! ระดับ 1 ถึง 5 เบาไปแรง ระดับ 1 แทบมองไม่เห็นความต่าง ระดับ 5 รายละเอียดเริ่มหาย
use super::super::picture::PictureFilters;
use crate::vencode::choice::PaceMode;

/// ค่าของระดับที่เลือก · 0 คือปิด เกิน 5 ใช้ 5
fn at<T: Copy>(level: u8, values: [T; 5]) -> Option<T> {
    let step = usize::from(level.min(5)).checked_sub(1)?;
    values.get(step).copied()
}

/// แก้ภาพเป็นบล็อก · 🔴 ต้องมาก่อนตัดขอบ รอยต่อของบล็อกอยู่ทุก 8 จุดของภาพเดิม ตัดขอบแล้วตำแหน่งเลื่อน ตัวกรองจะเกลี่ยผิดที่
pub(super) fn deblock(f: &PictureFilters) -> Option<String> {
    let (kind, alpha, rest) = at(
        f.deblock,
        [
            ("weak", 0.05, 0.03),
            ("weak", 0.098, 0.05),
            ("strong", 0.098, 0.05),
            ("strong", 0.15, 0.08),
            ("strong", 0.22, 0.12),
        ],
    )?;
    Some(format!(
        "deblock=filter={kind}:block=8:alpha={alpha}:beta={rest}:gamma={rest}:delta={rest}"
    ))
}

/// กันสั่น แก้วูบวาบ แล้วลดนอยส์ ก่อนแตะสีหรือย่อ · ตัวแรกบอกว่าทำได้แค่ 8 บิต
fn steady(f: &PictureFilters) -> Vec<(bool, String)> {
    let mut steps = vec![];
    if f.deshake {
        steps.push((true, "deshake".to_string()));
    }
    if f.deflicker {
        steps.push((false, "deflicker=size=5:mode=pm".into()));
    }
    steps.extend(denoise(f).map(|step| (f.noise.kind == "nlmeans", step)));
    if let Some(threshold) = at(f.chroma, [15, 25, 35, 50, 75]) {
        steps.push((false, format!("chromanr=thres={threshold}")));
    }
    steps
}

/// ขั้นทำความสะอาดกับขั้นแปลง HDR เรียงกัน to_sdr ว่างคือไม่ได้แปลง
/// ตัวที่ทำได้แค่ 8 บิตไปอยู่หลังแปลง ภาพ HDR ที่เหลือ 8 บิตก่อนแล้วค่อยยืดกลับ สีเป็นแถบ (BUGS ข้อ 1235)
pub(super) fn around(f: &PictureFilters, to_sdr: String) -> Vec<String> {
    let steps = steady(f);
    if to_sdr.is_empty() {
        return steps.into_iter().map(|(_, step)| step).collect();
    }
    let (rough, fine): (Vec<_>, Vec<_>) = steps.into_iter().partition(|(rough, _)| *rough);
    let text = |all: Vec<(bool, String)>| all.into_iter().map(|(_, step)| step);
    text(fine)
        .chain(std::iter::once(to_sdr))
        .chain(text(rough))
        .collect()
}

fn denoise(f: &PictureFilters) -> Option<String> {
    let level = f.noise.level.max(1);
    match f.noise.kind.as_str() {
        "hqdn3d" => {
            let [luma, chroma, luma_time, chroma_time] = at(
                level,
                [
                    [1.0, 0.7, 1.0, 2.0],
                    [2.0, 1.0, 2.0, 3.0],
                    [3.0, 2.0, 3.0, 4.0],
                    [5.0, 4.0, 4.0, 5.0],
                    [7.0, 7.0, 5.0, 5.0],
                ],
            )?;
            Some(format!("hqdn3d={luma}:{chroma}:{luma_time}:{chroma_time}"))
        }
        "nlmeans" => {
            let s = at(level, [1.0, 1.5, 2.2, 3.2, 4.5])?;
            Some(format!("nlmeans=s={s}:p=5:r=7"))
        }
        "bm3d" => {
            // บล็อก 8 แทบไม่ลดนอยส์เลยจนแรงสุด บล็อก 16 ลดได้ตามระดับและเร็วกว่า (วัดกับนอยส์สามขนาด)
            let sigma = at(level, [3.0, 5.0, 8.0, 12.0, 18.0])?;
            Some(format!("bm3d=sigma={sigma}:block=16:bstep=8"))
        }
        _ => None,
    }
}

/// ทำบนภาพที่ย่อแล้ว ความคมที่เห็นคือความคมที่ได้
pub(super) fn finish(f: &PictureFilters) -> Vec<String> {
    let mut steps = vec![];
    if let Some(t) = at(f.deband, [0.006, 0.01, 0.016, 0.025, 0.04]) {
        steps.push(format!("deband=1thr={t}:2thr={t}:3thr={t}:range=16"));
    }
    let level = f.sharpen.level.max(1);
    match f.sharpen.kind.as_str() {
        "unsharp" => {
            let by = at(level, [0.3, 0.6, 0.9, 1.3, 1.8]).unwrap_or_default();
            steps.push(format!("unsharp=5:5:{by}"));
        }
        "cas" => {
            let by = at(level, [0.15, 0.3, 0.45, 0.65, 0.9]).unwrap_or_default();
            steps.push(format!("cas={by}"));
        }
        _ => {}
    }
    steps
}

/// ตัวกรองที่เปิดอยู่และรับได้แค่ภาพ 8 บิต พร้อมชื่อให้คนอ่าน · ภาพ 10 บิตผ่านแล้วเหลือ 8 (ลองครบทุกตัวกับภาพเก้าชนิด)
pub(super) fn eight_bit_only(f: &PictureFilters) -> Vec<&'static str> {
    [
        (f.noise.kind == "nlmeans", "ลดนอยส์แบบ NLMeans"),
        (f.deshake, "กันภาพสั่น"),
        (
            f.fps.mode == PaceMode::Smooth && f.fps.rate().is_some(),
            "แทรกเฟรมให้ลื่น",
        ),
    ]
    .into_iter()
    .filter_map(|(on, name)| on.then_some(name))
    .collect()
}

#[cfg(test)]
#[path = "clean_tests.rs"]
mod tests;
