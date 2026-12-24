use super::super::exe::testkit::paper_exe;
use super::super::spec::{EncodeJob, EncodeSpec, VideoSpec};
use super::super::testkit::paper;
use super::*;
use crate::app::testkit::TempDir;

fn job(exe: &str) -> EncodeJob {
    EncodeJob {
        spec: EncodeSpec {
            video: VideoSpec {
                bits: 10,
                exe: exe.into(),
                ..VideoSpec::default()
            },
            ..EncodeSpec::default()
        },
        ..EncodeJob::default()
    }
}

/// ไม่ได้เลือกตัวต้นฉบับ คำสั่งต้องเป็นของเดิมทุกตัวอักษร ไม่มีท่อ · ทั้ง 55 ชุดเทียบอยู่ golden_tests.rs
#[test]
fn the_bundled_encoder_has_no_pipe() {
    let (j, src) = (job(""), paper());
    let v = VideoJob::new(&j, &src).unwrap();
    let order = v.order(Pass::Single, 0, "out.mkv");
    let plain = v.args(Pass::Single, 0, "out.mkv");
    assert_eq!(order.text(), command_text("ffmpeg", &plain));
    assert!(!order.text().contains('|'));
}

/// สองโปรแกรมอยู่บรรทัดเดียวกัน ที่อยู่ของ exe กดแล้วไปช่องเลือกตัว · ชิ้นต่อกันได้ข้อความเดียวกับที่คัดลอก
#[test]
fn two_programs_share_one_line() {
    let dir = TempDir::new("venc-order");
    let exe = paper_exe(&dir, "x265");
    let (j, src) = (job(&exe.id), paper());
    let v = VideoJob::new(&j, &src).unwrap();
    let order = v.order(Pass::Single, 0, "D:/x/partial-video.mkv");
    let text = order.text();
    let pieces = order.pieces();
    let joined: String = pieces.iter().map(|p| p.text.as_str()).collect();
    assert_eq!(joined, text);
    let (left, right) = text.split_once(" | ").unwrap();
    assert!(left.starts_with("ffmpeg ") && left.contains("-pix_fmt yuv420p10le"));
    // ที่อยู่มีเว้นวรรค ต้องครอบด้วยเครื่องหมายคำพูด ไม่งั้นคัดลอกไปรันไม่ได้
    let program = format!("\"{}\"", exe.path);
    assert!(
        right.starts_with(&format!(
            "{program} --y4m --input - --output-depth 10 --crf 20"
        )),
        "{right}"
    );
    assert!(right.ends_with("-o partial-video.hevc"), "{right}");
    let named: Vec<&str> = pieces
        .iter()
        .filter(|p| p.field == "exe")
        .map(|p| p.text.as_str())
        .collect();
    assert_eq!(named, [program.as_str()]);
}
