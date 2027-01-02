//! ตรวจไฟล์ใหม่ก่อนบอกว่าเสร็จ (BUGS ข้อ 1068 · รายงานข้อ 7.14.3)
//! ถอดทั้งเรื่อง นับเฟรม นับแทร็ก ดูความยาว ป้ายสี และเวลาเริ่มของภาพเทียบเสียง · lossless เทียบลายนิ้วมือของภาพทุกเฟรมกับต้นฉบับ
//! แล้วเทียบเสียงกับซับทุกแทร็กกับต้นฉบับ ได้เป็นใบตรวจ (proof.rs)
//! ไม่ผ่านแล้วไฟล์ใหม่ถูกลบพร้อมโฟลเดอร์ชั่วคราว ไม่มีไฟล์เสียหลุดออกไปเป็นชื่อจริง · ต้นฉบับอ่านอย่างเดียว
use crate::app::finish::Trouble;
use crate::vencode::choice::{Hdr, RateMode};
use std::io::{BufRead, BufReader};
use std::ops::RangeInclusive;
use std::path::Path;

use super::args::{head, words};
use super::proc::{self, End, Log, Progress};
use super::proof;
use super::run::Work;
use super::source::{self, SourceInfo};
use super::tracks::audio_label;
use crate::app::finish::{ApplyProblem, fail};
use crate::vencode::text::count_text;

/// ภาพกับเสียงคลาดกันเกินนี้ถือว่าเลื่อน · น้อยกว่าหนึ่งเฟรมของหนัง
const MAX_DRIFT: f64 = 0.03;
/// ก้อนเสียงที่ยาวสุดในหนึ่งแพ็กเก็ต Opus 120 มิลลิวินาที FLAC 48 kHz ราว 85
const LONGEST_PIECE: f64 = 0.2;

/// สิ่งที่ขั้นเข้ารหัสรายงานไว้ ใช้เทียบกับไฟล์จริง
pub struct Expected {
    pub frames: u64,
    pub video_secs: f64,
    /// มีเฟรมซ้ำหรือหายเพื่อให้เฟรมเรตคงที่ เทียบทีละเฟรมกับต้นฉบับไม่ได้
    pub reframed: bool,
    /// จำนวนเฟรมที่คาดเมื่อตัวกรองเปลี่ยนจำนวนเฟรม เช่น คืนฟิล์มเหลือสี่ในห้า ไม่มีคือเท่าต้นฉบับ
    pub range: Option<RangeInclusive<u64>>,
    /// เสียงแต่ละแทร็กเริ่มจริงช้ากว่าที่หัวไฟล์ต้นฉบับบอกกี่วินาที (sound.rs)
    pub lags: Vec<f64>,
}

pub struct Checked {
    pub duration: f64,
    pub frames: u64,
    /// ใบตรวจเทียบต้นฉบับ
    pub proof: Vec<proof::Row>,
}

fn bad(w: &Work, title: &str, why: Vec<String>) -> ApplyProblem {
    let mut lines = why;
    lines.push("ลบไฟล์ใหม่แล้ว".into());
    lines.push(w.untouched.into());
    fail(Trouble::Verify, title, lines)
}

