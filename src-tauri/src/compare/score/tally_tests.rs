use super::*;

fn spots(values: &[f64]) -> Vec<Spot> {
    let one = |(n, value): (usize, &f64)| Spot {
        at: n as f64 * 0.5,
        value: *value,
    };
    values.iter().enumerate().map(one).collect()
}

/// ร้อยละหนึ่งของ 300 เฟรมคือสามเฟรมที่แย่สุดเฉลี่ยกัน ไม่ใช่ค่าของเฟรมที่สาม
#[test]
fn low1_averages_the_worst_hundredth() {
    let mut values = vec![90.0; 300];
    (values[10], values[100], values[200]) = (30.0, 60.0, 45.0);
    let score = Score::of(ScoreKind::Ssimulacra2, &spots(&values), vec![]);
    assert_eq!(score.low1, Some(45.0));
    assert_eq!(score.min, Some(30.0));
    assert_eq!(score.mean, Some(89.55));
    assert_eq!(score.frames, 300);
    let few = Score::of(ScoreKind::Vmaf, &spots(&[80.0, 70.0, 90.0]), vec![]);
    assert_eq!(few.low1, Some(70.0), "ไม่ถึงร้อยเฟรมใช้เฟรมที่แย่สุดเฟรมเดียว");
    values.push(90.0);
    let more = Score::of(ScoreKind::Ssimulacra2, &spots(&values), vec![]);
    assert_eq!(more.low1, Some(56.25), "301 เฟรมปัดขึ้นเป็นสี่เฟรม");
}

/// Butteraugli เลขมากคือแย่ ทุกช่องต้องอยู่ด้านที่แย่
#[test]
fn butteraugli_is_not_upside_down() {
    let values = [0.5, 3.0, 1.0, 2.0];
    let score = Score::of(ScoreKind::Butteraugli, &spots(&values), vec![]);
    assert_eq!((score.min, score.low1), (Some(3.0), Some(3.0)));
    let found: Vec<f64> = score.worst.iter().map(|s| s.value).collect();
    assert_eq!(found, [3.0, 2.0], "0.5 กับ 1.0 ห่างจากจุดที่เลือกแล้วครึ่งวินาที");
    let same = Score::of(ScoreKind::Vmaf, &spots(&values), vec![]);
    assert_eq!(same.min, Some(0.5));
    assert_eq!(
        points(ScoreKind::Butteraugli, &spots(&values), 2),
        [[0.5, 3.0], [1.5, 2.0]]
    );
    assert_eq!(
        points(ScoreKind::Vmaf, &spots(&values), 2),
        [[0.0, 0.5], [1.0, 1.0]]
    );
}

/// จุดที่แย่สุดเรียงจากแย่สุด ห่างกันอย่างน้อยหนึ่งวินาที ไม่เกินห้าจุด
#[test]
fn worst_spots_are_apart() {
    let values: Vec<f64> = (0..40).map(|n| 50.0 + f64::from(n)).collect();
    let score = Score::of(ScoreKind::Xpsnr, &spots(&values), vec![]);
    let at: Vec<f64> = score.worst.iter().map(|s| s.at).collect();
    assert_eq!(at, [0.0, 1.0, 2.0, 3.0, 4.0]);
    assert_eq!(score.worst[0].value, 50.0);
    assert_eq!(score.min, Some(score.worst[0].value));
}

/// กราฟของหนังยาวไม่เกินจำนวนจุดที่ตกลง เรียงตามเวลา และจุดที่แย่สุดยังอยู่
#[test]
fn a_long_film_keeps_its_worst_frame_on_the_graph() {
    let mut values = vec![88.0; 7201];
    values[5003] = 12.0;
    let line = points(ScoreKind::Ssimulacra2, &spots(&values), 2000);
    assert!(line.len() <= 2000 && line.len() > 1500, "{}", line.len());
    assert!(line.contains(&[2501.5, 12.0]));
    assert!(line.windows(2).all(|w| w[0][0] < w[1][0]));
    assert!(points(ScoreKind::Vmaf, &[], 2000).is_empty());
}

/// ไม่มีเฟรมให้วัดต้องบอก ไม่ใช่ได้ศูนย์ · ค่าที่ไม่ใช่ตัวเลขไม่ปนในค่าเฉลี่ย
#[test]
fn nothing_to_measure_says_so() {
    let score = Score::of(ScoreKind::Ssimulacra2, &[], vec!["ปรับแล้ว".into()]);
    assert_eq!((score.mean, score.low1, score.min), (None, None, None));
    assert!(!score.why.is_empty() && score.frames == 0);
    let odd = Score::of(
        ScoreKind::Vmaf,
        &spots(&[f64::NAN, 80.0, f64::INFINITY]),
        vec![],
    );
    assert_eq!((odd.mean, odd.frames), (Some(80.0), 1));
    let text = serde_json::to_value(&score).unwrap();
    assert_eq!(text["kind"], "ssimulacra2");
    assert!(text["mean"].is_null());
}
