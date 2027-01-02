use crate::app::finish::Trouble;
use std::cell::RefCell;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::Step;
use crate::vencode::spec::TrackPick;
use crate::vencode::testkit::*;

/// กดหยุดกลางทางทุกขั้น ไม่เหลือไฟล์หรือโฟลเดอร์ และหยุดภายในหนึ่งวินาที
#[test]
fn stopping_at_any_stage_leaves_nothing() {
    let dir = TempDir::new("venc-stop");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    let before = listing(dir.path());
    let print = hash(&src);
    for phase in [
        "แปลงเสียง",
        "เข้ารหัสภาพ รอบ 1",
        "เข้ารหัสภาพ รอบ 2",
        "รวมไฟล์",
        "ตรวจไฟล์",
    ] {
        let mut j = job(&src, dir.path(), "x264", "mkv");
        j.name = "ใหม่".into();
        j.spec.video.rate.mode = "bitrate".into();
        j.spec.video.rate.kbps = 500;
        j.spec.audio.mode = "convert".into();
        j.spec.audio.spec = aac(128);
        let stop = AtomicBool::new(false);
        let asked = RefCell::new(None);
        let r = run_with(&j, &|| stop.load(Ordering::SeqCst), &|s: Step| {
            if s.phase.contains(phase) && asked.borrow().is_none() {
                stop.store(true, Ordering::SeqCst);
                *asked.borrow_mut() = Some(Instant::now());
            }
        });
        let p = r.unwrap_err();
        assert_eq!(p.kind, Trouble::Cancelled, "{phase} {p:?}");
        let took = asked
            .borrow()
            .unwrap_or_else(|| panic!("ไม่เคยถึงขั้น {phase}"))
            .elapsed();
        assert!(took < Duration::from_millis(1500), "{phase} หยุดช้า {took:?}");
        assert_eq!(listing(dir.path()), before, "{phase} เหลือไฟล์ค้าง");
    }
    assert_eq!(hash(&src), print, "ไฟล์ต้นทางต้องไม่ถูกแตะแม้ไบต์เดียว");
    let left: Vec<_> = crate::app::inflight::pending()
        .into_iter()
        .filter(|e| e.path.starts_with(&*dir.path().to_string_lossy()))
        .collect();
    assert!(left.is_empty(), "ทะเบียนไฟล์ทำค้างยังจำอยู่ {left:?}");
}

#[test]
fn a_taken_name_gets_a_number_and_the_source_is_untouched() {
    let dir = TempDir::new("venc-name");
    let src = clip(dir.path(), "หนัง.v1.mkv", "yuv420p");
    let print = hash(&src);
    let j = job(&src, dir.path(), "x264", "mkv");
    let (a, _) = made(&j);
    let (b, _) = made(&j);
    let name = |p: &str| {
        Path::new(p)
            .file_name()
            .unwrap()
            .to_string_lossy()
            .to_string()
    };
    assert_eq!(
        (name(&a.path), name(&b.path)),
        ("หนัง.v1 (2).mkv".into(), "หนัง.v1 (3).mkv".into())
    );
    assert_eq!(hash(&src), print);
    assert_eq!(listing(dir.path()).len(), 3);
}

/// แถบความคืบหน้าเดินหน้าอย่างเดียวและจบที่ 100
#[test]
fn progress_only_moves_forward() {
    let dir = TempDir::new("venc-progress");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    let mut j = job(&src, dir.path(), "x265", "mp4");
    j.spec.video.rate.mode = "bitrate".into();
    j.spec.video.rate.kbps = 500;
    j.spec.audio.mode = "convert".into();
    j.spec.audio.spec = aac(128);
    let seen = RefCell::new(vec![]);
    run_with(&j, &|| false, &|s| seen.borrow_mut().push(s)).unwrap();
    let seen = seen.into_inner();
    assert!(seen.windows(2).all(|w| w[0].pct <= w[1].pct), "{seen:?}");
    assert_eq!(seen.last().unwrap().pct, 100.0);
    for phase in [
        "แปลงเสียง 1 จาก 2",
        "รอบ 1 จาก 2",
        "รอบ 2 จาก 2",
        "รวมไฟล์",
        "ตรวจไฟล์ใหม่",
    ] {
        assert!(
            seen.iter().any(|s| s.phase.contains(phase)),
            "ไม่เคยบอกขั้น {phase}"
        );
    }
}

