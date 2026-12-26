use serde_json::Value;

use super::*;
use crate::filmtag::hint::tags::{self, GROUPS, NAMES, Shot};

/// คะแนนที่สุ่มขึ้นกับผลจาก v6.mjs ตัวจริง สร้างด้วย vote-fixture.mjs
fn cases() -> Vec<Value> {
    let all: Value = serde_json::from_str(include_str!("vote-fixture.json")).unwrap();
    all.as_array().unwrap().clone()
}

fn numbers(value: &Value) -> Vec<f64> {
    let all = value.as_array().unwrap().iter();
    all.map(|n| n.as_f64().unwrap()).collect()
}

/// ช่องที่ไม่มีในไฟล์เป็นศูนย์
fn shot(value: &Value) -> Shot {
    NAMES.map(|name| value[name].as_u64().unwrap_or(0) as u16)
}

#[test]
fn same_answer_as_the_prototype() {
    let cases = cases();
    assert!(cases.len() >= 6);
    let mut kinds = std::collections::BTreeSet::new();
    for (n, case) in cases.iter().enumerate() {
        let step = case["step"].as_f64().unwrap();
        let cuts = numbers(&case["cuts"]);
        let shots: Vec<Shot> = case["shots"].as_array().unwrap().iter().map(shot).collect();
        let times: Vec<f64> = (0..shots.len()).map(|i| i as f64 * step).collect();
        let scores: Vec<Scores<GROUPS>> = shots.iter().map(tags::groups).collect();
        let means = smooth(&times, &scores, &cuts);
        let got: String = decide(&times, &means, &cuts, step)
            .iter()
            .map(|group| group.map_or('-', |g| ['M', 'C', 'R', 'D', 'O'][g]))
            .collect();
        assert_eq!(got, case["want"].as_str().unwrap(), "ชุดที่ {n}");
        kinds.extend(got.chars());
    }
    // ชุดเทียบต้องมีครบทุกท่ากับช่วงว่าง ไม่งั้นเทียบแล้วไม่ได้บอกอะไร
    assert_eq!(kinds.into_iter().collect::<String>(), "-CDMOR");
}

#[test]
fn a_cut_belongs_to_the_scene_after_it() {
    let cuts = [100.0, 200.0];
    let scenes = [0.0, 99.9, 100.0, 150.0, 200.0].map(|at| scene_of(&cuts, at));
    assert_eq!(scenes, [0, 0, 1, 1, 2]);
}

#[test]
fn neighbours_across_a_cut_do_not_mix() {
    let times = [0.0, 5.0, 10.0, 15.0];
    let scores = [[1.0], [1.0], [0.0], [0.0]];
    assert_eq!(
        smooth(&times, &scores, &[10.0]),
        [[1.0], [1.0], [0.0], [0.0]]
    );
    assert_eq!(smooth(&times, &scores, &[]), [[0.5]; 4]);
}

#[test]
fn nothing_seen_is_no_answer() {
    assert!(decide::<GROUPS>(&[], &[], &[], 5.0).is_empty());
}