pub fn run(w: &Work, file: &Path, want: &Expected) -> Result<Checked, ApplyProblem> {
    let new = source::read(w.cx.tools, file).map_err(|e| bad(w, "ไฟล์ใหม่อ่านไม่ได้", vec![e]))?;
    let mut why = tracks_differ(w, &new);
    why.extend(picture_differs(w, &new));
    why.extend(length_differs(w, &new, want));
    let drifts = drifts(w, &new, want);
    why.extend(
        drifts
            .first()
            .copied()
            .flatten()
            .map(|off| format!("เสียงเลื่อนจากภาพ {off:.0} มิลลิวินาทีเมื่อเทียบกับต้นฉบับ")),
    );
    if !why.is_empty() {
        return Err(bad(w, "ไฟล์ใหม่ไม่ตรงกับที่ตั้งไว้", why));
    }
    // แทร็กรองเลื่อน บอกไว้พอ ไม่ทิ้งงานหลายชั่วโมงเพราะเสียงบรรยาย
    for (out, off) in w.tracks.audio.iter().zip(&drifts).skip(1) {
        if let Some(off) = off {
            w.note(format!(
                "{} เลื่อนจากภาพ {off:.0} มิลลิวินาทีเมื่อเทียบกับต้นฉบับ",
                audio_label(w.src, out.src)
            ));
        }
    }
    color_notes(w, &new);
    if let Some(text) = w.video.view.missing(new.video.view) {
        w.note(text.into());
    }
    let (frames, exact) = decode(w, file, want)?;
    let proof = proof::make(w, file, &new, (frames, exact))?;
    if !proof.refuse.is_empty() {
        return Err(bad(w, "เสียงไม่ครบเรื่อง", proof.refuse));
    }
    for text in proof.rows.iter().filter_map(proof::Row::missing) {
        w.note(text);
    }
    Ok(Checked {
        duration: new.duration,
        frames,
        proof: proof.rows,
    })
}

fn tracks_differ(w: &Work, new: &SourceInfo) -> Vec<String> {
    let mut why = vec![];
    let expect = if w.video.codec.is_copy() {
        w.src.video.codec.as_str()
    } else {
        w.video.codec.codec
    };
    if new.video.codec != expect {
        why.push(format!("ภาพเป็นชนิด {} แทนที่จะเป็น {expect}", new.video.codec));
    }
    for (what, want, got) in [
        ("เสียง", w.tracks.audio.len(), new.audio.len()),
        ("ซับ", w.tracks.subs.len(), new.subs.len()),
    ] {
        if want != got {
            why.push(format!("มี{what} {got} แทร็ก ควรมี {want} แทร็ก"));
        }
    }
    why
}

fn picture_differs(w: &Work, new: &SourceInfo) -> Vec<String> {
    let mut why = vec![];
    let (v, src) = (&new.video, &w.src.video);
    if w.video.codec.is_copy() {
        return why;
    }
    let size = w.video.picture().size();
    if (v.width, v.height) != (size.w, size.h) {
        why.push(format!(
            "ภาพขนาด {} × {} ควรได้ {} × {}",
            v.width, v.height, size.w, size.h
        ));
    }
    // ค่าของจุดภาพตรงกันแต่ป้ายช่วงผิด เปิดแล้วดำไม่สนิทหรือมืดเกิน
    let exact = w.spec.video.rate.mode == RateMode::Lossless && w.compares_exactly();
    if exact && src.range == "pc" && v.range != "pc" {
        why.push("ป้ายบอกช่วงสีหายไป ภาพจะมืดหรือซีดกว่าต้นฉบับ".into());
    }
    // ProRes 4444 ถอดออกมาเป็น 12 บิตเสมอ ไม่ใช่บิตเกิน
    if v.bits < w.video.format.bits {
        why.push(format!(
            "ภาพ {} บิต ควรได้ {} บิต",
            v.bits, w.video.format.bits
        ));
    }
    // กล่องหรือชนิดที่ไม่มีที่จดป้ายสี ffprobe บอกว่าว่าง ไม่นับว่าผิด · จดไว้แต่เป็นคนละอย่างคือสีเพี้ยน
    let expect = w.video.transfer();
    let hdr = src.is_hdr() || expect == "smpte2084" || expect == "arib-std-b67";
    if hdr && v.transfer != expect && !(expect == "bt709" && v.transfer.is_empty()) {
        why.push(format!(
            "ป้ายสีเป็น {} ควรเป็น {expect} สีจะเพี้ยนตอนเปิด",
            if v.transfer.is_empty() {
                "ว่าง"
            } else {
                &v.transfer
            }
        ));
    }
    why
}