/// ต้นฉบับถูกตัดท้ายหรือเป็นไฟล์อื่น ต้องไม่ได้ไฟล์ครึ่งเรื่องที่บอกว่าเสร็จ
#[test]
fn broken_sources_are_refused_with_a_reason() {
    let dir = TempDir::new("venc-broken");
    let fake = dir.path().join("ปลอม.mkv");
    std::fs::write(&fake, "ไม่ใช่หนัง").unwrap();
    let p = run(&job(&fake, dir.path(), "x264", "mkv")).unwrap_err();
    assert_eq!(p.kind, Trouble::BadSource, "{p:?}");
    let gone = run(&job(&dir.path().join("ไม่มี.mkv"), dir.path(), "x264", "mkv")).unwrap_err();
    assert_eq!(gone.kind, Trouble::Missing);
    let sound = dir.path().join("เสียง.mka");
    ffmpeg("-f lavfi -i sine=f=440:d=1 -c:a flac", &[], &sound);
    let p = run(&job(&sound, dir.path(), "x264", "mkv")).unwrap_err();
    assert!(p.detail[0].contains("ไม่มีภาพ"), "{p:?}");
    let src = clip(dir.path(), "ดี.mkv", "yuv420p");
    let mut j = job(&src, dir.path(), "x264", "mkv");
    j.name = "a:b".into();
    assert!(run(&j).unwrap_err().detail[0].contains("ใช้ตัวอักษร"));
    j.name.clear();
    j.out_dir.clear();
    assert!(run(&j).unwrap_err().detail[0].contains("โฟลเดอร์"));
}

/// ช่วงที่ตัดได้เฟรมตามที่ขอพอดี ภาพตรงกับต้นฉบับ และเสียงซับบทขยับตาม
#[test]
fn a_cut_keeps_exactly_the_frames_asked_for() {
    let dir = TempDir::new("venc-cut");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    let frame = 1001.0 / 24_000.0;
    let mut j = job(&src, dir.path(), "ffv1", "mkv");
    j.spec.video.rate.mode = "lossless".into();
    j.cut = Some([12.0 * frame, 36.0 * frame]);
    let (r, info) = made(&j);
    assert_eq!(r.frames, 24);
    assert_eq!(frame_hashes(Path::new(&r.path)), frame_hashes(&src)[12..36]);
    assert_eq!(
        // ฟอนต์ที่สองคือ Arial ที่ซับ ASS ใช้แต่ต้นฉบับไม่ได้แนบมา
        (info.audio.len(), info.subs.len(), info.fonts, info.cover),
        (2, 2, 2, true)
    );
    assert!(
        (info.duration - 1.0).abs() < 0.1,
        "ซับที่ค้างเลยท้ายช่วงต้องถูกตัด {}",
        info.duration
    );
    assert_eq!(
        info.chapter_starts,
        [0.0, 0.4995],
        "บทที่คร่อมช่วงต้องยังอยู่และเริ่มตรงที่"
    );
    let subs = extract_sub(Path::new(&r.path), info.subs[0].stream);
    assert!(
        subs.contains("00:00:00,000 --> 00:00:01,000"),
        "ซับที่ขึ้นอยู่ก่อนช่วงต้องไม่หาย {subs}"
    );
}

/// ช่วงที่เคยได้เฟรมถัดไปติดมาท้ายเรื่อง ไฟล์กับตัวตรวจอ่านต้นฉบับแบบเดียวกันจึงผ่านทั้งที่เกิน (BUGS ข้อ 1074)
/// early คือเริ่มก่อนเฟรมแรกกี่ส่วนของเฟรม ffmpeg นับความยาวจากเฟรมแรกที่ได้ เริ่มกลางเฟรมจึงเคยเกินด้วย (ข้อ 1101)
#[test]
fn a_cut_never_brings_one_frame_more() {
    let dir = TempDir::new("venc-cut-end");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    let all = frame_hashes(&src);
    let frame = 1001.0 / 24_000.0;
    for (from, long, early) in [
        (12, 1, 0.0),
        (12, 7, 0.0),
        (12, 31, 0.0),
        (1, 1, 0.0),
        (12, 7, 0.5),
        (12, 31, 0.7),
        (13, 1, 0.6),
    ] {
        let mut j = job(&src, dir.path(), "ffv1", "mkv");
        j.spec.video.rate.mode = "lossless".into();
        // ช่วงเฟรมเดียวสั้นกว่าหนึ่งก้อนของเสียง ข้อนี้ดูแค่ภาพ
        j.spec.audio.mode = "none".into();
        j.name = format!("{from}-{long}-{early}");
        j.cut = Some([
            (f64::from(from) - early) * frame,
            f64::from(from + long) * frame,
        ]);
        let (r, _) = made(&j);
        let (a, b) = (from as usize, (from + long) as usize);
        assert_eq!(
            frame_hashes(Path::new(&r.path)),
            all[a..b],
            "ตัดเฟรม {a} ถึง {b} เริ่มก่อน {early} เฟรม"
        );
    }
}

