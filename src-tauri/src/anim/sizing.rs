//! ขนาดภาพของไฟล์ ให้กว้างตรงที่ตั้งทุกจุด (BUGS ข้อ 1113)
//! ตัวกรองของ encode ย่อโดยบอกด้านสั้น ที่นี่หาด้านสั้นตามสัดส่วนที่ภาพกว้างพอ แล้วตัดขอบส่วนที่เกินหนึ่งถึงสามจุดทิ้ง ไม่ย่อซ้ำ ภาพจึงไม่เบลอ
//! ย่อในกราฟเดิมเพราะเพิ่มความคมกับซับต้องทำที่ขนาดสุดท้าย ภาพจึงตรงกับหน้าต่างปรับภาพ
use super::spec::{AnimSpec, Kind};
use crate::vencode::args::VideoJob;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::EncodeJob;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Size {
    pub w: u32,
    pub h: u32,
}

impl Size {
    pub fn dots(self) -> u64 {
        u64::from(self.w) * u64::from(self.h)
    }

    /// ย่อตามสัดส่วนเดิมให้กว้างเท่านี้
    pub fn at_width(self, w: u32, kind: Kind) -> Self {
        if w == self.w {
            return self;
        }
        let h = f64::from(self.h) * f64::from(w) / f64::from(self.w.max(1));
        Self {
            w,
            h: if kind.needs_even() {
                ((h / 2.0).round() as u32 * 2).max(2)
            } else {
                (h.round() as u32).max(1)
            },
        }
    }
}

/// ภาพที่กราฟของ encode ให้มา
struct Seen {
    /// จุดภาพในไฟล์
    stored: Size,
    /// ที่เห็นบนจอ ไม่รวมขอบที่เติม · ต่างจากจุดภาพเมื่อจุดไม่เป็นสี่เหลี่ยมจัตุรัส
    shown: Size,
    /// ขอบซ้ายขวาที่เติม
    pad: u32,
}

impl Seen {
    fn wide(&self) -> u32 {
        self.shown.w.saturating_add(self.pad)
    }
}

fn seen(job: &EncodeJob, src: &SourceInfo) -> Result<Seen, String> {
    let video = VideoJob::new(job, src)?;
    let picture = video.picture();
    let (stored, shown) = (picture.size(), picture.canvas());
    Ok(Seen {
        stored: Size {
            w: stored.w,
            h: stored.h,
        },
        shown: Size {
            w: shown.w,
            h: shown.h,
        },
        pad: job.spec.picture.filters.pad.across(),
    })
}

/// ตั้งด้านสั้นใน job ให้ได้ความกว้างที่ขอ คืนขนาดของไฟล์กับตัวกรองที่ต่อท้ายกราฟ
/// กว้างเกินหนังโดยไม่ได้เปิดขยาย ได้เท่าหนัง
pub fn fit(
    job: &mut EncodeJob,
    spec: &AnimSpec,
    src: &SourceInfo,
) -> Result<(Size, Option<String>), String> {
    let even = |v: u32| if spec.kind.needs_even() { v - v % 2 } else { v };
    job.spec.picture.short = 0;
    let whole = seen(job, src)?;
    let grows = job.spec.picture.filters.enlarge;
    let want = if grows {
        spec.width
    } else {
        spec.width.min(whole.wide())
    };
    let want = even(want).max(2);
    if want == even(whole.wide()) {
        return Ok(trimmed(&whole, want, even(whole.stored.h)));
    }
    let inner = f64::from(want.saturating_sub(whole.pad).max(2));
    let Size { w, h } = whole.shown;
    let ideal = inner * f64::from(w.min(h)) / f64::from(w.max(1));
    let mut short = ((ideal + 1e-6) as u32).max(2);
    loop {
        job.spec.picture.short = short;
        let made = seen(job, src)?;
        // ด้านปัดเป็นเลขคู่ แคบไปแล้วขยับขึ้น ไม่กี่รอบก็ถึง
        if made.wide() >= want {
            return Ok(trimmed(&made, want, even(made.stored.h)));
        }
        short += 1;
    }
}

/// ส่วนที่ต่างจากที่ขอหลังกราฟเดิม
fn trimmed(made: &Seen, w: u32, h: u32) -> (Size, Option<String>) {
    let size = Size { w, h: h.max(1) };
    let square = made.wide() == made.stored.w;
    let step = if !square {
        // ไฟล์ภาพเคลื่อนไหวไม่มีที่จดสัดส่วนจุดภาพ ต้องยืดให้เป็นจัตุรัส
        Some(format!("scale={w}:{}:flags=lanczos,setsar=1", size.h))
    } else if size != made.stored {
        Some(format!("crop={w}:{}", size.h))
    } else {
        None
    };
    (size, step)
}

#[cfg(test)]
#[path = "sizing_tests.rs"]
mod tests;
