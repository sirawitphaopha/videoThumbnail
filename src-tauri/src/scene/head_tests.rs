use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::{X264, numbered};

const PATIENT: Duration = Duration::from_secs(120);

#[test]
fn the_start_the_length_and_the_sound_are_read() {
    let dir = TempDir::new("head");
    let more = format!("{X264} -output_ts_offset 5");
    let film = numbered(dir.path(), "a.mp4", "", &more);
    let head = head_of(&tools(), &film, PATIENT).unwrap();
    assert_eq!((head.start, head.sound), (5.0, false));
    assert!((head.duration - 3.0).abs() < 0.05, "{}", head.duration);
    let whole = crate::app::testkit::movie(dir.path(), "b.mkv");
    assert!(head_of(&tools(), &whole, PATIENT).unwrap().sound);
}

#[test]
fn a_replaced_file_is_read_again() {
    let dir = TempDir::new("head-new");
    let film = numbered(dir.path(), "a.mkv", "", X264);
    let first = head_of(&tools(), &film, PATIENT).unwrap();
    let other = numbered(dir.path(), "b.mkv", ",setpts=2*PTS", X264);
    std::fs::copy(other, &film).unwrap();
    let second = head_of(&tools(), &film, PATIENT).unwrap();
    assert!(second.duration > first.duration + 2.0, "{second:?}");
}

#[test]
fn a_file_that_is_not_a_film_says_why_and_is_not_remembered() {
    let dir = TempDir::new("head-text");
    let film = dir.path().join("a.mkv");
    std::fs::write(&film, "ไม่ใช่หนัง").unwrap();
    assert!(matches!(
        head_of(&tools(), &film, PATIENT),
        Err(Miss::Broken(_))
    ));
    assert_eq!(head_of(&tools(), &film, Duration::ZERO), Err(Miss::Slow));
}

#[test]
fn a_file_that_does_not_tell_counts_from_zero() {
    let head = parse(&serde_json::json!({ "format": { "start_time": "N/A" }, "streams": [] }));
    assert_eq!((head.start, head.duration, head.sound), (0.0, 0.0, false));
}
