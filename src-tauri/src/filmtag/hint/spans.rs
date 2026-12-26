//! จากคะแนนของทุกภาพเป็นช่วงที่แนะนำ (BUGS ข้อ 1231) · เป็นตัวคิดล้วน ไม่อ่านไฟล์
use super::kinds::{HintMark, HintSpan, Word};
use super::tags::{self, GROUPS, LABELS, Shot};
use super::vote::{FLOOR, Scores, decide, scene_of, smooth};
use super::words::CHUNK;
use crate::filmtag::book::Kind;

/// ช่วงสั้นกว่านี้ไม่เสนอ วินาที
const SHORTEST: f64 = 10.0;
/// ชนะท่าอื่นเท่านี้ขึ้นไปถือว่ามั่นใจเต็ม · สองเรื่องที่มีเฉลย ช่วงที่ชนะไม่ถึง 0.1 ผิดเกินครึ่ง เกินกว่านั้นถูกราวเก้าในสิบ
const CLEAR: f64 = 0.25;
/// คำว่าใส่ห่างจากต้นท่าไม่เกินนี้ถือว่าใกล้ (แผนใหญ่ข้อ 1.63)
const NEAR: f64 = 40.0;
/// คะแนนเปลือยเฉลี่ยเท่านี้ขึ้นไป
const BARE: f64 = 0.35;
/// ห่างกันไม่เกินนี้รวมเป็นช่วงเดียว
const JOIN: f64 = 60.0;

/// ภาพของทั้งเรื่องที่โมเดลดูแล้ว ภาพที่ n อยู่กลางช่วงที่ n ยาวช่วงละ every วินาที
#[derive(Clone, Copy)]
pub struct Seen<'a> {
    pub every: f64,
    pub shots: &'a [Shot],
    /// เส้นแบ่งซีน เรียงแล้ว
    pub cuts: &'a [f64],
    pub duration: f64,
}

