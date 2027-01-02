use crate::app::finish::Trouble;
use std::cell::RefCell;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use super::testkit::*;
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::Step;
use crate::vencode::picture_kit::{ass_box, exact, ffv1};
use crate::vencode::testkit::{ffmpeg, frame_hashes, hash, hdr10, listing, read, run};
use crate::vencode::timing::shown_between;

/// เวลาของทุกเฟรมต้องเท่ากับที่ทำรวดเดียว MKV ปัดเป็นมิลลิวินาทีได้ แต่ห้ามคลาดสะสม
fn worst_time(file: &str, frames: u32) -> Result<f64, String> {
    let times = shown_between(&crate::app::testkit::tools(), Path::new(file), 0.0, 1e6)?;
    if times.len() != frames as usize {
        return Err(format!("เห็นเวลาแค่ {} เฟรม {times:?}", times.len()));
    }
    let first = times[0];
    let off = |(n, t): (usize, &f64)| (t - first - n as f64 / FPS).abs();
    Ok(times.iter().enumerate().map(off).fold(0.0, f64::max))
}

/// ตัวเข้ารหัสทุกตัวที่บอกว่าแบ่งได้ ต่อกลับแล้วเลขเฟรมครบทุกเลข เวลาไม่คลาดสะสม
#[test]
fn every_proven_encoder_joins_without_losing_a_frame() {
    let dir = TempDir::new("venc-seg-all");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "384x64");
    let print = hash(&src);
    let list = [
        ("x264", "mkv"),
        ("x264", "mp4"),
        ("x265", "mkv"),
        ("x265", "mp4"),
        ("svt-av1", "mkv"),
        ("svt-av1", "webm"),
        ("aom", "mp4"),
        ("rav1e", "mkv"),
        ("vvenc", "mp4"),
        ("vp9", "webm"),
        ("ffv1", "mkv"),
        ("x264", "ts"),
    ];
    let bad = crate::vencode::testkit::try_all(&list, |(encoder, container)| {
        let what = format!("{encoder} {container}");
        let out = TempDir::new("venc-seg-out");
        let mut j = split_job(&src, out.path(), encoder, container);
        if *encoder == "ffv1" {
            j.spec.video.rate.mode = "lossless".into();
        }
        if matches!(*container, "webm" | "ts") {
            j.spec.audio.mode = "none".into();
        }
        let made = run_split(&j, &two_seconds(), &|| false, &|_| {})
            .map_err(|p| format!("{what} {} {:?}", p.title, p.detail))?;
        let divided = piece_count(&made);
        let told = odd(&made).is_empty() && !made.encoder.is_empty();
        if made.frames != 240 || divided != 5 || !told {
            return Err(format!("{what} {divided} ท่อน {made:?}"));
        }
        let got = numbers(Path::new(&made.path));
        if got != (0..240).collect::<Vec<_>>() {
            return Err(format!("{what} เลขเฟรมไม่ครบ {got:?}"));
        }
        let most = if matches!(*container, "mp4" | "ts") {
            1e-4
        } else {
            0.0011
        };
        let off = worst_time(&made.path, 240).map_err(|e| format!("{what} {e}"))?;
        if off > most {
            return Err(format!("{what} เวลาคลาด {:.2} ms", off * 1000.0));
        }
        Ok(())
    });
    assert!(bad.is_empty(), "{}", bad.join("\n"));
    assert_eq!(hash(&src), print, "ต้นฉบับไม่ถูกแตะ");
}

/// หยุดเมื่อท่อนที่สองทำไปแล้วบางส่วน คืนรายการท่อนที่เห็นครั้งสุดท้าย
fn stop_in_the_second(job: &EncodeJob) -> SegmentsNow {
    let stop = AtomicBool::new(false);
    let last = RefCell::new(None);
    let p = run_split(
        job,
        &two_seconds(),
        &|| stop.load(Ordering::SeqCst),
        &|s: Step| {
            if let Some(now) = s.segments {
                if now.rows[0].state == SegmentState::Done && now.rows[1].at > 0 {
                    stop.store(true, Ordering::SeqCst);
                }
                *last.borrow_mut() = Some(now);
            }
        },
    )
    .unwrap_err();
    assert_eq!(p.kind, Trouble::Cancelled, "{p:?}");
    assert!(p.detail[0].contains("เก็บท่อนที่เสร็จไว้ 1 จาก 5 ท่อน"), "{p:?}");
    last.into_inner().unwrap()
}

