use crate::app::testkit::TempDir;
use crate::vencode::args::{Pass, VideoJob};
use crate::vencode::codecs::{Codec, table};
use crate::vencode::problems::problems;
use crate::vencode::spec::EncodeJob;
use crate::vencode::testkit::{clip, frame_hashes, job, made, paper, try_all};

fn at(encoder: &str, crf: f64) -> EncodeJob {
    let mut j = EncodeJob::default();
    j.spec.container = "mkv".into();
    j.spec.video.encoder = encoder.into();
    j.spec.video.rate.crf = crf;
    j
}

fn command(j: &EncodeJob) -> String {
    let src = paper();
    let v = VideoJob::new(j, &src).unwrap();
    v.args(Pass::Single, 0, "out").join(" ")
}

/// ตัวเลือก -crf กับ -qp ของ ffmpeg ตัดเศษทิ้ง เศษจึงต้องไปทางช่องรวมของตัวเข้ารหัส (BUGS ข้อ 1100)
#[test]
fn a_fraction_goes_through_the_encoders_own_switch() {
    for (encoder, crf, flag, want) in [
        (
            "svt-av1",
            30.25,
            "-svtav1-params",
            "-svtav1-params crf=30.25",
        ),
        ("vvenc", 30.5, "-vvenc-params", "-vvenc-params qp=30.5"),
    ] {
        let fine = command(&at(encoder, crf));
        assert!(fine.contains(want), "{fine}");
        let whole = command(&at(encoder, 30.0));
        assert!(!whole.contains(flag), "เลขไม่มีเศษไม่ต้องส่งซ้ำ {whole}");
    }
    let x264 = command(&at("x264", 17.5));
    assert!(
        x264.contains("-crf 17.5") && !x264.contains("-x264-params"),
        "{x264}"
    );
}

/// เลขละเอียดกว่าที่ตัวเข้ารหัสใช้จริง เริ่มไม่ได้พร้อมบอกเหตุผล ไม่ใช่ปัดทิ้งเงียบ ๆ
#[test]
fn steps_too_fine_to_matter_do_not_start() {
    let src = paper();
    let told = |encoder: &str, crf: f64| {
        let found = problems(&at(encoder, crf), &src);
        let one = found.into_iter().find(|p| p.field == "video.rate.crf");
        one.map(|p| (p.block, p.text))
    };
    for (encoder, crf, word) in [
        ("aom", 30.5, "จำนวนเต็ม"),
        ("rav1e", 100.5, "จำนวนเต็ม"),
        ("vp9", 30.5, "จำนวนเต็ม"),
        ("svt-av1", 30.3, "ทีละ 0.25"),
        ("x264", 17.55, "ทีละ 0.1"),
    ] {
        let (block, text) = told(encoder, crf).unwrap();
        assert!(block && text.contains(word), "{encoder} {text}");
    }
    for (encoder, crf) in [
        ("svt-av1", 30.25),
        ("vvenc", 30.5),
        ("x265", 17.3),
        ("aom", 30.0),
    ] {
        assert_eq!(told(encoder, crf), None, "{encoder} {crf}");
    }
}

/// ขั้นเล็กสุดที่จอบอกว่าปรับได้ ต้องเปลี่ยนภาพจริง
#[test]
fn the_smallest_step_changes_the_picture() {
    let dir = TempDir::new("venc-step");
    let src = clip(dir.path(), "ต้นฉบับ.mkv", "yuv420p");
    let fine = |c: &&Codec| c.hardware.is_empty() && c.takes(&"crf".into()) && c.crf.step < 1.0;
    let list: Vec<&Codec> = table().codecs.iter().filter(fine).collect();
    assert!(list.len() >= 5, "{}", list.len());
    let bad = try_all(&list, |c| {
        let [a, b] = [0.0, c.crf.step].map(|more| {
            let out = TempDir::new("venc-step-out");
            let mut j = job(&src, out.path(), c.id, c.containers[0]);
            j.spec.video.rate.crf = c.crf.default + more;
            frame_hashes(std::path::Path::new(&made(&j).0.path))
        });
        if a == b {
            Err(format!("{} ทีละ {} ไม่มีผล", c.id, c.crf.step))
        } else {
            Ok(())
        }
    });
    assert!(bad.is_empty(), "{bad:#?}");
}