/// ข้อมูลจอที่ไม่ติดไป ภาพยังดูได้ ไม่ทิ้งงานหลายชั่วโมง แต่ต้องบอก
fn color_notes(w: &Work, new: &SourceInfo) {
    let (v, src) = (&new.video, &w.src.video);
    if !src.is_hdr() || w.video.picture().makes_sdr() || w.video.codec.is_copy() {
        return;
    }
    if !src.mastering.is_empty() && v.mastering.is_empty() {
        w.note("ข้อมูลจอของ HDR10 ไม่ติดไปไฟล์ใหม่ ทีวีบางเครื่องจะเดาความสว่างเอง".into());
    }
    if !src.max_cll.is_empty() && v.max_cll.is_empty() {
        w.note("ค่า MaxCLL ไม่ติดไปไฟล์ใหม่".into());
    }
    if src.plus && !v.plus && w.spec.video.hdr == Hdr::Keep {
        w.note("ข้อมูล HDR10+ รายฉากไม่ติดไป ไฟล์ใหม่เป็น HDR10".into());
    }
}

fn length_differs(w: &Work, new: &SourceInfo, want: &Expected) -> Vec<String> {
    // วิดีโอล้วนไม่มีเวลา ดูจากจำนวนเฟรมแทน
    if w.video.container.id == "raw" || new.duration <= 0.0 {
        return vec![];
    }
    let slack = (w.secs * 0.005).max(1.0);
    // แทร็กที่ตั้งให้ช้าลงยื่นเลยท้ายภาพได้เท่าที่เลื่อน
    let late = w.tracks.audio.iter().map(|a| a.delay);
    let late = late.chain(w.tracks.subs.iter().map(|s| s.delay));
    let longest = w.secs.max(want.video_secs) + late.fold(0.0, f64::max);
    let short = new.duration + slack < want.video_secs;
    let long = new.duration > longest + slack + w.src.video.first.max(0.0) + w.src.start.max(0.0);
    if short || long {
        vec![format!(
            "ไฟล์ใหม่ยาว {:.1} วินาที ควรได้ราว {:.1} วินาที",
            new.duration, want.video_secs
        )]
    } else {
        vec![]
    }
}

/// เวลาเริ่มของเสียงแต่ละแทร็กเทียบกับภาพ ต้องเท่าต้นฉบับบวกระยะที่ตั้งให้เลื่อน · ได้มิลลิวินาทีที่คลาด ตรงคือ None
fn drifts(w: &Work, new: &SourceInfo, want: &Expected) -> Vec<Option<f64>> {
    // AVI เขียนช่องว่างหัวไฟล์เป็นเฟรมเปล่า ffprobe จึงบอกว่าเริ่มที่ 0 ทั้งที่เล่นตรง
    let blind = matches!(w.video.container.id, "avi" | "mxf" | "raw");
    if blind || w.video.cut.is_some() {
        return vec![];
    }
    let pairs = new.audio.iter().zip(&w.tracks.audio).zip(&want.lags);
    pairs
        .map(|((out, from), lag)| {
            let start = from.src.start + from.delay + lag;
            // เลื่อนไปก่อนต้นเรื่อง ตัวรวมไฟล์ตัดต้นเสียงออกทีละก้อน ที่เหลือเริ่มช้าได้ไม่เกินหนึ่งก้อน เวลาของเสียงยังตรง
            let trimmed = start < w.src.start;
            let late = MAX_DRIFT + if trimmed { LONGEST_PIECE } else { 0.0 };
            let was = start.max(w.src.start) - w.src.video.first;
            let now = out.start - new.video.first;
            (now < was - MAX_DRIFT || now > was + late).then_some((now - was) * 1000.0)
        })
        .collect()
}

