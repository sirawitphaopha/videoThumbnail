use super::*;

fn line(encoder: &str, mode: &str, params: &[(&str, &str)], bits: u8) -> String {
    let mut spec = EncodeSpec::default();
    spec.video.encoder = encoder.into();
    spec.video.rate.mode = mode.into();
    spec.video.rate.crf = 23.5;
    spec.video.rate.kbps = 4000;
    spec.video.rate.size_mb = 700.0;
    spec.video.bits = bits;
    let own = |(name, value): &(&str, &str)| (name.to_string(), value.to_string());
    spec.video.params = params.iter().map(own).collect();
    short(&spec)
}

#[test]
fn one_line_says_encoder_quality_speed_and_bits() {
    for (made, want) in [
        (
            line("x265", "crf", &[("preset", "slow"), ("aq-mode", "3")], 10),
            "x265 crf 23.5 preset slow 10 บิต",
        ),
        (
            line(
                "x264",
                "bitrate",
                &[("preset", "slow"), ("tune", "film")],
                0,
            ),
            "x264 4000 kbps preset slow tune film",
        ),
        (
            line("aom", "crf", &[("cpu-used", "4")], 10),
            "aom crf 23.5 cpu-used 4 10 บิต",
        ),
        (
            line("hevc_nvenc", "crf", &[("preset", "p6")], 8),
            "NVENC H.265 cq 23.5 preset p6 8 บิต",
        ),
        (line("svt-av1", "size", &[], 0), "SVT-AV1 ไม่เกิน 700 MB"),
        (line("x264", "lossless", &[], 0), "x264 Lossless"),
        (
            line("prores", "fixed", &[("profile", "hq")], 10),
            "ProRes hq 10 บิต",
        ),
        (line("copy", "crf", &[], 0), "คัดลอกภาพเดิม"),
        (line("ตัวที่ไม่มีแล้ว", "crf", &[], 0), "ตัวที่ไม่มีแล้ว"),
    ] {
        assert_eq!(made, want);
    }
}

/// ทุกชุดที่มากับโปรแกรมอ่านออกและไม่ยาวเกินบรรทัดใต้ปก
#[test]
fn every_shipped_preset_has_a_short_line() {
    for preset in crate::vencode::presets::all().unwrap() {
        let line = short(&preset.spec);
        assert!(
            !line.is_empty() && !line.contains("  "),
            "{} {line:?}",
            preset.id
        );
        assert!(line.chars().count() <= 60, "{} {line}", preset.id);
    }
}
