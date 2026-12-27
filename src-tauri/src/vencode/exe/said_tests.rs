use super::*;

/// ข้อความจริงของแต่ละตัว คัดมาจากการรัน 24 ธ.ค. 2569
#[test]
fn the_frame_count_is_read_from_every_encoder() {
    for (line, want) in [
        ("8 frames: 2.60 fps, 719.53 kb/s", Some(8)),
        (
            "[4.2%] 1/24 frames, 47.62 fps, 857.96 kb/s, eta 0:00:00  ",
            Some(1),
        ),
        ("1 Frames @ 13.51 FPS | 1297.2 kb/s | 6.76 KB  ", Some(1)),
        (
            "Pass 1/1 frame   24/22     31751B 1472971 us 16.29 fps [ETA  unknown]",
            Some(22),
        ),
        (
            "encoded 14 frames, 18.543 fps, 894.15 Kb/s, elapsed: 0s",
            Some(14),
        ),
        ("x264 [info]: frame I:1     Avg QP:29.45  size:  4473", None),
        ("x265 [INFO]: frame threads / pool features : 3 / wpp", None),
        ("x264 [info]: consecutive B-frames:  4.2%  0.0% 12.5%", None),
        ("Encoding", None),
        ("", None),
    ] {
        assert_eq!(frames(line), want, "{line}");
    }
}

/// ที่บอกคนต้องเป็นเหตุ ไม่ใช่บรรทัดที่ตามมา และไม่มีป้ายของเครื่องมือปน
#[test]
fn the_reason_is_the_line_that_names_the_value() {
    let of = |text: &str| {
        let lines: Vec<String> = text.lines().map(String::from).collect();
        complaint(lines.iter())
    };
    for (text, want) in [
        (
            "x265 [INFO]: using cpu capabilities: AVX2\nx265 [FLAW]: max cu size must be 16, 32, or 64\nx265 [FLAW]: x265_encoder_open() failed for Enc, ",
            "max cu size must be 16, 32, or 64",
        ),
        (
            "D:\\dev\\x264.exe: unknown option -- nosuch",
            "unknown option -- nosuch",
        ),
        (
            "Warning: automatically updating bit depth to 10\nError: Tried to set control 13 = 99\nFailed to control codec: Invalid parameter\n    cpu_used out of range [0..9]",
            "cpu_used out of range [0..9]",
        ),
        (
            "Error: EncoderMode must be in the range of [-1-13]",
            "EncoderMode must be in the range of [-1-13]",
        ),
        (
            "Svt[info]: SVT [version]: v4\nUnprocessed tokens: --nosuch ",
            "Unprocessed tokens: --nosuch",
        ),
        (
            "error: unexpected argument found",
            "unexpected argument found",
        ),
        (
            "x265 [WARN]: Source height < 720p must be ignored\nx265 [error]: Build error, internal bit depth mismatch",
            "Build error, internal bit depth mismatch",
        ),
    ] {
        assert_eq!(of(text).as_deref(), Some(want));
    }
    assert_eq!(of("x264 [info]: profile High\nencoded 24 frames"), None);
}

/// เหตุที่ล้มพูดถึงเลขเฟรมได้ ต้องไม่ถูกอ่านเป็นความคืบหน้า (AUDIT encode ข้อ 84)
#[test]
fn a_reason_with_a_frame_number_is_still_a_reason() {
    for line in [
        "x265 [error]: encoding failed at 120 frame",
        "Error: Failed to encode frame 12/11",
        "SVT-ERROR: 48 frames could not be written",
    ] {
        assert!(frames(line).is_some() && blames(line), "{line}");
    }
    for line in [
        "8 frames: 2.60 fps, 1000.00 kb/s",
        "Pass 1/1 frame   24/22",
        "encoded 14 frames, 3.2 fps",
        "x265 [warn]: 3 frames must be dropped",
    ] {
        assert!(!blames(line), "{line}");
    }
}
