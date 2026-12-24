use super::*;

const LINES: &str =
    "pts_time=1.483000|flags=K__\npts_time=1.650000|flags=___\r\npts_time=1.566000|flags=___\n";

#[test]
fn times_count_from_the_start_of_the_file() {
    let read = parse(LINES, 1.4, None);
    let near = |a: f64, b: f64| (a - b).abs() < 1e-9;
    assert_eq!(read.packets.len(), 3);
    assert!(near(read.packets[0].at, 0.083) && read.packets[0].key);
    assert!(near(read.packets[1].at, 0.25) && !read.packets[1].key);
    assert_eq!((read.seen, read.untimed), (None, false));
}

#[test]
fn knows_whether_the_film_ended_first() {
    // ขอถึงวินาทีที่ 0.3 หยุดเพราะถึงเวลา ขอถึงวินาทีที่ 9 หมดไฟล์ก่อน
    assert_eq!(parse(LINES, 1.4, Some(0.3)).seen, Some(0.3));
    assert_eq!(parse(LINES, 1.4, Some(9.0)).seen, None);
}

#[test]
fn a_frame_the_player_drops_is_not_a_frame_and_one_without_a_time_is_noticed() {
    let read = parse(
        "pts_time=0.0|flags=KD_\npts_time=0.04|flags=K__\n",
        0.0,
        None,
    );
    assert_eq!(read.packets.len(), 1);
    assert!(!read.untimed);
    let read = parse(
        "pts_time=N/A|flags=K__\npts_time=0.04|flags=___\n",
        0.0,
        None,
    );
    assert!(read.untimed);
}
