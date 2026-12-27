//! ของใช้ในเทสแบ่งท่อน หนังที่เผาเลขเฟรมลงภาพ งานที่สั่งแบ่ง และตัวอ่านเลขกลับจากไฟล์ใหม่ (BUGS ข้อ 1164)
use std::cell::RefCell;
use std::path::{Path, PathBuf};

use super::{SegmentRule, SegmentState, SegmentsNow, Split};
use crate::app::finish::ApplyProblem;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::run_tool_timeout;
use crate::vencode::spec::{EncodeJob, EncodeResult};
use crate::vencode::testkit::{PATIENCE, ffmpeg, job};
use crate::vencode::{Ctx, Step, run};

pub const ID: &str = "enc-1766570000000001";
pub const FPS: f64 = 24_000.0 / 1001.0;

/// หนัง 23.976 เฟรม ภาพแบ่งเป็นสิบสองแถบ ขาวคือ 1 ดำคือ 0 อ่านเป็นเลขเฟรมเริ่มจากบิตต่ำสุด · size คือขนาดภาพ เช่น 384x64
pub fn numbered(dir: &Path, name: &str, frames: u32, size: &str) -> PathBuf {
    let out = dir.join(name);
    let secs = f64::from(frames) / FPS;
    let scale = size.replace('x', ":");
    ffmpeg(
        &format!(
            "-f lavfi -i nullsrc=s=384x64:r=24000/1001,geq=lum='16+219*mod(floor(N/pow(2\\,floor(X/32)))\\,2)':cb=128:cr=128 \
             -f lavfi -i sine=f=440:r=48000 -map 0:v -map 1:a -frames:v {frames} -t {secs:.4} \
             -vf scale={scale}:flags=neighbor,format=yuv420p -c:v libx264 -preset ultrafast -crf 8 -g 24 -c:a flac"
        ),
        &[],
        &out,
    );
    out
}

/// เลขเฟรมที่อ่านได้จากทุกเฟรมในไฟล์
pub fn numbers(file: &Path) -> Vec<u32> {
    let film = file.to_string_lossy();
    let filter = "scale=12:1:flags=area,format=gray";
    let args = [
        "-v",
        "error",
        "-i",
        &film,
        "-map",
        "0:V:0",
        "-vf",
        filter,
        "-f",
        "rawvideo",
        "-fps_mode",
        "passthrough",
        "-",
    ];
    let out = run_tool_timeout(&tools(), "ffmpeg", args, PATIENCE).unwrap();
    let bits = |row: &[u8; 12]| -> u32 { (0..12).map(|i| u32::from(row[i] > 127) << i).sum() };
    out.stdout.as_chunks::<12>().0.iter().map(bits).collect()
}

/// ทำให้เฟรมหลักตัวหนึ่งกลางเรื่องเสียเฉพาะเนื้อภาพ โครงไฟล์ยังดี จำนวนเฟรมเท่าเดิม
pub fn spoil(file: &Path) {
    let film = file.to_string_lossy();
    let what = "packet=pos,size,flags";
    let args = [
        "-v",
        "error",
        "-select_streams",
        "V:0",
        "-show_entries",
        what,
        "-of",
        "csv=p=0",
        &film,
    ];
    let out = run_tool_timeout(&tools(), "ffprobe", args, PATIENCE).unwrap();
    let text = String::from_utf8(out.stdout).unwrap();
    let keys: Vec<(usize, usize)> = text
        .lines()
        .filter(|l| l.contains('K'))
        .map(|l| {
            let mut cells = l.split(',').map(|v| v.parse::<usize>().unwrap_or(0));
            let size = cells.next().unwrap();
            (cells.next().unwrap(), size)
        })
        .collect();
    let (at, size) = keys[keys.len() * 3 / 5];
    let mut bytes = std::fs::read(file).unwrap();
    bytes[at + size / 3..at + size * 2 / 3].fill(0xAA);
    std::fs::write(file, bytes).unwrap();
}

