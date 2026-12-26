use super::*;
use crate::app::testkit::TempDir;
use crate::compare::testkit::{ROUGH, film, lively, remade, with_tool};

const FILM: f64 = 1.0 / 24.0;

fn found(base: &std::path::Path, other: &std::path::Path, at: f64) -> Match {
    let (base, other) = (film(base), film(other));
    with_tool(|tool| find(tool, &base, &other, at)).unwrap()
}

/// ทุกแบบที่ไฟล์ของเจ้าอื่นต่างจากต้นฉบับ ทำจากหนังเรื่องเดียวกัน ระยะที่ถูกรู้จากวิธีทำ
#[test]
fn copies_of_the_film_are_found() {
    let dir = TempDir::new("cmp-link");
    let base = lively(dir.path(), "main.mkv", 40);
    let trim = |n: u32| format!("trim=start_frame={n},setpts=PTS-STARTPTS");
    let copies: [(&str, String, &str, f64); 7] = [
        ("same.mkv", "null".into(), ROUGH, 0.0),
        ("head.mkv", trim(37), ROUGH, 37.0 * FILM),
        // ไกลกว่ารอบแรกที่หา ต้องหาด้วยเฟรมหลัก
        ("far.mkv", trim(250), ROUGH, 250.0 * FILM),
        (
            "rate.mkv",
            "settb=1/24,setpts=N,fps=30000/1001:round=near,scale=214:120".into(),
            ROUGH,
            0.0,
        ),
        (
            "graded.mp4",
            format!("{},eq=contrast=0.8:brightness=0.06,scale=640:360", trim(37)),
            ROUGH,
            37.0 * FILM,
        ),
        // หัวเรื่องของเจ้าอื่นยาวกว่า ระยะติดลบ
        (
            "logo.mkv",
            "tpad=start=60:start_mode=add:color=gray".into(),
            ROUGH,
            -60.0 * FILM,
        ),
        (
            "stream.ts",
            trim(37),
            "-c:v libx264 -preset veryfast -crf 30 -g 48 -pix_fmt yuv420p -output_ts_offset 9",
            37.0 * FILM,
        ),
    ];
    for (name, graph, how, offset) in copies {
        let copy = remade(&base, name, &graph, how);
        let got = found(&base, &copy, 14.0);
        assert_eq!(got.sure, Sure::Matched, "{name} {got:?}");
        assert!(
            (got.offset - offset).abs() < 0.002,
            "{name} {got:?} ต้องได้ {offset}"
        );
        assert!(got.score > 0.9 && got.why.is_none(), "{name} {got:?}");
    }
}

/// ต้นฉบับมีขอบดำ ไฟล์ที่แปลงตัดออกแล้ว
#[test]
fn a_copy_without_black_bars_is_found() {
    let dir = TempDir::new("cmp-bars");
    let plain = lively(dir.path(), "plain.mkv", 24);
    let base = remade(&plain, "main.mkv", "crop=320:134,pad=320:180:0:23", ROUGH);
    let copy = remade(
        &plain,
        "copy.mkv",
        "crop=320:134,trim=start_frame=30,setpts=PTS-STARTPTS",
        ROUGH,
    );
    let got = found(&base, &copy, 9.0);
    assert_eq!(got.sure, Sure::Matched, "{got:?}");
    assert!((got.offset - 30.0 * FILM).abs() < 0.002, "{got:?}");
}

/// คลิปสั้นที่ตัดมาจากกลางเรื่อง อยู่ตรงไหนก็หาเจอ แม้ผู้ใช้ดูต้นเรื่องอยู่
#[test]
fn a_short_clip_is_found_anywhere() {
    let dir = TempDir::new("cmp-clip");
    let base = lively(dir.path(), "main.mkv", 40);
    let graph = "trim=start_frame=500:end_frame=740,setpts=PTS-STARTPTS";
    let clip = remade(&base, "clip.mkv", graph, ROUGH);
    let got = found(&base, &clip, 1.0);
    assert_eq!(got.sure, Sure::Matched, "{got:?}");
    assert!((got.offset - 500.0 * FILM).abs() < 0.002, "{got:?}");
}

