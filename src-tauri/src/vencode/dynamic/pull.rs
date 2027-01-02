//! อ่านข้อมูลรายเฟรมออกจากไฟล์ โดยไม่ถอดภาพ (BUGS ข้อ 1169)
//! ffmpeg คัดเฉพาะส่วนที่ต้องใช้ลงไฟล์พักสองไฟล์ เนื้อกับรายการเวลาและขนาดของแต่ละเฟรม · หนัง 60 GB เหลือไม่กี่สิบ MB
//! แก้ให้ตรงกับไฟล์ใหม่ตั้งแต่ตรงนี้ ข้อมูลที่เก็บไว้จึงใส่ได้เลย · ไม่โหลดทั้งก้อนเข้าแรม จำแค่ที่อยู่ของแต่ละเฟรม
use crate::app::finish::Trouble;
use std::ffi::OsString;
use std::fs::File;
use std::io::{BufRead, BufReader, BufWriter, Read, Write};
use std::os::windows::fs::FileExt;
use std::path::Path;

use dolby_vision::rpu::ConversionMode;
use dolby_vision::rpu::dovi_rpu::DoviRpu;

use super::plan::{Wanted, wanted};
use super::{Meta, area, av1, hevc};
use crate::app::finish::{ApplyProblem, fail};
use crate::vencode::args::{VideoJob, head, words};
use crate::vencode::filters::Placed;
use crate::vencode::proc::{self, End, Progress};
use crate::vencode::run::Work;
use crate::vencode::scratch::Scratch;
use crate::vencode::source::SourceInfo;
use crate::vencode::{Ctx, timing};

/// เริ่มอ่านก่อนช่วงที่ตัดเท่านี้ · ไฟล์ทีวีไม่มีดัชนี กระโดดแล้วได้ตั้งแต่คีย์เฟรมถัดไป ซึ่งห่างกันได้ราวสิบวินาที
const RUNWAY: f64 = 13.0;
/// อ่านเลยท้ายช่วง เฟรมเก็บสลับลำดับได้
const PAST: f64 = 3.0;
/// ข้อมูลหายได้ไม่เกินเท่านี้ของทั้งเรื่อง เติมด้วยของเฟรมก่อนหน้า มากกว่านี้ไม่เก็บเลย
const MOST_LOST: f64 = 0.01;

/// ที่อยู่ในไฟล์เก็บ
#[derive(Clone, Copy, Debug)]
struct Span {
    at: u64,
    size: u32,
}

/// ข้อมูลของเฟรมหนึ่ง
#[derive(Clone, Copy, Debug)]
struct Frame {
    /// เวลาที่ขึ้นจอในไฟล์ที่อ่าน วินาที
    at: f64,
    rpu: Option<Span>,
    plus: Option<Span>,
}

/// ข้อมูลของทุกเฟรม เรียงตามที่ขึ้นจอ
pub struct Pulled {
    pub wanted: Wanted,
    frames: Vec<Frame>,
    store: File,
}

impl Pulled {
    pub fn len(&self) -> usize {
        self.frames.len()
    }

    /// ไบต์ของข้อมูลทั้งหมด ใช้หักจากขนาดไฟล์ที่ตั้งไว้
    pub fn bytes(&self) -> u64 {
        let spans = self.frames.iter().flat_map(|f| [f.rpu, f.plus]).flatten();
        // หัวของแต่ละก้อนในสตรีมราวสิบไบต์
        spans.map(|s| u64::from(s.size) + 10).sum()
    }

    /// เวลานับจากเฟรมแรก
    pub fn since_first(&self, i: usize) -> Option<f64> {
        Some(self.frames.get(i)?.at - self.frames.first()?.at)
    }

