//! ความสว่างของหนังทีละฉากที่ Dolby Vision กับ HDR10+ จดไว้ ให้หน้า MediaInfo วาดกราฟ (BUGS ข้อ 1169 · รายงานข้อ 18.6.2)
//! เป็นค่าที่คนทำหนังจดไว้ในไฟล์ ไม่ได้วัดจากภาพ · อ่านอย่างเดียว ไม่ถอดภาพ
use crate::app::finish::Trouble;
use std::path::Path;

use dolby_vision::rpu::dovi_rpu::DoviRpu;
use dolby_vision::rpu::extension_metadata::blocks::ExtMetadataBlock;
use dolby_vision::utils::pq_to_nits;
use hdr10plus::metadata::Hdr10PlusMetadata;
use serde::Serialize;

use super::pull::{Reach, each};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::vencode::scratch::Scratch;
use crate::vencode::source::SourceInfo;
use crate::vencode::text::UNTOUCHED;
use crate::vencode::{Ctx, Step};

/// กราฟมีได้ไม่เกินกี่จุด จอกว้างสุดก็แยกไม่ออกมากกว่านี้
const MOST_POINTS: usize = 1500;

/// ช่วงหนึ่งบนกราฟ หน่วย nits
#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
pub struct Point {
    /// เริ่มที่วินาทีไหนของเรื่อง
    pub at: f64,
    pub max: f64,
    pub avg: f64,
    /// HDR10+ ไม่ได้จดส่วนที่มืดสุด
    pub min: Option<f64>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Curve {
    /// dv หรือ plus
    pub kind: &'static str,
    /// ฉากที่จดไว้ กราฟรวมฉากสั้นเข้าด้วยกันเมื่อมีมากเกินจุด
    pub scenes: usize,
    pub points: Vec<Point>,
    pub peak: f64,
    /// ฉากที่สว่างสุดอยู่วินาทีไหน
    pub peak_at: f64,
    /// เฉลี่ยทั้งเรื่องตามเวลา
    pub average: f64,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Light {
    pub seconds: f64,
    pub curves: Vec<Curve>,
}

/// ค่าของเฟรมหนึ่ง cut คือเฟรมแรกของฉาก
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct FrameLight {
    pub at: f64,
    pub max: f64,
    pub avg: f64,
    pub min: Option<f64>,
    pub cut: bool,
}

fn nits(code: u16) -> f64 {
    pq_to_nits(f64::from(code) / 4095.0)
}

fn dolby(at: f64, raw: &[u8]) -> Option<FrameLight> {
    let rpu = DoviRpu::parse_rpu(raw).ok()?;
    let data = rpu.vdr_dm_data.as_ref()?;
    let Some(ExtMetadataBlock::Level1(l1)) = data.get_block(1) else {
        return None;
    };
    Some(FrameLight {
        at,
        max: nits(l1.max_pq),
        avg: nits(l1.avg_pq),
        min: Some(nits(l1.min_pq)),
        cut: data.scene_refresh_flag == 1,
    })
}

/// หน่วยของ HDR10+ คือหนึ่งในสิบ nit
fn samsung(at: f64, text: &[u8]) -> Option<([u32; 3], FrameLight)> {
    let meta = Hdr10PlusMetadata::parse(text).ok()?;
    let tenth = |v: u32| f64::from(v) / 10.0;
    let level = FrameLight {
        at,
        max: tenth(meta.maxscl.into_iter().max().unwrap_or(0)),
        avg: tenth(meta.average_maxrgb),
        min: None,
        cut: false,
    };
    Some((meta.maxscl, level))
}

/// รวมเป็นฉาก แล้วรวมต่อเมื่อฉากมากเกินที่กราฟแสดงได้ · frames เรียงตามเวลา end คือท้ายเรื่อง
pub(super) fn curve(kind: &'static str, frames: &[FrameLight], end: f64) -> Option<Curve> {
    let first = frames.first()?;
    let last = end.max(frames.last()?.at);
    let scenes = frames.iter().skip(1).filter(|f| f.cut).count() + 1;
    let wide = (last - first.at) / MOST_POINTS as f64;
    let mut points: Vec<Point> = vec![];
    let (mut total, mut count) = (0.0, 0.0);
    let mut inside = (0.0, 0.0);
    for f in frames {
        total += f.avg;
        count += 1.0;
        let opens = match points.last() {
            None => true,
            // ฉากน้อยพอ ขึ้นจุดใหม่ทุกฉาก ไม่งั้นขึ้นทุกช่วงเวลาเท่ากัน
            Some(_) if scenes <= MOST_POINTS => f.cut,
            Some(p) => f.at - p.at >= wide,
        };
        if opens {
            inside = (0.0, 0.0);
            points.push(Point {
                at: f.at,
                max: f.max,
                avg: f.avg,
                min: f.min,
            });
        }
        inside = (inside.0 + f.avg, inside.1 + 1.0);
        if let Some(p) = points.last_mut() {
            p.max = p.max.max(f.max);
            p.avg = inside.0 / inside.1;
            p.min = p.min.zip(f.min).map(|(a, b)| a.min(b));
        }
    }
    let top = points.iter().max_by(|a, b| a.max.total_cmp(&b.max))?;
    Some(Curve {
        kind,
        scenes,
        peak: top.max,
        peak_at: top.at,
        average: total / count,
        points,
    })
}

/// อ่านทั้งเรื่อง · ไม่มีข้อมูลทั้งสองแบบได้ curves ว่าง
pub fn read(src: &SourceInfo, cx: &Ctx) -> Result<Light, ApplyProblem> {
    let bad = |e: String| fail(Trouble::Tool, "อ่านความสว่างรายฉากไม่ได้", vec![e]);
    let v = &src.video;
    let mut light = Light {
        seconds: src.duration,
        curves: vec![],
    };
    if (v.dv.is_empty() && !v.plus) || !matches!(v.codec.as_str(), "hevc" | "av1") {
        return Ok(light);
    }
    let scratch = Scratch::new(cx.work, "light", cx.work).map_err(bad)?;
    let reach = Reach {
        path: Path::new(&src.path),
        map: format!("0:{}", v.stream),
        codec: &v.codec,
        part: None,
    };
    let on = &mut |p: &crate::vencode::proc::Progress| {
        (cx.emit)(Step {
            phase: "กำลังอ่านความสว่างรายฉาก".into(),
            pct: (p.secs / src.duration.max(0.1) * 100.0).clamp(0.0, 99.9),
            ..Step::default()
        });
    };
    let (mut dv, mut plus) = (vec![], vec![]);
    let done = each(
        (cx, &scratch),
        &reach,
        "partial-light",
        on,
        &mut |at, meta| {
            let at = (at - src.start).max(0.0);
            dv.extend(meta.rpu.and_then(|raw| dolby(at, &raw)));
            plus.extend(meta.plus.and_then(|text| samsung(at, &text)));
            Ok(())
        },
    );
    if !done.map_err(bad)? {
        return Err(cancelled(UNTOUCHED, None));
    }
    dv.sort_by(|a, b| a.at.total_cmp(&b.at));
    plus.sort_by(|a, b| a.1.at.total_cmp(&b.1.at));
    // HDR10+ ไม่ได้บอกว่าขึ้นฉากใหม่ตรงไหน ค่าสูงสุดที่จดไว้เปลี่ยนเมื่อขึ้นฉาก
    let mut before = None;
    let plus: Vec<FrameLight> = plus
        .into_iter()
        .map(|(peak, level)| FrameLight {
            cut: before.replace(peak).is_some_and(|old| old != peak),
            ..level
        })
        .collect();
    light.curves.extend(curve("dv", &dv, src.duration));
    light.curves.extend(curve("plus", &plus, src.duration));
    Ok(light)
}

#[cfg(test)]
#[path = "light_tests.rs"]
mod tests;
