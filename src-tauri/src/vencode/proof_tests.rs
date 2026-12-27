use std::cell::RefCell;

use super::super::args::VideoJob;
use super::super::meter::Meter;
use super::super::scratch::Scratch;
use super::super::spec::EncodeJob;
use super::super::testkit::{ffmpeg, full, job, made};
use super::super::verify::{self, Expected};
use super::super::{Ctx, source, tracks};
use super::*;
use crate::app::testkit::{TempDir, tools};

fn tally(pieces: u64, secs: f64, print: u64) -> Tally {
    let end = secs;
    Tally {
        pieces,
        secs,
        end,
        print,
    }
}

/// เสียงขาดครึ่งเรื่องต้องถูกจับได้ ทั้งที่คัดลอกและที่แปลง ปลายที่สั้นลงก้อนเดียวไม่ใช่เสียงขาด
#[test]
fn sound_that_stops_halfway_is_lost() {
    let film = tally(1000, 7200.0, 7);
    let cases = [
        (tally(1000, 7200.0, 7), true, Verdict::Exact),
        (tally(1000, 7200.0, 8), true, Verdict::Whole),
        (tally(999, 7199.2, 8), true, Verdict::Whole),
        (tally(500, 3600.0, 8), true, Verdict::Lost),
        (tally(4000, 7199.0, 8), false, Verdict::Whole),
        (tally(2000, 3600.0, 8), false, Verdict::Lost),
        (tally(0, 0.0, 8), false, Verdict::Lost),
    ];
    for (new, copied, want) in cases {
        assert_eq!(
            judge_sound(film, new, copied, 0.0),
            want,
            "{new:?} {copied}"
        );
    }
    // ก้อนไม่บอกความยาว ดูจำนวนก้อน
    let blind = tally(1000, 0.0, 7);
    assert_eq!(
        judge_sound(blind, tally(600, 0.0, 8), true, 0.0),
        Verdict::Lost
    );
    assert_eq!(
        judge_sound(blind, tally(995, 0.0, 8), true, 0.0),
        Verdict::Whole
    );
    // เลื่อนเร็วขึ้นสิบวินาที หัวถูกตัดสิบวินาที
    assert_eq!(
        judge_sound(film, tally(990, 7190.0, 8), true, 10.0),
        Verdict::Whole
    );
}

/// เสียงแหว่งตรงกลางขึ้นว่าไม่ครบแต่ไม่ลบไฟล์ เสียงหยุดกลางเรื่องไม่ปล่อยไฟล์
#[test]
fn only_sound_that_stops_early_refuses_the_file() {
    let film = tally(1000, 7200.0, 7);
    let hole = Tally {
        end: 7200.0,
        ..tally(900, 6400.0, 8)
    };
    assert_eq!(judge_sound(film, hole, true, 0.0), Verdict::Lost);
    assert!(!stops_early(film, hole, 0.0));
    assert!(stops_early(film, tally(500, 3600.0, 8), 0.0));
    assert!(
        !stops_early(film, tally(990, 7190.0, 8), 10.0),
        "เลื่อนเร็วขึ้นสิบวินาที"
    );
}

#[test]
fn a_missing_line_or_font_is_lost_unless_nobody_wanted_it() {
    let (old, less) = (tally(900, 0.0, 1), tally(899, 0.0, 2));
    assert_eq!(judge_subs(old, old, false), Verdict::Exact);
    assert_eq!(judge_subs(old, tally(900, 0.0, 2), false), Verdict::Whole);
    assert_eq!(judge_subs(old, less, false), Verdict::Lost);
    assert_eq!(judge_subs(old, less, true), Verdict::Whole, "ตัดช่วงมา");
    assert_eq!(judge_things(12, 12, true), Verdict::Whole);
    assert_eq!(judge_things(12, 11, true), Verdict::Lost);
    assert_eq!(judge_things(12, 0, false), Verdict::Left);
}

