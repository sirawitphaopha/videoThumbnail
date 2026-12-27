use super::super::super::spec::{EncodeJob, EncodeSpec, VideoSpec};
use super::super::super::testkit::paper;
use super::super::testkit::{engine, paper_exe};
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::source::SourceInfo;

const SCREEN: &str = "G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1)";

fn hdr() -> SourceInfo {
    let mut src = paper();
    let v = &mut src.video;
    v.bits = 10;
    v.pix_fmt = "yuv420p10le".into();
    v.primaries = "bt2020".into();
    v.transfer = "smpte2084".into();
    v.matrix = "bt2020nc".into();
    v.range = "tv".into();
    v.hdr = "hdr10".into();
    v.mastering = SCREEN.into();
    v.max_cll = "1000,400".into();
    src
}

fn colors(codec: &str, src: &SourceInfo, change: impl Fn(&mut VideoSpec)) -> String {
    let dir = TempDir::new("venc-exe-color");
    let exe = paper_exe(&dir, codec);
    let mut video = VideoSpec {
        encoder: codec.into(),
        exe: exe.id.clone(),
        ..VideoSpec::default()
    };
    change(&mut video);
    let job = EncodeJob {
        spec: EncodeSpec {
            video,
            ..EncodeSpec::default()
        },
        ..EncodeJob::default()
    };
    let v = VideoJob::new(&job, src).unwrap();
    let mut a = Line::default();
    v.color_words(&engine(&exe), &mut a);
    a.words().join(" ")
}

/// 🔴 ป้ายสีไม่ไปกับท่อ ต้องบอกตัวเข้ารหัสเองทุกตัว ด้วยชื่อกับหน่วยที่มันเข้าใจ (ลองกับตัวจริงแล้วว่าไฟล์ขึ้นป้ายถูก)
#[test]
fn hdr10_labels_are_spelled_for_every_encoder() {
    let src = hdr();
    let of = |codec| colors(codec, &src, |_| {});
    assert_eq!(
        of("x264"),
        format!(
            "--colorprim bt2020 --transfer smpte2084 --colormatrix bt2020nc --range tv --mastering-display {SCREEN} --cll 1000,400"
        )
    );
    assert_eq!(
        of("x265"),
        format!(
            "--colorprim bt2020 --transfer smpte2084 --colormatrix bt2020nc --range limited --master-display {SCREEN} --max-cll 1000,400"
        )
    );
    let real = "G(0.265,0.69)B(0.15,0.06)R(0.68,0.32)WP(0.3127,0.329)L(1000,0.0001)";
    assert_eq!(
        of("svt-av1"),
        format!(
            "--color-primaries 9 --transfer-characteristics 16 --matrix-coefficients 9 --color-range 0 --mastering-display {real} --content-light 1000,400"
        )
    );
    // aomenc ไม่มีที่บอกข้อมูลจอ กล่องเป็นคนจด (wrap.rs)
    assert_eq!(
        of("aom"),
        "--color-primaries=9 --transfer-characteristics=16 --matrix-coefficients=9"
    );
    assert_eq!(
        of("rav1e"),
        format!(
            "--primaries BT2020 --transfer SMPTE2084 --matrix BT2020NCL --range Limited --mastering-display {real} --content-light 1000,400"
        )
    );
}

/// แปลงเป็นภาพธรรมดาแล้วป้ายต้องไม่บอกว่าเป็น HDR · ผู้ใช้ตั้งเองชนะเสมอ
#[test]
fn the_label_follows_the_picture_not_the_source() {
    let src = hdr();
    let sdr = colors("x265", &src, |v| v.hdr = "sdr".into());
    assert_eq!(
        sdr,
        "--colorprim bt709 --transfer bt709 --colormatrix bt709 --range limited"
    );
    let typed = colors("x265", &src, |v| {
        v.color.transfer = "arib-std-b67".into();
        v.color.range = "pc".into();
        v.params.insert("max-cll".into(), "600,100".into());
    });
    assert!(typed.contains("--transfer arib-std-b67"), "{typed}");
    assert!(typed.contains("--range full"), "{typed}");
    assert!(!typed.contains("--max-cll"), "ผู้ใช้ตั้งเองแล้ว {typed}");
}

/// ไม่ติดป้ายก็ไม่เดา · RGB โปรแกรมแปลงเป็น YUV เอง จึงรู้ตารางกับช่วงแน่นอน (AUDIT encode ข้อ 68)
#[test]
fn unknown_labels_stay_unknown() {
    let mut src = paper();
    assert_eq!(colors("x264", &src, |_| {}), "");
    src.video.matrix = "gbr".into();
    src.video.range = "pc".into();
    src.video.chroma = "rgb".into();
    assert_eq!(
        colors("x264", &src, |_| {}),
        "--colormatrix bt709 --range tv"
    );
}

/// ทุกชื่อที่ ffmpeg บอกได้ต้องมีชื่อของ rav1e ขาดชื่อเดียวป้ายนั้นหายเงียบ
#[test]
fn rav1e_knows_every_name() {
    for (tag, names) in [
        (Tag::Primaries, PRIMARIES),
        (Tag::Transfer, TRANSFER),
        (Tag::Matrix, MATRIX),
    ] {
        for n in 1..=20 {
            let code = n.to_string();
            let named = crate::vencode::parse::colors::color(tag, &code).unwrap_or("");
            assert_eq!(
                !named.is_empty(),
                names.iter().any(|(c, _)| *c == n),
                "{tag:?} {n} {named}"
            );
        }
    }
}

#[test]
fn screen_numbers_are_converted_once() {
    assert_eq!(
        real_units(SCREEN).as_deref(),
        Some("G(0.265,0.69)B(0.15,0.06)R(0.68,0.32)WP(0.3127,0.329)L(1000,0.0001)")
    );
    for broken in ["", "G(1)", "G(a,b)", "ไม่ใช่"] {
        assert_eq!(real_units(broken), None, "{broken}");
    }
}
