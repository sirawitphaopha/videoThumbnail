//! ปรับภาพกับเครื่องยนต์จริงทั้งงาน จำนวนเฟรม เวลา ขนาดภาพ และขนาดไฟล์ที่คาด (BUGS ข้อ 1074)
use std::path::Path;

use super::picture::Borders;
use super::picture_kit::*;
use super::size;
use super::source::SourceInfo;
use super::testkit::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::run_tool_timeout;

/// คืนฟิล์มแล้วได้เฟรมเดิมครบทุกเฟรม ตรงทุกจุด ทั้ง 8 และ 10 บิต ครึ่งบนและครึ่งล่างมาก่อน หนังและอนิเมะ
#[test]
fn film_comes_back_frame_for_frame() {
    let dir = TempDir::new("venc-ivtc");
    for pix in ["yuv420p", "yuv420p10le"] {
        let film = ffv1(
            dir.path(),
            &format!("{pix}.mkv"),
            &format!("{FILM},format={pix}"),
        );
        let want = frame_hashes(&film);
        assert_eq!(want.len(), 96);
        for (first, field) in [("top", "tff"), ("bottom", "bff")] {
            let src = telecined(dir.path(), &film, first, field);
            assert_eq!(frame_hashes(&src).len(), 120);
            for kind in ["ivtc", "ivtcAnime"] {
                let out = TempDir::new("venc-out");
                let (r, info) = made(&exact(
                    &src,
                    out.path(),
                    &format!(r#"{{ "scan": "{kind}" }}"#),
                ));
                assert_eq!(r.frames, 96, "{pix} {field} {kind}");
                assert_eq!(
                    frame_hashes(Path::new(&r.path)),
                    want,
                    "{pix} {field} {kind}"
                );
                assert!(
                    (info.video.fps - 23.976).abs() < 0.001,
                    "{}",
                    info.video.fps
                );
                assert!(!info.video.vfr && !info.video.interlaced());
            }
        }
    }
}

/// ลดเฟรมเรตลงตัว เว้นเท่ากันทุกเฟรม เดิมภาพกระโดด 3 1 2 3 เพราะเวลาในไฟล์ปัดเป็นมิลลิวินาที (BUGS ข้อ 1132)
#[test]
fn a_whole_share_of_the_frames_is_evenly_spaced() {
    let dir = TempDir::new("venc-share");
    let film = ffv1(dir.path(), "ต้น.mkv", FILM);
    let all = frame_hashes(&film);
    for (value, step) in [("12000/1001", 2), ("8000/1001", 3), ("6000/1001", 4)] {
        for mode in ["cfr", "cap"] {
            let out = TempDir::new("venc-out");
            let rule = format!(r#"{{ "fps": {{ "mode": "{mode}", "value": "{value}" }} }}"#);
            let (r, _) = made(&exact(&film, out.path(), &rule));
            let kept = frame_hashes(Path::new(&r.path));
            let spots = kept
                .iter()
                .map(|k| all.iter().position(|a| a == k).unwrap());
            let spots: Vec<usize> = spots.collect();
            assert!(
                spots.len() >= all.len() / step - 1,
                "{mode} {value} {spots:?}"
            );
            assert!(
                spots.windows(2).all(|w| w[1] - w[0] == step),
                "{mode} {value} {spots:?}"
            );
        }
    }
}

/// ต้นฉบับจริงถูกบีบมาแล้ว เฟรมซ้ำไม่เหมือนกันเป๊ะ และมีฉากตัดกลางรอบห้าเฟรม
/// ทุกเฟรมต้องเป็นเฟรมที่ถูก เฟรมแรกไม่หาย และไม่มีเฟรมไหนเป็นสองภาพปนกัน
#[test]
fn compressed_film_with_cuts_keeps_every_frame() {
    let dir = TempDir::new("venc-cuts");
    let cuts = "geq=lum='if(mod(floor(N/11),2),lum(X,Y),251-lum(X,Y))':cb='cb(X,Y)':cr='cr(X,Y)'";
    for pix in ["yuv420p", "yuv420p10le"] {
        let film = ffv1(
            dir.path(),
            "film.mkv",
            &format!("{FILM},{cuts},noise=alls=12:allf=t:all_seed=3,format={pix}"),
        );
        let tele = telecined(dir.path(), &film, "top", "tff");
        let src = dir.path().join("dvd.mkv");
        ffmpeg(
            "-i @ -c:v libx264 -crf 22 -flags +ilme+ildct -g 24",
            &[&tele],
            &src,
        );
        let want = grays(&film);
        for kind in ["ivtc", "ivtcAnime"] {
            let (r, _) = made(&exact(
                &src,
                dir.path(),
                &format!(r#"{{ "scan": "{kind}" }}"#),
            ));
            let got = grays(Path::new(&r.path));
            assert_eq!(got.len(), want.len());
            for (i, frame) in got.iter().enumerate() {
                let around = i.saturating_sub(2)..(i + 3).min(want.len());
                let near = around
                    .map(|j| (far(frame, &want[j]), j))
                    .min_by(|a, b| a.0.total_cmp(&b.0));
                let (off, j) = near.unwrap();
                assert!(
                    j == i && off < 12.0,
                    "{pix} {kind} เฟรม {i} เหมือนเฟรม {j} ต่าง {off}"
                );
            }
        }
    }
}

/// ทุกเฟรมเป็นแผ่นความสว่าง
fn grays(file: &Path) -> Vec<Vec<u8>> {
    let args = [
        "-v",
        "error",
        "-i",
        &file.to_string_lossy(),
        "-map",
        "0:V:0",
        "-fps_mode",
        "passthrough",
        "-pix_fmt",
        "gray",
        "-f",
        "rawvideo",
        "-",
    ];
    let out = run_tool_timeout(&tools(), "ffmpeg", args, PATIENCE).unwrap();
    let (frames, _) = out.stdout.as_chunks::<{ 320 * 180 }>();
    frames.iter().map(|f| f.to_vec()).collect()
}

/// ต่างกันเฉลี่ยกี่ระดับ
fn far(a: &[u8], b: &[u8]) -> f64 {
    a.iter()
        .zip(b)
        .map(|(x, y)| f64::from(x.abs_diff(*y)))
        .sum::<f64>()
        / a.len() as f64
}

/// ทุกกล่องที่เก็บเฟรมเรตคนละแบบ ความยาวเท่าเดิมและเสียงยังตรง
#[test]
fn restored_film_fits_every_container() {
    let dir = TempDir::new("venc-boxes");
    let film = ffv1(dir.path(), "film.mkv", FILM);
    let bare = telecined(dir.path(), &film, "top", "tff");
    let src = dir.path().join("เสียง.mkv");
    ffmpeg(
        "-i @ -f lavfi -i sine=f=440:d=4:r=48000 -map 0 -map 1 -c:v copy -c:a flac",
        &[&bare],
        &src,
    );
    for (encoder, container) in [
        ("x264", "mp4"),
        ("x265", "mkv"),
        ("mpeg2", "ts"),
        ("xvid", "avi"),
        ("dnxhr", "mxf"),
    ] {
        let mut j = job(&src, dir.path(), encoder, container);
        let (mode, crf) = rate_mode(encoder);
        (j.spec.video.rate.mode, j.spec.video.rate.crf) = (mode.into(), crf);
        j.spec.audio.mode = "none".into();
        j.spec.picture.filters = set(r#"{ "scan": "ivtc" }"#);
        let (r, info) = made(&j);
        assert_eq!(r.frames, 96, "{encoder} {container}");
        assert!(
            (info.duration - 4.0).abs() < 0.1,
            "{container} {}",
            info.duration
        );
    }
}

#[test]
fn deinterlacing_gives_one_or_two_frames_for_each() {
    let dir = TempDir::new("venc-deint");
    let src = ffv1(
        dir.path(),
        "tv.mkv",
        &format!("{TV},format=yuv420p,tinterlace=interleave_top,setfield=tff"),
    );
    let bob = ffv1(dir.path(), "full.mkv", &format!("{TV},format=yuv420p"));
    assert_eq!(
        (frame_hashes(&src).len(), frame_hashes(&bob).len()),
        (60, 120)
    );
    for deint in ["bwdif", "yadif"] {
        let run = |more: &str| {
            let out = TempDir::new("venc-out");
            let (r, info) = made(&exact(
                &src,
                out.path(),
                &format!(r#"{{ "scan": "deint", "deint": "{deint}"{more} }}"#),
            ));
            assert!(
                !info.video.interlaced(),
                "{deint} {}",
                info.video.field_order
            );
            (r.frames, info.video.fps.round())
        };
        assert_eq!(run(""), (60, 30.0));
        assert_eq!(run(r#", "double": true"#), (120, 60.0));
        assert_eq!(run(r#", "onlyMarked": true"#), (60, 30.0));
    }
}

/// ลบเฟรมซ้ำแล้วยาวเท่าเดิม เรียงเดิม ไม่มีภาพใหม่ที่ไม่มีในต้นฉบับ
#[test]
fn dropping_repeats_keeps_time_and_invents_nothing() {
    let dir = TempDir::new("venc-dedup");
    for pix in ["yuv420p", "yuv420p10le"] {
        let src = ffv1(
            dir.path(),
            &format!("{pix}.mkv"),
            &format!("testsrc2=s=320x180:r=8:d=4,format={pix},fps=24"),
        );
        let all = frame_hashes(&src);
        assert_eq!(all.len(), 96);
        let (r, info) = made(&exact(&src, dir.path(), r#"{ "dedup": true }"#));
        let kept = frame_hashes(Path::new(&r.path));
        assert_eq!(kept.len(), 32, "{pix}");
        let mut unique = all.clone();
        unique.dedup();
        assert_eq!(kept, unique, "{pix} เฟรมที่เหลือต้องเป็นเฟรมเดิมตามลำดับ");
        assert!(
            (info.duration - 4.0).abs() < 0.15,
            "{pix} {}",
            info.duration
        );
        // เฟรมสุดท้ายที่เหลือขึ้นตรงเวลาเดิม
        let last = super::timing::last_shown(&tools(), Path::new(&r.path), info.duration)
            .unwrap()
            .unwrap();
        assert!((last - 93.0 / 24.0).abs() < 0.002, "{pix} {last}");
    }
    // กล่องที่เก็บช่องว่างไม่ได้ เติมกลับจนครบ เสียงไม่เลื่อน
    let src = dir.path().join("yuv420p.mkv");
    let mut j = job(&src, dir.path(), "xvid", "avi");
    j.spec.picture.filters = set(r#"{ "dedup": true }"#);
    assert!((94..=96).contains(&made(&j).0.frames));
}

#[test]
fn chosen_frame_rates_are_really_used() {
    let dir = TempDir::new("venc-fps");
    let src = ffv1(dir.path(), "a.mkv", "testsrc2=s=160x96:r=48:d=2");
    for (mode, value, frames, fps) in [
        ("cfr", "25", 50, 25.0),
        ("cfr", "24000/1001", 48, 23.976),
        ("cap", "24", 48, 24.0),
        ("cap", "60", 96, 48.0),
        ("smooth", "96", 189, 96.0),
    ] {
        let (r, info) = made(&exact(
            &src,
            dir.path(),
            &format!(r#"{{ "fps": {{ "mode": "{mode}", "value": "{value}" }} }}"#),
        ));
        assert!(
            r.frames.abs_diff(frames) <= 1,
            "{mode} {value} ได้ {}",
            r.frames
        );
        assert!(
            (info.video.fps - fps).abs() < 0.01,
            "{mode} {value} {}",
            info.video.fps
        );
        assert!(
            (info.duration - 2.0).abs() < 0.1,
            "{mode} {value} {}",
            info.duration
        );
    }
}

/// คาดขนาดของงานที่ตัดขอบ เปลี่ยนเฟรมเรต และฝังซับ ต้องใกล้ไฟล์จริง
#[test]
fn estimates_include_the_filters() {
    let dir = TempDir::new("venc-guess");
    let film = ffv1(
        dir.path(),
        "film.mkv",
        "testsrc2=s=320x180:r=24000/1001:d=32,gblur=1.2",
    );
    let src = telecined(dir.path(), &film, "top", "tff");
    let mut j = job(&src, dir.path(), "x264", "mkv");
    j.spec.picture.filters = set(r#"{ "scan": "ivtc", "fadeOut": 1 }"#);
    j.crop = Some(Borders {
        top: 40,
        bottom: 40,
        left: 0,
        right: 0,
    });
    let guess = with_ctx(&dir, &|| false, |cx| size::estimate(&j, cx)).unwrap();
    let (r, info) = made(&j);
    assert_eq!((info.video.width, info.video.height), (320, 100));
    let off = guess.bytes as f64 / r.size as f64;
    assert!(
        (0.7..1.4).contains(&off),
        "คาด {} จริง {}",
        guess.bytes,
        r.size
    );
}

/// ดีวีดีจุดไม่จัตุรัส ตัดขอบแล้วป้ายสัดส่วนยังอยู่ ย่อแล้วจุดเป็นจัตุรัส
#[test]
fn dvd_pixels_keep_their_shape() {
    let dir = TempDir::new("venc-dvd");
    let src = ffv1(
        dir.path(),
        "dvd.mkv",
        "testsrc2=s=720x480:r=24:d=1,setsar=32/27",
    );
    let run = |short: u32| -> SourceInfo {
        let mut j = job(&src, dir.path(), "x264", "mkv");
        j.crop = Some(Borders {
            top: 60,
            bottom: 60,
            left: 0,
            right: 0,
        });
        j.spec.picture.short = short;
        made(&j).1
    };
    let cut = run(0).video;
    assert_eq!(
        (cut.width, cut.height, cut.sar.as_str()),
        (720, 360, "32:27")
    );
    let small = run(240).video;
    assert_eq!(
        (small.width, small.height, small.sar.as_str()),
        (568, 240, "1:1")
    );
}