/// ตัดจากไฟล์ .ts เคยได้ภาพตั้งแต่คีย์เฟรมถัดไป เสียงมาก่อนภาพเป็นวินาที (BUGS ข้อ 1124)
#[test]
fn a_cut_from_a_stream_starts_on_the_frame_asked_for() {
    let dir = TempDir::new("venc-cut-ts");
    let src = dir.path().join("ต้น.ts");
    let film = "-f lavfi -i testsrc2=s=192x108:r=24:d=4 -f lavfi -i sine=d=4 -c:v libx264 -g 48 -bf 2 -c:a aac -output_ts_offset 3";
    ffmpeg(film, &[], &src);
    let all = frame_hashes(&src);
    // เสียงมาก่อนภาพนิดหนึ่ง เฟรมแรกของเรื่องจึงไม่ได้อยู่ที่ต้นไฟล์
    let film = read(&src.to_string_lossy());
    let opens = film.video.first - film.start;
    for (from, to) in [(12, 36), (47, 71), (48, 60), (60, 95)] {
        let mut j = job(&src, dir.path(), "ffv1", "mkv");
        j.spec.video.rate.mode = "lossless".into();
        j.name = format!("{from}");
        j.cut = Some([from, to].map(|n| opens + n as f64 / 24.0));
        let (r, info) = made(&j);
        assert_eq!(
            frame_hashes(Path::new(&r.path)),
            all[from..to],
            "ตัดเฟรม {from}"
        );
        // ภาพลงช่องของเฟรมได้ช้าสุดหนึ่งเฟรม
        let late = info.video.first - info.start;
        assert!(late.abs() < 1.1 / 24.0, "ภาพเริ่มช้ากว่าเสียง {late}");
    }
}

fn extract_sub(file: &Path, stream: u64) -> String {
    let map = format!("0:{stream}");
    let args = [
        "-v",
        "error",
        "-i",
        &file.to_string_lossy(),
        "-map",
        &map,
        "-f",
        "srt",
        "-",
    ];
    let out =
        crate::app::tools::run_tool_timeout(&tools(), "ffmpeg", args, Duration::from_secs(60))
            .unwrap();
    String::from_utf8_lossy(&out.stdout).to_string()
}

/// คัดลอกภาพเดิม แปลงเสียงอย่างเดียว
#[test]
fn copying_the_picture_keeps_it_bit_for_bit() {
    let dir = TempDir::new("venc-copy");
    let src = full(dir.path(), "ต้น.mkv", 0.5);
    let want = frame_hashes(&src);
    for container in ["mkv", "mp4", "raw"] {
        let mut j = job(&src, dir.path(), "copy", container);
        j.spec.audio.mode = "convert".into();
        j.spec.audio.spec = aac(128);
        let (r, info) = made(&j);
        assert_eq!(frame_hashes(Path::new(&r.path)), want, "{container}");
        assert_eq!(info.video.codec, "h264");
        assert_eq!(info.audio.len(), if container == "raw" { 0 } else { 2 });
    }
}

#[test]
fn chosen_tracks_win_over_the_rule() {
    let dir = TempDir::new("venc-pick");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    let s = read(&src.to_string_lossy());
    let mut j = job(&src, dir.path(), "x264", "mkv");
    j.tracks = vec![
        TrackPick {
            stream: s.audio[0].stream,
            keep: false,
            audio: None,
            ..TrackPick::default()
        },
        TrackPick {
            stream: s.subs[0].stream,
            keep: false,
            audio: None,
            ..TrackPick::default()
        },
    ];
    let (_, info) = made(&j);
    assert_eq!(info.audio.len(), 1);
    assert_eq!(info.audio[0].tag.title, "พากย์ไทย");
    assert_eq!((info.subs.len(), info.subs[0].codec.as_str()), (1, "ass"));
}

/// สุ่มดูแปดจุดแล้วเห็นว่าคงที่ แต่ช่วงที่ไม่ได้ดูเป็น 30 เฟรม · เฟรมต้องไม่หายไปเงียบ ๆ
#[test]
fn a_hidden_variable_section_is_noticed_and_redone() {
    let dir = TempDir::new("venc-hidden");
    let src = dir.path().join("แอบแปรผัน.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=160x90:r=24:d=12.5 -f lavfi -i testsrc2=s=160x90:r=30:d=2 -f lavfi -i testsrc2=s=160x90:r=24:d=25.5 \
         -filter_complex [0:v]settb=1/1000[a];[1:v]settb=1/1000[b];[2:v]settb=1/1000[c];[a][b][c]concat=n=3:v=1[v] -map [v] \
         -fps_mode passthrough -enc_time_base 1:1000 -c:v libx264 -preset ultrafast -g 24",
        &[],
        &src,
    );
    assert!(
        !read(&src.to_string_lossy()).video.vfr,
        "คลิปลองต้องหลอกตัวสุ่มได้ ไม่งั้นเทสนี้ไม่ได้ลองอะไร"
    );
    let (r, _) = made(&job(&src, dir.path(), "x264", "mkv"));
    assert_eq!(r.frames as usize, frame_hashes(&src).len());
    assert!(
        r.notes.iter().any(|n| n.contains("คงเวลาเดิม")),
        "{:?}",
        r.notes
    );
    // ตัวที่เก็บเฟรมเรตแปรผันไม่ได้ ทำใหม่เป็นเฟรมเรตคงที่ เฟรมซ้ำได้แต่ต้องไม่หาย
    let (r, s) = made(&job(&src, dir.path(), "xvid", "mkv"));
    assert_eq!((r.frames, s.video.fps), (1200, 30.0), "40 วินาทีที่ 30 เฟรม");
    let mut shown = frame_hashes(Path::new(&r.path));
    shown.dedup();
    assert!(shown.len() >= 965, "เฟรมที่ต่างกันเหลือ {} จาก 972", shown.len());
    assert!(
        r.notes.iter().any(|n| n.contains("เท่ากันทั้งเรื่อง")),
        "{:?}",
        r.notes
    );
}

