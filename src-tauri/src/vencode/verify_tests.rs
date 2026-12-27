use std::path::PathBuf;

use super::super::picture_kit::{FILM, ffv1, set, telecined};
use super::super::testkit::{aac, clip, ffmpeg, hdr10, job, listing, made, run};
use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::Ctx;
use crate::vencode::args::VideoJob;
use crate::vencode::meter::Meter;
use crate::vencode::scratch::Scratch;
use crate::vencode::spec::EncodeJob;
use crate::vencode::{setup, size, tracks};

fn lines(hashes: &[&str]) -> std::vec::IntoIter<String> {
    let mut all = vec!["#format: frame checksums".to_string()];
    all.extend(
        hashes
            .iter()
            .enumerate()
            .map(|(i, h)| format!("0, {i}, {i}, 1, 86400, {h}")),
    );
    all.into_iter()
}

/// ตัวเทียบที่บอกว่าตรงเสมอจะทำให้คำว่า lossless เชื่อไม่ได้
#[test]
fn the_first_different_frame_is_named() {
    assert_eq!(
        first_difference(lines(&["a", "b", "c"]), lines(&["a", "b", "c"])),
        None
    );
    assert_eq!(
        first_difference(lines(&["a", "b", "c"]), lines(&["a", "x", "c"])),
        Some(1)
    );
    assert_eq!(
        first_difference(lines(&["a", "b"]), lines(&["a", "b", "c"])),
        Some(2),
        "ไฟล์หนึ่งยาวกว่า"
    );
    assert_eq!(first_difference(lines(&["a"]), lines(&[])), Some(0));
}

