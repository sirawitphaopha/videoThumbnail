//! หาเรื่องในคลังที่คุ้มจะแปลงใหม่ (BUGS ข้อ 1160 · แผน encode ชั้น 4.3 · รายงานข้อ 18.5.9) · บอกอย่างเดียว ผู้ใช้ติ๊กแล้วใส่คิวเอง
//! 🔴 คิดจากที่คลังจดไว้แล้วเท่านั้น ไม่เปิดไฟล์หนังสักไฟล์ พันเรื่องต้องตอบในหนึ่งวินาที
//! 🔴 ผลเป็นช่วงเสมอ คลังไม่ได้จดเฟรมเรตกับบิตเรตของภาพ · ข้อมูลไม่ครบข้ามแล้วนับไว้ ไม่เดาเลข
//!
//! guide.rs ชนิดภาพใหม่ใช้บิตเท่าไหร่ sound.rs เสียงกินเท่าไหร่ made.rs เรื่องไหนแปลงไปแล้ว cmds.rs คำสั่งของหน้าจอ
use serde::Serialize;

use crate::app::library::Movie;
use crate::media::probe::res_label;

pub mod cmds;
mod guide;
mod made;
mod sound;

use guide::Guide;
use made::Made;

/// ได้คืนน้อยสุดไม่ถึงส่วนเท่านี้ของไฟล์ ไม่คุ้มกับหลายชั่วโมงที่รอ
const LEAST: f64 = 0.1;
/// ชนิดที่ใหม่พออยู่แล้ว ชื่อแบบที่คลังจด (media/probe.rs) · ffprobe เรียก H.266 ว่า VVC
const MODERN: [&str; 5] = ["H.265", "H.266", "VVC", "AV1", "VP9"];

/// ไบต์ที่น่าจะได้คืน
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Gain {
    pub low: u64,
    pub high: u64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct WorthRow {
    /// เลขเรื่องบนชั้น
    pub movie: String,
    pub path: String,
    pub title: String,
    pub adult: bool,
    /// ไบต์ของไฟล์ตอนนี้
    pub size: u64,
    pub gain: Gain,
    /// เช่น H.264 1080p 18 Mbps
    pub why: String,
    pub thumb: Option<String>,
}

/// เหตุที่ไม่ขึ้นในรายการ
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SkipWhy {
    Modern,
    Small,
    /// ตรวจแล้วเสีย หรืออ่านข้อมูลไฟล์ไม่ได้
    Bad,
    /// แปลงไปแล้วและไฟล์ใหม่ยังอยู่ หรือเป็นไฟล์ที่แปลงเอง
    Made,
    /// หาไฟล์ไม่เจอตอนนี้ ใส่คิวไม่ได้
    Gone,
    /// ไม่รู้ความยาว ชนิดภาพ หรือความละเอียด
    Unknown,
}

const REASONS: [SkipWhy; 6] = [
    SkipWhy::Modern,
    SkipWhy::Small,
    SkipWhy::Bad,
    SkipWhy::Made,
    SkipWhy::Gone,
    SkipWhy::Unknown,
];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Skip {
    pub why: SkipWhy,
    pub count: usize,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Worth {
    /// คืนมากสุดขึ้นก่อน ดูจากกึ่งกลางของช่วง
    pub rows: Vec<WorthRow>,
    pub skipped: Vec<Skip>,
    /// คิดจากการแปลงเป็นชนิดไหน
    pub to: String,
    /// ค่ากลางมาจากไฟล์ที่แปลงจริงกี่ไฟล์ 0 คือใช้ตารางที่มากับโปรแกรม
    pub real: usize,
}

/// ภาพตามที่คลังจดไว้ เช่น 1920 × 1080 H.264
struct Picture<'a> {
    wide: u64,
    high: u64,
    format: &'a str,
}

impl<'a> Picture<'a> {
    fn read(text: &'a str) -> Option<Self> {
        let (wide, rest) = text.split_once(" × ")?;
        let (high, format) = rest.split_once(' ')?;
        let (wide, high) = (wide.parse().ok()?, high.parse().ok()?);
        let known = wide > 0 && high > 0 && !format.trim().is_empty();
        known.then_some(Self { wide, high, format })
    }
}

impl Worth {
    /// movies คือหนังทุกเรื่องของคลังเดียว
    fn of<'a>(
        movies: impl Iterator<Item = &'a Movie>,
        adult: bool,
        made: &Made,
        guide: &Guide,
    ) -> Self {
        let mut rows = vec![];
        let mut skips = vec![];
        for movie in movies {
            match judge(movie, adult, made, guide) {
                Ok(row) => rows.push(row),
                Err(why) => skips.push(why),
            }
        }
        rows.sort_by_key(|row| std::cmp::Reverse(row.gain.low + row.gain.high));
        let count = |why: SkipWhy| Skip {
            why,
            count: skips.iter().filter(|skip| **skip == why).count(),
        };
        let skipped = REASONS.into_iter().map(count).filter(|skip| skip.count > 0);
        Self {
            rows,
            skipped: skipped.collect(),
            to: guide::TO.into(),
            real: guide.real,
        }
    }
}

/// แถวของเรื่องหนึ่ง หรือเหตุแรกที่ข้าม · ลำดับของเหตุเป็นสัญญากับหน้าจอ เรื่องที่เข้าหลายเหตุนับเหตุเดียว
fn judge(movie: &Movie, adult: bool, made: &Made, guide: &Guide) -> Result<WorthRow, SkipWhy> {
    if movie.missing {
        return Err(SkipWhy::Gone);
    }
    if movie.status == "bad" || movie.error.is_some() {
        return Err(SkipWhy::Bad);
    }
    if made.has(movie) {
        return Err(SkipWhy::Made);
    }
    let picture = movie.video.as_deref().and_then(Picture::read);
    if picture.as_ref().is_some_and(|p| MODERN.contains(&p.format)) {
        return Err(SkipWhy::Modern);
    }
    let seconds = movie.duration.filter(|s| s.is_finite() && *s > 0.0);
    let (Some(picture), Some(seconds)) = (picture, seconds) else {
        return Err(SkipWhy::Unknown);
    };
    let sound: f64 = movie
        .audio
        .iter()
        .map(|a| sound::kbps(&a.codec, a.layout.as_deref()))
        .sum();
    let now = movie.size as f64 / 125.0 / seconds - sound;
    let [least, most] = guide.kbps(picture.wide * picture.high);
    let left = |kbps: f64| ((kbps + sound) * 125.0 * seconds) as u64;
    let gain = Gain {
        low: movie.size.saturating_sub(left(most)),
        high: movie.size.saturating_sub(left(least)),
    };
    if (gain.low as f64) < movie.size as f64 * LEAST {
        return Err(SkipWhy::Small);
    }
    let label = res_label(picture.wide, picture.high);
    Ok(WorthRow {
        movie: movie.id.clone(),
        path: movie.path.clone(),
        title: movie.name.clone(),
        adult,
        size: movie.size,
        gain,
        why: format!("{} {label} {} Mbps", picture.format, mbps(now)),
        thumb: movie.thumb.clone(),
    })
}

/// ตั้งแต่ 10 ไม่มีทศนิยม · 9.96 ปัดเป็น 10 ไม่ใช่ 10.0
fn mbps(kbps: f64) -> String {
    let digits = usize::from(kbps < 9950.0);
    format!("{:.digits$}", kbps / 1000.0)
}

#[cfg(test)]
#[path = "testkit_tests.rs"]
mod testkit;
#[cfg(test)]
mod tests;
