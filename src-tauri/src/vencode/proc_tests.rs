use std::ffi::OsString;

use super::*;
use crate::app::testkit::{TempDir, tools};

fn ctx<'a>(tools: &'a Path, priority: &'a str, stop: &'a (dyn Fn() -> bool + Sync)) -> Ctx<'a> {
    Ctx {
        tools,
        work: tools,
        user_encoders: tools,
        priority,
        expect: None,
        stop,
        emit: &|_| {},
    }
}

/// ให้โปรเซสลูกบอกความสำคัญของตัวเอง ดูแค่ว่าส่งธงแล้วเชื่อไม่ได้
/// normal ต้องไม่สูงกว่าเครื่องมืออื่นของโปรแกรม (BelowNormal) ไม่งั้น ffprobe ของงานอื่นรอซีพียูจนหมดเวลา
#[test]
fn the_chosen_priority_reaches_the_process() {
    let shell = Path::new("C:\\Windows\\System32\\WindowsPowerShell\\v1.0");
    let dir = TempDir::new("venc-prio");
    let ask: Vec<OsString> = [
        "-NoProfile",
        "-Command",
        "(Get-Process -Id $PID).PriorityClass; (Get-Location).Path",
    ]
    .iter()
    .map(OsString::from)
    .collect();
    for (name, want) in [
        ("idle", "Idle"),
        ("normal", "BelowNormal"),
        ("อะไรไม่รู้", "Idle"),
    ] {
        let mut said = vec![];
        let end = run(
            &ctx(shell, name, &|| false),
            dir.path(),
            "powershell",
            &ask,
            &mut |l| said.push(l.to_string()),
        );
        assert!(matches!(end, Ok(End::Clean(_))));
        assert_eq!(said[0], want, "{name}");
        assert!(
            Path::new(&said[1]).ends_with(dir.path().file_name().unwrap()),
            "ต้องรันในโฟลเดอร์ของงาน {said:?}"
        );
    }
}

#[test]
fn a_failure_comes_back_as_a_thai_reason() {
    let dir = TempDir::new("venc-fail");
    let t = tools();
    let args: Vec<OsString> = [
        "-loglevel",
        "level+info",
        "-i",
        "ไม่มีไฟล์นี้.mkv",
        "-f",
        "null",
        "-",
    ]
    .iter()
    .map(OsString::from)
    .collect();
    let Ok(End::Failed(why)) = run(
        &ctx(&t, "normal", &|| false),
        dir.path(),
        "ffmpeg",
        &args,
        &mut |_| {},
    ) else {
        panic!("ต้องล้ม");
    };
    assert!(
        why.why.known && !why.line().contains("[error]"),
        "{:?}",
        why.why
    );
    let gone = run(
        &ctx(dir.path(), "idle", &|| false),
        dir.path(),
        "ffmpeg",
        &args,
        &mut |_| {},
    );
    assert!(gone.is_err_and(|e| e.contains("เรียก ffmpeg ไม่ได้")));
}

/// ไฟล์เสียทั้งเรื่องพิมพ์ข้อผิดพลาดไม่หยุด ต้องจำแค่ส่วนหัวกับท้าย แต่นับครบ
#[test]
fn the_log_does_not_grow_without_end() {
    let mut log = Log::default();
    for i in 0..5000 {
        log.add(format!("[h264 @ 0] [error] เสียที่ {i}"));
    }
    log.add("[null @ 0] [error] Application provided invalid, non monotonically increasing dts to muxer".into());
    assert_eq!(log.error_count, 5000, "คำเตือนเรื่องลำดับเวลาไม่ใช่ไฟล์เสีย");
    assert!(log.lines().count() <= HEAD_LINES + TAIL_LINES && log.errors.len() <= TAIL_LINES);
    assert!(log.head[0].contains("เสียที่ 0"));
}

