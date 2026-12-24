use std::time::{Duration, Instant};

use super::testkit::*;
use super::*;

fn look(movies: &[Movie]) -> Worth {
    Worth::of(movies.iter(), false, &Made::default(), &Guide::of(&[]))
}

fn skipped(worth: &Worth) -> Vec<(SkipWhy, usize)> {
    worth.skipped.iter().map(|s| (s.why, s.count)).collect()
}

/// แก้หนังที่คุ้มหนึ่งเรื่องทีละอย่าง
fn with(edit: impl FnOnce(&mut Movie)) -> Movie {
    let mut m = movie("a");
    edit(&mut m);
    m
}

#[test]
fn a_big_old_film_is_worth_it() {
    let worth = look(&[movie("a")]);
    assert_eq!((worth.to.as_str(), worth.real), ("H.265", 0));
    let row = &worth.rows[0];
    // 16 GB ใน 2 ชั่วโมงคือ 17.8 Mbps หักเสียง 540 kbps
    assert_eq!(row.why, "H.264 1080p 17 Mbps");
    assert_eq!(
        (row.title.as_str(), row.path.as_str()),
        ("เรื่อง a", "D:\\หนัง\\a.mkv")
    );
    assert!(row.gain.low > row.size / 2 && row.gain.low < row.gain.high);
    assert!(row.gain.high < row.size);
    assert!(worth.skipped.is_empty());
}

/// เรื่องหนึ่งนับเหตุเดียว ลำดับ gone bad made modern unknown small
#[test]
fn every_reason_to_skip_and_their_order() {
    use SkipWhy::{Bad, Gone, Made as Done, Modern, Small, Unknown};
    let video = |text: &str| Some(text.to_string());
    let tag = || Some(crate::app::library::EncodeTag::default());
    for (what, movie, want) in [
        (
            "H.265",
            with(|m| m.video = video("1920 × 1080 H.265")),
            Modern,
        ),
        (
            "H.266",
            with(|m| m.video = video("1920 × 1080 VVC")),
            Modern,
        ),
        ("AV1", with(|m| m.video = video("3840 × 2160 AV1")), Modern),
        ("VP9", with(|m| m.video = video("1920 × 1080 VP9")), Modern),
        ("เล็ก", with(|m| m.size = 2_000_000_000), Small),
        (
            "เสียงกินเกือบหมด",
            with(|m| {
                m.size = 3_000_000_000;
                m.audio = vec![track("PCM", "5.1")];
            }),
            Small,
        ),
        ("ตรวจแล้วเสีย", with(|m| m.status = "bad".into()), Bad),
        (
            "อ่านไม่ได้",
            with(|m| {
                m.error = Some("อ่านไม่ได้".into());
                m.video = None;
            }),
            Bad,
        ),
        ("แปลงเอง", with(|m| m.encode = tag()), Done),
        ("หาไม่เจอ", with(|m| m.missing = true), Gone),
        ("ไม่รู้ความยาว", with(|m| m.duration = None), Unknown),
        ("ความยาวศูนย์", with(|m| m.duration = Some(0.0)), Unknown),
        ("ไม่รู้ภาพ", with(|m| m.video = None), Unknown),
        (
            "ไม่รู้ขนาดภาพ",
            with(|m| m.video = video("0 × 0 H.264")),
            Unknown,
        ),
        ("ไม่รู้ชนิด", with(|m| m.video = video("1920 × 1080 ")), Unknown),
        // เข้าหลายเหตุ
        (
            "หาย เสีย",
            with(|m| {
                m.missing = true;
                m.status = "bad".into();
            }),
            Gone,
        ),
        (
            "เสีย แปลงเอง",
            with(|m| {
                m.status = "bad".into();
                m.encode = tag();
            }),
            Bad,
        ),
        (
            "แปลงเอง H.265",
            with(|m| {
                m.encode = tag();
                m.video = video("1920 × 1080 H.265");
            }),
            Done,
        ),
        (
            "H.265 ไม่รู้ความยาว",
            with(|m| {
                m.video = video("1920 × 1080 H.265");
                m.duration = None;
            }),
            Modern,
        ),
        (
            "ไม่รู้ความยาว เล็ก",
            with(|m| {
                m.duration = None;
                m.size = 1;
            }),
            Unknown,
        ),
    ] {
        let worth = look(&[movie]);
        assert_eq!(skipped(&worth), [(want, 1)], "{what}");
        assert!(worth.rows.is_empty(), "{what}");
    }
}

