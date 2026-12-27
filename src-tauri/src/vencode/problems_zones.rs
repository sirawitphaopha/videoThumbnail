//! ช่วงเวลาที่ตั้งคุณภาพแยก ซ้อนกัน เกินเรื่อง หรือตัวเข้ารหัสไม่รับ (BUGS ข้อ 1075 · รายงานข้อ 8.1.1)
use super::args::VideoJob;
use super::codecs::{self, Codec};
use super::problems::Found;
use super::spec::{EncodeJob, Zone};
use super::zones::{ZONES, has_zones};
use crate::vencode::choice::{RateMode, ZoneMode};

/// เวลาบนจอปัดเป็นมิลลิวินาที จบพอดีกับเรื่องต้องไม่นับว่าเกิน
const ROUNDING: f64 = 0.0015;

/// v ไม่มีคือค่าของภาพยังใช้ไม่ได้ ข้อนั้นบอกไว้แล้ว
pub(super) fn check_zones(f: &mut Found, job: &EncodeJob, codec: &Codec, v: Option<&VideoJob>) {
    if job.zones.is_empty() {
        return;
    }
    if !has_zones(codec) {
        let who = if codec.is_copy() {
            "คัดลอกภาพเดิม"
        } else {
            codec.label
        };
        let mut can: Vec<&str> = codecs::table()
            .codecs
            .iter()
            .filter(|c| has_zones(c))
            .map(|c| c.label)
            .collect();
        can.sort_unstable();
        let text = format!("{who} ตั้งคุณภาพแยกช่วงเวลาไม่ได้ ใช้ได้กับ {}", can.join(" และ "));
        return f.block(ZONES, text);
    }
    if job.spec.video.rate.mode == RateMode::Lossless {
        return f.block(
            ZONES,
            "แบบไม่เสียคุณภาพ ภาพเท่าต้นฉบับทุกเฟรม ตั้งคุณภาพแยกช่วงเวลาไม่ได้",
        );
    }
    let good = |z: &&Zone| z.from.is_finite() && z.to.is_finite() && z.from >= 0.0 && z.to > z.from;
    for z in job.zones.iter().filter(|z| !good(z)) {
        f.block(
            ZONES,
            format!("ช่วงที่เริ่ม {} เวลาจบต้องอยู่หลังเวลาเริ่ม", clock(z.from)),
        );
    }
    let mut order: Vec<&Zone> = job.zones.iter().filter(good).collect();
    order.sort_by(|a, b| a.from.total_cmp(&b.from));
    for pair in order.windows(2) {
        if let [before, next] = pair
            && next.from < before.to
        {
            f.block(
                ZONES,
                format!("ช่วงที่เริ่ม {} ซ้อนกับช่วงก่อนหน้า", clock(next.from)),
            );
        }
    }
    for z in &job.zones {
        if let Some(why) = wrong_value(z) {
            f.block(ZONES, format!("ช่วงที่เริ่ม {} {why}", clock(z.from)));
        }
    }
    let Some(v) = v else { return };
    let end = v.src.duration;
    for z in order.iter().filter(|z| end > 0.0 && z.to > end + ROUNDING) {
        f.block(
            ZONES,
            format!("ช่วงที่จบ {} เกินความยาวเรื่อง {}", clock(z.to), clock(end)),
        );
    }
    if !v.countable() {
        return f.block(
            ZONES,
            "ตัวกรองที่ลบเฟรมทำให้ไม่รู้ล่วงหน้าว่าช่วงเวลาตรงกับเฟรมไหน ตั้งเฟรมเรตคงที่ในหน้าต่างปรับภาพ หรือปิดตัวที่ลบเฟรม",
        );
    }
    for z in order.iter().filter(|z| v.zone_frames(z).is_none()) {
        let why = if job
            .cut
            .is_some_and(|[from, to]| z.to <= from || z.from >= to)
        {
            "อยู่นอกช่วงที่ตัด จึงไม่มีผล"
        } else {
            "สั้นกว่าหนึ่งเฟรม จึงไม่มีผล"
        };
        f.tell(ZONES, format!("ช่วงที่เริ่ม {} {why}", clock(z.from)));
    }
    let locked = order.iter().find(|z| z.mode == ZoneMode::Qp);
    if let Some(z) = locked.filter(|_| v.qp_shift() > 0.0) {
        f.tell(
            ZONES,
            format!(
                "{} นับ QP ของภาพ {} บิตสูงกว่า 8 บิตอยู่ {} โปรแกรมบวกให้แล้ว QP {} ในช่วงเวลาจึงเป็น {} ในคำสั่ง",
                codec.label,
                v.format.bits,
                v.qp_shift(),
                z.value,
                z.value + v.qp_shift()
            ),
        );
    }
}

/// QP เกินจำนวนเต็ม x264 ไม่ยอมเริ่ม x265 ปัดทิ้งเงียบ ๆ · ตัวคูณ 0 x264 ไม่ยอมเริ่ม (ลองแล้ว)
fn wrong_value(z: &Zone) -> Option<&'static str> {
    let fits = |ok: bool, why| (!ok).then_some(why);
    match &z.mode {
        ZoneMode::Qp => fits(
            (0.0..=51.0).contains(&z.value) && z.value.fract() == 0.0,
            "QP รับจำนวนเต็มตั้งแต่ 0 ถึง 51",
        ),
        ZoneMode::Bitrate => fits(
            (0.01..=100.0).contains(&z.value),
            "ตัวคูณบิตเรตรับตั้งแต่ 0.01 ถึง 100",
        ),
        _ => Some("ยังไม่ได้เลือกว่าจะล็อก QP หรือคูณบิตเรต"),
    }
}

/// นาที:วินาที.มิลลิวินาที แบบเดียวกับบนจอ
fn clock(secs: f64) -> String {
    let ms = (secs.max(0.0) * 1000.0).round() as u64;
    format!("{:02}:{:02}.{:03}", ms / 60_000, ms / 1000 % 60, ms % 1000)
}

#[cfg(test)]
#[path = "problems_zones_tests.rs"]
mod tests;
