//! ของใช้ในเทสของหน้าเทียบเฟรม (แผน encode ชั้น 4.1) · หนังที่ทำเองทุกเรื่อง ไม่พึ่งไฟล์ใน test-media
//! เลขเฟรมอ่านจากความสว่างของภาพที่ได้ (scene/testkit_tests.rs) ไม่เชื่อเวลาที่ ffmpeg พิมพ์
use std::path::{Path, PathBuf};
use std::sync::Arc;

use super::film::Film;
use super::tool::Tool;
use super::{CompareFile, CompareSet, Facts};
use crate::app::testkit::tools;
use crate::scene::testkit::ffmpeg;
use crate::vencode::source;

pub fn film(path: &Path) -> Film {
    Film::new(Arc::new(source::read(&tools(), path).unwrap()))
}

/// เรียกเครื่องมือจริง ไม่มีใครสั่งหยุด
pub fn with_tool<T>(work: impl FnOnce(&Tool) -> T) -> T {
    let dir = tools();
    work(&Tool {
        dir: &dir,
        stop: &|| false,
        hurry: true,
    })
}

/// ภาพหมุนซูมไม่ซ้ำเฟรมไหนเลย กับแถบเลื่อนที่ทำให้เฟรมติดกันต่างกันชัด · เฟรมหลักทุกสองวินาที
pub fn lively(dir: &Path, name: &str, seconds: u32) -> PathBuf {
    let out = dir.join(name);
    let source = format!(
        "mandelbrot=s=320x180:r=24:maxiter=200:end_pts=600:end_scale=0.0005,trim=duration={seconds},hue=h=n/3,scroll=h=0.004,setsar=1"
    );
    ffmpeg(
        &format!(
            "-f lavfi -i {source} -c:v libx264 -preset veryfast -crf 18 -g 48 -pix_fmt yuv420p"
        ),
        &out,
    );
    out
}

/// แปลงไฟล์หนึ่งด้วยตัวกรองกับตัวเลือก
pub fn remade(from: &Path, name: &str, graph: &str, how: &str) -> PathBuf {
    let out = from.with_file_name(name);
    let from = from.to_string_lossy();
    // ที่อยู่ชั่วคราวไม่มีช่องว่าง ตัวช่วยแบ่งคำด้วยช่องว่าง
    assert!(!from.contains(' '), "{from}");
    ffmpeg(
        &format!("-i {from} -vf {graph} -fps_mode passthrough {how}"),
        &out,
    );
    out
}

pub const ROUGH: &str = "-c:v libx264 -preset veryfast -crf 34 -g 90 -pix_fmt yuv420p";

/// ชุดที่ไฟล์แรกเป็นต้นฉบับ · คู่ละ (ไฟล์ offset)
pub fn set_of(files: &[(&Path, f64)]) -> CompareSet {
    let file = |(path, offset): &(&Path, f64)| {
        let size = film(path).size();
        CompareFile {
            path: path.to_string_lossy().into(),
            offset: *offset,
            facts: Facts {
                width: size.width,
                height: size.height,
                ..Facts::default()
            },
            ..CompareFile::default()
        }
    };
    CompareSet {
        base: files[0].0.to_string_lossy().into(),
        files: files.iter().map(file).collect(),
        ..CompareSet::default()
    }
}