/// นับจากข้อความจริงของ framehash ก้อนว่างของซับ MP4 กับก้อนก่อนต้นช่วงไม่นับ
#[test]
fn pieces_are_counted_from_the_text_of_ffmpeg() {
    let mut counter = Counter::new(vec![1, 3]);
    for line in [
        "#software: Lavf63",
        "#tb 0: 1/1000",
        "#tb 1: 1/100",
        "0,   -90,   -90,   40,  100, aa",
        "0,   -20,   -20,   40,  100, bb",
        "0,    20,    20,   40,  100, cc, S=1,        1, 681c66937dad4720492fb84900ca18c6",
        "1,     0,     0,  150,   30, dd",
        "1,   150,   150,  100,    2, ee",
        "progress=continue",
    ] {
        counter.read(line);
    }
    let got: Vec<_> = counter
        .done()
        .iter()
        .map(|t| (t.pieces, (t.secs * 1000.0).round()))
        .collect();
    assert_eq!(got, [(2, 80.0), (1, 1500.0)]);
}

fn seen(rows: &[Row]) -> Vec<(Item, usize, Verdict)> {
    rows.iter().map(|r| (r.item, r.track, r.verdict)).collect()
}

/// หนังที่มีของครบ คัดลอกเสียงแล้วตรงทุกไบต์ แปลงเสียงแล้วครบเรื่อง ของที่ตั้งว่าไม่เอาไม่นับว่าหาย
#[test]
fn a_finished_film_comes_with_its_proof() {
    let dir = TempDir::new("venc-proof");
    let src = full(dir.path(), "ครบ.mkv", 0.0);
    let mut j = job(&src, dir.path(), "x264", "mkv");
    let (r, _) = made(&j);
    let rows = seen(&r.proof);
    assert_eq!(rows[0], (Item::Picture, 0, Verdict::Whole));
    assert_eq!(
        rows[1..3],
        [
            (Item::Sound, 1, Verdict::Exact),
            (Item::Sound, 2, Verdict::Exact)
        ]
    );
    let subs: Vec<_> = rows.iter().filter(|r| r.0 == Item::Subs).collect();
    assert_eq!(subs.len(), 2);
    let rest = [Item::Chapters, Item::Fonts, Item::Cover].map(|i| (i, 0, Verdict::Whole));
    assert_eq!(rows[5..], rest);
    assert!(!r.lacks(), "{:?}", r.proof);
    let track = &r.proof[1];
    assert_eq!(
        (track.lang.as_str(), track.title.as_str()),
        ("jpn", "เสียงญี่ปุ่น")
    );
    assert!((r.proof[1].old - 2.5).abs() < 0.1, "{:?}", r.proof[1]);

    j.spec.audio.mode = "convert".into();
    j.spec.audio.spec.codec = "aac".into();
    (j.spec.fonts, j.spec.chapters) = (false, false);
    let (r, _) = made(&j);
    let rows = seen(&r.proof);
    assert_eq!(rows[1].2, Verdict::Whole);
    assert!(rows.contains(&(Item::Fonts, 0, Verdict::Left)));
    assert!(rows.contains(&(Item::Chapters, 0, Verdict::Left)));
    assert!(!r.lacks());
}

/// ตัดช่วงมา เสียงยาวเท่าช่วง ไม่ใช่เท่าทั้งเรื่อง
#[test]
fn a_cut_is_compared_with_its_own_span() {
    let dir = TempDir::new("venc-proof-cut");
    let src = dir.path().join("ยาว.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=12 -f lavfi -i sine=f=440:d=12:r=48000 -c:v libx264 -preset ultrafast -g 48 -c:a ac3",
        &[],
        &src,
    );
    let mut j = job(&src, dir.path(), "x264", "mkv");
    j.cut = Some([3.0, 9.0]);
    let (r, _) = made(&j);
    let sound = &r.proof[1];
    assert_eq!(sound.verdict, Verdict::Whole, "{sound:?}");
    assert!(
        (sound.new - 6.0).abs() < 0.2 && (sound.old - 6.0).abs() < 0.2,
        "{sound:?}"
    );
}

