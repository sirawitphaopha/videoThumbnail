use super::*;
use crate::vencode::codecs::find;

fn say(encoder: &str, lines: &[&str]) -> Option<String> {
    let lines: Vec<String> = lines.iter().map(ToString::to_string).collect();
    of(find(encoder).unwrap(), &lines).map(|f| f.line())
}

/// ข้อความจริงจากเครื่องบ้าน 23 ธ.ค. 2569
#[test]
fn card_messages_become_reasons() {
    let open = "Error while opening encoder - maybe incorrect parameters such as bit_rate, rate, width or height.";
    let nv = say("av1_nvenc", &["No capable devices found", open]).unwrap();
    assert!(nv.contains("การ์ดจอ NVIDIA ในเครื่องนี้เข้ารหัส AV1"), "{nv}");
    // AMD ล้มตั้งแต่สร้างตัวเข้ารหัส ยังไม่ถึงค่าที่ตั้ง
    let amd = "CreateComponent(AMFVideoEncoderHW_AV1) failed with error 1";
    let amd = say("av1_amf", &[amd, open]).unwrap();
    assert!(amd.contains("เข้ารหัส AV1 ไม่ได้ ใช้ตัวซีพียูแทน"), "{amd}");
    let old = say(
        "hevc_amf",
        &[
            "10-bit encoder is not supported by AMD GPU drivers versions lower than 23.30.",
            open,
        ],
    )
    .unwrap();
    assert!(old.contains("ไดรเวอร์การ์ดจอ AMD เก่าเกินไป"), "{old}");
    let none = say("hevc_qsv", &["Error creating a MFX session: -9.", open]).unwrap();
    assert!(none.contains("ไม่เจอการ์ดจอ Intel"), "{none}");
    let driver = say("h264_nvenc", &["Cannot load nvcuda.dll", open]).unwrap();
    assert!(driver.contains("ไม่เจอไดรเวอร์การ์ดจอ NVIDIA"), "{driver}");
}

#[test]
fn a_bad_value_keeps_the_first_line() {
    let bad = say(
        "x264",
        &[
            "broken value 'abc' for level",
            "Error while opening encoder",
        ],
    )
    .unwrap();
    assert_eq!(bad, "x264 ไม่รับค่าที่ตั้งไว้ (broken value 'abc' for level)");
    assert_eq!(
        say("x264", &["No space left on device"]),
        None,
        "เรื่องไดรฟ์ให้ตัวแปลกลางแปล"
    );
    assert_eq!(say("hevc_nvenc", &["No space left on device"]), None);
    assert!(is_echo(
        "[out#0/null @ 0] Nothing was written into output file, because"
    ));
}

/// รหัส 3221225477 คือไดรเวอร์การ์ดจอล้ม ไม่ใช่ค่าผิด · ตัวซีพียูที่ล้มแบบเดียวกันไม่เกี่ยวกับไดรเวอร์
#[test]
fn a_driver_crash_is_not_blamed_on_the_values() {
    let fell = |encoder: &str, code: u32| {
        let f = Failure {
            why: ToolFail {
                why: "ffmpeg พัง".into(),
                detail: None,
                known: true,
            },
            lines: vec!["Error while opening encoder".into()],
            warned: vec![],
            code: Some(code as i32),
        };
        of_failure(find(encoder).unwrap(), &f).map(|f| f.line())
    };
    let amd = fell("hevc_amf", 3_221_225_477).unwrap();
    assert!(
        amd.contains("ไดรเวอร์การ์ดจอ AMD ล้ม") && amd.contains("ลองใหม่"),
        "{amd}"
    );
    let value = fell("hevc_amf", 8).unwrap();
    assert!(value.contains("ด้วยค่าที่ตั้งไม่ได้"), "{value}");
    let cpu = fell("x264", 3_221_225_477).unwrap();
    assert!(!cpu.contains("ไดรเวอร์"), "{cpu}");
}

/// GTX 1650 ใช้ B-frame กับ H.265 ไม่ได้ เดิมบอกแค่ว่าลองค่าอื่น คนใช้ไม่รู้ว่าค่าไหน (เจอในโปรแกรมจริง)
#[test]
fn the_card_names_the_value_it_cannot_do() {
    let told = |encoder: &str, warned: &str| {
        let f = Failure {
            why: ToolFail {
                why: "ffmpeg พัง".into(),
                detail: None,
                known: false,
            },
            lines: vec!["No capable devices found".into()],
            warned: vec!["Using auto hwaccel".into(), warned.into()],
            code: Some(1),
        };
        of_failure(find(encoder).unwrap(), &f).unwrap().line()
    };
    for (encoder, warned, want) in [
        (
            "hevc_nvenc",
            "Max B-frames 2 exceed 0",
            "ใช้ bf กับ H.265 ไม่ได้",
        ),
        (
            "h264_nvenc",
            "Max B-frames 6 exceed 4",
            "ใช้ bf กับ H.264 ได้ไม่เกิน 4",
        ),
        (
            "hevc_nvenc",
            "Middle B frame reference mode is not supported",
            "ใช้ b_ref_mode กับ H.265 ไม่ได้",
        ),
        (
            "h264_nvenc",
            "10 bit encode not supported",
            "ใช้ ภาพ 10 บิต กับ H.264 ไม่ได้",
        ),
        (
            "hevc_nvenc",
            "Lookahead level not supported. Maximum level: 0",
            "ใช้ lookahead_level กับ H.265 ไม่ได้",
        ),
    ] {
        let said = told(encoder, warned);
        assert!(said.contains(want), "{said}");
    }
    let none = told("av1_nvenc", "Codec not supported");
    assert!(none.contains("เข้ารหัส AV1 ไม่ได้ ใช้ตัวซีพียูแทน"), "{none}");
    let other = told("hevc_nvenc", "Clipping lookahead depth to 58");
    assert!(other.contains("ด้วยค่าที่ตั้งไม่ได้"), "{other}");
}
