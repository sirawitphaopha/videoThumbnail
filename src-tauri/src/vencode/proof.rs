//! ใบตรวจเทียบต้นฉบับของไฟล์ที่แปลงเสร็จ (BUGS ข้อ 1211 1212 · AUDIT encode ข้อ 3 กับ 105)
//! อ่านเสียงกับซับทุกก้อนของทั้งสองไฟล์โดยไม่ถอด บวกความยาวและทำลายนิ้วมือรายแทร็ก · เสียงขาดไม่ปล่อยไฟล์
//! ซับ บท ฟอนต์ หรือปกไม่ครบ ปล่อยไฟล์แต่จดไว้ในใบ และไม่ให้ทิ้งต้นฉบับ (queue/trash.rs)
use std::ffi::OsString;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::args::words;
use super::proc::{self, End};
use super::run::Work;
use super::source::SourceInfo;
use super::spec::EncodeResult;
use crate::app::finish::ApplyProblem;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Verdict {
    /// ทุกไบต์ตรงกับต้นฉบับ
    Exact,
    #[default]
    Whole,
    /// ตั้งไว้ว่าไม่เอา หรือกล่องไฟล์เก็บไม่ได้ซึ่งบอกไว้ก่อนเริ่มแล้ว
    Left,
    Lost,
    /// อ่านมาเทียบไม่ได้
    Unknown,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Item {
    /// นับเป็นเฟรม
    Picture,
    /// นับเป็นวินาที
    Sound,
    /// นับเป็นบรรทัด
    Subs,
    Chapters,
    Fonts,
    Cover,
}

/// หนึ่งแถวของใบตรวจ
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    pub item: Item,
    /// แทร็กที่เท่าไหร่ของต้นฉบับ นับจาก 1 · ของที่มีชิ้นเดียวคือ 0
    pub track: usize,
    /// รหัสภาษา ว่างคือไม่มี
    pub lang: String,
    /// ชื่อแทร็ก
    pub title: String,
    pub old: f64,
    pub new: f64,
    pub verdict: Verdict,
}

impl Row {
    /// ประโยคบอกของที่หายไป ครบหรือตั้งใจไม่เอาได้ None (AUDIT encode ข้อ 73)
    pub fn missing(&self) -> Option<String> {
        if self.verdict != Verdict::Lost {
            return None;
        }
        let Self {
            track, old, new, ..
        } = self;
        Some(match self.item {
            Item::Picture => return None,
            Item::Sound => {
                format!("เสียงแทร็กที่ {track} มี {new:.0} จาก {old:.0} วินาทีของต้นฉบับ")
            }
            Item::Subs => format!("ซับแทร็กที่ {track} มี {new} จาก {old} บรรทัดของต้นฉบับ"),
            Item::Chapters => format!("บทไม่ครบ ต้นฉบับมี {old} บท ไฟล์ใหม่มี {new}"),
            Item::Fonts => format!("ฟอนต์ไม่ครบ ต้นฉบับมี {old} ไฟล์ ไฟล์ใหม่มี {new}"),
            Item::Cover => "ปกไม่ติดไปในไฟล์ใหม่".into(),
        })
    }
}

impl EncodeResult {
    /// มีของที่ต้นฉบับมีแต่ไฟล์ใหม่ไม่ครบ หรือยังบอกไม่ได้ว่าครบ
    pub fn lacks(&self) -> bool {
        let short = |row: &Row| matches!(row.verdict, Verdict::Lost | Verdict::Unknown);
        self.proof.iter().any(short)
    }
}

/// ที่นับได้จากแทร็กหนึ่ง
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Tally {
    pieces: u64,
    secs: f64,
    /// ก้อนสุดท้ายจบวินาทีไหน
    end: f64,
    /// ลายนิ้วมือของทุกก้อนตามลำดับ
    print: u64,
}

/// นับทุกก้อนของแทร็กพวกนี้ ลำดับตามที่ขอ · least คือขนาดไบต์ที่น้อยสุดที่นับ
struct Counter {
    all: Vec<(Tally, DefaultHasher)>,
    /// วินาทีต่อหนึ่งหน่วยเวลา ตามลำดับแทร็ก
    units: Vec<f64>,
    least: Vec<u64>,
}