/// ถอดทั้งเรื่อง คืนจำนวนเฟรม กับเทียบทุกจุดกับต้นฉบับแล้วไหม
fn decode(w: &Work, file: &Path, want: &Expected) -> Result<(u64, bool), ApplyProblem> {
    let exact =
        w.spec.video.rate.mode == RateMode::Lossless && w.compares_exactly() && !want.reframed;
    let hashes = if exact { Some("partial-new.txt") } else { None };
    let phase = "กำลังตรวจไฟล์ใหม่";
    let (frames, log) = read_all(w, file, 0, "0:V:0", hashes, phase)?;
    let flaws = log.flaws(false);
    if flaws > 0 {
        if w.video.codec.is_copy() {
            w.note(format!("ภาพที่คัดลอกมามีจุดเสีย {flaws} จุดเหมือนต้นฉบับ"));
        } else {
            return Err(bad(
                w,
                "ไฟล์ใหม่ถอดภาพแล้วมีข้อผิดพลาด",
                log.errors
                    .into_iter()
                    .filter(|l| !proc::is_sound(l))
                    .take(3)
                    .collect(),
            ));
        }
    }
    if frames != want.frames {
        let mut why = vec![format!("ถอดได้ {frames} เฟรม ควรได้ {} เฟรม", want.frames)];
        if w.video.codec.ways.drops_still && frames < want.frames {
            why.push(format!(
                "{} ไม่เก็บเฟรมที่เหมือนเฟรมก่อน หนังเรื่องนี้น่าจะมีภาพนิ่ง ใช้ตัวเข้ารหัสอื่น",
                w.video.codec.label
            ));
        }
        return Err(bad(w, "จำนวนเฟรมไม่ครบ", why));
    }
    if let Some(range) = want.range.as_ref().filter(|r| !r.contains(&frames)) {
        return Err(bad(
            w,
            "จำนวนเฟรมไม่ตรงกับที่ตั้งไว้",
            vec![unexpected(frames, range)],
        ));
    }
    if !w.tracks.audio.is_empty() {
        check_sound(w, file)?;
    }
    w.meter.finish(w.meter.verify);
    if exact {
        same_picture(w)?;
        w.meter.finish(w.meter.compare);
    }
    Ok((frames, exact))
}

fn unexpected(frames: u64, range: &RangeInclusive<u64>) -> String {
    let [got, least, most] = [frames, *range.start(), *range.end()].map(count_text);
    format!("ได้ {got} เฟรม ควรได้ราว {least} ถึง {most} เฟรม ตัวกรองที่เปลี่ยนเฟรมเรตทำงานไม่ถูก")
}

/// เสียงถอดได้ทั้งเรื่อง · เสียงที่คัดลอกมาเสียตั้งแต่ต้นฉบับได้ จึงแค่บอก
fn check_sound(w: &Work, file: &Path) -> Result<(), ApplyProblem> {
    let mut args = head();
    args.extend(["-i".into(), file.to_string_lossy().to_string()]);
    args.extend(words("-map 0:a -f null -"));
    let log = finish(w, &args, &mut |_| {})?;
    if log.error_count == 0 {
        return Ok(());
    }
    if w.tracks.audio.iter().all(|a| a.convert.is_some()) {
        return Err(bad(
            w,
            "ไฟล์ใหม่ถอดเสียงแล้วมีข้อผิดพลาด",
            log.errors.into_iter().take(3).collect(),
        ));
    }
    w.note(format!(
        "เสียงที่คัดลอกมามีจุดเสีย {} จุด มีอยู่ตั้งแต่ต้นฉบับ",
        log.error_count
    ));
    Ok(())
}

fn finish(w: &Work, args: &[String], on_line: &mut dyn FnMut(&str)) -> Result<Log, ApplyProblem> {
    let end = proc::run(w.cx, w.scratch.cwd(), "ffmpeg", args, on_line)
        .map_err(|e| bad(w, "ตรวจไฟล์ใหม่ไม่ได้", vec![e]))?;
    match end {
        // คนเรียกตัดสินเอง ภาพที่เราทำเสียไม่ได้ เสียงที่คัดลอกมาเสียแต่ต้นฉบับได้
        End::Clean(log) | End::Flawed(log) => Ok(log),
        End::Cancelled => Err(w.stopped()),
        End::Failed(why) => Err(bad(w, "ตรวจไฟล์ใหม่ไม่ผ่าน", vec![why.line()])),
    }
}

