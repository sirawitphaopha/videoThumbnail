use std::path::PathBuf;

use super::super::testkit::{around, real};
use super::*;
use crate::app::testkit::TempDir;

fn words(text: &str) -> Vec<String> {
    text.split_whitespace().map(String::from).collect()
}

/// ภาพทดสอบยาวเท่านี้วินาที
fn picture(secs: u32) -> Vec<String> {
    words(&format!(
        "-nostdin -nostats -loglevel level+info -progress pipe:2 -f lavfi -i testsrc2=s=640x360:r=24:d={secs} \
         -pix_fmt yuv420p -f yuv4mpegpipe -strict -1 -"
    ))
}

const X265: &str = "--y4m --input - -o a.hevc";

/// สำเนาของ exe · Windows ไม่ให้ลบไฟล์ของโปรแกรมที่ยังรันอยู่ ลบได้จึงแปลว่าไม่มีโปรเซสค้าง
struct Copy {
    dir: TempDir,
    exe: EncoderExe,
}

impl Copy {
    fn of(path: &str, name: &str) -> Option<Self> {
        let from = real(path)?;
        let dir = TempDir::new("venc-pipe");
        let to = dir.path().join("สำเนา.exe");
        std::fs::copy(from, &to).unwrap();
        Some(Self {
            exe: EncoderExe {
                path: to.to_string_lossy().to_string(),
                name: name.into(),
                ..EncoderExe::default()
            },
            dir,
        })
    }

    fn run(
        &self,
        stop: &(dyn Fn() -> bool + Sync),
        feed: &[String],
        encode: &str,
        on: &mut dyn FnMut(&Progress),
    ) -> Result<(End, Progress), String> {
        let pipe = Pipe {
            exe: &self.exe,
            feed,
            encode: &words(encode),
        };
        around(stop, |cx| run(cx, self.dir.path(), &pipe, on))
    }

    /// ไม่มีโปรเซสของตัวเข้ารหัสค้าง
    fn is_gone(&self) -> bool {
        std::fs::remove_file(&self.exe.path).is_ok()
    }
}

fn why(end: End) -> String {
    match end {
        End::Failed(f) => f.line(),
        End::Clean(_) | End::Flawed(_) => panic!("ต้องล้ม แต่จบเหมือนสำเร็จ"),
        End::Cancelled => panic!("ไม่ได้สั่งหยุด"),
    }
}

/// จบทั้งคู่ ได้เฟรมครบ บอกความคืบหน้าระหว่างทาง
#[test]
fn both_programs_finish_together() {
    let Some(c) = Copy::of("_built/x265.exe", "x265") else {
        return;
    };
    let mut seen = vec![];
    let (end, p) = c
        .run(
            &|| false,
            &picture(4),
            &format!("--preset slow {X265}"),
            &mut |p| {
                seen.push(p.clone());
            },
        )
        .unwrap();
    assert!(matches!(end, End::Clean(_)));
    assert_eq!((p.frame, p.dropped), (96, 0));
    assert!(seen.windows(2).all(|w| w[0].secs <= w[1].secs), "{seen:?}");
    assert!(c.dir.path().join("a.hevc").is_file() && c.is_gone());
}

/// 🔴 ตัวเข้ารหัสล้มแล้ว ffmpeg บ่นว่าท่อขาดตามมาทุกครั้ง ที่บอกคนต้องเป็นของตัวเข้ารหัส
#[test]
fn the_encoder_is_blamed_in_its_own_words() {
    let Some(c) = Copy::of("x265-mod-patman/x265.exe", "x265 Mod by Patman") else {
        return;
    };
    let (end, _) = c
        .run(
            &|| false,
            &picture(20),
            &format!("--ctu 48 {X265}"),
            &mut |_| {},
        )
        .unwrap();
    assert_eq!(
        why(end),
        "x265 Mod by Patman บอกว่า max cu size must be 16, 32, or 64"
    );
    assert!(c.is_gone());
}

