//! ของใช้ในเทสของฉาก (BUGS ข้อ 1112) · หนังที่ความสว่างของทั้งภาพบอกเลขเฟรม อ่านกลับจาก JPG ได้ว่าได้เฟรมไหนจริง
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde_json::json;

use super::saved::{Cover, Scene, SceneFile, Span};
use crate::app::testkit::tools;
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::vencode::Ctx;

/// เฟรมถัดไปสว่างขึ้นเท่านี้ ช่วงที่ใช้ได้ของวิดีโอคือ 16 ถึง 235 จึงบอกได้ 73 เฟรม
const STEP: f64 = 3.0;

pub fn scene(id: &str, path: &str, from: f64, to: f64) -> Scene {
    let frames = [(from * 24.0).round(), (to * 24.0).round() - 1.0];
    serde_json::from_value(json!({
        "id": id,
        "made": 1000,
        "title": "ดาวเหนือ",
        "file": { "path": path, "size": 500, "duration": 100.0 },
        "from": from,
        "to": to,
        "frames": frames.map(|n| n as u32),
    }))
    .unwrap()
}

pub fn span(from: f64, to: f64) -> Span {
    scene("s", "", from, to).span
}

pub fn cover(at: f64, auto: bool) -> Cover {
    serde_json::from_value(json!({ "at": at, "path": "s-1.jpg", "auto": auto })).unwrap()
}

pub fn ffmpeg(args: &str, out: &Path) {
    let args = "-nostdin -v error -y ".to_string() + args;
    let mut args: Vec<OsString> = args.split(' ').map(OsString::from).collect();
    args.push(out.into());
    let made = run_tool_timeout(&tools(), "ffmpeg", &args, Duration::from_secs(120)).unwrap();
    assert!(
        tool_succeeded("ffmpeg", &made.status),
        "{}",
        String::from_utf8_lossy(&made.stderr)
    );
}

/// หนังสามวินาที 72 เฟรม คีย์เฟรมทุกวินาที · timing คือตัวกรองที่จัดเวลาใหม่ more คือตัวเลือกของไฟล์ปลายทาง
pub fn numbered(dir: &Path, name: &str, timing: &str, more: &str) -> PathBuf {
    let out = dir.join(name);
    let source = format!("nullsrc=s=96x64:r=24:d=3,geq=lum=16+N*{STEP}:cb=128:cr=128{timing}");
    ffmpeg(
        &format!("-f lavfi -i {source} -fps_mode passthrough {more}"),
        &out,
    );
    out
}

pub const X264: &str = "-c:v libx264 -qp 0 -g 24 -bf 2";
/// มีเฟรม B จริง · qp 0 คือไม่เสียคุณภาพ x264 ไม่ทำเฟรม B ให้
pub const WITH_B: &str = "-c:v libx264 -qp 1 -g 24 -bf 3 -b_strategy 0";

/// เลขเฟรมที่เผาในภาพ
pub fn frame_in(jpg: &[u8]) -> u32 {
    let picture = image::load_from_memory(jpg).unwrap().to_luma8();
    let all = picture.pixels().map(|p| f64::from(p.0[0])).sum::<f64>();
    let light = all / f64::from(picture.width() * picture.height());
    // JPG ใช้ช่วงเต็ม 0 ถึง 255
    (light * 219.0 / 255.0 / STEP).round() as u32
}

/// เลขเฟรมของทุกภาพในไฟล์ ถอดทั้งไฟล์อ่านความสว่างของแผ่น Y ตรง ๆ
pub fn numbers(file: &Path) -> Vec<u32> {
    let size = probe(file, "stream=width,height");
    let side = |name: &str| -> usize {
        let value = size
            .split(['\n', '|'])
            .find_map(|p| p.trim().strip_prefix(name));
        value.unwrap().trim_start_matches('=').parse().unwrap()
    };
    let (w, h) = (side("width"), side("height"));
    let args = |line: &str| -> Vec<OsString> { line.split(' ').map(OsString::from).collect() };
    let mut all = args("-nostdin -v error -i");
    all.push(file.into());
    all.extend(args(
        "-map 0:V:0 -vf setpts=N/24/TB -fps_mode passthrough -pix_fmt yuv420p -f rawvideo -",
    ));
    let out = run_tool_timeout(&tools(), "ffmpeg", &all, Duration::from_secs(120)).unwrap();
    let said = String::from_utf8_lossy(&out.stderr).to_string();
    assert!(
        tool_succeeded("ffmpeg", &out.status) && said.trim().is_empty(),
        "{said}"
    );
    let frame = w * h * 3 / 2;
    assert_eq!(out.stdout.len() % frame, 0);
    let number = |picture: &[u8]| {
        // กลางภาพ ขอบที่เติมดำไม่นับ
        let row = &picture[w * (h / 2) + w * 3 / 8..][..w / 4];
        let light = row.iter().map(|v| f64::from(*v)).sum::<f64>() / row.len() as f64;
        ((light - 16.0) / STEP).round() as u32
    };
    out.stdout.chunks(frame).map(number).collect()
}

pub fn probe(file: &Path, what: &str) -> String {
    let mut args: Vec<OsString> = "-v error -of compact=p=0 -show_entries"
        .split(' ')
        .map(OsString::from)
        .collect();
    args.extend([what.into(), file.into()]);
    let out = run_tool_timeout(&tools(), "ffprobe", &args, Duration::from_secs(60)).unwrap();
    String::from_utf8_lossy(&out.stdout).into()
}

/// เวลากับความยาวของทุกแพ็กเก็ตในแทร็กนี้
pub fn packets(file: &Path, track: &str) -> Vec<(f64, f64)> {
    let mut args: Vec<OsString> = format!(
        "-v error -select_streams {track} -show_entries packet=pts_time,duration_time -of csv=p=0"
    )
    .split(' ')
    .map(OsString::from)
    .collect();
    args.push(file.into());
    let out = run_tool_timeout(&tools(), "ffprobe", &args, Duration::from_secs(60)).unwrap();
    let lines = String::from_utf8_lossy(&out.stdout).to_string();
    let pair = |line: &str| {
        let mut cells = line
            .trim()
            .split(',')
            .map(|cell| cell.parse().unwrap_or(0.0));
        (cells.next().unwrap(), cells.next().unwrap_or(0.0))
    };
    lines
        .lines()
        .filter(|l| !l.trim().is_empty())
        .map(pair)
        .collect()
}

/// เสียงแทร็กแรกเริ่มและจบเมื่อไหร่ เทียบกับเฟรมแรกของภาพ
pub fn sound_ends(file: &Path) -> (f64, f64) {
    let zero = packets(file, "V:0")
        .iter()
        .map(|p| p.0)
        .fold(f64::MAX, f64::min);
    let sound = packets(file, "a:0");
    let (last, long) = sound.last().unwrap();
    (sound[0].0 - zero, last + long - zero)
}

/// ของรอบตัวของงาน ไม่มีใครสั่งหยุด
pub fn ctx<'a>(tools: &'a Path, work: &'a Path) -> Ctx<'a> {
    Ctx {
        tools,
        work,
        user_encoders: work,
        priority: "normal",
        expect: None,
        stop: &|| false,
        emit: &|_| {},
    }
}

pub fn cut_file(path: &str, bytes: u64) -> SceneFile {
    serde_json::from_value(json!({
        "path": path, "copy": true, "from": 1.0, "to": 2.0, "frames": [24, 47], "bytes": bytes, "at": 5,
    }))
    .unwrap()
}