impl Tally {
    /// ก้อนเดียวกันทุกก้อนตามลำดับเดิม เวลาของสองกล่องเขียนไม่เหมือนกันได้
    fn same(self, other: Self) -> bool {
        (self.pieces, self.print) == (other.pieces, other.print)
    }
}

impl Counter {
    fn new(least: Vec<u64>) -> Self {
        let count = least.len();
        Self {
            all: vec![Default::default(); count],
            units: vec![0.0; count],
            least,
        }
    }

    /// บรรทัดของ framehash · หัวบอกหน่วยเวลา #tb 0: 1/1000 · ก้อนเขียน แทร็ก, dts, pts, ยาว, ไบต์, ลาย
    fn read(&mut self, line: &str) {
        if let Some(unit) = line.strip_prefix("#tb ") {
            let read = || {
                let (at, unit) = unit.split_once(": ")?;
                let (top, low) = unit.trim().split_once('/')?;
                let unit = top.parse::<f64>().ok()? / low.parse::<f64>().ok()?;
                Some((at.parse::<usize>().ok()?, unit))
            };
            if let Some((at, unit)) = read()
                && let Some(slot) = self.units.get_mut(at)
            {
                *slot = unit;
            }
            return;
        }
        let words: Vec<&str> = line.split(',').map(str::trim).collect();
        // ท้ายบรรทัดมีข้อมูลพ่วงของก้อนนั้นได้ ไฟล์ TS มีทุกก้อน ไม่ใช่เนื้อเสียง
        let [at, _, start, long, bytes, print, ..] = words.as_slice() else {
            return;
        };
        let Ok(at) = at.parse::<usize>() else { return };
        let number = |text: &str| text.parse::<f64>().unwrap_or(0.0);
        let (Some(unit), Some(least)) = (self.units.get(at), self.least.get(at)) else {
            return;
        };
        // ก้อนที่จบก่อนต้นช่วง ตัวอ่านกระโดดไปก่อนถึงจุดที่สั่ง
        let early = number(start) + number(long) <= 0.0 && number(start) < 0.0;
        if early || bytes.parse::<u64>().unwrap_or(0) < *least {
            return;
        }
        if let Some((tally, hasher)) = self.all.get_mut(at) {
            tally.pieces += 1;
            tally.secs += number(long) * unit;
            tally.end = tally.end.max((number(start) + number(long)) * unit);
            print.hash(hasher);
        }
    }

    fn done(self) -> Vec<Tally> {
        let close = |(tally, hasher): (Tally, DefaultHasher)| Tally {
            print: hasher.finish(),
            ..tally
        };
        self.all.into_iter().map(close).collect()
    }
}

/// อ่านทั้งไฟล์หนึ่งรอบ ไม่ถอด · seek คือช่วงที่ตัด
fn count(
    w: &Work,
    file: &Path,
    seek: Vec<String>,
    tracks: &[(u64, u64)],
    on: &dyn Fn(f64),
) -> Result<Vec<Tally>, Stop> {
    let mut args = words("-hide_banner -nostdin -loglevel level+error");
    args.extend(seek);
    args.extend(["-i".into(), file.to_string_lossy().to_string()]);
    for (stream, _) in tracks {
        args.extend(["-map".into(), format!("0:{stream}")]);
    }
    args.extend(words("-c copy -f framehash -hash murmur3 -"));
    let os: Vec<OsString> = args.iter().map(OsString::from).collect();
    let mut counter = Counter::new(tracks.iter().map(|(_, least)| *least).collect());
    let mut lines = 0u32;
    let end = proc::run(w.cx, w.scratch.cwd(), "ffmpeg", &os, &mut |line| {
        counter.read(line);
        lines = lines.wrapping_add(1);
        if lines.is_multiple_of(4096) {
            let far = counter.all.iter().map(|(t, _)| t.secs).fold(0.0, f64::max);
            on(far / w.secs.max(0.1));
        }
    });
    match end {
        Ok(End::Done(_)) => Ok(counter.done()),
        Ok(End::Cancelled) => Err(Stop::Cancelled),
        Ok(End::Failed(why)) => Err(Stop::Failed(why.line())),
        Err(why) => Err(Stop::Failed(why)),
    }
}

enum Stop {
    Cancelled,
    Failed(String),
}

/// ตัวรวมไฟล์ตัดก้อนที่คร่อมต้นหรือท้ายได้ จึงยอมให้สั้นกว่าเท่านี้
fn slack(secs: f64) -> f64 {
    (secs * 0.005).max(1.0)
}

