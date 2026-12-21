//! เทสภาพสรุปทั้งเรื่อง (AUDIT-2026-12-12 ข้อ 85 · BUGS ข้อ 482.10)
use super::sheet::*;

#[test]
fn shots_spread_evenly_and_skip_first_and_last_frame() {
    let t = shot_times(1600.0, 16);
    assert_eq!(t.len(), 16);
    assert!(
        (t[0] - 50.0).abs() < 1e-9 && (t[15] - 1550.0).abs() < 1e-9,
        "{:?}",
        (t[0], t[15])
    );
    assert!(
        t.windows(2).all(|w| (w[1] - w[0] - 100.0).abs() < 1e-9),
        "ห่างเท่ากัน"
    );
    assert!(
        shot_times(0.0, 16).is_empty()
            && shot_times(f64::NAN, 4).is_empty()
            && shot_times(100.0, 0).is_empty()
    );
    assert_eq!(
        shot_times(100.0, 1000).len(),
        MAX_SHOTS as usize,
        "ไม่เกินเพดาน"
    );
}

#[test]
fn file_name_has_grid_and_counts_up() {
    assert_eq!(
        sheet_name("Shin Godzilla (2016)", 4, 4, "png", 1),
        "Shin Godzilla (2016) ภาพสรุป 4x4.png"
    );
    assert_eq!(sheet_name("x", 5, 6, "jpg", 2), "x ภาพสรุป 5x6 (2).jpg");
}