/// อ่านทีละช่วงได้เฟรมหลักชุดเดียวกับอ่านทั้งเรื่อง ไม่ขาดไม่ซ้ำตรงรอยต่อ แม้รอยต่อตกบนเฟรมหลักพอดี
#[test]
fn key_frames_read_in_pieces_are_the_same_ones() {
    let dir = TempDir::new("cmp-pieces");
    let main = lively(dir.path(), "main.mkv", 24);
    let late = remade(
        &main,
        "late.ts",
        "null",
        "-c:v libx264 -preset veryfast -g 48 -pix_fmt yuv420p -output_ts_offset 9",
    );
    for path in [main, late] {
        let film = film(&path);
        with_tool(|tool| {
            let hunt = Hunt {
                tool,
                needle: &film,
                hay: &film,
            };
            let whole = hunt.keys([0.0, 24.0], 100.0).unwrap();
            assert!(whole.len() >= 12, "{}", whole.len());
            for piece in [4.0, 5.3, 11.0] {
                let parts = hunt.keys([0.0, 24.0], piece).unwrap();
                let times = |all: &[Small]| -> Vec<f64> { all.iter().map(|f| f.at).collect() };
                assert_eq!(
                    parts.len(),
                    whole.len(),
                    "ช่วงละ {piece} {:?}",
                    times(&parts)
                );
                let near =
                    |(a, b): (&Small, &Small)| (a.at - b.at).abs() < 0.002 && moved(a, b) < 1.0;
                assert!(parts.iter().zip(&whole).all(near), "ช่วงละ {piece}");
            }
        });
    }
}

/// 🔴 จับไม่ได้ต้องบอกว่าไม่ได้ พร้อมเหตุผลที่ตรงกับเรื่อง
#[test]
fn never_guesses() {
    let dir = TempDir::new("cmp-none");
    let base = lively(dir.path(), "main.mkv", 40);
    let still = remade(
        &base,
        "still.mkv",
        "trim=end_frame=1,loop=479:1,setpts=N/24/TB",
        ROUGH,
    );
    let still_copy = remade(
        &still,
        "still2.mkv",
        "trim=start_frame=20,setpts=PTS-STARTPTS",
        ROUGH,
    );
    let other = dir.path().join("other.mkv");
    crate::scene::testkit::ffmpeg(
        &format!("-f lavfi -i testsrc2=s=320x180:r=24:d=30 {ROUGH}"),
        &other,
    );
    // กลางเรื่องหายไปสี่วินาที ต้นเรื่องกับท้ายเรื่องห่างกันไม่เท่ากัน
    let recut = remade(
        &base,
        "recut.mkv",
        "select='not(between(n,440,535))',setpts=N/24/TB",
        ROUGH,
    );
    let pal = remade(&base, "pal.mkv", "setpts=N/25/TB,fps=25", ROUGH);
    for (base, other, why) in [
        (&base, &other, "หาภาพที่เหมือนกันไม่เจอ"),
        (&still, &still_copy, "นิ่งเกินไป"),
        (&base, &recut, "คนละฉบับตัดต่อ"),
        (&base, &pal, "คนละความเร็ว"),
    ] {
        let got = found(base, other, 10.0);
        assert_eq!((got.sure, got.offset), (Sure::None, 0.0), "{got:?}");
        assert!(
            got.why.as_deref().unwrap_or("").contains(why),
            "{why} {got:?}"
        );
    }
}

#[test]
fn a_new_request_stops_the_old_one() {
    let dir = TempDir::new("cmp-stop");
    let path = lively(dir.path(), "main.mkv", 12);
    let own = film(&path);
    let tools = crate::app::testkit::tools();
    let tool = Tool {
        dir: &tools,
        stop: &|| true,
        hurry: true,
    };
    assert_eq!(find(&tool, &own, &own, 0.0), Err(Miss::Stopped));
}

#[test]
fn json_has_a_reason_only_when_not_found() {
    let json = |m: Match| serde_json::to_value(m).unwrap();
    let ok = Match {
        offset: 1.5,
        score: 0.98,
        sure: Sure::Matched,
        why: None,
    };
    assert_eq!(
        json(ok),
        serde_json::json!({ "offset": 1.5, "score": 0.98, "sure": "matched" })
    );
    assert_eq!(
        json(Match::none(0.314_15, "เหตุผล".into())),
        serde_json::json!({ "offset": 0.0, "score": 0.314, "sure": "none", "why": "เหตุผล" })
    );
}