#[test]
fn progress_is_read_one_block_at_a_time() {
    let mut p = Progress::default();
    let text = "frame=48\nfps=24.5\ntotal_size=1000\nout_time_us=2000000\ndup_frames=1\ndrop_frames=2\nspeed=1x";
    assert!(text.lines().all(|l| !p.read(l)));
    assert!(p.read("progress=continue"));
    let whole = Progress {
        frame: 48,
        fps: 24.5,
        bytes: 1000,
        secs: 2.0,
        dropped: 2,
        repeated: 1,
        boxing: None,
    };
    assert_eq!(p, whole);
    for odd in ["out_time_us=N/A", "total_size=N/A", "fps=", "ไม่มีเท่ากับ"]
    {
        p.read(odd);
    }
    assert_eq!(p, whole, "ค่าที่ยังไม่รู้ต้องไม่ล้างค่าเดิม");
}

/// H.266 งานสั้นบางครั้งออกมาว่างทั้งที่จบสำเร็จ ต้องทำใหม่เอง ไม่ทิ้งทั้งเรื่อง (BUGS ข้อ 1164)
/// ให้ว่างแน่ทุกครั้งด้วยช่วงที่เลยท้ายหนัง แล้วนับรอบ · ตัวเข้ารหัสอื่นไม่เป็น ทำรอบเดียว
#[test]
fn an_empty_h266_is_made_again_and_others_are_not() {
    let dir = TempDir::new("venc-empty");
    for (encoder, want) in [("libvvenc", 2), ("libx264", 1)] {
        let out = format!("{encoder}.mp4");
        let line = format!(
            "-hide_banner -nostdin -nostats -loglevel level+info -progress pipe:1 -n -f lavfi -i testsrc2=s=128x64:r=24:d=1 \
             -vf trim=start=9,format=yuv420p10le -c:v {encoder} -f mp4 {out}"
        );
        let args: Vec<OsString> = line.split_whitespace().map(OsString::from).collect();
        let mut rounds = 0;
        let end = run(
            &ctx(&tools(), "normal", &|| false),
            dir.path(),
            "ffmpeg",
            &args,
            &mut |l| rounds += usize::from(l == "progress=end"),
        );
        let Ok(End::Clean(log) | End::Flawed(log)) = end else {
            panic!("{encoder} ต้องจบสำเร็จ");
        };
        assert!(log.lines().any(|l| l.contains("nothing was encoded")));
        assert_eq!(rounds, want, "{encoder}");
        let made = dir.path().join(out);
        let frames = crate::vencode::testkit::frames_in(&made);
        assert_eq!(frames, Ok(0), "{encoder} ไม่มีเฟรมคือศูนย์ ไม่ใช่อ่านไม่ได้");
    }
}

/// เปิดหนัง open GOP กลางเรื่องแล้วบ่นเรื่องภาพอ้างอิง ไม่ใช่จุดเสีย · บ่นแบบเดียวกันตอนถอดจากต้นเรื่องคือเสียจริง
#[test]
fn complaints_about_lost_references_are_not_damage_after_a_jump() {
    let mut log = Log::default();
    for line in [
        "[h264 @ 0000] [error] mmco: unref short failure",
        "[h264 @ 0000] [error] number of reference frames (0+4) exceeds max (3; probably corrupt input), discarding one",
        "[hevc @ 0000] [error] Could not find ref with POC 71",
    ] {
        log.add(line.into());
    }
    assert_eq!((log.flaws(true), log.flaws(false)), (0, 3));
    log.add("[h264 @ 0000] [error] error while decoding MB 12 4, bytestream -7".into());
    assert_eq!((log.flaws(true), log.flaws(false)), (1, 4));
}