/// ความยาวเสียงที่มีอยู่จริงของสองไฟล์ · ชนิดที่ไม่บอกความยาวของก้อนได้ 0 เทียบจำนวนก้อนแทนเมื่อคัดลอก
fn judge_sound(old: Tally, new: Tally, copied: bool, spare: f64) -> Verdict {
    if copied && old.same(new) {
        return Verdict::Exact;
    }
    if old.pieces > 0 && new.pieces == 0 {
        return Verdict::Lost;
    }
    let short = if old.secs > 0.0 && new.secs > 0.0 {
        new.secs + slack(old.secs) + spare < old.secs
    } else {
        copied && spare == 0.0 && (new.pieces as f64) < old.pieces as f64 * 0.98
    };
    if short { Verdict::Lost } else { Verdict::Whole }
}

fn judge_subs(old: Tally, new: Tally, cut: bool) -> Verdict {
    if old.same(new) {
        Verdict::Exact
    } else if !cut && new.pieces < old.pieces || cut && new.pieces == 0 && old.pieces > 0 {
        Verdict::Lost
    } else {
        Verdict::Whole
    }
}

/// ของที่นับเป็นชิ้น · wanted คือตั้งไว้ว่าเอาและกล่องไฟล์เก็บได้
fn judge_things(old: usize, new: usize, wanted: bool) -> Verdict {
    if !wanted {
        Verdict::Left
    } else if new < old {
        Verdict::Lost
    } else {
        Verdict::Whole
    }
}

/// ซับของ MP4 มีก้อนว่างสองไบต์คั่นระหว่างบรรทัด ไม่ใช่บรรทัดที่หาย
fn least_bytes(codec: &str) -> u64 {
    if codec == "mov_text" { 3 } else { 1 }
}

/// ใบตรวจ กับเหตุที่ไม่ปล่อยไฟล์
pub struct Proof {
    pub rows: Vec<Row>,
    pub refuse: Vec<String>,
}

/// frames คือจำนวนเฟรมที่ตรวจแล้วว่าครบ exact คือเทียบทุกจุดกับต้นฉบับแล้ว · ผิดพลาดคือผู้ใช้สั่งหยุด
pub fn make(
    w: &Work,
    file: &Path,
    new: &SourceInfo,
    (frames, exact): (u64, bool),
) -> Result<Proof, ApplyProblem> {
    let mut rows = vec![Row {
        item: Item::Picture,
        track: 0,
        lang: String::new(),
        title: String::new(),
        old: frames as f64,
        new: frames as f64,
        verdict: if exact {
            Verdict::Exact
        } else {
            Verdict::Whole
        },
    }];
    let mut refuse = vec![];
    if w.video.container.id != "raw" {
        rows.extend(tracks(w, file, new, &mut refuse)?);
        rows.extend(things(w, new));
    }
    Ok(Proof { rows, refuse })
}

/// เสียงที่หยุดก่อนเรื่องจบ ต่างจากเสียงที่แหว่งตรงกลาง แบบแรกคือไฟล์ขาดแน่นอน จึงไม่ปล่อย
fn stops_early(old: Tally, new: Tally, spare: f64) -> bool {
    old.end > 0.0 && new.end + slack(old.end) + spare < old.end
}

