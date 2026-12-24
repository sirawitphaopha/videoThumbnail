//! ของใช้ในเทสของคะแนน (แผน encode ชั้น 4.2) · หนังสั้นที่ทำเองทุกเรื่อง ภาพไม่ซ้ำเฟรมไหน เฟรมติดกันต่างกันชัด
use std::path::{Path, PathBuf};

use super::super::known::Origins;
use super::super::testkit::film;
use super::whole::{self, Whole};
use super::{Miss, ScoreKind, ScoreRun};
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::{ctx, ffmpeg};
use crate::vencode::Ctx;

pub const KINDS: [ScoreKind; 4] = [
    ScoreKind::Ssimulacra2,
    ScoreKind::Vmaf,
    ScoreKind::Xpsnr,
    ScoreKind::Butteraugli,
];

pub const X264: &str = "-c:v libx264 -preset veryfast -pix_fmt yuv420p -crf";

/// ภาพหมุนซูมกับแถบเลื่อน ไม่เสียคุณภาพ มีป้ายสีครบ · size เช่น 320x180
pub fn picture(dir: &Path, name: &str, size: &str, seconds: u32) -> PathBuf {
    let out = dir.join(name);
    let source = format!(
        "mandelbrot=s={size}:r=24:maxiter=200:end_pts=600:end_scale=0.0005,trim=duration={seconds},hue=h=n/3,scroll=h=0.004,setsar=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv"
    );
    ffmpeg(&format!("-f lavfi -i {source} -c:v ffv1 -g 1"), &out);
    out
}

/// ภาพเดียวกันแบบ HDR สว่างสุดราวหนึ่งพัน nit · light คือ smpte2084 หรือ arib-std-b67
pub fn bright(dir: &Path, name: &str, light: &str) -> PathBuf {
    let out = dir.join(name);
    let source = format!(
        "mandelbrot=s=320x180:r=24:maxiter=200:end_pts=600:end_scale=0.0005,trim=duration=1,hue=h=n/3,scroll=h=0.004,setsar=1,format=gbrp,setparams=color_primaries=bt709:color_trc=bt709:colorspace=gbr:range=pc,zscale=t=linear:npl=1000,format=gbrpf32le,zscale=p=bt2020:t={light}:m=bt2020nc:r=tv:npl=1000,format=yuv420p10le"
    );
    ffmpeg(&format!("-f lavfi -i {source} -c:v ffv1 -g 1"), &out);
    out
}

/// แปลงด้วยตัวกรองกับตัวเลือก
pub fn remake(from: &Path, name: &str, graph: &str, how: &str) -> PathBuf {
    super::super::testkit::remade(from, name, graph, how)
}

pub fn crf(from: &Path, value: u32) -> PathBuf {
    remake(
        from,
        &format!("crf{value}.mkv"),
        "null",
        &format!("{X264} {value}"),
    )
}

/// ของรอบตัวที่ไม่มีใครสั่งหยุด
pub fn with_cx<T>(work: impl FnOnce(&Ctx) -> T) -> T {
    let (tools, dir) = (tools(), TempDir::new("score"));
    work(&ctx(&tools, dir.path()))
}

pub fn try_score(
    kind: ScoreKind,
    (base, other): (&Path, &Path),
    offset: Option<f64>,
    cx: &Ctx,
) -> Result<ScoreRun, Miss> {
    let whole = Whole {
        base: &film(base),
        film: &film(other),
        offset,
        origins: &Origins::default(),
        made: None,
    };
    whole::score(kind, &whole, cx, "กำลังวัด")
}

pub fn score(kind: ScoreKind, base: &Path, other: &Path, offset: Option<f64>) -> ScoreRun {
    with_cx(|cx| try_score(kind, (base, other), offset, cx).unwrap())
}

/// ค่าเฉลี่ย ต้องวัดได้
pub fn mean(kind: ScoreKind, base: &Path, other: &Path) -> f64 {
    let run = score(kind, base, other, None);
    run.score
        .mean
        .unwrap_or_else(|| panic!("{} {}", kind.title(), run.score.why))
}

/// วัดไฟล์ที่จดไว้ในรายการไฟล์ที่แปลง · encodes ที่อยู่ของ encodes.json
pub fn score_made(
    kind: ScoreKind,
    (base, other): (&Path, &Path),
    offset: Option<f64>,
    encodes: &Path,
) -> ScoreRun {
    let all = crate::vencode::history::all(encodes).unwrap();
    let (base, other) = (film(base), film(other));
    let whole = Whole {
        base: &base,
        film: &other,
        offset,
        origins: &Origins::read(encodes, Path::new("ไม่มี.json")),
        made: whole::made_from(&all, &base, &other),
    };
    assert!(whole.made.is_some(), "ต้องรู้ว่าแปลงมาจากไฟล์นี้");
    with_cx(|cx| whole::score(kind, &whole, cx, "กำลังวัด").unwrap())
}
