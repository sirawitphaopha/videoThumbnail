//! ภาพต้นฉบับที่เอามาเทียบกับไฟล์ที่เข้ารหัส ผ่านกราฟตัวกรองของงานเดียวกันมาแล้ว (แผน encode ชั้น 4.2)
//! ใช้กราฟตัวเดียวกับที่ตัวเข้ารหัสได้รับ เฟรมที่ n ของสองข้างจึงเป็นเฟรมเดียวกันแน่ แม้ตัดขอบ คืนฟิล์ม หรือเปลี่ยนเฟรมเรต
//! 🔴 คงบิตของต้นฉบับไว้เสมอ · ลองบิตหลายแบบแล้วเทียบกับภาพที่ลดบิตไปแล้ว ความเสียหายจากการลดบิตจะหายไปจากคะแนน
use super::super::args::VideoJob;
use super::super::codecs::Format;
use super::super::filters::Size as Dots;
use super::super::history::Encoded;
use super::super::picture::PictureFilters;
use super::super::scratch::Scratch;
use super::super::source::{SourceInfo, VideoTrack};
use super::super::spec::EncodeJob;
use super::super::{Ctx, look, setup};
use crate::app::finish::Trouble;
use crate::compare::Size;
use crate::compare::score::{Miss, Paint, Side};

pub(crate) struct Reference {
    pub side: Side,
    /// ทำอะไรกับต้นฉบับไปบ้าง
    pub notes: Vec<String>,
    /// เฟรมแรกอยู่วินาทีไหนของต้นฉบับ
    pub from: f64,
}

/// ภาพที่ตัวเข้ารหัสของงานนี้ได้รับ
pub fn of_job(v: &VideoJob) -> Reference {
    let mut v = v.clone();
    if let Some(format) = source_format(&v.src.video) {
        v.format = format;
    }
    let picture = v.picture();
    let Dots { w, h } = picture.size();
    let seen = after_graph(&v);
    Reference {
        notes: notes(&v),
        from: v.clock.origin + v.clock.lead,
        side: Side {
            input: v.input_args().into_iter().map(Into::into).collect(),
            stream: v.src.video.stream.to_string(),
            graph: v.graph(),
            size: Size {
                width: w,
                height: h,
            },
            sar: picture.pixel_ratio(),
            named: !seen.matrix.is_empty(),
            paint: Paint::of(&seen),
            deep: v.format.bits > 8,
            beat: 1.0 / v.pace().avg.max(1.0),
            zero: -v.clock.lead,
        },
    }
}

/// รูปแบบภาพที่เก็บได้เท่าต้นฉบับ · ต้นฉบับแบบแปลกใช้ของงานแทน
fn source_format(video: &VideoTrack) -> Option<Format> {
    if !matches!(video.chroma.as_str(), "420" | "422" | "444") {
        return None;
    }
    let depth = match video.bits {
        8 => "",
        10 => "10le",
        12 => "12le",
        _ => return None,
    };
    Some(Format {
        bits: video.bits,
        chroma: video.chroma.clone(),
        pix: format!("yuv{}p{depth}", video.chroma),
    })
}

/// ป้ายสีของภาพหลังกราฟ
fn after_graph(v: &VideoJob) -> VideoTrack {
    let mut seen = v.src.video.clone();
    let picture = v.picture();
    if picture.makes_sdr() {
        for tag in [&mut seen.matrix, &mut seen.primaries, &mut seen.transfer] {
            *tag = "bt709".into();
        }
        seen.range = "tv".into();
    }
    if let Some(matrix) = picture.turned_rgb() {
        seen.matrix = matrix.into();
        seen.range = "tv".into();
    }
    let tag = &v.spec.video.color;
    let set = [
        (&mut seen.matrix, &tag.matrix),
        (&mut seen.primaries, &tag.primaries),
        (&mut seen.transfer, &tag.transfer),
        (&mut seen.range, &tag.range),
    ];
    for (now, wanted) in set {
        if !wanted.is_empty() {
            now.clone_from(wanted);
        }
    }
    if v.hides_full_range() {
        seen.range = "tv".into();
    }
    seen.chroma.clone_from(&v.format.chroma);
    let Dots { w, h } = picture.size();
    (seen.width, seen.height) = (w, h);
    seen
}

