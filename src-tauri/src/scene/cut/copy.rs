//! คัดลอกช่วงของหนังลงไฟล์ MKV ภาพ เสียง ซับ บท ฟอนต์ ปก (BUGS ข้อ 1112 · แผน encode ชั้น 2.5)
//! เปิดหนังก่อนคีย์เฟรม เลื่อนเวลาให้คีย์เฟรมอยู่ที่ศูนย์ แล้วทิ้งแพ็กเก็ตที่อยู่นอกช่วงทุกแทร็ก
//! สั่ง ffmpeg กระโดดไปตรงคีย์เฟรมเลยไม่ได้ มันเผื่อเฟรม B ไว้เฉพาะบางกล่อง คีย์เฟรมที่ชิดกันกับไฟล์ .ts จึงเริ่มผิดเฟรม (ลองแล้วสิบไฟล์)
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use super::film::{Chapter, Parts};
use super::{SLACK, Slice};
use crate::scene::shots::Miss;
use crate::vencode::args::head;
use crate::vencode::args::words;
use crate::vencode::proc::{self, End, Progress};
use crate::vencode::scratch::Scratch;
use crate::vencode::source::{AudioTrack, SourceInfo, SubTrack};
use crate::vencode::{Ctx, containers};
use crate::video::seek::{opening, runway};

/// เริ่มอ่านก่อนคีย์เฟรมเท่านี้ เวลาที่ปัดเศษแล้วเลยคีย์เฟรมไปนิดเดียวได้กลุ่มถัดไปทั้งกลุ่ม
const BEFORE: f64 = 0.5;
/// ซับที่ขึ้นค้างอยู่ตอนเริ่มฉาก หาย้อนไปเท่านี้ เท่ากับระบบ encode
const SUBS_BEFORE: f64 = 30.0;
/// ป้ายที่ mkvmerge เขียนไว้บอกขนาดกับจำนวนเฟรมของทั้งเรื่อง ติดไปแล้วไฟล์ใหม่บอกเลขผิด
const OLD_COUNTS: [&str; 7] = [
    "BPS",
    "DURATION",
    "NUMBER_OF_FRAMES",
    "NUMBER_OF_BYTES",
    "_STATISTICS_WRITING_APP",
    "_STATISTICS_WRITING_DATE_UTC",
    "_STATISTICS_TAGS",
];

/// หนังที่จะตัด
#[derive(Clone, Copy)]
pub struct Film<'a> {
    pub info: &'a SourceInfo,
    pub parts: &'a Parts,
}

impl Film<'_> {
    pub fn path(&self) -> &Path {
        Path::new(&self.info.path)
    }
}

/// ไฟล์ที่ตัดได้พาอะไรไปบ้าง
#[derive(Clone, Copy, PartialEq)]
pub enum Dress {
    /// บท ฟอนต์ กับปกด้วย
    Full,
    /// ชิ้นที่จะเอาไปต่อกัน มีแค่ภาพ เสียง ซับ
    Bare,
}

/// ตัดลงโฟลเดอร์ชั่วคราว name ขึ้นต้นด้วย partial · done ได้ 0 ถึง 1
pub fn run(
    film: Film,
    slice: &Slice,
    dress: Dress,
    (cx, scratch, name): (&Ctx, &Scratch, &str),
    done: &dyn Fn(f64),
) -> Result<PathBuf, Miss> {
    let out = scratch.file(name).map_err(Miss::Broken)?;
    let extras = if dress == Dress::Full {
        Extras::gather(film, slice, cx, scratch)?
    } else {
        Extras::default()
    };
    let ahead = runway(cx.tools, film.path(), slice.start);
    let args = args(film, slice, (&extras, ahead), &out);
    // คัดลอกก้อนเดิมมาทั้งก้อน เสียตรงไหนก็เสียเหมือนต้นฉบับ จำนวนเฟรมนับหลังจากนี้
    let Grumbles(_) = ffmpeg(&args, slice.seconds(), (cx, scratch), done)?;
    Ok(out)
}