/// จบรหัสสำเร็จทั้งที่ถอดบางเฟรมไม่ได้ ต้องไม่ใช่แบบเดียวกับจบสะอาด (AUDIT encode ข้อ 109)
#[test]
fn finishing_with_complaints_is_its_own_ending() {
    let dir = TempDir::new("venc-proc-flawed");
    let film = crate::vencode::segment::testkit::numbered(dir.path(), "ก.mkv", 48, "384x64");
    let tools = tools();
    let read = || {
        let line = format!(
            "-hide_banner -nostdin -loglevel level+error -i {} -map 0:V:0 -f null -",
            film.display()
        );
        let args: Vec<String> = line.split(' ').map(String::from).collect();
        let cx = ctx(&tools, "normal", &|| false);
        run(&cx, dir.path(), "ffmpeg", &args, &mut |_| {}).unwrap()
    };
    assert!(matches!(read(), End::Clean(log) if log.error_count == 0));
    crate::vencode::segment::testkit::spoil(&film);
    assert!(matches!(read(), End::Flawed(log) if log.error_count > 0));
}

/// ffmpeg บอกแรมสูงสุดของตัวเอง ภาพใหญ่ขึ้นต้องได้เลขมากขึ้น และบรรทัดนั้นไม่ปนในบันทึก (AUDIT encode ข้อ 107)
#[test]
fn the_most_memory_used_is_heard() {
    let dir = TempDir::new("venc-proc-ram");
    let tools = tools();
    let ram = |size: &str| {
        let line = format!(
            "-hide_banner -nostdin -nostats -loglevel level+info -f lavfi -i testsrc2=s={size}:r=24:d=1 -c:v libx264 -f null -"
        );
        let args: Vec<String> = line.split(' ').map(String::from).collect();
        let cx = ctx(&tools, "normal", &|| false);
        let end = run(&cx, dir.path(), "ffmpeg", &args, &mut |_| {}).unwrap();
        let End::Clean(log) = end else {
            panic!("{size} ต้องจบสะอาด");
        };
        assert!(log.lines().all(|l| !l.contains("bench:")));
        log.ram
    };
    let (small, large) = (ram("320x180"), ram("1920x1080"));
    assert!(small > 10 << 20, "{small}");
    assert!(large > small * 2, "{large} {small}");
    assert_eq!(most_ram("maxrss=311364KiB"), Some(311_364 * 1024));
    assert_eq!(most_ram("utime=0.188s stime=0.016s"), None);
}

/// รอบที่ทำใหม่ใช้เธรดเดียว และชื่อไฟล์ยังเป็นคำสุดท้าย ใส่หลังชื่อไฟล์แล้ว ffmpeg ไม่ใช้
#[test]
fn the_second_try_uses_one_thread() {
    let args = ["-i", "a.mkv", "-c:v", "libvvenc", "out.mp4"].map(OsStr::new);
    let want = [
        "-i", "a.mkv", "-c:v", "libvvenc", "-threads", "1", "out.mp4",
    ];
    assert_eq!(one_thread(&args), want.map(OsStr::new));
}

/// ช่วงสั้นตอนเครื่องเต็มต้องได้ภาพทุกครั้ง เดิมทำซ้ำแบบเดิมแล้วว่างซ้ำจนงานล้ม (BUGS ข้อ 1291)
#[test]
fn a_short_h266_always_comes_out() {
    let dir = TempDir::new("venc-short-vvc");
    let tools = tools();
    let made = |n: usize| {
        let out = format!("{n}.mp4");
        let line = format!(
            "-hide_banner -nostdin -nostats -loglevel level+info -n -f lavfi -i testsrc2=s=1280x720:r=24:d=2 \
             -c:v libvvenc -preset faster -pix_fmt yuv420p10le -f mp4 {out}"
        );
        let args: Vec<String> = line.split_whitespace().map(String::from).collect();
        let cx = ctx(&tools, "normal", &|| false);
        let end = run(&cx, dir.path(), "ffmpeg", &args, &mut |_| {});
        assert!(matches!(end, Ok(End::Clean(_))));
        crate::vencode::testkit::frames_in(&dir.path().join(out)).unwrap()
    };
    let all: Vec<u64> = std::thread::scope(|s| {
        let made = &made;
        let jobs: Vec<_> = (0..6).map(|n| s.spawn(move || made(n))).collect();
        jobs.into_iter().map(|j| j.join().unwrap()).collect()
    });
    assert_eq!(all, [48; 6]);
}