fn tracks(
    w: &Work,
    file: &Path,
    new: &SourceInfo,
    refuse: &mut Vec<String>,
) -> Result<Vec<Row>, ApplyProblem> {
    let sounds = w.tracks.audio.iter().map(|a| (a.src.stream, 1));
    let subs = w
        .tracks
        .subs
        .iter()
        .map(|s| (s.src.stream, least_bytes(&s.src.codec)));
    let old: Vec<(u64, u64)> = sounds.chain(subs).collect();
    let made = new.audio.iter().map(|a| (a.stream, 1));
    let made: Vec<(u64, u64)> = made
        .chain(new.subs.iter().map(|s| (s.stream, least_bytes(&s.codec))))
        .collect();
    let (mut before, mut after) = (None, None);
    if !old.is_empty() {
        let phase = "กำลังเทียบเสียงกับซับกับต้นฉบับ";
        let show = |part: f64| w.meter.show(phase, w.meter.proof, part, None, 0);
        show(0.0);
        let src = Path::new(&w.src.path);
        let read = count(w, src, w.video.cut_args(), &old, &|p| show(p * 0.5)).and_then(|old| {
            Ok((
                old,
                count(w, file, vec![], &made, &|p| show(0.5 + p * 0.5))?,
            ))
        });
        match read {
            Ok((old, new)) => (before, after) = (Some(old), Some(new)),
            Err(Stop::Failed(why)) => w.note(format!("อ่านเสียงกับซับมาเทียบกับต้นฉบับไม่ได้ {why}")),
            Err(Stop::Cancelled) => return Err(w.stopped()),
        }
    }
    w.meter.finish(w.meter.proof);
    let cut = w.video.cut;
    let pair = |n: usize| {
        let one = |all: &Option<Vec<Tally>>| all.as_ref().and_then(|all| all.get(n).copied());
        one(&before).zip(one(&after))
    };
    let place =
        |all: &[u64], stream: u64| all.iter().position(|s| *s == stream).map_or(0, |n| n + 1);
    let of_source: Vec<u64> = w.src.audio.iter().map(|a| a.stream).collect();
    let mut rows = vec![];
    for (n, out) in w.tracks.audio.iter().enumerate() {
        let mut row = Row {
            item: Item::Sound,
            track: place(&of_source, out.src.stream),
            lang: out.src.tag.lang.clone(),
            title: out.src.tag.title.clone(),
            old: 0.0,
            new: 0.0,
            verdict: Verdict::Unknown,
        };
        if let Some((mut old, new)) = pair(n) {
            if let Some([from, to]) = cut {
                old.secs = old.secs.min(to - from);
                old.end = old.end.min(to - from);
            }
            // แทร็กที่เลื่อนไปก่อนต้นเรื่องถูกตัดหัวออก ที่ช้าลงเลยท้ายเรื่องไม่ถูกตัด
            let spare = (-out.delay).max(0.0);
            let copied = out.convert.is_none();
            row.verdict = judge_sound(old, new, copied, spare);
            (row.old, row.new) = (old.secs, new.secs);
            if row.verdict == Verdict::Lost && stops_early(old, new, spare) {
                refuse.push(format!(
                    "เสียงแทร็กที่ {} หยุดที่วินาทีที่ {:.0} แต่ในต้นฉบับมีถึงวินาทีที่ {:.0}",
                    row.track, new.end, old.end
                ));
            }
        }
        rows.push(row);
    }
    let sounds = w.tracks.audio.len();
    let of_source: Vec<u64> = w.src.subs.iter().map(|s| s.stream).collect();
    for (n, out) in w.tracks.subs.iter().enumerate() {
        let found = pair(sounds + n);
        let verdict = found.map_or(Verdict::Unknown, |(old, new)| {
            judge_subs(old, new, cut.is_some() || out.delay < 0.0)
        });
        let (old, new) = found.unwrap_or_default();
        rows.push(Row {
            item: Item::Subs,
            track: place(&of_source, out.src.stream),
            lang: out.src.tag.lang.clone(),
            title: out.src.tag.title.clone(),
            old: old.pieces as f64,
            new: new.pieces as f64,
            verdict,
        });
    }
    Ok(rows)
}

/// บท ฟอนต์ ปก ที่ต้นฉบับมี
fn things(w: &Work, new: &SourceInfo) -> Vec<Row> {
    let (src, spec, c) = (w.src, w.spec, w.video.container);
    let whole = w.video.cut.is_none();
    let all = [
        (
            Item::Chapters,
            src.chapters,
            new.chapters,
            spec.chapters && c.chapters && whole,
        ),
        (
            Item::Fonts,
            src.fonts,
            new.fonts,
            spec.fonts && c.id == "mkv",
        ),
        (
            Item::Cover,
            usize::from(src.cover),
            usize::from(new.cover),
            spec.cover && c.cover,
        ),
    ];
    let there = all.into_iter().filter(|(_, old, ..)| *old > 0);
    there
        .map(|(item, old, new, wanted)| Row {
            item,
            track: 0,
            lang: String::new(),
            title: String::new(),
            old: old as f64,
            new: new as f64,
            verdict: judge_things(old, new, wanted),
        })
        .collect()
}

#[cfg(test)]
#[path = "proof_tests.rs"]
mod tests;
