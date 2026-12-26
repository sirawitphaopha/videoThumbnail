//! เทสนับเฟรมทั้งไฟล์ (BUGS ข้อ 1235)
use std::path::PathBuf;

use super::super::testkit::clip;
use super::*;
use crate::app::testkit::{TempDir, tools};

fn with<T>(stop: bool, ask: impl Fn(&Ctx, &Path) -> T) -> T {
    let dir = TempDir::new("venc-count");
    let film: PathBuf = clip(dir.path(), "ก.mkv", "yuv420p");
    let cx = Ctx {
        tools: &tools(),
        work: dir.path(),
        user_encoders: dir.path(),
        priority: "normal",
        expect: None,
        stop: &|| stop,
        emit: &|_| {},
    };
    ask(&cx, &film)
}

#[test]
fn a_whole_film_is_counted() {
    assert_eq!(with(false, frames), Ok(48));
    assert_eq!(with(false, times), Ok(48));
    let fps = with(false, peak).unwrap().unwrap();
    assert!((23.0..25.5).contains(&fps), "{fps}");
}

/// กดหยุดระหว่างนับ ไม่รอจนอ่านจบ และไม่กลายเป็นไฟล์เสีย
#[test]
fn stopping_while_counting_stops() {
    assert_eq!(with(true, frames), Err(Miss::Stopped));
    assert_eq!(with(true, times), Err(Miss::Stopped));
    assert_eq!(with(true, peak), Err(Miss::Stopped));
}

#[test]
fn a_file_that_is_not_a_film_says_why() {
    let said = with(false, |cx, film| {
        std::fs::write(film, "ไม่ใช่หนัง").unwrap();
        [frames(cx, film), times(cx, film)]
    });
    for one in said {
        assert!(matches!(one, Err(Miss::Failed(_))), "{one:?}");
    }
}
