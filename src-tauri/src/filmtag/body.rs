//! ของที่หน้าจอส่งมาบันทึก ตรวจและจัดให้เรียบร้อยก่อนเขียน (BUGS ข้อ 1229) · ข้อไหนผิดไม่บันทึกเลยทั้งชุด
use std::collections::{HashMap, HashSet};

use serde::Deserialize;
use serde_json::{Map, Value};

use super::book::{Book, How, Kind, Mark, Pin, Who};
use crate::scene::{Num, Span, tidy, tidy_pose, words};

/// ดูฉากเสร็จเริ่มก่อนหมุดเท่านี้ จุดจบที่ตั้งเองจึงอยู่ก่อนหมุดได้ (ข้อ 1.64 1.72)
pub const LEAD: f64 = 60.0;
/// ความยาวที่ไฟล์บอกมักสั้นกว่าเฟรมสุดท้ายได้เล็กน้อย
const PAST_END: f64 = 1.0;
/// เวลาของขอบเฟรมเดียวกันปัดเศษต่างกันได้เท่านี้
const HAIR: f64 = 0.005;
const LONGEST_ID: usize = 64;

#[derive(Clone, Debug, Deserialize)]
pub struct Body {
    pub spans: Vec<RawMark>,
    pub pins: Vec<RawPin>,
    pub cuts: Option<Vec<Num>>,
    pub done: bool,
}

/// ตัวเลขที่ไม่ใช่ตัวเลขมาถึงเป็น null
#[derive(Clone, Debug, Deserialize)]
pub struct RawMark {
    id: String,
    kind: Kind,
    name: String,
    from: Num,
    to: Num,
    frames: [Num; 2],
    liked: bool,
    cast: Vec<String>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct RawPin {
    id: String,
    who: Who,
    how: Option<How>,
    at: Num,
    frame: Num,
    end: Num,
    liked: bool,
}

type Rest = Map<String, Value>;

impl Body {
    /// ของใหม่ของเรื่องนี้ · ช่องที่รุ่นนี้ไม่รู้จักของช่วงเดิมยังอยู่
    pub fn onto(self, old: &Book, duration: f64) -> Result<Book, String> {
        let mut kept: HashMap<&str, &Rest> = HashMap::new();
        kept.extend(old.spans.iter().map(|s| (s.id.as_str(), &s.rest)));
        kept.extend(old.pins.iter().map(|p| (p.id.as_str(), &p.rest)));
        let rest = |id: &str| kept.get(id).map(|r| (*r).clone()).unwrap_or_default();

        let spans = self.spans.into_iter().map(|raw| {
            let rest = rest(&raw.id);
            raw.check(duration, rest)
        });
        let mut spans = spans.collect::<Result<Vec<_>, _>>()?;
        let pins = self.pins.into_iter().map(|raw| {
            let rest = rest(&raw.id);
            raw.check(duration, rest)
        });
        let mut pins = pins.collect::<Result<Vec<_>, _>>()?;

        let mut seen = HashSet::new();
        let ids = spans
            .iter()
            .map(|s| &s.id)
            .chain(pins.iter().map(|p| &p.id));
        for id in ids {
            if id.is_empty() || id.len() > LONGEST_ID || !seen.insert(id.clone()) {
                return Err("เลขประจำช่วงซ้ำหรือไม่ถูกต้อง".into());
            }
        }
        // เลขเฟรมของไฟล์คนละเฟรมเรตเทียบกันไม่ได้ ใช้เวลา (BUGS ข้อ 1526)
        spans.sort_by(|a, b| {
            let at = a.span.from.total_cmp(&b.span.from);
            at.then(a.span.to.total_cmp(&b.span.to))
                .then((a.kind == Kind::Act).cmp(&(b.kind == Kind::Act)))
        });
        pins.sort_by(|a, b| a.at.total_cmp(&b.at));
        apart(&spans)?;
        Ok(Book {
            spans,
            pins,
            cuts: self.cuts.map(|cuts| tidy_cuts(cuts, duration)),
            done: self.done,
            ..old.clone()
        })
    }
}

/// ท่าสองช่วงซ้อนกันไม่ได้ · เรียงแล้ว
fn apart(spans: &[Mark]) -> Result<(), String> {
    let mut last: Option<&Mark> = None;
    for now in spans.iter().filter(|s| s.kind == Kind::Pose) {
        if let Some(last) = last
            && now.span.from < last.span.to - HAIR
        {
            return Err(format!("ช่วงของท่า {} ซ้อนกับ {}", now.name, last.name));
        }
        last = Some(now);
    }
    Ok(())
}

/// เส้นแบ่งเรียงแล้ว ไม่ซ้ำ อยู่ในเรื่อง
fn tidy_cuts(cuts: Vec<Num>, duration: f64) -> Vec<f64> {
    let inside = |at: &f64| at.is_finite() && *at > 0.0 && (duration <= 0.0 || *at < duration);
    let mut cuts: Vec<f64> = cuts.into_iter().flatten().filter(inside).collect();
    cuts.sort_by(f64::total_cmp);
    cuts.dedup_by(|a, b| (*a - *b).abs() < 0.001);
    cuts
}

impl RawMark {
    fn check(self, duration: f64, rest: Rest) -> Result<Mark, String> {
        let name = match self.kind {
            Kind::Pose => tidy_pose(&self.name),
            Kind::Act => tidy(&self.name),
        };
        if name.is_empty() {
            return Err("ช่วงนี้ยังไม่ได้เลือกท่าหรือการกระทำ".into());
        }
        Ok(Mark {
            id: self.id,
            kind: self.kind,
            name,
            span: Span::check(self.from, self.to, self.frames, duration)?,
            liked: self.liked,
            cast: words(&self.cast, tidy),
            rest,
        })
    }
}

impl RawPin {
    fn check(self, duration: f64, rest: Rest) -> Result<Pin, String> {
        let inside =
            |n: &f64| n.is_finite() && *n >= 0.0 && (duration <= 0.0 || *n <= duration + PAST_END);
        let at = self.at.filter(inside).ok_or("หมุดอยู่นอกเรื่อง")?;
        let whole = |n: &f64| n.fract() == 0.0 && (0.0..=f64::from(u32::MAX)).contains(n);
        let frame = self.frame.filter(whole).ok_or("เลขเฟรมของหมุดไม่ถูกต้อง")?;
        let end = self
            .end
            .filter(|end| inside(end) && *end > (at - LEAD).max(0.0));
        Ok(Pin {
            id: self.id,
            who: self.who,
            how: self.how.filter(|_| self.who == Who::Male),
            at,
            frame: frame as u32,
            end,
            liked: self.liked,
            rest,
        })
    }
}

#[cfg(test)]
#[path = "body_tests.rs"]
mod tests;
