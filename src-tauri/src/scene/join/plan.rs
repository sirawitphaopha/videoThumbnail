//! ก่อนรวมบอกได้ว่าต่อตรง ๆ ได้ไหม ไม่ได้เพราะฉากไหนข้อไหน และจะได้กี่เฟรม (BUGS ข้อ 1112 · แผน encode ชั้น 2.5)
use std::path::Path;

use super::super::cut::{Slice, film::parts_of, slice_of, source_of, told};
use super::super::saved::{SavedScene, Span};
use super::traits::Traits;
use super::{JoinPlan, Reason, order};
use crate::scene::edit::file_name;
use crate::vencode::source::SourceInfo;

/// ฉากที่จะตัดหรือรวม เฉพาะที่ต้องรู้
#[derive(Clone, Debug, PartialEq)]
pub struct Shot {
    pub id: String,
    pub film: String,
    pub here: bool,
    pub span: Span,
}

impl Shot {
    pub fn of(s: &SavedScene) -> Self {
        Self {
            id: s.scene.id.clone(),
            film: s.scene.file.path.clone(),
            here: s.here,
            span: s.scene.span,
        }
    }

    pub fn path(&self) -> &Path {
        Path::new(&self.film)
    }

    /// หนังของฉากนี้ยังอยู่
    pub fn there(&self) -> Result<(), String> {
        if self.here && self.path().is_file() {
            return Ok(());
        }
        Err(format!("หาไฟล์หนังไม่เจอ {}", file_name(&self.film)))
    }

    fn slice(&self, tools: &Path) -> Result<Slice, String> {
        self.there()?;
        slice_of(tools, self.path(), &self.span).map_err(told)
    }

    /// หนังของฉากนี้ แทร็กเรียงตามฉากแรกของชุด ตัดกับเทียบต้องใช้ตัวเดียวกัน
    pub fn film(&self, tools: &Path, shots: &[Self]) -> Result<SourceInfo, String> {
        let own = source_of(tools, &self.film)?;
        // หนังของฉากแรกหาไม่เจอ ข้อของฉากนั้นบอกเองอยู่แล้ว
        let first = shots.first().and_then(|s| source_of(tools, &s.film).ok());
        Ok(first.map_or_else(
            || SourceInfo::clone(&own),
            |first| order::like(&own, &first),
        ))
    }

    fn traits(&self, tools: &Path, shots: &[Self]) -> Result<Traits, String> {
        let info = self.film(tools, shots)?;
        Ok(Traits::of(&info, &*parts_of(tools, self.path())?))
    }
}

/// อ่านพร้อมกันเท่านี้ ฮาร์ดดิสก์อ่านหลายที่พร้อมกันแล้วช้าลงทุกที่
const READERS: usize = 4;

/// ทำกับทุกฉากพร้อมกัน คำตอบเรียงตามเดิม
fn each<T: Send>(
    shots: &[Shot],
    ask: impl Fn(&Shot) -> Result<T, String> + Sync,
) -> Vec<Result<T, String>> {
    let share = shots.len().div_ceil(READERS).max(1);
    let ask = &ask;
    std::thread::scope(|scope| {
        let hands: Vec<_> = shots
            .chunks(share)
            .map(|part| {
                (
                    part.len(),
                    scope.spawn(move || part.iter().map(ask).collect::<Vec<_>>()),
                )
            })
            .collect();
        let broken = |count: usize| {
            let why = || Err("โปรแกรมทำงานผิดพลาดตอนอ่านไฟล์หนัง".to_string());
            std::iter::repeat_with(why).take(count).collect()
        };
        hands
            .into_iter()
            .flat_map(|(count, hand)| hand.join().unwrap_or_else(|_| broken(count)))
            .collect()
    })
}

/// ช่วงที่จะได้จริงของทุกฉาก
pub fn slices(tools: &Path, shots: &[Shot]) -> Vec<Result<Slice, String>> {
    each(shots, |shot| shot.slice(tools))
}

/// คีย์เฟรมแบบนี้ตัวถอดนับลำดับภาพต่อจากฉากก่อน · ลองแล้ว x265 สองเฟรมท้ายของฉากก่อนขึ้นหลังเฟรมแรกของฉากนี้ x264 ฉากหลังหายทั้งฉาก
const OPEN: &str =
    "ฉากนี้เริ่มที่คีย์เฟรมแบบ open-gop ซึ่งอ้างถึงภาพก่อนหน้า ต่อท้ายฉากอื่นแล้วภาพหลังรอยต่อสลับลำดับหรือหายไป";

pub fn plan(tools: &Path, shots: &[Shot]) -> JoinPlan {
    let slices = slices(tools, shots);
    let traits = each(shots, |shot| {
        shot.there().and_then(|()| shot.traits(tools, shots))
    });
    let first = traits.first().and_then(|t| t.as_ref().ok());
    let mut why = vec![];
    let (mut frames, mut seconds) = (0, 0.0);
    for (n, (shot, (slice, own))) in shots.iter().zip(slices.iter().zip(&traits)).enumerate() {
        let mut say = |text: String| {
            why.push(Reason {
                id: shot.id.clone(),
                text,
            });
        };
        let slice = match slice {
            Ok(slice) => slice,
            Err(why) => {
                say(why.clone());
                frames += u64::from(shot.span.frames[1] - shot.span.frames[0] + 1);
                seconds += shot.span.to - shot.span.from;
                continue;
            }
        };
        frames += u64::from(slice.count());
        seconds += slice.seconds();
        match (own, first) {
            (Ok(own), Some(first)) => own.differ(first).into_iter().for_each(&mut say),
            (Err(why), _) => say(why.clone()),
            (Ok(_), None) => {}
        }
        if n > 0 && slice.open {
            say(OPEN.into());
        }
    }
    JoinPlan {
        ok: why.is_empty(),
        why,
        frames,
        seconds,
    }
}

#[cfg(test)]
#[path = "plan_tests.rs"]
mod tests;