    pub fn meta(&self, i: usize) -> Result<Meta, String> {
        let load = |span: Span| {
            let mut data = vec![0; span.size as usize];
            let mut got = 0;
            while got < data.len() {
                let room = data.get_mut(got..).unwrap_or_default();
                let n = self
                    .store
                    .seek_read(room, span.at + got as u64)
                    .map_err(|e| format!("อ่านข้อมูลที่พักไว้ไม่ได้ {e}"))?;
                if n == 0 {
                    return Err("ข้อมูลที่พักไว้ขาดหาย".to_string());
                }
                got += n;
            }
            Ok(data)
        };
        let f = self.frames.get(i).ok_or("ไม่มีข้อมูลของเฟรมนี้")?;
        Ok(Meta {
            rpu: f.rpu.map(load).transpose()?,
            plus: f.plus.map(load).transpose()?,
        })
    }
}

/// ไฟล์ที่จะอ่าน
pub(super) struct Reach<'a> {
    pub path: &'a Path,
    /// สตรีมภาพแบบที่ -map รับ
    pub map: String,
    /// hevc หรือ av1
    pub codec: &'a str,
    /// อ่านตั้งแต่กี่วินาทีจากต้นไฟล์ และนานเท่าไร ไม่มีคือทั้งไฟล์
    pub part: Option<[f64; 2]>,
}

/// raw กับ list คือข้อมูลของเฟรมที่มี · every คือเวลาของทุกเฟรม เฟรมที่ไม่มีข้อมูลเลยไม่ขึ้นในสองอันแรก ต้องเทียบจึงรู้ว่าขาด
fn args(r: &Reach, raw: &str, list: &str, every: &str) -> Vec<String> {
    let only = if r.codec == "av1" {
        "filter_units=pass_types=5"
    } else {
        "hevc_mp4toannexb,filter_units=pass_types=39|62"
    };
    let mut a = head();
    a.push("-copyts".into());
    if let Some([from, secs]) = r.part {
        a.extend(["-ss".into(), format!("{from:.3}")]);
        a.extend(["-t".into(), format!("{secs:.3}")]);
    }
    a.extend(["-i".into(), r.path.to_string_lossy().to_string()]);
    for (kind, out) in [("rawvideo", raw), ("framecrc", list)] {
        a.extend(["-map".into(), r.map.clone()]);
        // เฟรมก่อนคีย์เฟรมแรกกับก่อนจุดที่ขอก็เอา ไม่ได้ถอดภาพจึงไม่ต้องรอคีย์เฟรม
        a.extend(words("-c copy -copypriorss 1 -copyinkf -bsf:v"));
        a.extend([only.into(), "-f".into(), kind.into(), out.into()]);
    }
    a.extend(["-map".into(), r.map.clone()]);
    a.extend(words("-c copy -copypriorss 1 -copyinkf -f framecrc"));
    a.push(every.into());
    a
}

/// บรรทัดของรายการ เวลาที่ขึ้นจอกับขนาด · บรรทัดหัวได้ None
fn listed(line: &str, tick: f64) -> Option<(f64, usize)> {
    let mut cells = line.split(',').map(str::trim);
    let shown: f64 = cells.nth(2)?.parse().ok()?;
    let size = cells.nth(1)?.parse().ok()?;
    Some((shown * tick, size))
}

/// ความยาวของหนึ่งหน่วยเวลาในรายการ จากบรรทัด #tb 0: 1/1000
fn tick_of(line: &str) -> Option<f64> {
    let (top, bottom) = line.strip_prefix("#tb 0:")?.trim().split_once('/')?;
    Some(top.parse::<f64>().ok()? / bottom.parse::<f64>().ok()?)
}

/// เวลาที่ขึ้นจอกับขนาดของทุกบรรทัดในรายการ
struct Lines {
    lines: std::io::Lines<BufReader<File>>,
    tick: f64,
}

impl Lines {
    fn new(file: BufReader<File>) -> Self {
        Self {
            lines: file.lines(),
            tick: 0.001,
        }
    }
}

