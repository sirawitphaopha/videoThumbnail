//! ข้อความมั่วทุกแบบต้องไม่ล้มและไม่มีอะไรอันตรายลงช่อง (BUGS ข้อ 1075) · แยกจาก tests.rs
use proptest::prelude::*;

use super::tests::with;
use super::*;
use crate::vencode::params;

#[test]
fn too_long_or_empty_is_told_not_read() {
    assert_eq!(with("x264", "  ").left[0].why, "ยังไม่ได้วางข้อความ");
    let long = with("x264", &"bframes=3:".repeat(20_000));
    assert_eq!(long.taken, []);
    assert!(long.left[0].why.contains("ยาวเกิน"));
    assert!(long.left[0].text.chars().count() < 100);
}

/// ทุกอย่างที่ลงช่องต้องส่งให้ ffmpeg ได้จริงและไม่มีตัวเลือกแอบมา
fn is_safe(p: &Parsed) -> Result<(), TestCaseError> {
    let codec = codecs::find(&p.spec.video.encoder).unwrap();
    prop_assert_eq!(&p.encoder, &p.spec.video.encoder);
    prop_assert!(params::split_extra(&p.spec.video.extra).is_ok());
    prop_assert!(!codec.is_copy() || p.spec.video.params.is_empty());
    prop_assert_eq!(params::refused(codec, &p.spec.video.params), vec![]);
    for (name, value) in &p.spec.video.params {
        let field = crate::vencode::fields::of(codec.id).and_then(|f| f.get(name));
        if let Some(f) = field {
            prop_assert_eq!(f.bad(value), None);
            prop_assert!(f.kind != crate::vencode::fields::Kind::File || f.is_word(value));
        }
    }
    let r = &p.spec.video.rate;
    prop_assert!(
        codec.is_copy() || codec.takes(&r.mode),
        "{} {}",
        codec.id,
        r.mode.as_str()
    );
    prop_assert!(r.mode != "crf" || codec.crf.refuses("", r.crf).is_none());
    Ok(())
}

const WORDS: &[&str] = &[
    "ffmpeg",
    "x264",
    "x265.exe",
    "SvtAv1EncApp",
    "aomenc",
    "rav1e",
    "vvencapp",
    "NVEncC64",
    "QSVEncC",
    "-i",
    "a.mkv",
    "-c:v",
    "libx264",
    "libx265",
    "libsvtav1",
    "libvvenc",
    "hevc_nvenc",
    "h264_amf",
    "copy",
    "prores_ks",
    "ffv1",
    "-crf",
    "--crf",
    "20",
    "-1",
    "NaN",
    "inf",
    "1e400",
    "-x265-params",
    "-x264-params",
    "aq-mode=3:deblock=-1:-1",
    "crf=:=:",
    "--no-",
    "--",
    "-",
    "=",
    ":",
    "\"",
    "'",
    "\\",
    "\\\"",
    "|",
    "&&",
    ";",
    "\n",
    "^\n",
    "-b:v",
    "5000k",
    "9e99M",
    "-pass",
    "9",
    "-pix_fmt",
    "yuv420p10le",
    "yuv9p",
    "-vf",
    "setparams=range=:",
    "-g",
    "-attach",
    "--level",
    "๔๑",
    "ก",
    "-preset",
    "slow",
    "--qp",
    "0",
    "-tune",
    "lossless",
    "/",
    "cabac=1",
    "analyse=0x3:0x",
    "deblock=",
    "aq=1:",
    "wpp",
    "ctu=64",
    "scenecut-aware-qp=ก",
    "rc=cqp",
    "qp=0",
    "--cqp",
    "1:2:3:4",
    "-profile:v",
    "main10",
    "zones=0,1,q=2",
    "psy-rd=,",
    "8x8dct",
];

proptest! {
    /// ข้อความมั่วแบบไหนก็ไม่ล้ม และไม่มีอะไรอันตรายลงช่อง
    #[test]
    fn any_text_is_survived(text in "\\PC{0,200}", encoder in 0..codecs::table().codecs.len()) {
        is_safe(&with(codecs::table().codecs[encoder].id, &text))?;
    }

    #[test]
    fn any_mix_of_real_words_is_survived(
        picks in proptest::collection::vec(0..WORDS.len(), 0..40),
        spaces in proptest::collection::vec(proptest::bool::weighted(0.85), 40),
        encoder in 0..codecs::table().codecs.len(),
    ) {
        let mut text = String::new();
        for (i, at) in picks.iter().enumerate() {
            text.push_str(WORDS[*at]);
            if spaces[i] {
                text.push(' ');
            }
        }
        is_safe(&with(codecs::table().codecs[encoder].id, &text))?;
    }
}
