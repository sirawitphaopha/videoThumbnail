//! เทสการนับจุดเสียของเสียงต้นฉบับ (BUGS ข้อ 1235)
use super::*;

fn flaws(said: &str) -> Option<(u64, String)> {
    match finished(said) {
        Done::Flawed(f) => Some((f.count, f.first)),
        _ => None,
    }
}

#[test]
fn a_clean_run_is_ok() {
    assert_eq!(flaws(""), None);
    assert_eq!(flaws("\n  \n"), None);
    let late = "[null @ 0] Application provided invalid, non monotonically increasing dts to muxer";
    assert_eq!(flaws(late), None, "เรื่องลำดับเวลาไม่ใช่เสียงเสีย");
}

#[test]
fn internal_numbers_are_not_shown() {
    let shown = |line: &str| flaws(line).unwrap().1;
    assert_eq!(
        shown("[aist#0:1/ac3 @ 01] [dec:ac3 @ 02] Decoding error"),
        "Decoding error"
    );
    assert_eq!(shown("[เสียง] ไม่ใช่ป้าย"), "[เสียง] ไม่ใช่ป้าย");
}

#[test]
fn skipped_parts_are_counted_with_the_first_reason() {
    let said = "[ac3 @ 0] frame sync error\n    Last message repeated 3 times\n[aist#0:1/ac3 @ 0] Error submitting packet to decoder";
    assert_eq!(flaws(said), Some((5, "frame sync error".into())));
}

/// ไดรฟ์หลุดกลางทาง ffmpeg จบว่าสำเร็จ ต้องไม่นับว่าได้ไฟล์ครบ (BUGS ข้อ 1526)
#[test]
fn a_lost_drive_is_a_failure() {
    let said = "[in#0/matroska @ 01] Error during demuxing: Input/output error";
    assert!(matches!(finished(said), Done::Failed(why) if why.contains("ไดรฟ์")));
}

/// ตัวแปลงล้ม ต้องบอกเหตุของตัวแปลง ไม่โทษว่า ffmpeg ถอดเสียงไม่ได้ (BUGS ข้อ 1526)
#[test]
fn the_encoder_is_blamed_for_its_own_failure() {
    let tools = crate::app::testkit::tools();
    let step = |tool: &str, line: &str| super::super::Step {
        tool: tool.into(),
        args: line.split(' ').map(String::from).collect(),
    };
    let sound = "-v error -progress pipe:2 -nostats -f lavfi -i sine=d=600 -c:a pcm_s24le -f wav -";
    let plan = Plan {
        steps: vec![step("ffmpeg", sound), step("flac", "--ไม่มีค่านี้ - -o x.flac")],
        piped: true,
        text: String::new(),
        note: String::new(),
    };
    let done = run(&|_| tools.clone(), &plan, None, &|| false, &mut |_| {}).unwrap();
    let Done::Failed(why) = done else {
        panic!("ตัวแปลงที่ได้ค่าผิดต้องล้ม");
    };
    assert!(why.starts_with("flac บีบเสียงไม่สำเร็จ"), "{why}");
    assert!(!lost_pipe(
        "x.mkv: Invalid data found when processing input"
    ));
}

/// ไฟล์เสียทั้งเรื่องพิมพ์ได้เป็นแสนบรรทัด เก็บแค่ท้าย และเวลาที่ทำถึงต้องยังออกมา (BUGS ข้อ 1534)
#[test]
fn a_noisy_decoder_does_not_fill_the_memory() {
    let noise = "[aac @ 0x1] channel element 0.0 is not allocated\n".repeat(20_000);
    let log = format!("{noise}out_time_us=1500000\nspeed=1x\nสุดท้าย\n");
    let (reader, rx) = hear(std::io::Cursor::new(log));
    let said = reader.join().unwrap();
    assert!(said.len() <= SAID_MAX + 200, "{}", said.len());
    assert!(said.ends_with("สุดท้าย\n") && !said.contains("speed="));
    assert_eq!(rx.iter().collect::<Vec<_>>(), [1_500_000.0]);
}