impl Iterator for Lines {
    type Item = Result<(f64, usize), String>;
    fn next(&mut self) -> Option<Self::Item> {
        loop {
            let line = match self.lines.next()? {
                Ok(line) => line,
                Err(e) => return Some(Err(unread(&e))),
            };
            self.tick = tick_of(&line).unwrap_or(self.tick);
            if let Some(found) = listed(&line, self.tick) {
                return Some(Ok(found));
            }
        }
    }
}

/// อ่านทุกเฟรมของไฟล์ตามลำดับที่เก็บ ส่งเวลาที่ขึ้นจอกับข้อมูลของเฟรมนั้น · name คือคำนำหน้าของไฟล์พัก
/// ได้เท็จเมื่อผู้ใช้กดหยุด
pub(super) fn each(
    (cx, scratch): (&Ctx, &Scratch),
    r: &Reach,
    name: &str,
    on: &mut dyn FnMut(&Progress),
    got: &mut dyn FnMut(f64, Meta) -> Result<(), String>,
) -> Result<bool, String> {
    let [raw, list, every] = ["raw.bin", "list.txt", "every.txt"].map(|n| format!("{name}-{n}"));
    let all: Vec<OsString> = args(r, &raw, &list, &every)
        .into_iter()
        .map(OsString::from)
        .collect();
    let [raw, list, every] = [&raw, &list, &every].map(|n| scratch.side(n));
    let (raw, list, every) = (raw?, list?, every?);
    let mut progress = Progress::default();
    let end = proc::run(cx, scratch.cwd(), "ffmpeg", &all, &mut |line| {
        if progress.read(line) {
            on(&progress);
        }
    })?;
    match end {
        // เฟรมที่ถอดไม่ได้ไม่มีข้อมูลรายฉากให้ dynamic::check เทียบทีละเฟรมหลังรวมไฟล์
        End::Clean(_) | End::Flawed(_) => {}
        End::Cancelled => return Ok(false),
        End::Failed(why) => return Err(why.line()),
    }
    let open = |p: &Path| File::open(p).map(BufReader::new).map_err(|e| unread(&e));
    let mut film = open(&raw)?;
    let mut data = vec![];
    let mut own = Lines::new(open(&list)?).peekable();
    for line in Lines::new(open(&every)?) {
        let (shown, _) = line?;
        // สองรายการเรียงตามลำดับที่เก็บเหมือนกัน เวลาไม่ตรงคือเฟรมนี้ไม่มีข้อมูล
        let here = own.next_if(|own| !matches!(own, Ok((at, _)) if *at != shown));
        let Some(here) = here else {
            got(shown, Meta::default())?;
            continue;
        };
        let (_, size) = here?;
        data.resize(size, 0);
        film.read_exact(&mut data).map_err(|e| unread(&e))?;
        let found = if r.codec == "av1" {
            av1::read(&data)
        } else {
            hevc::read(&hevc::split_marked(&data))
        };
        got(shown, found)?;
    }
    drop(film);
    for done in [raw, list, every] {
        let _ = std::fs::remove_file(done);
    }
    Ok(true)
}

fn unread(e: &std::io::Error) -> String {
    format!("อ่านข้อมูลที่พักไว้ไม่ได้ {e}")
}