/// จุดที่ ffmpeg บ่นทั้งที่ทำจนจบ · ต้องแกะดูว่าจะบอกผู้ใช้หรือตั้งใจข้าม (AUDIT encode ข้อ 109)
#[must_use = "ffmpeg จบสำเร็จแต่บ่นไว้ได้ บอกผู้ใช้ หรือแกะทิ้งพร้อมเขียนว่าทำไมข้ามได้"]
pub struct Grumbles(pub u64);

/// รัน ffmpeg จนจบ · seconds คือความยาวของงาน ใช้บอกความคืบหน้า
pub fn ffmpeg(
    args: &[String],
    seconds: f64,
    (cx, scratch): (&Ctx, &Scratch),
    done: &dyn Fn(f64),
) -> Result<Grumbles, Miss> {
    let args: Vec<OsString> = args.iter().map(OsString::from).collect();
    let mut progress = Progress::default();
    let end = proc::run(cx, scratch.cwd(), "ffmpeg", &args, &mut |line| {
        if progress.read(line) {
            done((progress.secs / seconds.max(0.1)).clamp(0.0, 1.0));
        }
    });
    match end.map_err(Miss::Broken)? {
        End::Clean(_) => Ok(Grumbles(0)),
        End::Flawed(log) => Ok(Grumbles(log.error_count)),
        End::Cancelled => Err(Miss::Stopped),
        End::Failed(why) => Err(Miss::Broken(why.line())),
    }
}

/// บท กับรูปที่ดึงออกมาแล้ว
#[derive(Default)]
struct Extras {
    chapters: Option<PathBuf>,
    /// ที่อยู่ ชื่อเดิม ชนิด
    pictures: Vec<(PathBuf, String, &'static str)>,
    fonts: bool,
}

impl Extras {
    fn gather(film: Film, slice: &Slice, cx: &Ctx, scratch: &Scratch) -> Result<Self, Miss> {
        let inside = chapters_in(&film.parts.chapters, slice);
        let mut chapters = None;
        if !inside.is_empty() {
            let file = scratch.side("partial-chapters.txt").map_err(Miss::Broken)?;
            std::fs::write(&file, chapter_text(&inside))
                .map_err(|e| Miss::Broken(format!("เขียนไฟล์ชั่วคราวไม่ได้ {e}")))?;
            chapters = Some(file);
        }
        Ok(Self {
            chapters,
            pictures: pictures(film, (cx, scratch))?,
            fonts: film.info.is_mkv(),
        })
    }
}

/// ปกเป็นไฟล์แนบ คัดลอกเป็นแทร็กแล้วกลายเป็นภาพเคลื่อนไหวแทร็กที่สอง
fn pictures(
    film: Film,
    at: (&Ctx, &Scratch),
) -> Result<Vec<(PathBuf, String, &'static str)>, Miss> {
    let mut found = vec![];
    let mut args = head();
    args.extend(["-i".into(), film.info.path.clone()]);
    for (n, picture) in film.parts.pictures.iter().enumerate() {
        let file =
            at.1.file(&format!("partial-cover{n}"))
                .map_err(Miss::Broken)?;
        args.extend(["-map".into(), format!("0:{}", picture.stream)]);
        args.extend(words("-c copy -frames:v 1 -f image2 -update 1"));
        args.push(text(&file));
        found.push((file, picture.name.clone(), picture.mime));
    }
    if found.is_empty() {
        return Ok(found);
    }
    match ffmpeg(&args, 0.0, at, &|_| {}) {
        Err(Miss::Stopped) => return Err(Miss::Stopped),
        // รูปที่ดึงไม่ได้ไม่ใช่เหตุให้ไม่ได้ฉาก
        Err(_) | Ok(Grumbles(_)) => {
            found.retain(|(file, ..)| file.metadata().is_ok_and(|m| m.len() > 0))
        }
    }
    Ok(found)
}

/// บทที่คาบเกี่ยวกับช่วงนี้ เวลานับจากต้นช่วง
fn chapters_in(all: &[Chapter], slice: &Slice) -> Vec<Chapter> {
    let long = slice.seconds();
    let moved = all.iter().map(|c| Chapter {
        from: (c.from - slice.start).max(0.0),
        to: (c.to - slice.start).min(long),
        title: c.title.clone(),
    });
    moved.filter(|c| c.to - c.from > SLACK).collect()
}

/// ไฟล์บทแบบที่ ffmpeg อ่าน
fn chapter_text(chapters: &[Chapter]) -> String {
    let one = |c: &Chapter| {
        let [from, to] = [c.from, c.to].map(|at| (at * 1000.0).round());
        let title = guarded(&c.title);
        format!("[CHAPTER]\nTIMEBASE=1/1000\nSTART={from}\nEND={to}\ntitle={title}\n")
    };
    let all: String = chapters.iter().map(one).collect();
    format!(";FFMETADATA1\n{all}")
}

/// เครื่องหมายที่มีความหมายในไฟล์บท
fn guarded(title: &str) -> String {
    let mut out = String::with_capacity(title.len());
    for letter in title.chars() {
        if matches!(letter, '=' | ';' | '#' | '\\' | '\n') {
            out.push('\\');
        }
        out.push(letter);
    }
    out
}

/// เสียงที่ MKV เก็บแบบเดิมไม่ได้มีชนิดเดียว คือ PCM ของแผ่น เปลี่ยนเป็น PCM ธรรมดา ค่าเสียงเท่าเดิมทุกตัว
fn sound_codec(track: &AudioTrack) -> &'static str {
    match (track.codec.as_str(), track.bits) {
        ("pcm_bluray" | "pcm_dvd", Some(..=16)) => "pcm_s16le",
        ("pcm_bluray" | "pcm_dvd", _) => "pcm_s24le",
        _ => "copy",
    }
}