/// งานที่ช้าพอให้หยุดกลางท่อนได้
fn slow(src: &Path, out: &Path) -> EncodeJob {
    let mut j = split_job(src, out, "x264", "mkv");
    j.spec
        .video
        .params
        .insert("preset".into(), "veryslow".into());
    j
}

/// หยุดกลางท่อนที่สองแล้วทำต่อ ท่อนแรกไม่ถูกทำซ้ำ ได้ไฟล์ที่เลขเฟรมครบเท่าทำรวดเดียว
#[test]
fn stopping_mid_piece_goes_on_from_the_finished_ones() {
    let dir = TempDir::new("venc-seg-stop");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "1280x720");
    let j = slow(&src, dir.path());
    let seen = stop_in_the_second(&j);
    assert_eq!(seen.together, 1);
    let left = listing(&folder_of(dir.path()));
    assert_eq!(left, ["0001.mkv", "segments.json"], "ท่อนที่เขียนค้างต้องไม่เหลือ");
    assert_eq!(listing(dir.path()).len(), 2, "ไม่มีโฟลเดอร์ชั่วคราวเหลือ");
    let kept = kept(dir.path(), ID).unwrap();
    assert_eq!((kept.done, kept.total, kept.next), (1, 5, Some(2)));
    let first = folder_of(dir.path()).join("0001.mkv");
    let before = std::fs::metadata(&first).unwrap().modified().unwrap();

    // รอบก่อนใช้ไปหนึ่งพันวินาที ต้องรวมกับรอบนี้ (AUDIT encode ข้อ 40)
    let book = folder_of(dir.path()).join("segments.json");
    let mut page: serde_json::Value =
        serde_json::from_slice(&std::fs::read(&book).unwrap()).unwrap();
    assert!(page["spent"].as_f64().unwrap() > 0.0);
    page["spent"] = 1000.0.into();
    std::fs::write(&book, page.to_string()).unwrap();
    let steps: RefCell<Vec<Step>> = RefCell::default();
    let made = run_split(&j, &two_seconds(), &|| false, &|s| {
        steps.borrow_mut().push(s)
    })
    .unwrap();
    assert!((1000.0..1600.0).contains(&made.took), "{}", made.took);
    assert!(
        made.notes.is_empty(),
        "เรื่องปกติไม่ขึ้นเป็นคำเตือน {:?}",
        made.notes
    );
    assert_every_number(Path::new(&made.path), 240, "ทำต่อ");
    assert_eq!(
        std::fs::metadata(&first).unwrap().modified().unwrap(),
        before
    );

    let steps = steps.into_inner();
    let split: Vec<_> = steps.iter().filter_map(|s| s.segments.as_ref()).collect();
    assert_eq!(
        split[0].rows[0],
        SegmentRow {
            state: SegmentState::Done,
            frames: 48,
            at: 48
        }
    );
    assert!(split.last().unwrap().rows.iter().all(|r| r.at == r.frames));
    assert!(steps.windows(2).all(|w| w[0].pct <= w[1].pct), "แถบถอยหลัง");
    assert_eq!(steps.last().unwrap().pct, 100.0);

    discard(dir.path(), ID).unwrap();
    let mut whole = j.clone();
    whole.segments = SegmentRule::Off;
    let whole = self::made(&whole, &two_seconds());
    assert_eq!(made.frames, whole.frames);
    assert!((made.duration - whole.duration).abs() < 0.002);
    assert!(whole.commands.iter().all(|c| !c.contains("-frames:v")));
}