/// ทุกเลขครบ ไม่ซ้ำ ไม่สลับ
pub fn assert_every_number(file: &Path, frames: u32, what: &str) {
    let got = numbers(file);
    let wrong = got.iter().zip(0..).find(|(got, want)| *got != want);
    assert!(
        got.len() == frames as usize && wrong.is_none(),
        "{what} ได้ {} เฟรม จาก {frames} เลขแรกที่ผิด {wrong:?}",
        got.len()
    );
}

/// งานที่สั่งแบ่งท่อน
pub fn split_job(src: &Path, out: &Path, encoder: &str, container: &str) -> EncodeJob {
    let mut j = job(src, out, encoder, container);
    j.segments = SegmentRule::On;
    j.name = "ใหม่".into();
    j
}

/// ท่อนละสองวินาที ทำทีละท่อน
pub fn two_seconds() -> Split<'static> {
    Split {
        id: ID,
        seconds: None,
        jobs: 200,
        long: 2.0,
    }
}

pub fn run_split(
    job: &EncodeJob,
    split: &Split,
    stop: &(dyn Fn() -> bool + Sync),
    emit: &dyn Fn(Step),
) -> Result<EncodeResult, ApplyProblem> {
    run_as(job, split, None, (stop, emit))
}

/// รู้ขนาดของไฟล์ใหม่ก่อนเริ่ม ไบต์
pub fn run_expecting(
    job: &EncodeJob,
    split: &Split,
    expect: Option<u64>,
) -> Result<EncodeResult, ApplyProblem> {
    run_as(job, split, expect, (&|| false, &|_| {}))
}

fn run_as(
    job: &EncodeJob,
    split: &Split,
    expect: Option<u64>,
    (stop, emit): (&(dyn Fn() -> bool + Sync), &dyn Fn(Step)),
) -> Result<EncodeResult, ApplyProblem> {
    let work = TempDir::new("venc-seg-work");
    let cx = Ctx {
        tools: &tools(),
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect,
        stop,
        emit,
    };
    run::encode_split(job, &cx, split)
}

pub fn made(job: &EncodeJob, split: &Split) -> EncodeResult {
    run_split(job, split, &|| false, &|_| {})
        .unwrap_or_else(|p| panic!("{} {:?}\n{job:?}", p.title, p.detail))
}

pub fn folder_of(out: &Path) -> PathBuf {
    out.join(".encode.partial-1766570000000001")
}

pub fn piece_count(made: &EncodeResult) -> usize {
    let first = made.commands.iter().position(|c| c.contains("-frames:v"));
    first.map_or(0, |n| {
        let rest = made.commands.get(n + 1);
        1 + rest.map_or(0, |line| line.matches(" เริ่ม ").count())
    })
}

/// หมายเหตุที่ไม่ควรมี · หนังตัวอย่างเล็กมาก ไฟล์ใหม่ใหญ่กว่าต้นฉบับเป็นเรื่องปกติ
pub fn odd(made: &EncodeResult) -> Vec<&String> {
    let usual = "ไฟล์ใหม่ใหญ่กว่าต้นฉบับ";
    made.notes
        .iter()
        .filter(|n| !n.starts_with(usual))
        .collect()
}

/// ทำต่อจนจบ กับท่อนแรกที่ต้องทำในรอบนี้ นับจากหนึ่ง
pub fn went_on(j: &EncodeJob) -> (EncodeResult, Option<usize>) {
    let first: RefCell<Option<SegmentsNow>> = RefCell::default();
    let made = run_split(j, &two_seconds(), &|| false, &|s: Step| {
        let mut first = first.borrow_mut();
        if first.is_none() {
            *first = s.segments;
        }
    })
    .unwrap();
    let rows = first.into_inner().unwrap().rows;
    let from = rows.iter().position(|r| r.state != SegmentState::Done);
    (made, from.map(|n| n + 1))
}
