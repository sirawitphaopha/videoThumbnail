//! วัดทั้งไฟล์เทียบกับต้นฉบับ กราฟคะแนนของหน้าเทียบกับชั้นไฟล์ที่แปลง (แผน encode ชั้น 4.2 · รายงานข้อ 10.14.6)
//! ไฟล์ที่โปรแกรมแปลงเอง รู้ว่าตัดขอบ ย่อ หมุน และจัดเฟรมยังไง ทำแบบเดียวกันกับต้นฉบับแล้วเทียบ · ไฟล์อื่นดูจากขนาดกับเวลา
//! 🔴 ตัวกรองที่เปลี่ยนเนื้อภาพ เช่น ลดนอยส์ ไม่ทำกับต้นฉบับ คะแนนคือความเหมือนต้นฉบับ ไม่ใช่ความเหมือนภาพหลังตัวกรอง
use super::super::key;
use super::super::known::Origins;
use super::level::{Level, trim};
use super::{
    Bout, Film, Measured, Miss, Score, ScoreKind, ScoreRun, Side, Tool, kind_note, measure, one_in,
    place, refusal, tally, unmeasurable,
};
use crate::media::check::fmt_time;
use crate::vencode::Ctx;
use crate::vencode::history::Encoded;
use crate::vencode::lab::reference;
use crate::vencode::scratch::Scratch;
use crate::vencode::text::fps_text;
use crate::vencode::timing::last_shown;

/// ท้ายเรื่องขาดได้เท่านี้ วินาที
const SPARE: f64 = 3.0;
/// จุดบนกราฟ
const POINTS: usize = 2000;
/// วัดราวกี่เฟรมที่ขนาด 1080p ภาพใหญ่กว่าวัดน้อยลงตามจำนวนจุดภาพ · ได้ราวห้าถึงแปดเฟรมต่อวินาที หนังสองชั่วโมงใช้ไม่ถึงสิบนาที
const FRAMES: f64 = 2400.0;
/// VMAF เร็วกว่ามาก แต่หนังทั้งเรื่องทุกเฟรมยังเกินครึ่งชั่วโมง
const VMAF_FRAMES: f64 = 36_000.0;
const XPSNR_FRAMES: f64 = 20_000.0;

pub struct Whole<'a> {
    pub base: &'a Film,
    pub film: &'a Film,
    /// เวลาใน film + ค่านี้ = เวลาใน base · None คือยังไม่รู้
    pub offset: Option<f64>,
    pub origins: &'a Origins,
    /// film แปลงมาจาก base ในโปรแกรมนี้
    pub made: Option<&'a Encoded>,
}

/// สองข้างที่พร้อมวัด
struct Ready {
    base: Side,
    film: Side,
    level: Level,
    /// เวลาของเฟรมแรกที่เทียบในต้นฉบับ
    from: f64,
    /// เฟรมเดียวกันในไฟล์ที่เทียบ
    film_from: f64,
    seconds: f64,
}

pub fn score(kind: ScoreKind, whole: &Whole, cx: &Ctx, phase: &str) -> Result<ScoreRun, Miss> {
    // งานที่ฝังซับไว้อ้างไฟล์ในโฟลเดอร์นี้ ต้องอยู่จนวัดเสร็จ
    let scratch = Scratch::new(cx.work, "score", cx.work)?;
    let refused = |why: String| ScoreRun {
        score: Score::refused(kind, why),
        points: vec![],
        partial: false,
        moved: false,
    };
    let ready = match whole.ready(cx, &scratch) {
        Ok(ready) => ready,
        Err(No::Unfit(why)) => return Ok(refused(why)),
        Err(No::Miss(miss)) => return Err(miss),
    };
    if let Some(why) = refusal(kind, &ready.level) {
        return Ok(refused(why));
    }
    let every = every(kind, &ready);
    let mut notes = ready.level.notes.clone();
    notes.extend(kind_note(kind, &ready.level));
    if every > 1 {
        notes.push(format!("วัดหนึ่งในทุก {every} เฟรมกระจายทั้งเรื่อง"));
    }
    let bout = Bout {
        base: &ready.base,
        film: &ready.film,
        level: &ready.level,
        every,
        cwd: scratch.cwd(),
    };
    let started = std::time::Instant::now();
    let mut on = |at: f64| {
        let pct = (at / ready.seconds.max(0.1) * 100.0).clamp(0.0, 99.9);
        (cx.emit)(crate::vencode::Step {
            phase: phase.into(),
            pct,
            eta: crate::app::outfile::eta(started, pct),
            ..Default::default()
        });
    };
    let Measured { mut spots, missing } = measure(kind, &bout, cx, &mut on)?;
    let reached = spots.last().map_or(0.0, |spot| spot.at);
    let partial = whole.stopped_early(cx, &ready, reached, every);
    if partial {
        notes.push(format!(
            "วัดได้ถึง {} จาก {} แล้วอ่านไฟล์ต่อไม่ได้ ไดรฟ์อาจหลุดหรือไฟล์เสีย คะแนนนี้ไม่ใช่ของทั้งเรื่องและไม่ได้จดไว้",
            fmt_time(reached),
            fmt_time(ready.seconds)
        ));
    }
    notes.extend(whole.missing_note(missing));
    let shift = whole.moved(cx);
    if let Some(beats) = shift {
        notes.push(format!(
            "วัดตอนเลื่อนไฟล์เองไป {beats} เฟรมจากตำแหน่งที่ตรงกัน คะแนนนี้จึงไม่ใช่ของไฟล์และไม่ได้จดไว้"
        ));
    }
    for spot in &mut spots {
        spot.at += ready.from;
    }
    Ok(ScoreRun {
        points: tally::points(kind, &spots, POINTS),
        score: Score::of(kind, &spots, notes),
        partial,
        moved: shift.is_some(),
    })
}

