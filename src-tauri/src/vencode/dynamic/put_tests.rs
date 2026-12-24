use super::*;

#[test]
fn levels_match_the_table_players_check() {
    for (w, h, fps, want) in [
        (1280, 720, 23.976, 1),
        (1920, 1080, 23.976, 3),
        (1920, 804, 24.0, 3),
        (1920, 1080, 59.94, 5),
        (3840, 2160, 23.976, 6),
        (3840, 1608, 24.0, 6),
        (3840, 2160, 29.97, 7),
        (3840, 2160, 50.0, 9),
        (3840, 2160, 119.88, 10),
        (7680, 4320, 60.0, 12),
        (7680, 4320, 240.0, 13),
    ] {
        assert_eq!(level(w, h, fps), want, "{w}×{h} {fps}");
    }
}

/// โปรไฟล์ 8 ระดับ 6 ภาพพื้น HDR10 ตามตัวอย่างในเอกสารของ Dolby
#[test]
fn the_badge_is_written_bit_by_bit() {
    let dv = |profile, compat| Dovi {
        profile,
        compat,
        convert: false,
    };
    let b = badge(dv(8, 1), 6);
    assert_eq!(b.len(), 32);
    assert_eq!(
        b[..13],
        [0, 0, 0, 32, b'd', b'v', b'v', b'C', 1, 0, 0x10, 0x35, 0x10]
    );
    assert!(b[13..].iter().all(|x| *x == 0));
    assert_eq!(&badge(dv(5, 0), 6)[4..8], b"dvcC");
    assert_eq!(&badge(dv(10, 4), 6)[4..8], b"dvvC");
}