/// อ่านแล้วเก็บไว้ใช้ทีหลัง · fix แก้ข้อมูลก่อนเก็บ · None คือผู้ใช้กดหยุด
pub(super) fn take(
    w: &Work,
    r: &Reach,
    name: &str,
    on: &mut dyn FnMut(&Progress),
    fix: &mut dyn FnMut(Meta) -> Meta,
) -> Result<Option<Pulled>, String> {
    let store = w.scratch.side(&format!("{name}-meta.bin"))?;
    let mut out = BufWriter::new(File::create_new(&store).map_err(|e| unread(&e))?);
    let (mut at, mut frames) = (0u64, vec![]);
    let done = each((w.cx, w.scratch), r, name, on, &mut |shown, found| {
        let meta = fix(found);
        let mut keep = |part: Option<Vec<u8>>| -> Result<Option<Span>, String> {
            let Some(part) = part else { return Ok(None) };
            out.write_all(&part).map_err(|e| unread(&e))?;
            let span = Span {
                at,
                size: part.len() as u32,
            };
            at += part.len() as u64;
            Ok(Some(span))
        };
        frames.push(Frame {
            at: shown,
            rpu: keep(meta.rpu)?,
            plus: keep(meta.plus)?,
        });
        Ok(())
    })?;
    if !done {
        return Ok(None);
    }
    out.flush().map_err(|e| unread(&e))?;
    frames.sort_by(|a, b| a.at.total_cmp(&b.at));
    Ok(Some(Pulled {
        wanted: Wanted::default(),
        frames,
        store: File::open(&store).map_err(|e| unread(&e))?,
    }))
}

/// เฟรมที่ไม่มีข้อมูลใช้ของเฟรมก่อนหน้า เฟรมแรก ๆ ใช้ของเฟรมถัดไป · คืนจำนวนที่หาย
fn fill(frames: &mut [Frame], pick: fn(&mut Frame) -> &mut Option<Span>) -> usize {
    let mut last = frames.iter_mut().find_map(|f| *pick(f));
    let mut lost = 0;
    for f in frames {
        let own = pick(f);
        if own.is_none() {
            lost += 1;
            *own = last;
        }
        last = *own;
    }
    lost
}

/// เฟรมที่ข้อมูลหาย · น้อยพอให้เติมจากเฟรมก่อนหน้าได้หมายเหตุ ครบไม่มีหมายเหตุ · มากเกินได้เหตุที่ใช้ข้อมูลชุดนี้ไม่ได้
fn holes(name: &str, lost: usize, all: usize) -> Result<Option<String>, String> {
    if all == 0 || lost as f64 > all as f64 * MOST_LOST {
        return Err(format!("ข้อมูล {name} ของต้นฉบับขาดหาย {lost} จาก {all} เฟรม"));
    }
    Ok((lost > 0).then(|| format!("ข้อมูล {name} ขาดไป {lost} เฟรม ใช้ของเฟรมก่อนหน้าแทน")))
}

/// ภาพที่เหลือเมื่อไม่มีข้อมูลรายฉาก · คลิปมือถือโปรไฟล์ 8.4 พื้นเป็น HLG
pub(super) fn base_name(src: &SourceInfo) -> &'static str {
    if src.video.transfer == "arib-std-b67" {
        "HLG"
    } else {
        "HDR10"
    }
}

impl Pulled {
    /// เหลือเฉพาะเฟรมที่ตัวเข้ารหัสได้รับ ขอบเดียวกับที่สั่งตัดภาพ
    fn within(&mut self, v: &VideoJob) {
        let src = v.src;
        let Some([from, to]) = v.cut else {
            // เฟรมที่ถอดไม่ได้ต้นไฟล์ทีวีไม่ได้ไปถึงตัวเข้ารหัส
            self.frames.retain(|f| f.at >= src.video.first - 0.002);
            return;
        };
        let fps = src.video.fps;
        let open = src.start + timing::cut_start(from, fps);
        self.frames.retain(|f| f.at >= open);
        let Some(first) = self.frames.first().map(|f| f.at - src.start) else {
            return;
        };
        let end = src.start + first + timing::cut_secs(first, to, fps);
        self.frames.retain(|f| f.at < end);
    }
}