fn notes(v: &VideoJob) -> Vec<String> {
    let picture = v.picture();
    let text = |Dots { w, h }: Dots| format!("{w} × {h}");
    let (whole, size) = (picture.whole(), picture.size());
    let filters = &v.spec.picture.filters;
    let mut notes = vec![];
    let turned = filters.rotate != 0 || !filters.flip.is_empty();
    if turned {
        notes.push("หมุนหรือกลับด้านต้นฉบับแบบเดียวกับตอนแปลง".to_string());
    }
    let gone = picture.cut_away().unwrap_or_default();
    let left = Dots {
        w: whole.w.saturating_sub(gone.across()),
        h: whole.h.saturating_sub(gone.down()),
    };
    if gone.any() {
        notes.push(format!("ตัดขอบต้นฉบับแบบเดียวกับตอนแปลง เหลือ {}", text(left)));
    }
    if left != size && !turned {
        let verb = if size.w > left.w {
            "ขยาย"
        } else {
            "ย่อ"
        };
        notes.push(format!("{verb}ต้นฉบับจาก {} เป็น {}", text(left), text(size)));
    }
    if picture.makes_sdr() {
        notes.push("แปลงต้นฉบับจาก HDR เป็นภาพธรรมดาด้วยสูตรเดียวกับตอนแปลง".into());
    }
    if v.pace().changes() {
        notes.push("จัดเฟรมของต้นฉบับแบบเดียวกับตอนแปลง".into());
    }
    if v.burns || *filters != shape_of(filters) {
        notes.push("เทียบกับภาพหลังผ่านตัวกรองที่ตั้งไว้ ความต่างที่เกิดจากตัวกรองไม่นับ".into());
    }
    notes
}

/// เฉพาะตัวกรองที่เปลี่ยนทรงภาพกับเวลาของเฟรม ไม่มีแล้วจับคู่เฟรมไม่ได้ · ตัวทิ้งเฟรมซ้ำไม่อยู่ในนี้ เฟรมที่เหลือเวลาเดิม จับคู่ด้วยเวลาได้อยู่แล้ว
fn shape_of(f: &PictureFilters) -> PictureFilters {
    PictureFilters {
        scan: f.scan.clone(),
        deint: f.deint.clone(),
        double: f.double,
        only_marked: f.only_marked,
        fps: f.fps.clone(),
        scaler: f.scaler.clone(),
        enlarge: f.enlarge,
        rotate: f.rotate,
        flip: f.flip.clone(),
        pad: f.pad,
        aspect_x: f.aspect_x,
        ..PictureFilters::default()
    }
}

/// ต้นฉบับของไฟล์ที่แปลงไว้ ตัด ย่อ หมุน และจัดเฟรมเหมือนตอนแปลง ไม่ทำตัวกรองที่เปลี่ยนเนื้อภาพ
/// None คือทำตามไม่ได้ เช่น คัดลอกภาพมาหรือรวมจากหลายฉาก
pub fn of_encoded(
    made: &Encoded,
    src: &SourceInfo,
    cx: &Ctx,
    scratch: &Scratch,
) -> Result<Option<Reference>, Miss> {
    let filters = &made.spec.picture.filters;
    let shape = shape_of(filters);
    let changed = made.burn.is_some() || *filters != shape;
    let mut spec = made.spec.clone();
    spec.picture.filters = shape;
    // ไม่ได้เข้ารหัส ตัวที่ถูกเอาออกจากรายชื่อไปแล้วไม่ต้องทำให้วัดไม่ได้
    spec.video.exe.clear();
    let job = EncodeJob {
        src: src.path.clone(),
        spec,
        cut: made.cut,
        crop: made.crop,
        ..EncodeJob::default()
    };
    let mut src = src.clone();
    look::settle_field(&mut src, &job.spec.picture.filters, cx);
    let Ok(mut v) = VideoJob::new(&job, &src) else {
        return Ok(None);
    };
    if made.joined || v.codec.is_copy() {
        return Ok(None);
    }
    if let Err(problem) = setup::ready(&mut v, &job, cx, scratch, job.cut) {
        return if problem.kind == Trouble::Cancelled {
            Err(Miss::Stopped)
        } else {
            Ok(None)
        };
    }
    let mut reference = of_job(&v);
    if changed {
        reference
            .notes
            .push("ไฟล์นี้ผ่านตัวกรองหรือฝังซับก่อนแปลง ความต่างที่เกิดจากตัวกรองนับรวมในคะแนน".into());
    }
    Ok(Some(reference))
}

#[cfg(test)]
#[path = "reference_tests.rs"]
mod tests;