enum No {
    /// สองไฟล์นี้วัดเทียบกันไม่ได้
    Unfit(String),
    Miss(Miss),
}

impl From<Miss> for No {
    fn from(miss: Miss) -> Self {
        Self::Miss(miss)
    }
}

/// เฟรมไม่มีคู่ไม่ถึงส่วนนี้ไม่ต้องบอก เฟรมเดียวที่หายกลางเรื่องไม่เปลี่ยนคะแนน
const FEW: f64 = 0.01;

impl Whole<'_> {
    /// อีกไฟล์ขาดเฟรมไปมาก คะแนนเป็นของเฟรมที่เหลือเท่านั้น · เดิมไฟล์ที่เฟรมหายหนึ่งในสามได้คะแนนสูงโดยไม่บอกอะไร (BUGS ข้อ 1532)
    /// เฟรมเรตต่างกันอยู่แล้ว เฟรมที่ไม่มีคู่เป็นเรื่องปกติ (pace_note)
    fn missing_note(&self, missing: f64) -> Option<String> {
        (missing >= FEW && pace_note(self.base, self.film).is_none()).then(|| {
            format!(
                "เฟรมของต้นฉบับ {:.0}% ไม่มีเฟรมเดียวกันในไฟล์นี้ เฟรมอาจหาย คะแนนนี้นับเฉพาะเฟรมที่มีคู่",
                missing * 100.0
            )
        })
    }

    /// หน้าจอเลื่อนไฟล์ไปกี่เฟรมจากระยะที่โปรแกรมรู้จริง · ไม่รู้ระยะจริงถือว่าไม่ได้เลื่อน (BUGS ข้อ 1526)
    fn moved(&self, cx: &Ctx) -> Option<i64> {
        let known = self.origins.between(cx.tools, self.base, self.film)?;
        let beats = ((self.offset? - known) / self.film.beat()).round() as i64;
        (beats != 0).then_some(beats.abs())
    }

    fn ready(&self, cx: &Ctx, scratch: &Scratch) -> Result<Ready, No> {
        if let Some(why) = [self.base, self.film]
            .iter()
            .find_map(|film| unmeasurable(&film.info.video.dv))
        {
            return Err(No::Unfit(why));
        }
        if self.made.is_some_and(|made| made.joined) {
            return Err(No::Unfit(
                "ไฟล์นี้รวมจากหลายฉาก แต่ละฉากอยู่คนละที่ของต้นฉบับ จึงยังวัดคะแนนทั้งไฟล์ไม่ได้".into(),
            ));
        }
        let known = self.origins.between(cx.tools, self.base, self.film);
        let agrees = |known: f64| {
            let wanted = self.offset.unwrap_or(known);
            (wanted - known).abs() < self.film.beat() / 2.0
        };
        if let Some(made) = self.made
            && known.is_some_and(agrees)
            && let Some(ready) = self.as_made(made, cx, scratch)?
        {
            return Ok(ready);
        }
        self.as_seen(self.offset.or(known).unwrap_or(0.0), cx)
    }

    /// ต้นฉบับผ่านการตัด ย่อ หมุน และจัดเฟรมแบบเดียวกับตอนแปลง · None คือทำตามไม่ได้ ใช้อีกทาง
    fn as_made(&self, made: &Encoded, cx: &Ctx, scratch: &Scratch) -> Result<Option<Ready>, No> {
        let Some(reference) = reference::of_encoded(made, &self.base.info, cx, scratch)? else {
            return Ok(None);
        };
        let seconds = self.film.duration() - self.film.first() + self.film.beat();
        let film = Side::of_film(cx.tools, self.film, self.film.first(), seconds);
        let mut level = match Level::new(&reference.side, &film, trim(&reference.side, &film)) {
            Ok(level) => level,
            Err(why) => return Err(No::Unfit(why)),
        };
        level.notes.splice(0..0, reference.notes);
        Ok(Some(Ready {
            base: reference.side,
            film,
            level,
            from: reference.from,
            film_from: self.film.first(),
            seconds,
        }))
    }

    /// วัดจบก่อนเวลาเพราะอ่านไฟล์ต่อไม่ได้ไหม · ffmpeg ล้มหลังได้เฟรมแล้วถือว่าจบปกติ เดิมคะแนนครึ่งเรื่องถูกจดเป็นทั้งเรื่อง (AUDIT encode ข้อ 44)
    /// ความยาวในหัวไฟล์รวมเสียงที่ยาวกว่าภาพ จึงถามก่อนว่าภาพของสองไฟล์จบตรงนั้นจริงไหม
    fn stopped_early(&self, cx: &Ctx, ready: &Ready, reached: f64, every: usize) -> bool {
        let step = every as f64 * ready.base.beat.max(ready.film.beat);
        let near = |end: f64| end - reached <= step + SPARE;
        let ends_here = |film: &Film, from: f64| {
            let info = &film.info;
            let last = last_shown(cx.tools, &film.path, info.start + info.duration);
            matches!(last, Ok(Some(at)) if near(at - info.start - from))
        };
        !near(ready.seconds)
            && !(ends_here(self.base, ready.from) && ends_here(self.film, ready.film_from))
    }

    /// ดูจากขนาดกับเวลาของสองไฟล์
    fn as_seen(&self, offset: f64, cx: &Ctx) -> Result<Ready, No> {
        let (base, film) = (self.base, self.film);
        let half = base.beat().max(film.beat()) / 2.0;
        let (a, b) = (base.first(), film.first() + offset);
        // ข้างที่เฟรมห่างกว่าเป็นตัวกำหนด อีกข้างมีเฟรมให้เลือกถี่กว่า
        let slower = if film.beat() > base.beat() * 1.01 {
            b
        } else {
            a
        };
        let from = if a.max(b) - slower < half {
            slower
        } else {
            a.max(b)
        };
        let until = base.duration().min(film.duration() + offset);
        let seconds = until - from;
        if seconds <= 0.0 {
            return Err(No::Unfit("สองไฟล์นี้ไม่มีช่วงเวลาที่ตรงกัน".into()));
        }
        let base_side = Side::of_film(cx.tools, base, from, seconds + half);
        let film_side = Side::of_film(cx.tools, film, from - offset, seconds + half);
        let mut cut = trim(&base_side, &film_side);
        if let Some(found) = cut {
            let tool = Tool {
                dir: cx.tools,
                stop: cx.stop,
                hurry: false,
            };
            cut = Some(place::find(
                &tool,
                (base, film),
                offset,
                [from, until],
                found,
            )?);
        }
        let mut level = Level::new(&base_side, &film_side, cut).map_err(No::Unfit)?;
        level.notes.extend(pace_note(base, film));
        Ok(Ready {
            base: base_side,
            film: film_side,
            level,
            from,
            film_from: from - offset,
            seconds,
        })
    }
}