/// ไฟล์ที่โหลดมาไม่ครบ หัวไฟล์บอกสิบวินาทีแต่มีภาพแค่ครึ่ง
#[test]
fn half_a_file_is_not_called_finished() {
    let dir = TempDir::new("venc-half");
    let whole = dir.path().join("ครบ.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=10 -f lavfi -i sine=f=440:d=10 -c:v libx264 -preset ultrafast -c:a flac",
        &[],
        &whole,
    );
    let bytes = std::fs::read(&whole).unwrap();
    let half = dir.path().join("ครึ่ง.mkv");
    std::fs::write(&half, &bytes[..bytes.len() / 2]).unwrap();
    let before = listing(dir.path());
    let p = run(&job(&half, dir.path(), "x264", "mkv")).unwrap_err();
    assert_eq!(
        (p.kind.as_str(), p.title.as_str()),
        ("badsource", "ต้นฉบับเสียกลางเรื่อง"),
        "{p:?}"
    );
    assert_eq!(listing(dir.path()), before);
    // เสียเป็นจุด ตัวถอดกลบให้ครบทุกเฟรม ทำต่อได้แต่ต้องบอก
    let picture = dir.path().join("ภาพ.mkv");
    ffmpeg("-i @ -an -c copy", &[&whole], &picture);
    let mut spots = std::fs::read(&picture).unwrap();
    let mid = spots.len() / 2;
    for at in [mid, mid + 9_000, mid + 20_000] {
        spots[at..at + 60].fill(0x5a);
    }
    let hurt = dir.path().join("เป็นจุด.mkv");
    std::fs::write(&hurt, &spots).unwrap();
    let (r, _) = made(&job(&hurt, dir.path(), "x264", "mkv"));
    assert!(r.notes.iter().any(|n| n.contains("จุดเสีย")), "{:?}", r.notes);
    assert!(r.damaged, "หน้าจอต้องรู้ว่าไฟล์ใหม่ภาพไม่ครบ");
    // คัดลอกภาพมาทั้งดุ้น เสียเท่าต้นฉบับ ไม่ได้หายเพิ่ม
    let (r, _) = made(&job(&hurt, dir.path(), "copy", "mkv"));
    assert!(!r.damaged, "{:?}", r.notes);
    let (r, _) = made(&job(&whole, dir.path(), "x264", "mkv"));
    assert!(
        !r.damaged && !r.notes.iter().any(|n| n.contains("จุดเสีย")),
        "{:?}",
        r.notes
    );
}

/// โฟลเดอร์ปลายทางที่อยู่ยาวจนเปิดเครื่องมือในโฟลเดอร์ชั่วคราวข้างกันไม่ได้
#[test]
fn a_very_long_folder_still_works() {
    let dir = TempDir::new("venc-long");
    let src = clip(dir.path(), "ต้น.mkv", "yuv420p");
    let len = |p: &Path| p.to_string_lossy().encode_utf16().count();
    let deep = dir
        .path()
        .join("ก".repeat(100))
        .join("ข".repeat(235 - 102 - len(dir.path())));
    assert_eq!(len(&deep), 235);
    for container in ["mkv", "mp4"] {
        let mut j = job(&src, &deep, "x264", container);
        j.spec.video.rate.mode = "bitrate".into();
        j.spec.video.rate.kbps = 300;
        let (r, _) = made(&j);
        assert_eq!(r.frames, 48);
    }
    assert_eq!(listing(&deep).len(), 2);
    // ยาวเกินที่ Windows รับ บอกตั้งแต่ต้น ไม่ใช่หลังเข้ารหัสเสร็จ
    let p = run(&job(&src, &deep.join("ค".repeat(40)), "x264", "mkv")).unwrap_err();
    assert!(p.detail[0].contains("ไม่เกิน 259"), "{p:?}");
}
