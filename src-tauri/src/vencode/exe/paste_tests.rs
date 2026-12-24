//! วางคำสั่งของคนอื่นตอนเลือกตัวเข้ารหัสต้นฉบับไว้ (parse/fill.rs · BUGS ข้อ 1154)
use super::super::parse::{Parsed, parse};
use super::super::spec::EncodeSpec;
use super::testkit::paper_exe;
use crate::app::testkit::TempDir;

fn paste(text: &str, encoder: &str, exe: &str) -> Parsed {
    let mut spec = EncodeSpec::default();
    spec.video.encoder = encoder.into();
    spec.video.exe = exe.into();
    parse(text, spec)
}

fn left(p: &Parsed) -> Vec<&str> {
    p.left.iter().map(|l| l.text.as_str()).collect()
}

/// ค่าที่ต้องใช้ตัวต้นฉบับกับค่าที่ mod เพิ่ม เติมได้เมื่อเลือกตัวนั้นไว้ · ที่อยู่ไฟล์ของคนอื่นยังไม่รับ
#[test]
fn values_of_the_original_encoder_are_taken_when_it_is_chosen() {
    let dir = TempDir::new("venc-exe-paste");
    let exe = paper_exe(&dir, "x264");
    let text = "x264 --crf 20 --opencl --qpfile C:\\a.txt --aq-bias-strength 0.8 --nosuch 1 -o a.264 a.y4m";
    let own = paste(text, "x264", &exe.id);
    let set = &own.spec.video.params;
    assert_eq!(set.get("opencl").map(String::as_str), Some("1"));
    assert_eq!(set.get("aq-bias-strength").map(String::as_str), Some("0.8"));
    assert!(!set.contains_key("qpfile"), "ที่อยู่ในเครื่องของคนอื่น");
    assert!(left(&own).iter().any(|t| t.contains("nosuch")));
    assert_eq!(own.spec.video.exe, exe.id);
    let bundled = paste(text, "x264", "");
    let set = &bundled.spec.video.params;
    assert!(!set.contains_key("opencl") && !set.contains_key("aq-bias-strength"));
}

/// ค่าของ mod ที่เป็นที่อยู่ไฟล์ ไม่รู้ว่าอ่านหรือเขียน ไม่รับจากข้อความข้างนอก
#[test]
fn a_path_in_a_mod_value_is_left_out() {
    let dir = TempDir::new("venc-exe-paste");
    let exe = paper_exe(&dir, "x265");
    let got = paste("x265 --aq-bias-strength D:\\หนัง\\a.mkv", "x265", &exe.id);
    assert!(
        got.spec.video.params.is_empty(),
        "{:?}",
        got.spec.video.params
    );
}

/// คำสั่งเป็นของอีกชนิด ตัวที่เลือกไว้ใช้ไม่ได้แล้ว กลับไปตัวที่แนบ ไม่ค้างเป็นตัวผิดชนิด
#[test]
fn turning_to_another_kind_lets_go_of_the_encoder() {
    let dir = TempDir::new("venc-exe-paste");
    let exe = paper_exe(&dir, "x265");
    let got = paste("x264 --crf 18", "x265", &exe.id).spec.video;
    assert_eq!((got.encoder.as_str(), got.exe.as_str()), ("x264", ""));
}

/// ตัวเลือกทั่วไปของ ffmpeg ไม่มีที่ลงเมื่อ ffmpeg ไม่ได้เป็นคนเข้ารหัส ต้องบอก ไม่ใช่ใส่แล้วตัวเข้ารหัสล้ม
#[test]
fn ffmpeg_only_options_are_left_with_a_reason() {
    let dir = TempDir::new("venc-exe-paste");
    let exe = paper_exe(&dir, "x265");
    let text = "ffmpeg -i a.mkv -c:v libx265 -crf 20 -sc_threshold 0 -threads 4 b.mkv";
    let got = paste(text, "x265", &exe.id);
    assert_eq!(got.spec.video.extra, "");
    let told = got.left.iter().any(|l| l.text.contains("threads"));
    assert!(told, "{:?}", got.left);
}
