//! ของใช้ในเทสของฉาก (BUGS ข้อ 1112) · หนังที่ความสว่างของทั้งภาพบอกเลขเฟรม อ่านกลับจาก JPG ได้ว่าได้เฟรมไหนจริง
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde_json::json;

use super::saved::{Cover, Scene, Span};
use crate::app::testkit::tools;
use crate::app::tools::{run_tool_timeout, tool_succeeded};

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

/// เลขเฟรมที่เผาในภาพ
pub fn frame_in(jpg: &[u8]) -> u32 {
    let picture = image::load_from_memory(jpg).unwrap().to_luma8();
    let all = picture.pixels().map(|p| f64::from(p.0[0])).sum::<f64>();
    let light = all / f64::from(picture.width() * picture.height());
    // JPG ใช้ช่วงเต็ม 0 ถึง 255
    (light * 219.0 / 255.0 / STEP).round() as u32
}
