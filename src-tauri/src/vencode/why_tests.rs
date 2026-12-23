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
