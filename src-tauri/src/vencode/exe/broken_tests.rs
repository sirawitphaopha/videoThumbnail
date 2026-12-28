//! ถอดของที่ใส่คืนให้ท่อทีละอย่าง แล้วดูว่าไฟล์เสียแบบที่เทสใน tests.rs จับได้จริง (BUGS ข้อ 1154)
//! ทุกข้อในนี้พังเงียบ ตัวเข้ารหัสจบเหมือนสำเร็จและไฟล์เปิดได้ · วันไหนตัวเข้ารหัสรุ่นใหม่เลิกพัง เทสนี้แดง แปลว่าถอดของที่ใส่ให้ออกได้
use std::path::Path;

use super::super::args::{Pass, VideoJob};
use super::super::proc::End;
use super::super::scratch::Scratch;
use super::super::source::{self, SourceInfo};
use super::super::testkit::{clip, hdr10, job, read};
use super::super::timing::{Rational, Timing};
use super::testkit::{ALL, around, enlist, real, uneven, with};
use super::tongue::{self, Tongue};
use crate::app::testkit::{TempDir, tools};

/// เข้ารหัสด้วยตัวจริง หลังทำให้คำสั่งขาดของบางอย่าง · ไม่มีตัวนี้ในเครื่องได้ None ไฟล์ที่ได้ไม่มีภาพได้ Err
fn made_without(
    i: usize,
    film: &Path,
    spoil: impl Fn(&mut VideoJob),
) -> Option<Result<SourceInfo, String>> {
    let (codec, path, name, _) = ALL[i];
    let exe = enlist(codec, &real(path)?, name, &[]);
    let dir = TempDir::new("venc-exe-broken");
    let src = read(&film.to_string_lossy());
    let job = with(&job(film, dir.path(), codec, "mkv"), &exe);
    let mut v = VideoJob::new(&job, &src).unwrap();
    spoil(&mut v);
    Some(around(&|| false, |cx| {
        let scratch = Scratch::new(dir.path(), "a", cx.work).unwrap();
        let out = scratch.file("partial-video0.mkv").unwrap();
        let order = v.order(Pass::Single, 0, &out.to_string_lossy());
        let ran = order.run(cx, &scratch, &mut |_| {})?;
        match ran.end {
            End::Failed(f) => Err(f.line()),
            End::Clean(_) | End::Flawed(_) | End::Cancelled => source::read(&tools(), &out),
        }
    }))
}

/// ตารางแถวเดิมที่แก้บางช่อง
fn speaks(v: &mut VideoJob, change: impl Fn(Tongue) -> Tongue) {
    let engine = v.engine.as_mut().unwrap();
    let row = tongue::of(engine.tongue.codec).unwrap();
    engine.tongue = Box::leak(Box::new(change(Tongue { ..*row })));
}

#[test]
fn colors_vanish_unless_the_encoder_is_told() {
    let dir = TempDir::new("venc-exe-broken");
    let film = hdr10(dir.path());
    for i in [0, 2, 4, 6, 7] {
        let silent = |t: Tongue| Tongue {
            color: [""; 4],
            mastering: "",
            max_cll: "",
            ..t
        };
        let Some(got) = made_without(i, &film, |v| speaks(v, silent)) else {
            continue;
        };
        let v = &got.unwrap().video;
        assert_eq!(
            (v.primaries.as_str(), v.transfer.as_str(), v.matrix.as_str()),
            ("", "", ""),
            "{}",
            ALL[i].2
        );
    }
}

#[test]
fn x264_throws_color_away_unless_told_not_to() {
    let dir = TempDir::new("venc-exe-broken");
    let film = clip(dir.path(), "444.mkv", "yuv444p10le");
    let untold = |t: Tongue| Tongue { chroma: "", ..t };
    if let Some(got) = made_without(0, &film, |v| speaks(v, untold)) {
        assert_eq!(got.unwrap().video.pix_fmt, "yuv420p10le");
    }
}

#[test]
fn aomenc_reads_the_pipe_twice_unless_told_once() {
    let dir = TempDir::new("venc-exe-broken");
    let film = clip(dir.path(), "a.mkv", "yuv420p");
    let untold = |t: Tongue| Tongue { one_pass: "", ..t };
    if let Some(got) = made_without(6, &film, |v| speaks(v, untold)) {
        assert!(got.is_err(), "ไฟล์ต้องไม่มีภาพ {got:?}");
    }
}

/// ไม่จดเวลาแยก เฟรมที่ห่างไม่เท่ากันกลายเป็นห่างเท่ากันหมด
#[test]
fn uneven_times_vanish_unless_written_down() {
    let dir = TempDir::new("venc-exe-broken");
    let film = uneven(dir.path(), "vfr.mp4");
    assert!(read(&film.to_string_lossy()).video.vfr);
    let steady = Rational { num: 30, den: 1 };
    let got = made_without(2, &film, |v| v.timing = Timing::Constant(steady));
    if let Some(got) = got {
        assert!(!got.unwrap().video.vfr, "ไม่ได้จดเวลา ต้องเห็นเป็นเฟรมเรตคงที่");
    }
}
