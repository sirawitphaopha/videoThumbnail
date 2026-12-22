//! เทสแท็กคลังหนังผู้ใหญ่ (BUGS ข้อ 584.145 · tags.rs)

use super::tags::*;
use std::collections::BTreeMap;

fn s(v: &[&str]) -> Vec<String> {
    v.iter().map(ToString::to_string).collect()
}

/// ชุดตั้งต้นอ่านได้ ไม่ว่าง มีกลุ่มที่ซ่อน ทุกกลุ่มมีความหมาย
#[test]
fn seed_parses() {
    let g = seed_groups();
    assert!(g.len() >= 150, "{}", g.len());
    assert!(g.iter().all(|x| !x.cat.is_empty()), "ทุกแท็กมีหมวด");
    assert!(g.iter().any(|x| x.name == "4K" && x.hidden));
    assert!(
        g.iter().all(|x| !x.meaning.trim().is_empty()),
        "ทุกกลุ่มต้องมีความหมาย"
    );
}

/// คำเดียวอยู่ได้กลุ่มเดียว ไม่งั้นแท็กเดียวไปได้สองชื่อ
#[test]
fn seed_word_in_one_group_only() {
    let mut owner: BTreeMap<String, String> = BTreeMap::new();
    for g in seed_groups() {
        for w in g.words.iter().chain(std::iter::once(&g.name)) {
            if let Some(o) = owner.insert(norm(w), g.name.clone()) {
                assert_eq!(o, g.name, "คำ {w} อยู่ทั้งกลุ่ม {o} และ {}", g.name);
            }
        }
    }
}

/// คำของเว็บต่างกันที่ความหมายเดียวกันรวมเป็นแท็กเดียว ตัวพิมพ์กับช่องว่างไม่สน คำที่ไม่อยู่กลุ่มคงเดิม
#[test]
fn canon_merges_same_meaning() {
    let t = JavTags::default();
    let out = canon(
        &s(&[
            "Anal Sex",
            "anal  play",
            "アナル",
            "Creampie",
            "中出し",
            "Daydreamers",
        ]),
        "AVOP-167",
        &t,
    );
    assert_eq!(out, s(&["Anal", "Creampie", "Daydreamers"]));
}

/// แท็กที่ใส่เองผูกกับรหัส ไม่สนตัวพิมพ์ของรหัส ต่อท้ายแท็กของเว็บ ซ้ำไม่ขึ้นสองครั้ง เรื่องอื่นไม่ได้
#[test]
fn canon_adds_manual_by_code() {
    let mut t = JavTags::default();
    t.manual.insert("AVOP-167".into(), s(&["DP", "Anal"]));
    assert_eq!(canon(&s(&["Anal Sex"]), "avop-167", &t), s(&["Anal", "DP"]));
    assert_eq!(canon(&s(&["Anal Sex"]), "SSIS-001", &t), s(&["Anal"]));
}

/// ลบกลุ่มทิ้งหมดแล้วแท็กเดิมของเว็บกลับมาตามเดิม
#[test]
fn no_groups_keeps_web_tags() {
    let t = JavTags {
        groups: vec![],
        ..JavTags::default()
    };
    assert_eq!(
        canon(&s(&["Anal Sex", "Anal Play"]), "X-1", &t),
        s(&["Anal Sex", "Anal Play"])
    );
}

/// ค่าตั้งเดิมที่ไม่มีช่องกลุ่มได้ชุดตั้งต้น · ช่องที่บันทึกว่างไว้คงว่าง
#[test]
fn settings_without_tags_get_seed() {
    let t: Result<JavTags, _> = serde_json::from_str("{}");
    assert!(t.is_ok_and(|x| !x.groups.is_empty()));
    let e: Result<JavTags, _> = serde_json::from_str(r#"{"groups":[]}"#);
    assert!(e.is_ok_and(|x| x.groups.is_empty()));
}

/// ซ่อนแท็กของเว็บเฉพาะเรื่อง เรื่องนั้นไม่ส่งออก เรื่องอื่นยังมี · ซ่อนด้วยคำเดิมของเว็บหรือชื่อกลุ่มก็ได้
#[test]
fn hidden_for_one_movie_only() {
    let mut t = JavTags::default();
    t.hidden_for.insert("AVOP-167".into(), s(&["anal"]));
    assert_eq!(
        canon(&s(&["Anal Sex", "Creampie"]), "AVOP-167", &t),
        s(&["Creampie"])
    );
    assert_eq!(
        canon(&s(&["Anal Sex", "Creampie"]), "SSIS-001", &t),
        s(&["Anal", "Creampie"])
    );
}

/// เลขรุ่นชุดตั้งต้นฝั่ง Rust ตรงกับหน้าจอ ไม่งั้นค่าตั้งใหม่ได้รุ่นผิดแล้วโดนอัปเกรดทับ
#[test]
fn seed_ver_matches_screen() {
    let ts = include_str!("../../../../src/lib/tagGroups.ts");
    assert!(ts.contains(&format!("export const SEED_VER = {SEED_VER};")));
}

/// Gonzo แยกจาก POV ในชุดตั้งต้นรุ่น 2
#[test]
fn gonzo_split_from_pov() {
    let t = JavTags::default();
    assert_eq!(
        canon(&s(&["ハメ撮り", "主観"]), "X-1", &t),
        s(&["Gonzo", "POV"])
    );
}

/// ค่าตั้งแท็กที่บันทึกก่อนมีเลขรุ่น อ่านแล้วเป็นรุ่น 1 หน้าจอจึงอัปเกรดเป็นชุดใหม่ · ค่าตั้งใหม่ทั้งก้อนได้รุ่นล่าสุด
#[test]
fn saved_without_seed_ver_is_ver_1() {
    let old: Result<JavTags, _> =
        serde_json::from_str(r#"{"groups":[{"name":"POV","words":["Gonzo"]}],"manual":{}}"#);
    assert!(old.is_ok_and(|x| x.seed_ver == 1));
    assert_eq!(JavTags::default().seed_ver, SEED_VER);
}

/// ซ่อนไว้ด้วยคำเดิมของเว็บก่อนคำนั้นถูกรวมกลุ่ม ยังซ่อนตอนส่งออก .nfo เหมือนหน้าจอ (Gemini ชุดแรก BUGS ข้อ 588.2)
#[test]
fn hidden_raw_word_stays_hidden_after_grouping() {
    let mut t = JavTags::default();
    t.hidden_for.insert("AVOP-167".into(), s(&["Anal Sex"]));
    assert_eq!(
        canon(&s(&["Anal Sex", "Creampie"]), "AVOP-167", &t),
        s(&["Creampie"])
    );
}