/// None คือซับที่ MKV เก็บไม่ได้ เช่น Teletext ของทีวี ใส่ไปแล้ว ffmpeg ไม่ทำทั้งไฟล์
fn sub_codec(track: &SubTrack) -> Option<&'static str> {
    match track.codec.as_str() {
        "mov_text" => Some("srt"),
        "ass" | "ssa" | "subrip" | "text" | "webvtt" => Some("copy"),
        image => containers::find("mkv")?.sub_codec(image, false),
    }
}

/// ahead คือต้องเริ่มอ่านก่อนคีย์เฟรมอย่างน้อยเท่าไหร่ ไฟล์ที่ไม่มีดัชนีถอยไกลกว่าปกติ
fn args(film: Film, slice: &Slice, (extras, ahead): (&Extras, f64), out: &Path) -> Vec<String> {
    let long = slice.seconds();
    let subs: Vec<(u64, &str)> = film
        .info
        .subs
        .iter()
        .filter_map(|s| Some((s.stream, sub_codec(s)?)))
        .collect();
    let before = if subs.is_empty() { BEFORE } else { SUBS_BEFORE };
    let back = before.max(ahead).min(slice.start);
    let mut a = head();
    a.extend(open(slice.start, back));
    a.extend(["-t".into(), format!("{:.6}", back + long + 1.0)]);
    a.extend(["-i".into(), film.info.path.clone()]);
    if let Some(chapters) = &extras.chapters {
        a.extend(["-i".into(), text(chapters)]);
    }
    a.extend(["-map".into(), format!("0:{}", film.info.video.stream)]);
    for track in &film.info.audio {
        a.extend(["-map".into(), format!("0:{}", track.stream)]);
    }
    for (stream, _) in &subs {
        a.extend(["-map".into(), format!("0:{stream}")]);
    }
    if extras.fonts {
        a.extend(words("-map 0:t?"));
    }
    let chapters = if extras.chapters.is_some() { "1" } else { "-1" };
    a.extend(["-map_chapters".into(), chapters.into()]);
    a.extend(words("-c copy"));
    let sounds = film.info.audio.iter().map(sound_codec).enumerate();
    let sounds = sounds.map(|(n, codec)| ('a', n, codec));
    let texts = subs.iter().enumerate().map(|(n, (_, c))| ('s', n, *c));
    for (kind, n, codec) in sounds.chain(texts).filter(|(.., codec)| *codec != "copy") {
        a.extend([format!("-c:{kind}:{n}"), codec.into()]);
    }
    a.extend(["-bsf:v".into(), keep(-SLACK, long)]);
    if !film.info.audio.is_empty() {
        a.extend(["-bsf:a".into(), keep(0.0, long)]);
    }
    if !subs.is_empty() {
        a.extend(["-bsf:s".into(), keep_subs(long)]);
    }
    a.extend(clean_tags());
    for (n, (file, name, mime)) in extras.pictures.iter().enumerate() {
        let nth = film.parts.fonts.len() + n;
        a.extend(attach(file, name, mime, nth));
    }
    a.extend(words("-f matroska"));
    a.push(text(out));
    a
}