/// เปลี่ยนค่าแล้วเริ่มใหม่ ท่อนเดิมยังอยู่ครบทุกไบต์ · เปลี่ยนค่ากลับแล้วทำต่อจากท่อนเดิม (AUDIT encode ข้อ 106)
#[test]
fn changing_the_values_back_goes_on_from_the_old_pieces() {
    let dir = TempDir::new("venc-seg-back");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "1280x720");
    let j = slow(&src, dir.path());
    stop_in_the_second(&j);
    let first = std::fs::read(folder_of(dir.path()).join("0001.mkv")).unwrap();
    let mut other = j.clone();
    other.spec.video.rate.crf = 30.0;
    stop_in_the_second(&other);
    let beside = dir
        .path()
        .join(".encode.partial-1766570000000001-1/0001.mkv");
    assert_eq!(std::fs::read(&beside).unwrap(), first, "ท่อนเก่าต้องอยู่ครบ");

    let (back, from) = went_on(&j);
    assert_eq!(from, Some(2), "ท่อนแรกของค่าเดิมไม่ถูกทำซ้ำ");
    assert!(odd(&back).is_empty(), "{:?}", back.notes);
    assert_every_number(Path::new(&back.path), 240, "เปลี่ยนค่ากลับ");
    let kept = kept(dir.path(), ID).unwrap();
    assert!(kept.goes_on() && kept.old > 0, "{kept:?}");
    discard(dir.path(), ID).unwrap();
    assert_eq!(listing(dir.path()).len(), 2, "เหลือต้นฉบับกับไฟล์ใหม่");
}

/// ที่ว่างไม่พอเพราะท่อนเก่ายังเก็บไว้ หยุดแล้วบอกให้ผู้ใช้เลือก ไม่ลบเองและไม่กลับไปทำรวดเดียวเงียบ ๆ
#[test]
fn no_room_because_of_old_pieces_asks_first() {
    let dir = TempDir::new("venc-seg-held");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "384x64");
    let j = split_job(&src, dir.path(), "x264", "mkv");
    made(&j, &two_seconds());
    // ท่อนเก่าใหญ่พอให้เห็นผล จดในสมุดอย่างเดียว ไม่ต้องเขียนไฟล์หลาย GB
    let book = folder_of(dir.path()).join("segments.json");
    let mut page: serde_json::Value =
        serde_json::from_slice(&std::fs::read(&book).unwrap()).unwrap();
    let free = free_space(dir.path());
    page["pieces"][0]["bytes"] = free.into();
    std::fs::write(&book, page.to_string()).unwrap();
    let mut other = j;
    other.spec.video.rate.crf = 30.0;
    let expect = free / 100 * 45;
    let p = run_expecting(&other, &two_seconds(), Some(expect)).unwrap_err();
    assert_eq!(p.kind, Trouble::Space, "{p:?}");
    assert!(p.detail[1].contains("กดลบท่อน"), "{p:?}");
    assert_eq!(kept(dir.path(), ID).unwrap().done, 5);
}

/// ค่า ต้นฉบับ หรือตัวเข้ารหัสเปลี่ยน เริ่มใหม่และบอกว่าเพราะอะไร ไม่เอาท่อนเก่ามาปน
#[test]
fn anything_changed_starts_over_with_the_reason() {
    let dir = TempDir::new("venc-seg-change");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "1280x720");
    let j = slow(&src, dir.path());
    let book = folder_of(dir.path()).join("segments.json");
    let again = |j: &EncodeJob, why: &str| {
        let made = made(j, &two_seconds());
        assert_eq!(made.notes, [format!("เริ่มทำใหม่ทั้งเรื่อง เพราะ{why}")]);
        assert_every_number(Path::new(&made.path), 240, why);
        discard(dir.path(), ID).unwrap();
    };
    stop_in_the_second(&j);
    let mut other = j.clone();
    other.spec.video.rate.crf = 30.0;
    other
        .spec
        .video
        .params
        .insert("preset".into(), "ultrafast".into());
    again(&other, "ค่าที่ตั้งไว้เปลี่ยนไปจากตอนที่ทำค้าง");

    stop_in_the_second(&j);
    let text = std::fs::read_to_string(&book).unwrap();
    let old = text.replace("ffmpeg version", "ffmpeg version เก่า");
    assert_ne!(old, text);
    std::fs::write(&book, old).unwrap();
    again(&j, "ตัวเข้ารหัสเป็นคนละรุ่นกับตอนที่ทำค้าง");

    stop_in_the_second(&j);
    let file = std::fs::File::options().write(true).open(&src).unwrap();
    file.set_modified(std::time::SystemTime::now()).unwrap();
    drop(file);
    again(&j, "ไฟล์ต้นฉบับเปลี่ยนไปจากตอนที่ทำค้าง");
}