fn pace_note(base: &Film, film: &Film) -> Option<String> {
    let (a, b) = (base.fps(), film.fps());
    ((a - b).abs() > a * 0.01).then(|| {
        format!(
            "เฟรมเรตไม่เท่ากัน ต้นฉบับ {} ไฟล์ที่เทียบ {} วัดเฉพาะเฟรมที่ขึ้นจอพร้อมกัน",
            fps_text(a),
            fps_text(b)
        )
    })
}

/// วัดหนึ่งในทุกกี่เฟรม ให้หนังสองชั่วโมงเสร็จในหลักนาที
fn every(kind: ScoreKind, ready: &Ready) -> usize {
    let frames = ready.seconds / ready.base.beat.max(ready.film.beat);
    let most = match kind {
        ScoreKind::Ssimulacra2 | ScoreKind::Butteraugli => FRAMES,
        ScoreKind::Vmaf => VMAF_FRAMES,
        ScoreKind::Xpsnr => XPSNR_FRAMES,
    };
    one_in(frames, ready.level.size, most)
}

/// รายการที่จดไว้ของไฟล์นี้ ถ้าแปลงมาจากต้นฉบับตัวนี้จริง
pub fn made_from<'a>(all: &'a [Encoded], base: &Film, film: &Film) -> Option<&'a Encoded> {
    let (base, own) = (key(&base.info.path), key(&film.info.path));
    let same = |e: &&Encoded| {
        key(&e.path) == own && key(&e.src) == base && e.result.size == film.info.size
    };
    all.iter().rev().find(same)
}

#[cfg(test)]
#[path = "whole_tests.rs"]
mod tests;