/// 🔴 กลับกัน ffmpeg ล้มเอง ตัวเข้ารหัสแค่ไม่ได้ภาพ ห้ามโทษตัวเข้ารหัส
#[test]
fn ffmpeg_is_blamed_when_it_fell_first() {
    let Some(c) = Copy::of("_built/x265.exe", "x265") else {
        return;
    };
    let mut feed = picture(2);
    feed.splice(0..0, words("-i ไม่มีไฟล์นี้.mkv"));
    let (end, _) = c.run(&|| false, &feed, X265, &mut |_| {}).unwrap();
    let why = why(end);
    assert!(why.contains("หาไฟล์หนัง") && !why.contains("x265"), "{why}");
    assert!(c.is_gone());
}

/// ตัวเข้ารหัสเลิกเองกลางทางโดยบอกว่าสำเร็จ ไฟล์ขาดครึ่ง ห้ามนับว่าเสร็จ
#[test]
fn leaving_early_is_not_success() {
    let Some(c) = Copy::of("_built/x265.exe", "x265") else {
        return;
    };
    let order = format!("--frames 5 --preset ultrafast {X265}");
    let (end, _) = c.run(&|| false, &picture(30), &order, &mut |_| {}).unwrap();
    assert!(why(end).contains("หยุดรับภาพกลางทาง"));
    assert!(c.is_gone());
}

/// 🔴 กดหยุดแล้วต้องไม่เหลือทั้งคู่ และหยุดภายในเสี้ยววินาที ไม่รอให้ตัวเข้ารหัสทำที่ค้างอยู่ให้เสร็จ
#[test]
fn stopping_ends_both_at_once() {
    let Some(c) = Copy::of("_built/x265.exe", "x265") else {
        return;
    };
    let started = Instant::now();
    let stop = || started.elapsed() > Duration::from_secs(1);
    let order = format!("--preset placebo {X265}");
    let (end, _) = c.run(&stop, &picture(600), &order, &mut |_| {}).unwrap();
    assert!(matches!(end, End::Cancelled));
    assert!(
        started.elapsed() < Duration::from_secs(4),
        "ใช้ {:?}",
        started.elapsed()
    );
    assert!(c.is_gone(), "ตัวเข้ารหัสยังรันอยู่");
}

/// เปิดตัวที่สองไม่ได้ ตัวแรกที่เปิดไปแล้วต้องไม่ค้างรอภาพตลอดกาล
#[test]
fn a_missing_ffmpeg_leaves_nothing_behind() {
    let Some(c) = Copy::of("_built/x265.exe", "x265") else {
        return;
    };
    let pipe = Pipe {
        exe: &c.exe,
        feed: &picture(1),
        encode: &words(X265),
    };
    let nowhere = PathBuf::from("D:/ไม่มีโฟลเดอร์นี้");
    let made = around(&|| false, |cx| {
        let cx = Ctx {
            tools: &nowhere,
            ..*cx
        };
        run(&cx, c.dir.path(), &pipe, &mut |_| {})
    });
    assert!(made.is_err_and(|e| e.contains("เปิด ffmpeg ไม่ได้")));
    assert!(c.is_gone());
}

/// เลขเฟรมของตัวเข้ารหัสมาก่อน ffmpeg ส่งล่วงหน้าไปได้เป็นร้อยเฟรม
#[test]
fn progress_waits_for_the_encoder() {
    let fed = Progress {
        frame: 100,
        secs: 10.0,
        ..Progress::default()
    };
    let at = |encoded| {
        let mut now = Reached {
            fed: fed.clone(),
            encoded,
            ..Reached::default()
        };
        now.shown().secs
    };
    assert!((at(Some(40)) - 4.0).abs() < 1e-9);
    assert!((at(None) - 10.0).abs() < 1e-9, "อ่านไม่ออกใช้ของ ffmpeg");
    assert!((at(Some(120)) - 10.0).abs() < 1e-9);
}

/// เหตุที่มีเลขเฟรมต้องไปอยู่ในบันทึก ไม่ใช่กลายเป็นความคืบหน้า (AUDIT encode ข้อ 84)
#[test]
fn a_reason_that_names_a_frame_is_kept() {
    let mut both = Both::default();
    for line in ["12 frames: 2.60 fps", "x265 [error]: failed at 120 frame"] {
        both.note(Heard::Encoder(line.into()));
    }
    assert_eq!(both.reached.encoded, Some(12));
    let why = said::complaint(both.encoder.lines());
    assert_eq!(why.as_deref(), Some("failed at 120 frame"));
}