/// ทุกเรื่องมีที่ไป คืนมากสุดขึ้นก่อน และตอบไวกว่าที่ตาเห็นว่ารอ
#[test]
fn a_whole_library_is_sorted_and_counted_at_once() {
    let formats = ["H.264", "MPEG-2", "H.265", "VC-1", "AV1"];
    let sizes = ["1920 × 1080", "1280 × 720", "3840 × 2160", "720 × 480"];
    let movies: Vec<Movie> = (0..941)
        .map(|n| {
            let mut m = movie(&n.to_string());
            m.size = 1_000_000_000 + (n * 7919 % 9973) * 4_000_000;
            m.duration = (n % 50 != 0).then_some(1300.0 + (n * 31 % 7400) as f64);
            let at = n as usize;
            m.video = Some(format!("{} {}", sizes[at % 4], formats[at % 5]));
            m.missing = n % 97 == 0;
            m
        })
        .collect();
    let started = Instant::now();
    let worth = look(&movies);
    assert!(
        started.elapsed() < Duration::from_millis(200),
        "{:?}",
        started.elapsed()
    );
    let counted: usize = worth.skipped.iter().map(|s| s.count).sum();
    assert_eq!(worth.rows.len() + counted, movies.len());
    assert!(worth.rows.len() > 100 && worth.skipped.iter().all(|s| s.count > 0));
    let middles: Vec<u64> = worth
        .rows
        .iter()
        .map(|r| r.gain.low + r.gain.high)
        .collect();
    assert!(middles.is_sorted_by(|a, b| a >= b), "{middles:?}");
    for row in &worth.rows {
        let Gain { low, high } = row.gain;
        assert!(0 < low && low < high && high < row.size, "{row:?}");
        assert!(low as f64 >= row.size as f64 * LEAST, "{row:?}");
        assert!(
            !MODERN.iter().any(|name| row.why.starts_with(name)),
            "{row:?}"
        );
    }
}

/// ภาพใหญ่กว่าเดิมสี่เท่าไม่ได้ใช้บิตสี่เท่า · หนังที่ตัดขอบดำแล้วยังเป็น 1080p
#[test]
fn reasons_read_like_people_talk() {
    for (video, size, want) in [
        ("1920 × 800 H.264", 16_000_000_000, "H.264 1080p 17 Mbps"),
        ("3840 × 2160 H.264", 60_000_000_000, "H.264 2160p 66 Mbps"),
        ("720 × 480 MPEG-2", 6_000_000_000, "MPEG-2 480p 6.1 Mbps"),
        ("1280 × 720 VC-1", 9_440_000_000, "VC-1 720p 9.9 Mbps"),
        ("1280 × 720 VC-1", 9_460_000_000, "VC-1 720p 10 Mbps"),
    ] {
        let film = with(|m| {
            m.video = Some(video.into());
            m.size = size;
        });
        assert_eq!(look(&[film]).rows[0].why, want);
    }
}

#[test]
fn the_reply_has_the_agreed_shape() {
    let worth = look(&[movie("a"), with(|m| m.missing = true)]);
    let json = serde_json::to_value(&worth).unwrap();
    let row = &json["rows"][0];
    for name in [
        "movie", "path", "title", "adult", "size", "gain", "why", "thumb",
    ] {
        assert!(row.get(name).is_some(), "{name}");
    }
    assert!(row["gain"]["low"].is_u64() && row["gain"]["high"].is_u64());
    assert_eq!(
        json["skipped"],
        serde_json::json!([{ "why": "gone", "count": 1 }])
    );
    assert_eq!((&json["to"], &json["real"]), (&"H.265".into(), &0.into()));
}
