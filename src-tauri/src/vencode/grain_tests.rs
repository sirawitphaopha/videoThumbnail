use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::run_tool_timeout;
use crate::vencode::args::VideoJob;
use crate::vencode::exe::testkit::with;
use crate::vencode::exe::tests::listed;
use crate::vencode::parse;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::EncodeJob;
use crate::vencode::testkit::*;

fn grainy(encoder: &str, name: &str, value: &str) -> EncodeJob {
    let mut job = EncodeJob::default();
    job.spec.video.encoder = encoder.into();
    job.spec.video.params.insert(name.into(), value.into());
    job
}

/// ความแรงของเกรนที่ความสว่างแต่ละจุด บรรทัด sY ของตาราง
fn strengths(job: &EncodeJob, src: &SourceInfo) -> Vec<u32> {
    let dir = TempDir::new("venc-grain");
    let v = VideoJob::new(job, src).unwrap();
    prepare(&v, dir.path()).unwrap();
    let files = listing(dir.path());
    assert_eq!(files.len(), 1, "{files:?}");
    let text = std::fs::read_to_string(dir.path().join(&files[0])).unwrap();
    // aom อ่านเวลาเป็นเลขมีเครื่องหมาย
    assert!(
        text.starts_with("filmgrn1\nE 0 9223372036854775807 1 "),
        "{text}"
    );
    let line = text.lines().find(|l| l.trim().starts_with("sY")).unwrap();
    let numbers: Vec<u32> = line
        .split_whitespace()
        .skip(2)
        .map(|n| n.parse().unwrap())
        .collect();
    numbers.chunks(2).map(|pair| pair[1]).collect()
}

/// ชื่อไฟล์ในคำสั่งอ่านกลับเป็นค่าเดิม ไฟล์ของผู้ใช้เองไม่โดนแปลง
#[test]
fn the_command_reads_back_as_the_same_iso() {
    let file = file_of("iso:800").unwrap();
    assert_eq!(file, "partial-grain-iso800.tbl");
    assert_eq!(word_of(&file).as_deref(), Some("iso:800"));
    for own in ["C:\\ตาราง\\iso800.tbl", "partial-grain-isoมาก.tbl", ""] {
        assert_eq!((file_of(own), word_of(own)), (None, None), "{own}");
        assert_eq!(sent(own), own);
    }
}

/// ISO สูงเกรนแรงกว่า และเส้นโค้งความสว่างของ HDR10 ได้เกรนคนละแบบกับภาพธรรมดา
#[test]
fn strength_follows_the_iso_and_the_picture() {
    let sum = |list: Vec<u32>| list.iter().sum::<u32>();
    let at =
        |iso: &str, src: &SourceInfo| sum(strengths(&grainy("aom", "film-grain-table", iso), src));
    let film = paper();
    assert!(at("iso:200", &film) < at("iso:800", &film));
    assert!(at("iso:800", &film) < at("iso:3200", &film));
    let mut hdr = paper();
    (hdr.video.hdr, hdr.video.transfer) = ("HDR10".into(), "smpte2084".into());
    hdr.video.bits = 10;
    hdr.video.pix_fmt = "yuv420p10le".into();
    assert_ne!(at("iso:800", &hdr), at("iso:800", &film));
}

/// ไม่ได้เลือก หรือเลือกไฟล์ของตัวเอง ไม่มีไฟล์เพิ่มในโฟลเดอร์ทำงาน
#[test]
fn nothing_is_written_when_not_asked() {
    let dir = TempDir::new("venc-grain-none");
    let src = paper();
    for job in [
        grainy("aom", "cpu-used", "8"),
        grainy("aom", "film-grain-table", "C:\\ตาราง.tbl"),
    ] {
        prepare(&VideoJob::new(&job, &src).unwrap(), dir.path()).unwrap();
    }
    assert_eq!(listing(dir.path()), Vec::<String>::new());
}

/// วางคำสั่งที่มีตารางของโปรแกรมกลับเข้ามา ได้ค่า ISO เดิม
#[test]
fn pasting_the_command_keeps_the_iso() {
    let text = "-c:v libaom-av1 -aom-params film-grain-table=partial-grain-iso1600.tbl";
    let p = parse::parse(text, EncodeJob::default().spec);
    assert_eq!(p.spec.video.params["film-grain-table"], "iso:1600");
}

/// ภาพแรกของไฟล์ตอนเล่น กับตอนสั่งไม่ให้ใส่เกรน
fn played(path: &str) -> [String; 2] {
    ["", "-export_side_data film_grain "].map(|how| {
        let words = format!("-nostdin -v error {how}-i @ -frames:v 1 -f md5 -");
        let args: Vec<&str> = words
            .split(' ')
            .map(|w| if w == "@" { path } else { w })
            .collect();
        let out = run_tool_timeout(&tools(), "ffmpeg", args, PATIENCE).unwrap();
        String::from_utf8_lossy(&out.stdout).trim().to_string()
    })
}

/// แปลงจริงด้วยทุกตัวที่รับตาราง เครื่องเล่นสร้างเกรนให้ ตัวภาพในไฟล์ไม่มีเกรน
#[test]
fn every_encoder_that_takes_a_table_plays_with_grain() {
    let dir = TempDir::new("venc-grain-real");
    let src = clip(dir.path(), "a.mkv", "yuv420p10le");
    let ask = |mut job: EncodeJob, name: &str| {
        job.spec.video.params.insert(name.into(), "iso:3200".into());
        let (made, info) = made(&job);
        assert_eq!(made.frames, 48);
        assert_eq!(info.video.codec, "av1");
        let [shown, bare] = played(&made.path);
        assert!(!shown.is_empty());
        assert_ne!(shown, bare, "{:?}", made.commands);
    };
    let plain = job(&src, dir.path(), "aom", "mkv");
    let [shown, bare] = played(&made(&plain).0.path);
    assert_eq!(shown, bare, "ไม่ได้ขอเกรนต้องไม่มีเกรน");
    ask(plain, "film-grain-table");
    for (i, name) in [
        (4, "fgs-table"),
        (6, "film-grain-table"),
        (7, "film-grain-table"),
    ] {
        let Some(exe) = listed(i) else { continue };
        ask(with(&job(&src, dir.path(), &exe.codec, "mkv"), &exe), name);
    }
}
