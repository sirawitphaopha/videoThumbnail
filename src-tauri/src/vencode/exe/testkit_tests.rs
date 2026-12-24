//! ของใช้ในเทสของตัวเข้ารหัสต้นฉบับ · exe จริงอยู่ D:\dev\encoders (vendor/README.md) เครื่องที่ไม่มีข้ามพร้อมบอกชื่อ อ่านอย่างเดียว ไม่ย้าย ไม่แก้
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

use super::super::Ctx;
use super::super::codecs::find;
use super::super::spec::EncodeJob;
use super::super::testkit::ffmpeg;
use super::{EncoderExe, Engine, KNOWN, chosen, list};
use crate::app::lock::LockExt;
use crate::app::testkit::{TempDir, tools};

const HOME: &str = "D:/dev/encoders";

/// ชนิด ที่อยู่ ชื่อ และค่าที่มีเพิ่ม · ตัวที่ต้องมี dll ของ MSYS2 ใช้ตัวที่คอมไพล์เองแทน จะได้ไม่ขึ้นกับที่ค้นหาของเครื่อง
pub(crate) const ALL: [(&str, &str, &str, &[&str]); 8] = [
    ("x264", "x264/x264-r3222-b35605a.exe", "x264", &[]),
    (
        "x264",
        "x264-mod-patman/x264.exe",
        "x264 Mod by Patman",
        &["aq-bias-strength"],
    ),
    ("x265", "_built/x265.exe", "x265", &[]),
    (
        "x265",
        "x265-mod-patman/x265.exe",
        "x265 Mod by Patman",
        &["aq-bias-strength", "auto-aq", "intra-rd-refine"],
    ),
    ("svt-av1", "_built/SvtAv1EncApp.exe", "SVT-AV1", &[]),
    (
        "svt-av1",
        "svt-av1-hdr/SvtAv1EncApp.exe",
        "SVT-AV1-HDR",
        &["noise", "tx-bias"],
    ),
    ("aom", "_built/aomenc.exe", "aomenc", &[]),
    ("rav1e", "rav1e/rav1e.exe", "rav1e", &[]),
];

/// ที่อยู่ของ exe จริง ไม่มีในเครื่องบอกแล้วข้าม
pub(crate) fn real(path: &str) -> Option<PathBuf> {
    let full = Path::new(HOME).join(path);
    if !full.is_file() {
        eprintln!("ข้าม ไม่มี {} ในเครื่องนี้", full.display());
    }
    full.is_file().then_some(full)
}

/// ลงรายชื่อเพิ่มโดยไม่ทับของเทสอื่นที่รันพร้อมกัน คืนตัวที่ลงแล้ว
pub(crate) fn enlist(codec: &str, path: &Path, name: &str, adds: &[&str]) -> EncoderExe {
    static N: AtomicU32 = AtomicU32::new(0);
    let (bytes, modified) = list::stamp(path).unwrap();
    let exe = EncoderExe {
        id: format!("test-{}", N.fetch_add(1, Ordering::Relaxed)),
        codec: codec.into(),
        path: path.to_string_lossy().to_string(),
        name: name.into(),
        version: "0".into(),
        adds: adds.iter().map(ToString::to_string).collect(),
        bytes,
        modified,
        tried: "1".into(),
        ..EncoderExe::default()
    };
    KNOWN.lock_or_recover().push(exe.clone());
    exe
}

/// ตัวปลอมที่มีแค่ไฟล์ ใช้ดูคำสั่งโดยไม่รัน
pub(crate) fn paper_exe(dir: &TempDir, codec: &str) -> EncoderExe {
    let path = dir.path().join(format!("{codec} ลอง.exe"));
    std::fs::write(&path, "ไม่ใช่โปรแกรม").unwrap();
    enlist(codec, &path, codec, &["aq-bias-strength", "auto-aq"])
}

pub(crate) fn engine(exe: &EncoderExe) -> Engine {
    let video = super::super::spec::VideoSpec {
        exe: exe.id.clone(),
        ..Default::default()
    };
    chosen(find(&exe.codec).unwrap(), &video).unwrap().unwrap()
}

/// งานเดียวกันแต่ใช้ตัวต้นฉบับ
pub(crate) fn with(job: &EncodeJob, exe: &EncoderExe) -> EncodeJob {
    let mut job = job.clone();
    job.spec.video.exe.clone_from(&exe.id);
    job
}

/// หนังที่เฟรมห่างไม่เท่ากันจริง ไม่ลงช่องไหนเลย 60 เฟรม
pub(crate) fn uneven(dir: &Path, name: &str) -> PathBuf {
    let out = dir.join(name);
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=30:d=2 -vf settb=1/90000,setpts=(N+0.3*mod(N\\,3))*3000 \
         -fps_mode passthrough -enc_time_base 1/90000 -c:v libx264 -preset ultrafast",
        &[],
        &out,
    );
    out
}

/// ของรอบตัวสำหรับเรียกตัวเข้ารหัสตรง ๆ
pub(crate) fn around<T>(stop: &(dyn Fn() -> bool + Sync), work: impl FnOnce(&Ctx) -> T) -> T {
    let dir = TempDir::new("venc-exe");
    work(&Ctx {
        tools: &tools(),
        work: dir.path(),
        user_encoders: dir.path(),
        priority: "normal",
        expect: None,
        stop,
        emit: &|_| {},
    })
}