/// อ่านข้อมูลจากต้นฉบับ แก้ให้ตรงกับไฟล์ใหม่ · ไม่มีอะไรต้องเก็บได้ None
/// ข้อมูลเสียกลางเรื่องไม่ล้มทั้งงาน บอกแล้วเหลือ HDR10 นอกจากโปรไฟล์ที่ไม่มีภาพ HDR10 ให้เหลือ
pub fn pull(w: &Work) -> Result<Option<Pulled>, ApplyProblem> {
    let v = w.video;
    let mut want = wanted(v);
    if !want.any() {
        return Ok(None);
    }
    let bad = |e: String| {
        let title = "อ่านข้อมูล Dolby Vision กับ HDR10+ ไม่ได้";
        fail(Trouble::Tool, title, vec![e, w.untouched.into()])
    };
    let reach = Reach {
        path: Path::new(&w.src.path),
        map: format!("0:{}", v.src.video.stream),
        codec: &v.src.video.codec,
        part: v.cut.map(|[from, to]| {
            let start = (from - RUNWAY).max(0.0);
            [start, to - start + PAST]
        }),
    };
    let phase = "กำลังอ่านข้อมูลความสว่างรายฉาก";
    let span = reach.part.map_or(w.secs, |[_, secs]| secs).max(0.1);
    w.meter.show(phase, w.meter.light, 0.0, None, 0);
    let (placed, turn) = (v.picture().placed(), v.src.video.rotation);
    let mut fix = |found: Meta| Meta {
        rpu: found
            .rpu
            .filter(|_| want.dv.is_some())
            .and_then(|raw| fitted(raw, want.dv.is_some_and(|d| d.convert), turn, &placed)),
        plus: found.plus.filter(|_| want.plus),
    };
    let on = &mut |p: &Progress| w.meter.show(phase, w.meter.light, p.secs / span, None, 0);
    let Some(mut pulled) = take(w, &reach, "partial-light", on, &mut fix).map_err(bad)? else {
        return Err(w.stopped());
    };
    w.meter.finish(w.meter.light);
    pulled.within(v);
    let all = pulled.frames.len();
    if want.dv.is_some() {
        let lost = fill(&mut pulled.frames, |f| &mut f.rpu);
        match holes("Dolby Vision", lost, all) {
            Ok(told) => told.into_iter().for_each(|text| w.note(text)),
            Err(why) if want.dv.is_some_and(|d| d.compat == 0) => return Err(bad(why)),
            Err(why) => {
                w.note(format!("{why} ไฟล์ใหม่จึงเหลือ {}", base_name(v.src)));
                want.dv = None;
            }
        }
    }
    if want.plus {
        let lost = fill(&mut pulled.frames, |f| &mut f.plus);
        match holes("HDR10+", lost, all) {
            Ok(told) => told.into_iter().for_each(|text| w.note(text)),
            Err(why) => {
                w.note(format!("{why} จึงไม่ได้ใส่ให้"));
                want.plus = false;
            }
        }
    }
    pulled.keep(want);
    Ok(want.any().then_some(pulled))
}

impl Pulled {
    /// ทิ้งแบบที่ไม่เก็บแล้ว
    fn keep(&mut self, want: Wanted) {
        self.wanted = want;
        for f in &mut self.frames {
            f.rpu = f.rpu.filter(|_| want.dv.is_some());
            f.plus = f.plus.filter(|_| want.plus);
        }
    }
}

/// ก้อนของเฟรมหนึ่งที่ใช้กับไฟล์ใหม่ได้ · ไม่ต้องแก้อะไรคืนไบต์เดิมทุกไบต์ อ่านไม่ออกได้ None
fn fitted(raw: Vec<u8>, convert: bool, turn: i32, placed: &Placed) -> Option<Vec<u8>> {
    let mut rpu = DoviRpu::parse_rpu(&raw).ok()?;
    if convert {
        rpu.convert_with_mode(ConversionMode::To81).ok()?;
    }
    area::settle(&mut rpu, turn, placed).ok()?;
    if rpu.modified {
        rpu.write_rpu().ok()
    } else {
        Some(raw)
    }
}

#[cfg(test)]
#[path = "pull_tests.rs"]
mod tests;