/// ตรวจไฟล์นี้ในฐานะไฟล์ใหม่ของงานนี้ เหมือนขั้นสุดท้ายของการแปลง · ได้ใบตรวจกับหมายเหตุ
fn judged(
    j: &EncodeJob,
    file: &Path,
    frames: u64,
) -> Result<(Vec<Row>, Vec<String>), ApplyProblem> {
    let (work, tools) = (TempDir::new("venc-proof-work"), tools());
    let src = source::read(&tools, Path::new(&j.src)).unwrap();
    let video = VideoJob::new(j, &src).unwrap();
    let kept = tracks::resolve(j, &src, video.container);
    let scratch = Scratch::new(work.path(), "งาน", work.path()).unwrap();
    let cx = Ctx {
        tools: &tools,
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop: &|| false,
        emit: &|_| {},
    };
    let meter = Meter::new(cx.emit, &video, &kept);
    let notes = RefCell::default();
    let w = Work {
        cx: &cx,
        src: &src,
        spec: &j.spec,
        video: &video,
        tracks: &kept,
        scratch: &scratch,
        meter: &meter,
        secs: src.duration,
        untouched: "ต้นฉบับไม่ถูกแตะ",
        split: None,
        notes: &notes,
        before: &std::cell::Cell::default(),
    };
    let want = Expected {
        frames,
        video_secs: src.duration,
        reframed: false,
        range: None,
        lags: vec![0.0; kept.audio.len()],
    };
    let checked = verify::run(&w, file, &want)?;
    Ok((checked.proof, notes.take()))
}

/// บท ฟอนต์ ปกที่หาย และแทร็กรองที่เลื่อน ต้องมีหมายเหตุ ไม่ใช่เห็นแล้วเงียบ (AUDIT encode ข้อ 73)
#[test]
fn what_got_lost_is_said_out_loud() {
    let dir = TempDir::new("venc-proof-told");
    let src = full(dir.path(), "เต็ม.mkv", 0.0);
    let j = job(&src, dir.path(), "x264", "mkv");
    let (_, notes) = judged(&j, &src, 48).unwrap_or_else(|p| panic!("{:?}", p.detail));
    assert_eq!(notes, Vec::<String>::new(), "ครบแล้วไม่ต้องพูด");
    let bare = dir.path().join("ขาด.mkv");
    ffmpeg(
        "-i @ -itsoffset 0.2 -i @ -map 0:v:0 -map 0:a:0 -map 1:a:1 -map 0:s -map_chapters -1 -c copy",
        &[&src, &src],
        &bare,
    );
    let (_, notes) = judged(&j, &bare, 48).unwrap_or_else(|p| panic!("{:?}", p.detail));
    let told = |words: &str| notes.iter().any(|n| n.contains(words));
    assert!(told("บทไม่ครบ ต้นฉบับมี 2 บท ไฟล์ใหม่มี 0"), "{notes:?}");
    assert!(told("ฟอนต์ไม่ครบ") && told("ปกไม่ติดไป"), "{notes:?}");
    assert!(
        told("เสียงที่ 2 ภาษาไทย") && told("เลื่อนจากภาพ 200"),
        "{notes:?}"
    );
}

/// 🔴 ไดรฟ์สะดุดตอนรวมไฟล์ ภาพครบทุกเฟรม ความยาวถูก จำนวนแทร็กถูก แต่เสียงหยุดกลางเรื่อง ต้องไม่บอกว่าเสร็จ (AUDIT encode ข้อ 3)
#[test]
fn a_file_whose_sound_stops_halfway_is_never_let_out() {
    let dir = TempDir::new("venc-proof-half");
    let (src, half) = (dir.path().join("เต็ม.mkv"), dir.path().join("ครึ่ง.mkv"));
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=12 -f lavfi -i sine=f=440:d=12:r=48000 -c:v libx264 -preset ultrafast -c:a ac3",
        &[],
        &src,
    );
    ffmpeg(
        "-i @ -t 6 -i @ -map 0:v -map 1:a -c copy",
        &[&src, &src],
        &half,
    );
    let j = job(&src, dir.path(), "x264", "mkv");
    let (rows, _) = judged(&j, &src, 288).unwrap_or_else(|p| panic!("{} {:?}", p.title, p.detail));
    assert_eq!(rows[1].verdict, Verdict::Exact, "ไฟล์เดียวกันตรงทุกไบต์");
    let why = judged(&j, &half, 288).unwrap_err();
    assert!(
        why.title.contains("เสียงไม่ครบเรื่อง"),
        "{} {:?}",
        why.title,
        why.detail
    );
    assert!(why.detail[0].contains("แทร็กที่ 1"), "{:?}", why.detail);
}
