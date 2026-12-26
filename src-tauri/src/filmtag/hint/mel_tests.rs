use super::*;

/// เสียงเดียวกับ mel-fixture.mjs
fn tone() -> Vec<f32> {
    let one = |i: usize| {
        let i = i as f64;
        let hum = (2.0 * std::f64::consts::PI * 440.0 * i / 16000.0).sin();
        (0.4 * hum * (i / 40000.0).min(1.0) + 0.2 * (i * i * 2e-6).sin() + 0.05) as f32
    };
    (0..LENGTH).map(one).collect()
}

#[test]
fn same_numbers_as_the_prototype() {
    let rows: Vec<(usize, Vec<f32>)> =
        serde_json::from_str(include_str!("mel-fixture.json")).unwrap();
    let table = Mel::new().table(&tone()).unwrap();
    assert_eq!(table.len(), FRAMES * BANDS);
    assert_eq!(rows.len(), 6);
    for (frame, want) in rows {
        let got = &table[frame * BANDS..(frame + 1) * BANDS];
        let far = got
            .iter()
            .zip(&want)
            .map(|(a, b)| (a - b).abs())
            .fold(0.0, f32::max);
        assert!(far < 2e-4, "เฟรม {frame} ต่าง {far}");
    }
}

#[test]
fn silence_is_the_lowest_value_not_a_failure() {
    let table = Mel::new().table(&vec![0.0; LENGTH]).unwrap();
    assert!(
        table
            .iter()
            .all(|v| (v - table[0]).abs() < 1e-6 && v.is_finite())
    );
}
