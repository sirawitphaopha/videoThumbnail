use super::*;

#[test]
fn pictures_find_their_level() {
    let hd = (1920, 1080);
    let uhd = (3840, 2160);
    for (codec, size, fps, want) in [
        ("h264", hd, 23.976, "4"),
        ("h264", hd, 30.0, "4"),
        ("h264", hd, 60.0, "4.2"),
        ("h264", (1280, 720), 60.0, "3.2"),
        ("h264", uhd, 24.0, "5.1"),
        ("h264", uhd, 60.0, "5.2"),
        ("hevc", hd, 24.0, "4"),
        ("hevc", hd, 60.0, "4.1"),
        ("hevc", uhd, 30.0, "5"),
        ("hevc", uhd, 60.0, "5.1"),
        ("hevc", uhd, 120.0, "5.2"),
        ("av1", uhd, 60.0, "5.1"),
        ("vp9", uhd, 60.0, "5.1"),
    ] {
        assert_eq!(
            lowest(codec, size, fps),
            Some(want),
            "{codec} {size:?} {fps}"
        );
    }
    assert_eq!(lowest("h264", (16_000, 16_000), 24.0), None);
    assert_eq!(lowest("prores", hd, 24.0), None);
}

#[test]
fn reference_frames_follow_the_room_of_the_level() {
    assert_eq!(most_refs("h264", "4.1", (1920, 1080)), Some(4));
    assert_eq!(most_refs("h264", "4.1", (1280, 720)), Some(9));
    assert_eq!(most_refs("h264", "4.1", (720, 480)), Some(16));
    assert_eq!(most_refs("hevc", "4.1", (1920, 1080)), Some(5));
    assert_eq!(most_refs("hevc", "5.1", (1920, 1080)), Some(15));
    assert_eq!(most_refs("av1", "5.1", (1920, 1080)), None);
}

#[test]
fn levels_read_every_way_of_writing() {
    assert_eq!(number("41"), Some(4.1));
    assert_eq!(number(" 5.1 "), Some(5.1));
    assert_eq!(number("6"), Some(6.0));
    for none in ["", "auto", "0", "1b", "NaN", "-1"] {
        assert_eq!(number(none), None, "{none}");
    }
    assert_eq!(most_kbps("h264", "41"), Some(62_500));
    assert_eq!(most_kbps("av1", "5.1"), None);
}