impl Seen<'_> {
    fn times(&self) -> Vec<f64> {
        (0..self.shots.len())
            .map(|n| (n as f64 + 0.5) * self.every)
            .collect()
    }

    /// ขอบซ้ายของช่วงที่ n · มีเส้นแบ่งซีนระหว่างกลางสองช่วง ใช้เส้นนั้น
    fn edge(&self, n: usize) -> f64 {
        if n == 0 {
            return 0.0;
        }
        let (at, half) = (n as f64 * self.every, self.every / 2.0);
        let between = |cut: &&f64| at - half < **cut && **cut <= at + half;
        let edge = self.cuts.iter().find(between).copied().unwrap_or(at);
        if self.duration > 0.0 {
            edge.min(self.duration)
        } else {
            edge
        }
    }

    /// ช่วงที่ค่าเดียวกันต่อเนื่องในซีนเดียว (ภาพแรก ภาพหลังภาพสุดท้าย)
    fn runs<T: PartialEq>(&self, times: &[f64], values: &[T]) -> Vec<(usize, usize)> {
        let mut runs: Vec<(usize, usize)> = vec![];
        let mut last: Option<(&T, usize)> = None;
        for (n, (value, at)) in values.iter().zip(times).enumerate() {
            let here = (value, scene_of(self.cuts, *at));
            match runs.last_mut() {
                Some((_, end)) if last == Some(here) => *end = n + 1,
                _ => runs.push((n, n + 1)),
            }
            last = Some(here);
        }
        runs
    }

    /// ทุกช่วงของท่าหลักกับใช้ปาก · marks คำที่ได้ยิน ไม่มีคือยังไม่ได้ฟังเรื่องนี้
    pub fn spans(&self, marks: Option<&[HintMark]>) -> Vec<HintSpan> {
        let times = self.times();
        let scores: Vec<Scores<GROUPS>> = self.shots.iter().map(tags::groups).collect();
        let means = smooth(&times, &scores, self.cuts);
        let picked = decide(&times, &means, self.cuts, self.every);
        let mut out: Vec<HintSpan> = vec![];
        for (first, end) in self.runs(&times, &picked) {
            let group = picked.get(first).copied().flatten();
            let Some((group, (kind, name))) =
                group.and_then(|group| Some((group, *LABELS.get(group)?)))
            else {
                continue;
            };
            let (from, to) = (self.edge(first), self.edge(end));
            if to - from < SHORTEST {
                continue;
            }
            let won = means.get(first..end).unwrap_or_default();
            out.push(HintSpan {
                id: id_of(name, from),
                kind,
                name: name.into(),
                from,
                to,
                sure: sure(won, group),
                unsure: false,
            });
        }
        self.doubt(&mut out, marks.unwrap_or_default());
        out
    }

    /// ท่าแรกของแต่ละซีนที่ไม่มีคำว่าใส่ใกล้ ๆ · ทั้งเรื่องไม่มีคำนี้เลย ไม่ใช้กฎนี้
    fn doubt(&self, spans: &mut [HintSpan], marks: &[HintMark]) {
        let put: Vec<f64> = marks
            .iter()
            .filter(|mark| mark.kind == Word::In)
            .map(|mark| mark.at)
            .collect();
        if put.is_empty() {
            return;
        }
        let mut last = None;
        for span in spans.iter_mut().filter(|span| span.kind == Kind::Pose) {
            let scene = Some(scene_of(self.cuts, span.from));
            if last == scene {
                continue;
            }
            last = scene;
            // คำอยู่ตรงไหนก็ได้ในท่อนของมัน
            let near = |at: &f64| (at - NEAR..=at + CHUNK + NEAR).contains(&span.from);
            span.unsure = !put.iter().any(near);
        }
    }

    /// ช่วงที่เห็นว่าเปลือย
    pub fn bare(&self) -> Vec<(f64, f64)> {
        let times = self.times();
        let scores: Vec<Scores<1>> = self.shots.iter().map(tags::bare).collect();
        let bare: Vec<bool> = smooth(&times, &scores, self.cuts)
            .iter()
            .map(|[mean]| *mean >= BARE)
            .collect();
        let runs = self.runs(&times, &bare).into_iter();
        let on = runs.filter(|(first, _)| bare.get(*first) == Some(&true));
        join(
            on.map(|(first, end)| (self.edge(first), self.edge(end))),
            JOIN,
        )
    }
}

/// รวมช่วงที่ห่างกันไม่เกิน gap · รับมาเรียงแล้ว
pub fn join(spans: impl Iterator<Item = (f64, f64)>, gap: f64) -> Vec<(f64, f64)> {
    let mut out: Vec<(f64, f64)> = vec![];
    for (from, to) in spans {
        match out.last_mut() {
            Some((_, end)) if from - *end <= gap => *end = end.max(to),
            _ => out.push((from, to)),
        }
    }
    out
}

/// ชนะท่าที่รองลงมาเฉลี่ยเท่าไหร่ เทียบกับที่ถือว่าชัด
fn sure(means: &[Scores<GROUPS>], group: usize) -> f64 {
    let lead = |mean: &Scores<GROUPS>| {
        let others = mean.iter().enumerate().filter(|(i, _)| *i != group);
        let next = others.map(|(_, score)| *score).fold(FLOOR, f64::max);
        mean.get(group).map_or(0.0, |won| (won - next).max(0.0))
    };
    let all: f64 = means.iter().map(lead).sum();
    let share = all / means.len().max(1) as f64 / CLEAR;
    (share.min(1.0) * 100.0).round() / 100.0
}

/// เลขของสิ่งที่แนะนำ ดูซ้ำได้ผลเดิมได้เลขเดิม
pub fn id_of(name: &str, at: f64) -> String {
    let name = name.to_lowercase().replace(' ', "-");
    format!("{name}-{:.0}", at * 10.0)
}

#[cfg(test)]
#[path = "spans_tests.rs"]
mod tests;
