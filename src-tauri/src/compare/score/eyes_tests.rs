use super::*;

const SIZE: Size = Size {
    width: 64,
    height: 48,
};

fn sight(light: Light, deep: bool) -> Sight {
    Sight {
        size: SIZE,
        light,
        deep,
    }
}

/// ลายไล่สีที่ไม่เรียบ add คือเพิ่มความสว่างกี่ส่วนในพัน
fn dots(sight: &Sight, add: usize) -> Vec<u8> {
    let count = (SIZE.width * SIZE.height * 3) as usize;
    let value = |n: usize| (n * 7919 % 400 + 200 + add) as f64 / 1000.0;
    if sight.deep {
        let wide = (0..count).map(|n| (value(n) * 65535.0) as u16);
        wide.flat_map(u16::to_le_bytes).collect()
    } else {
        (0..count).map(|n| (value(n) * 255.0) as u8).collect()
    }
}

/// ทุกแสงทุกความละเอียด ภาพเดียวกันได้เต็ม ต่างกันแล้วแย่ลงตามลำดับ
#[test]
fn every_kind_of_picture_can_be_judged() {
    let all = [
        sight(Light::Sdr, false),
        sight(Light::Sdr, true),
        sight(Light::Pq, true),
        sight(Light::Hlg, true),
    ];
    for sight in all {
        let base = dots(&sight, 0);
        assert_eq!(base.len(), sight.bytes());
        for kind in [ScoreKind::Ssimulacra2, ScoreKind::Butteraugli] {
            let score = |add| sight.score(kind, &base, &dots(&sight, add)).unwrap();
            let (same, near, far) = (score(0), score(10), score(80));
            let ordered = if kind.low_is_good() {
                same == 0.0 && near > same && far > near
            } else {
                same == 100.0 && near < same && far < near
            };
            assert!(ordered, "{sight:?} {} {same} {near} {far}", kind.title());
        }
    }
}

/// 8 กับ 16 บิตของภาพเดียวกันได้คะแนนใกล้กัน ไม่ได้อ่านแสงคนละแบบ · ตัววัดแปลงแสงสองทางนี้คนละสูตร จึงไม่เท่ากันเป๊ะ
#[test]
fn depth_does_not_change_the_verdict() {
    let (small, deep) = (sight(Light::Sdr, false), sight(Light::Sdr, true));
    let widen = |dots: &[u8]| -> Vec<u8> {
        dots.iter()
            .flat_map(|v| (u16::from(*v) * 257).to_le_bytes())
            .collect()
    };
    let (a, b) = (dots(&small, 0), dots(&small, 40));
    for kind in [ScoreKind::Ssimulacra2, ScoreKind::Butteraugli] {
        let narrow = small.score(kind, &a, &b).unwrap();
        let wide = deep.score(kind, &widen(&a), &widen(&b)).unwrap();
        assert!(
            (narrow - wide).abs() < 0.2,
            "{} {narrow} {wide}",
            kind.title()
        );
    }
}

/// จุดที่รู้ค่าแน่ของแต่ละแสง (ST 2084 กับ BT.2408)
#[test]
fn light_curves_hit_their_known_points() {
    let nits = |v: f64| pq_light(v) * 10_000.0;
    assert!((nits(1.0) - 10_000.0).abs() < 0.5);
    assert!((nits(0.5081) - 100.0).abs() < 0.2, "{}", nits(0.5081));
    assert!((nits(0.5807) - 203.0).abs() < 0.5, "{}", nits(0.5807));
    let paper = on_display([hlg(0.75) as f32; 3])[0] * HLG_NITS;
    assert!((paper - 203.0).abs() < 1.5, "{paper}");
    assert!((srgb(0.5) - 0.2140).abs() < 0.001);
    assert_eq!((curve(Light::Sdr)[0], curve(Light::Sdr)[65535]), (0.0, 1.0));
}

/// เทากลางยังเป็นเทากลางหลังเปลี่ยนแม่สี
#[test]
fn grey_stays_grey_between_primaries() {
    for v in narrow([0.4; 3]) {
        assert!((v - 0.4).abs() < 0.001, "{v}");
    }
}