/// ภาพทุกจุดเท่ากับทำรวดเดียว · ซับที่ฝัง รหัสเวลา จอดำเข้าออก ต้องนับเวลาต่อจากต้นเรื่อง ไม่ใช่ต้นท่อน
#[test]
fn every_pixel_equals_the_run_in_one_go() {
    let dir = TempDir::new("venc-seg-pixels");
    let film = "testsrc2=s=320x180:r=24000/1001:d=10";
    let src = ffv1(dir.path(), "ต้น.mkv", film);
    let ass = dir.path().join("ซับ.ass");
    std::fs::write(&ass, ass_box(1.0, 7.3)).unwrap();
    let logo = dir.path().join("โลโก้.png");
    ffmpeg(
        "-f lavfi -i color=red:s=40x40 -frames:v 1 -update 1",
        &[],
        &logo,
    );
    let logo = logo.to_string_lossy().replace('\\', "/");
    let burn = crate::vencode::spec::Burn::File {
        path: ass.to_string_lossy().into(),
    };
    let list = [
        ("ไม่แตะภาพ", "{}".to_string(), None),
        ("ซับที่ฝัง", "{}".into(), Some(burn.clone())),
        (
            "จอดำกับรหัสเวลา",
            r#"{"fadeIn":2.5,"fadeOut":3,"text":{"value":"ลอง","timecode":true}}"#.into(),
            None,
        ),
        (
            "ทุกอย่างพร้อมกัน",
            format!(
                r#"{{"fadeOut":4,"deband":2,"noise":{{"kind":"nlmeans","level":1}},"logo":{{"path":"{logo}"}}}}"#
            ),
            Some(burn),
        ),
    ];
    for (name, filters, burn) in list {
        let mut j = exact(&src, dir.path(), &filters);
        j.burn = burn;
        j.name = "รวดเดียว".into();
        let whole = run(&j).unwrap_or_else(|p| panic!("{name} {p:?}"));
        j.segments = SegmentRule::On;
        j.name = "ท่อน".into();
        let parts = made(&j, &two_seconds());
        assert!(odd(&parts).is_empty(), "{name} {:?}", parts.notes);
        assert_eq!(piece_count(&whole), 0, "{name}");
        assert!(piece_count(&parts) >= 4, "{name}");
        let (a, b) = (
            frame_hashes(Path::new(&whole.path)),
            frame_hashes(Path::new(&parts.path)),
        );
        let off = a.iter().zip(&b).position(|(a, b)| a != b);
        assert!(
            a.len() == b.len() && off.is_none(),
            "{name} เฟรมแรกที่ต่าง {off:?}"
        );
        discard(dir.path(), ID).unwrap();
    }
}

/// ช่วงที่ตัดไว้ในคิวได้เฟรมชุดเดียวกับทำรวดเดียว และข้อมูล HDR10 ไม่หายตอนต่อท่อน
#[test]
fn a_trimmed_film_and_hdr_stay_the_same() {
    let dir = TempDir::new("venc-seg-cut");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "384x64");
    let mut j = split_job(&src, dir.path(), "x264", "mkv");
    j.cut = Some([20.0 / FPS, 200.0 / FPS]);
    let parts = made(&j, &two_seconds());
    let got = numbers(Path::new(&parts.path));
    assert_eq!(got, (20..200).collect::<Vec<_>>());
    discard(dir.path(), ID).unwrap();

    let bright = hdr10(dir.path());
    let mut j = split_job(&bright, dir.path(), "x265", "mkv");
    j.spec.video.bits = 10;
    let short = Split {
        long: 0.4,
        ..two_seconds()
    };
    let made = made(&j, &short);
    assert!(odd(&made).is_empty(), "{:?}", made.notes);
    let video = read(&made.path).video;
    assert_eq!(
        (video.hdr.as_str(), video.max_cll.as_str()),
        ("hdr10", "1000,400")
    );
}

