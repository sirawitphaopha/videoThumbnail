//! ชนิดภาพใหม่ใช้บิตเท่าไหร่ในความละเอียดหนึ่ง (BUGS ข้อ 1160 · แผน encode ชั้น 4.3) · ตารางที่มากับโปรแกรม ปรับด้วยไฟล์ที่ผู้ใช้แปลงจริงเมื่อมีพอ
//! คนหนึ่งตั้งคุณภาพสูงกว่าอีกคน ผลจริงของเครื่องนี้จึงแม่นกว่าตาราง · เทียบเป็นสัดส่วนกับตาราง ไฟล์ทุกความละเอียดช่วยกันบอกได้
use super::super::codecs;
use super::super::history::Encoded;
use super::sound;
use crate::vencode::choice::{RateMode, SoundMode};

/// ชนิดที่คิดให้
pub const TO: &str = "H.265";
/// บิตต่อจุดภาพต่อเฟรม ภาพใหญ่ใช้ต่อจุดน้อยกว่า · เลขหน้าคือความสูงของภาพ 16:9 ที่มีจุดเท่ากัน หนังที่ตัดขอบดำแล้วจึงอยู่แถวเดียวกับที่ยังไม่ตัด
const PER_DOT: [(f64, f64); 3] = [(1800.0, 0.042), (900.0, 0.062), (600.0, 0.078)];
const PER_SMALL_DOT: f64 = 0.105;
/// คลังไม่ได้จดเฟรมเรต คิดที่หนังทั่วไป
const FPS: f64 = 24.0;
/// ต่ำสุดกับสูงสุดของค่ากลาง · หนังภาพนิ่งใช้น้อยกว่า ภาพเกรนหรือ 60 เฟรมใช้ราวสองเท่า
const SPREAD: [f64; 2] = [0.7, 2.0];
/// ไฟล์จริงน้อยกว่านี้ เรื่องแปลกเรื่องเดียวพาค่ากลางไป
const ENOUGH: usize = 5;
/// ผลจริงห่างจากตารางได้ไม่เกินนี้
const TRUST: [f64; 2] = [0.3, 3.0];

fn per_dot(dots: f64) -> f64 {
    let height = (dots * 9.0 / 16.0).sqrt();
    let row = PER_DOT.iter().find(|(from, _)| height >= *from);
    row.map_or(PER_SMALL_DOT, |(_, bits)| *bits)
}

pub struct Guide {
    /// ผลจริงเป็นกี่เท่าของตาราง
    share: f64,
    /// มาจากกี่ไฟล์ 0 คือใช้ตารางล้วน
    pub real: usize,
}

impl Guide {
    pub fn of(all: &[Encoded]) -> Self {
        let mut shares: Vec<f64> = all.iter().filter_map(share).collect();
        shares.sort_by(f64::total_cmp);
        match shares.get(shares.len() / 2) {
            Some(middle) if shares.len() >= ENOUGH => Self {
                share: middle.clamp(TRUST[0], TRUST[1]),
                real: shares.len(),
            },
            _ => Self {
                share: 1.0,
                real: 0,
            },
        }
    }

    /// บิตเรตของภาพที่น่าจะได้ ต่ำสุดกับสูงสุด
    pub fn kbps(&self, dots: u64) -> [f64; 2] {
        let dots = dots as f64;
        let middle = dots * FPS * per_dot(dots) * self.share / 1000.0;
        SPREAD.map(|times| middle * times)
    }
}

/// ไฟล์ที่แปลงจริงใช้บิตเป็นกี่เท่าของตาราง · ใช้ได้เฉพาะ H.265 ทั้งเรื่องที่คุมด้วยคุณภาพ ตั้งขนาดหรือบิตเรตเองไม่ได้บอกว่าภาพต้องใช้เท่าไหร่
fn share(e: &Encoded) -> Option<f64> {
    let codec = codecs::find(&e.spec.video.encoder)?;
    let by_quality = codec.format == TO && e.spec.video.rate.by() == RateMode::Crf;
    let whole = e.cut.is_none() && !e.joined && !e.result.damaged;
    let (frames, seconds) = (e.result.frames as f64, e.result.duration);
    if !(by_quality && whole) || frames <= 0.0 || seconds.is_nan() || seconds <= 0.0 {
        return None;
    }
    let (dots, sound) = seen(e)?;
    let bits = e.result.total() as f64 * 8.0 - sound * 1000.0 * seconds;
    let share = bits / (dots * frames) / per_dot(dots);
    (share.is_finite() && share > 0.0).then_some(share)
}

/// จุดภาพกับบิตเรตเสียงของไฟล์ที่ได้ · ยังไม่เคยอ่านไฟล์ใหม่ (เปิดแผงครั้งแรกถึงอ่าน) คิดจากต้นฉบับเมื่อแน่ใจว่าไม่ได้ย่อและเสียงอยู่ครบ
fn seen(e: &Encoded) -> Option<(f64, f64)> {
    if let Some(after) = e.after.as_ref().filter(|f| f.width > 0 && f.height > 0) {
        let dots = f64::from(after.width) * f64::from(after.height);
        return Some((dots, sound::of_facts(&after.audio)?));
    }
    let picture = &e.spec.picture;
    let same_size = picture.short == 0 && picture.aspect.is_empty() && !picture.filters.pad.any();
    let same_sound = e.spec.audio.mode == SoundMode::Copy && e.tracks.iter().all(|t| t.keep);
    let before = e.before.as_ref().filter(|_| same_size && same_sound)?;
    let cut = e.crop.unwrap_or_default();
    let wide = before.width.checked_sub(cut.across())?;
    let high = before.height.checked_sub(cut.down())?;
    let dots = f64::from(wide) * f64::from(high);
    (dots > 0.0).then_some((dots, sound::of_facts(&before.audio)?))
}

#[cfg(test)]
#[path = "guide_tests.rs"]
mod tests;