/// เปิดหนังก่อน at เท่า back วินาที โดยให้ at เป็นเวลาศูนย์
/// ถอยถึงต้นเรื่องแล้วไม่สั่งกระโดด สั่งไปที่ศูนย์แล้ว ffmpeg ข้ามซับที่อยู่ก่อนเฟรมแรก
fn open(at: f64, back: f64) -> Vec<String> {
    if at - back > 0.0 {
        return opening(at, back);
    }
    // เวลาติดลบเกินสิบวินาที ffmpeg เข้าใจว่าเวลาในไฟล์ .ts กระโดดแล้วเลื่อนเวลาเอง กันแบบเดียวกับใน opening
    let jump = at + 10.0;
    words(&format!(
        "-dts_delta_threshold {jump:.0} -itsoffset {:.6}",
        -at
    ))
}

/// ทิ้งแพ็กเก็ตที่เริ่มนอกช่วง · เสียงทุกก้อนเริ่มในช่วงของตัวเอง ฉากที่ต่อกันจึงไม่ซ้อนกัน
fn keep(from: f64, long: f64) -> String {
    let end = long - SLACK;
    format!("noise=amount=0:drop='lt(pts*tb,{from})+gte(pts*tb,{end:.6})'")
}

/// ซับที่ขึ้นค้างก่อนเริ่มให้เริ่มที่ศูนย์ ค้างเลยท้ายให้จบที่ท้าย
fn keep_subs(long: f64) -> String {
    let end = long - SLACK;
    format!(
        "noise=amount=0:drop='lte((pts+duration)*tb,0)+gte(pts*tb,{end:.6})',\
         setts=pts='max(PTS,0)':dts='max(DTS,0)':\
         duration='min(PTS+DURATION,{long:.6}/TB)-max(PTS,0)'"
    )
}

/// ป้ายที่เป็นของทั้งเรื่องไม่ใช่ของฉาก
pub fn clean_tags() -> Vec<String> {
    let mut a = words("-metadata title=");
    for name in OLD_COUNTS {
        // mkvmerge รุ่นเก่าต่อท้ายชื่อป้ายด้วยภาษา
        for tag in [format!("{name}="), format!("{name}-eng=")] {
            a.extend(["-metadata:s".into(), tag]);
        }
    }
    a
}

/// แนบรูป nth คือลำดับในไฟล์แนบทั้งหมด นับจากศูนย์
pub fn attach(file: &Path, name: &str, mime: &str, nth: usize) -> Vec<String> {
    let tag = format!("-metadata:s:t:{nth}");
    vec![
        "-attach".into(),
        text(file),
        tag.clone(),
        format!("mimetype={mime}"),
        tag,
        format!("filename={name}"),
    ]
}

pub fn text(path: &Path) -> String {
    path.to_string_lossy().into()
}

#[cfg(test)]
#[path = "copy_tests.rs"]
mod tests;