/// อัตโนมัติ แบ่งเฉพาะงานที่คาดว่าเกินหนึ่งชั่วโมง · ปิดไว้ไม่แบ่ง · ไม่ได้มาจากคิวไม่แบ่ง
#[test]
fn auto_only_divides_long_work() {
    let dir = TempDir::new("venc-seg-auto");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "384x64");
    let mut j = split_job(&src, dir.path(), "x264", "mkv");
    let divided = |j: &EncodeJob, seconds| {
        let split = Split {
            seconds,
            ..two_seconds()
        };
        let made = made(j, &split);
        assert!(odd(&made).is_empty(), "{:?}", made.notes);
        let yes = folder_of(dir.path()).exists();
        discard(dir.path(), ID).unwrap();
        yes
    };
    j.segments = SegmentRule::Auto;
    assert!(!divided(&j, Some(3000.0)));
    assert!(divided(&j, Some(4000.0)));
    assert!(!divided(&j, None), "ลองช่วงสั้นแล้วรู้ว่างานนี้ไม่กี่วินาที");
    j.segments = SegmentRule::Off;
    assert!(!divided(&j, Some(4000.0)));
    j.segments = SegmentRule::On;
    run(&j).unwrap();
    assert!(
        !folder_of(dir.path()).exists(),
        "ไม่มีเลขเรื่องในคิว ไม่มีใครดูแลท่อนที่ค้าง"
    );
}

/// ความสว่างรายฉากของ Dolby Vision กับ HDR10+ ต้องอยู่ที่เฟรมเดิมทุกเฟรมหลังต่อท่อน
#[test]
fn scene_light_stays_on_its_frame_across_pieces() {
    use crate::vencode::dynamic::testkit as light;
    let dir = TempDir::new("venc-seg-light");
    let sample = light::Sample {
        // หกวินาทีครึ่ง ได้สามท่อน
        frames: 156,
        ..light::Sample::default()
    };
    let src = light::film(dir.path(), "ต้น", sample);
    for (encoder, container) in [("x265", "mkv"), ("svt-av1", "mp4")] {
        let out = TempDir::new("venc-seg-light-out");
        let mut j = split_job(&src, out.path(), encoder, container);
        j.spec.audio.mode = "none".into();
        let steps: RefCell<Option<SegmentsNow>> = RefCell::default();
        let made = run_split(&j, &two_seconds(), &|| false, &|s: Step| {
            if s.segments.is_some() {
                *steps.borrow_mut() = s.segments;
            }
        })
        .unwrap_or_else(|p| panic!("{encoder} {p:?}"));
        assert_eq!(
            steps.into_inner().map(|s| s.rows.len()),
            Some(3),
            "{encoder}"
        );
        let got = light::seen(Path::new(&made.path));
        assert_eq!(got.dv, light::rising(light::DV_FROM, 156), "{encoder}");
        assert_eq!(got.plus, light::rising(light::PLUS_FROM, 156), "{encoder}");
    }
}

/// ทำหลายท่อนพร้อมกันแบบที่ใช้จริง ท่อนที่เสร็จสลับลำดับต้องไม่ทำให้เฟรมสลับ (AUDIT encode ข้อ 81)
#[test]
fn pieces_made_side_by_side_join_in_order() {
    let cores = std::thread::available_parallelism().map_or(4, usize::from);
    if cores < 8 {
        // เครื่องเล็กทำทีละท่อนอยู่แล้ว
        return;
    }
    let dir = TempDir::new("venc-seg-lanes");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "320x180");
    let mut j = split_job(&src, dir.path(), "x264", "mkv");
    j.spec
        .video
        .params
        .insert("preset".into(), "veryslow".into());
    let most = std::cell::Cell::new(0);
    let alone = Split {
        jobs: 1,
        ..two_seconds()
    };
    let made = run_split(&j, &alone, &|| false, &|s| {
        let rows = s.segments.map(|now| now.rows).unwrap_or_default();
        let now = rows.iter().filter(|r| r.state == SegmentState::Run).count();
        most.set(most.get().max(now));
    })
    .unwrap_or_else(|p| panic!("{} {:?}", p.title, p.detail));
    assert!(most.get() > 1, "ทำพร้อมกันได้ {} ท่อน", most.get());
    assert!(odd(&made).is_empty(), "{:?}", made.notes);
    assert_eq!(numbers(Path::new(&made.path)), (0..240).collect::<Vec<_>>());
}
