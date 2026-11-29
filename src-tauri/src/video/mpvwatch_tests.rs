//! เทสของ mpvwatch.rs (BUGS ข้อ 170 ขั้น 2) · ส่วนที่เล่นจริงต้องลองบนคอม Windows
use super::*;

#[test]
fn image_subs_by_codec() {
    for c in ["hdmv_pgs_subtitle", "dvd_subtitle", "dvb_subtitle"] { assert!(image_codec(c), "{c}"); }
    for c in ["subrip", "ass", "webvtt", "mov_text", ""] { assert!(!image_codec(c), "{c}"); }
}
