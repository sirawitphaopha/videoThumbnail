use super::super::side::Take;
use super::*;

fn ready(seconds: f64, width: u32, height: u32) -> Ready {
    let size = super::super::super::Size { width, height };
    let side = Side {
        input: vec![],
        stream: "V:0".into(),
        graph: String::new(),
        size,
        sar: 1.0,
        paint: super::super::Paint::screen(),
        named: true,
        deep: false,
        beat: 1.0 / 24.0,
        zero: 0.0,
    };
    let level = Level::new(&side, &side, None).unwrap();
    Ready {
        base: side.clone(),
        film: side,
        level,
        from: 0.0,
        seconds,
    }
}

/// คลิปสั้นวัดครบทุกเฟรม หนังสองชั่วโมงวัดราวสองพันสี่ร้อยเฟรม 4K วัดน้อยลงตามจำนวนจุดภาพ
#[test]
fn long_films_are_sampled() {
    let kind = ScoreKind::Ssimulacra2;
    assert_eq!(every(kind, &ready(60.0, 1920, 1080)), 1);
    let film = ready(7200.0, 1920, 1080);
    assert_eq!(every(kind, &film), 72);
    assert_eq!(every(kind, &ready(7200.0, 3840, 2160)), 288);
    assert_eq!(
        every(kind, &ready(7200.0, 720, 480)),
        72,
        "ภาพเล็กไม่ได้ทำให้ถอดเร็วขึ้นมาก"
    );
    assert_eq!(every(ScoreKind::Vmaf, &film), 5);
    assert_eq!(every(ScoreKind::Xpsnr, &film), 9);
    assert_eq!(Take::one_in(5).run, 1);
}

/// ฉากสี่วินาทีของห้องลองค่า 1080p วัด 32 เฟรม 4K วัดหนึ่งในสี่ของนั้น ฉากสั้นหรือภาพเล็กวัดเท่าที่มี
#[test]
fn a_scene_keeps_to_its_budget() {
    let size = |width, height| super::super::super::Size { width, height };
    assert_eq!(one_in(96.0, size(1920, 1080), 32.0), 3);
    assert_eq!(one_in(96.0, size(3840, 2160), 32.0), 12);
    assert_eq!(one_in(96.0, size(320, 180), 32.0), 3);
    assert_eq!(one_in(24.0, size(1920, 1080), 32.0), 1);
}