/// ตัวกรองที่ไม่ได้ทำงานตามที่สั่งต้องถูกจับได้ ไม่ใช่ปล่อยไฟล์ที่จำนวนเฟรมผิดออกไปแล้วบอกว่าเสร็จ
/// จำลองด้วยตัวเลือกเพิ่มที่ทิ้งเฟรมเว้นเฟรมหลังเข้ารหัส ทุกเฟรมเป็นเฟรมหลักจึงถอดได้ ผิดแค่จำนวน
#[test]
fn a_filter_that_did_nothing_is_refused() {
    let dir = TempDir::new("venc-refuse");
    let film = ffv1(dir.path(), "film.mkv", FILM);
    let src = telecined(dir.path(), &film, "top", "tff");
    let mut j = job(&src, dir.path(), "x264", "mkv");
    j.spec.picture.filters = set(r#"{ "scan": "ivtc" }"#);
    assert_eq!(made(&j).0.frames, 96);
    j.spec.video.extra = r"-g 1 -bsf:v noise=drop=mod(n\,2)".into();
    let why = run(&j).unwrap_err();
    let said = why.detail.join(" ");
    assert!(
        said.contains("48 เฟรม") && said.contains("ทำงานไม่ถูก"),
        "{} {said}",
        why.title
    );
    assert_eq!(
        listing(dir.path())
            .iter()
            .filter(|f| f.contains("partial"))
            .count(),
        0
    );
}

/// เวลาในสองกล่องเขียนไม่เหมือนกันได้ ไม่ใช่ภาพต่าง
#[test]
fn times_are_not_part_of_the_comparison() {
    let a = ["0, 0, 0, 42, 100, ff"].map(String::from).into_iter();
    let b = ["0, 0, 0, 1001, 100, ff"].map(String::from).into_iter();
    assert_eq!(first_difference(a, b), None);
}

/// ให้ตัวตรวจจริงดูไฟล์นี้ว่าเป็นผลของงานนี้ไหม · คืนหัวเรื่องกับเหตุที่ไม่รับ รับแล้วว่าง
fn judged(j: &EncodeJob, file: &Path, frames: u64) -> String {
    let (tools, work) = (tools(), TempDir::new("venc-judge"));
    let cx = Ctx {
        tools: &tools,
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop: &|| false,
        emit: &|_| {},
    };
    let src = source::read(&tools, Path::new(&j.src)).unwrap();
    let mut video = VideoJob::new(j, &src).unwrap();
    let tracks = tracks::resolve(j, &src, video.container);
    let scratch = Scratch::new(work.path(), "ตรวจ", work.path()).unwrap();
    setup::ready(&mut video, j, &cx, &scratch, j.cut).unwrap();
    let w = Work {
        cx: &cx,
        src: &src,
        spec: &j.spec,
        video: &video,
        tracks: &tracks,
        scratch: &scratch,
        meter: &Meter::new(cx.emit, &video, &tracks),
        secs: size::out_secs(&src, j.cut),
        untouched: "ต้นฉบับไม่ถูกแตะ",
        split: None,
        notes: &Default::default(),
        before: &Default::default(),
    };
    let want = Expected {
        frames,
        video_secs: w.secs,
        reframed: false,
        range: None,
        lags: vec![0.0; tracks.audio.len()],
    };
    match super::run(&w, file, &want) {
        Ok(_) => String::new(),
        Err(p) => format!("{} {}", p.title, p.detail.join(" ")),
    }
}

/// 🔴 ไฟล์ดีต้องผ่าน แล้วทำให้เสียทีละแบบ ต้องไม่รับด้วยเหตุของแบบนั้น ตัดเงื่อนไขไหนในตัวตรวจออก ข้อนี้ต้องตก (AUDIT encode ข้อ 79)
#[test]
fn every_kind_of_wrong_file_is_refused_for_its_own_reason() {
    let dir = TempDir::new("venc-wrong");
    let plain = clip(dir.path(), "ธรรมดา.mkv", "yuv420p");
    let deep = clip(dir.path(), "สิบบิต.mkv", "yuv420p10le");
    let bright = hdr10(dir.path());
    let mut same = job(&plain, dir.path(), "x264", "mkv");
    same.name = "ก".into();
    let mut loud = same.clone();
    loud.name = "ข".into();
    loud.spec.audio.mode = "convert".into();
    loud.spec.audio.spec = aac(128);
    let mut fine = job(&deep, dir.path(), "x265", "mkv");
    fine.name = "ค".into();
    let mut hdr = job(&bright, dir.path(), "x265", "mkv");
    hdr.name = "ง".into();
    let again = "-map 0:v -map 0:a -c:a copy -c:v libx264 -preset ultrafast";
    let kinds: [(&EncodeJob, &str, String); 11] = [
        (&same, "มีเสียง 0 แทร็ก ควรมี 1", "-map 0:v -c copy".into()),
        (
            &same,
            "ภาพเป็นชนิด hevc",
            "-map 0 -c:a copy -c:v libx265 -preset ultrafast -x265-params log-level=error".into(),
        ),
        (&same, "ภาพขนาด 160 × 90", format!("{again} -vf scale=160:90")),
        (&same, "ไฟล์ใหม่ยาว 0.5 วินาที", "-map 0 -c copy -t 0.5".into()),
        (
            &same,
            "ไฟล์ใหม่ยาว 9",
            format!("{again} -vf tpad=stop_mode=clone:stop_duration=7"),
        ),
        (
            &same,
            "ถอดได้ 40 เฟรม ควรได้ 48",
            format!("{again} -vf trim=end_frame=40"),
        ),
        (
            &same,
            "ถอดภาพแล้วมีข้อผิดพลาด",
            "-map 0 -c copy -bsf:v noise=amount=2000".into(),
        ),
        (
            &loud,
            "ถอดเสียงแล้วมีข้อผิดพลาด",
            "-map 0 -c copy -bsf:a noise=amount=200".into(),
        ),
        (
            &fine,
            "ภาพ 8 บิต ควรได้ 10",
            "-map 0 -c:a copy -c:v libx265 -preset ultrafast -x265-params log-level=error -pix_fmt yuv420p".into(),
        ),
        (
            &hdr,
            "ป้ายสีเป็น bt709 ควรเป็น smpte2084",
            "-map 0 -c copy -bsf:v hevc_metadata=transfer_characteristics=1 -color_trc bt709".into(),
        ),
        (&same, "เสียงเลื่อนจากภาพ 300", String::new()),
    ];
    let good: Vec<PathBuf> = [&same, &loud, &fine, &hdr]
        .map(|j| PathBuf::from(made(j).0.path))
        .into();
    let whole = |j: &EncodeJob| if j.name == "ง" { 24 } else { 48 };
    for (j, file) in [&same, &loud, &fine, &hdr].into_iter().zip(&good) {
        assert_eq!(judged(j, file, whole(j)), "", "ไฟล์ดีของ {}", j.name);
    }
    for (n, (j, word, how)) in kinds.iter().enumerate() {
        let from = &good[["ก", "ข", "ค", "ง"]
            .iter()
            .position(|x| *x == j.name)
            .unwrap()];
        let wrong = dir.path().join(format!("เสีย-{n}.mkv"));
        if how.is_empty() {
            ffmpeg(
                "-i @ -itsoffset 0.3 -i @ -map 0:v -map 1:a -c copy",
                &[from, from],
                &wrong,
            );
        } else {
            ffmpeg(&format!("-i @ {how}"), &[from], &wrong);
        }
        let said = judged(j, &wrong, whole(j));
        assert!(said.contains(word), "ควรไม่รับเพราะ {word} ได้ {said:?}");
    }
}

/// 🔴 เสียงที่คัดลอกมาเสียตั้งแต่ต้นฉบับ บอกแล้วเก็บไฟล์ใหม่ไว้ ไม่ใช่ทิ้งงานทั้งเรื่องโดยบอกว่าภาพเสีย (BUGS ข้อ 1271.4)
#[test]
fn sound_hurt_in_the_original_does_not_throw_the_film_away() {
    let dir = TempDir::new("venc-hurt-sound");
    let film = clip(dir.path(), "ก.mkv", "yuv420p");
    let src = dir.path().join("เสียงเสีย.mkv");
    ffmpeg(
        "-i @ -map 0 -c:v copy -c:a aac -b:a 128k",
        &[&film],
        &dir.path().join("ข.mkv"),
    );
    ffmpeg(
        "-i @ -map 0 -c copy -bsf:a noise=amount=200",
        &[&dir.path().join("ข.mkv")],
        &src,
    );
    let (r, s) = made(&job(&src, dir.path(), "x264", "mkv"));
    assert_eq!((s.audio[0].codec.as_str(), r.frames), ("aac", 48));
    assert!(!r.damaged, "ภาพไม่เสีย");
    let told = |word: &str| r.notes.iter().any(|n| n.contains(word));
    assert!(told("เสียงที่คัดลอกมามีจุดเสีย"), "{:?}", r.notes);
    assert!(!told("ต้นฉบับมีจุดเสีย"), "{:?}", r.notes);
}