/// ถอดภาพทุกเฟรม · hashes คือชื่อไฟล์เก็บลายนิ้วมือ ไม่มีคือถอดเฉย ๆ
fn read_all(
    w: &Work,
    file: &Path,
    round: u8,
    map: &str,
    hashes: Option<&str>,
    phase: &str,
) -> Result<(u64, Log), ApplyProblem> {
    let mut args = head();
    if round == 1 {
        // ช่วงเดียวกับที่เข้ารหัส เผื่อขอบเท่ากัน
        args.extend(w.video.cut_args());
    }
    args.extend(["-i".into(), file.to_string_lossy().to_string()]);
    args.extend(["-map".into(), map.into()]);
    args.extend(words("-an -sn -dn -fps_mode passthrough"));
    if let Some(name) = hashes {
        let out = w
            .scratch
            .file(name)
            .map_err(|e| bad(w, "ตรวจไฟล์ใหม่ไม่ได้", vec![e]))?;
        // รูปแบบภาพเดียวกันทั้งสองไฟล์ ลายนิ้วมือจึงเทียบกันได้
        let pix = w.src.video.pix_fmt.replace("yuvj", "yuv");
        args.extend(["-pix_fmt".into(), pix]);
        args.extend(words("-f framehash -hash murmur3"));
        args.push(out.to_string_lossy().to_string());
    } else {
        args.extend(words("-f null -"));
    }
    let weight = if round == 0 {
        w.meter.verify
    } else {
        w.meter.compare
    };
    let mut p = Progress::default();
    let log = finish(w, &args, &mut |l| {
        if p.read(l) {
            let part = p.secs / w.secs.max(0.1);
            w.meter.show(phase, weight, part, Some(p.fps), 0);
        }
    })?;
    Ok((p.frame, log))
}

/// lossless ภาพทุกเฟรมต้องตรงกับต้นฉบับ
fn same_picture(w: &Work) -> Result<(), ApplyProblem> {
    let map = format!("0:{}", w.src.video.stream);
    let src = Path::new(&w.src.path);
    read_all(
        w,
        src,
        1,
        &map,
        Some("partial-source.txt"),
        "กำลังเทียบภาพกับต้นฉบับทุกเฟรม",
    )?;
    let open = |name: &str| {
        std::fs::File::open(w.scratch.dir().join(name))
            .map(|f| BufReader::new(f).lines().map_while(Result::ok))
            .map_err(|e| bad(w, "เทียบภาพกับต้นฉบับไม่ได้", vec![e.to_string()]))
    };
    let differ = first_difference(open("partial-source.txt")?, open("partial-new.txt")?);
    match differ {
        None => Ok(()),
        Some(n) => Err(bad(
            w,
            "ภาพไม่ตรงกับต้นฉบับ",
            vec![format!("เฟรมแรกที่ต่างคือเฟรมที่ {n} จึงไม่ใช่ lossless จริง")],
        )),
    }
}

/// เฟรมแรกที่ลายนิ้วมือต่างกัน นับจาก 0 · ไฟล์หนึ่งสั้นกว่าก็นับว่าต่าง · เทียบแค่ลายนิ้วมือ เวลาของสองกล่องเขียนไม่เหมือนกันได้
pub(super) fn first_difference(
    a: impl Iterator<Item = String>,
    b: impl Iterator<Item = String>,
) -> Option<usize> {
    let hash = |l: String| {
        (!l.starts_with('#')).then(|| l.rsplit(',').next().unwrap_or_default().trim().to_string())
    };
    let (mut a, mut b) = (a.filter_map(hash), b.filter_map(hash));
    let mut n = 0;
    loop {
        match (a.next(), b.next()) {
            (None, None) => return None,
            (x, y) if x != y => return Some(n),
            _ => n += 1,
        }
    }
}

#[cfg(test)]
#[path = "verify_tests.rs"]
mod tests;
