//! เฟรมเรตกับจำนวนเฟรมของภาพเคลื่อนไหว และตัวกรองที่เว้นเฟรม (BUGS ข้อ 1113 · รายงานข้อ 14.17.1)
//! 🔴 ใช้ fps ของ ffmpeg อย่างเดียวแล้วเว้นเฟรมไม่เท่ากันแม้เฟรมเรตหารลงตัว เวลาใน MKV ปัดเป็นมิลลิวินาที ครึ่งพอดีจึงปัดขึ้นบ้างลงบ้าง (ลองแล้ว)
//! ที่นี่จัดเฟรมลงช่องของหนังก่อน นับเป็นเลขเฟรม แล้วเลือกเฟรมที่แสดงอยู่ ณ เวลานั้น
use super::limits::Cap;
use super::spec::{FpsMode, FpsWish};
use crate::vencode::timing::Rational;

/// เลขที่หน้าจอส่งมาเหลือสามตำแหน่ง ห่างไม่เกินนี้คือตั้งใจให้หารลงตัว
const NEAR: f64 = 0.001;

/// เฟรมเรตของไฟล์ · film คือเฟรมเรตของหนังหลังผ่านตัวกรอง
/// เกินเพดานแล้วหารด้วยเลขถัดไปจนไม่เกิน ยังเว้นเฟรมเท่ากัน · ตั้งเองเกินเพดานเป็นข้อผิดพลาด
pub fn rate_of(wish: FpsWish, film: Rational, cap: Cap) -> Result<Rational, String> {
    if film.den == 0 {
        return Err("ไม่รู้เฟรมเรตของหนังเรื่องนี้".into());
    }
    let fits = |r: &Rational| r.fps() <= cap.fps * 1.0001;
    let share = |least: u32| {
        (least..=1000)
            .map(|n| film.times(1, n))
            .find(fits)
            .unwrap_or(film)
    };
    match wish.mode {
        FpsMode::Half => Ok(share(2)),
        FpsMode::Same => Ok(share(1)),
        FpsMode::Own => {
            let rate = own(wish.value, film)?;
            if fits(&rate) {
                Ok(rate)
            } else {
                Err(format!("เฟรมเรตของไฟล์ชนิดนี้ไม่เกิน {} เฟรมต่อวินาที", cap.fps))
            }
        }
    }
}

/// เลขที่ตั้งเอง · 11.988 ของหนัง 23.976 คือหนึ่งในสอง ไม่ใช่ 11.988 เป๊ะ
fn own(value: f64, film: Rational) -> Result<Rational, String> {
    if !(value.is_finite() && value >= 0.1) {
        return Err("เฟรมเรตไม่ถูกต้อง".into());
    }
    let each = (film.fps() / value).round();
    if (1.0..=1000.0).contains(&each) {
        let even = film.times(1, each as u32);
        if (even.fps() - value).abs() <= NEAR {
            return Ok(even);
        }
    }
    Ok(Rational::near(value).times(1, 1))
}

/// เฟรมของหนังในช่วงนี้กลายเป็นกี่เฟรม · secs ความยาวของช่วงก่อนเร่ง
pub fn frames_of(secs: f64, film: Option<Rational>, speed: f64, rate: Rational) -> u64 {
    let made = match film {
        // นับเป็นเฟรมเต็มก่อน เศษมิลลิวินาทีของเวลาในไฟล์ไม่ทำให้ได้คนละจำนวน
        Some(film) => (secs * film.fps()).round() / film.fps() / speed * rate.fps(),
        None => secs / speed * rate.fps(),
    };
    // เผื่อเศษทศนิยม ครึ่งพอดีปัดขึ้นเสมอ
    ((made + 1e-6).round() as u64).max(1)
}

/// ตัวกรองที่ต่อท้ายกราฟของหนัง ได้ภาพตามเฟรมเรตของไฟล์ · film ไม่มีคือเวลาของเฟรมไม่เท่ากัน ใช้เวลาจริง
pub fn sampling(film: Option<Rational>, speed: f64, rate: Rational) -> String {
    // เริ่มก่อนหนึ่งในหมื่นวินาที เฟรมที่ตรงช่องพอดีต้องได้ช่องนั้น ไม่ใช่ช่องถัดไป
    let pick = format!("fps=fps={rate}:round=up");
    match film {
        Some(film) => format!(
            "fps=fps={film},settb=expr=1/1000000,setpts=(N/({film}*{speed})-0.0001)/TB,{pick}"
        ),
        None => {
            // ตัวกรองไม่รู้ว่าภาพสุดท้ายค้างนานแค่ไหน fps ทิ้งภาพนั้นถ้าไม่มีภาพตามหลัง
            // ซ้ำให้หนึ่งภาพก่อน แล้วต่อไปเรื่อย ๆ จำนวนเฟรมในคำสั่งเป็นตัวหยุด (AUDIT encode ข้อ 99)
            format!(
                "settb=expr=1/1000000,setpts=(PTS-STARTPTS)/{speed}-100,tpad=stop=1:stop_mode=clone,{pick},tpad=stop=-1:stop_mode=clone"
            )
        }
    }
}

#[cfg(test)]
#[path = "pace_tests.rs"]
mod tests;
