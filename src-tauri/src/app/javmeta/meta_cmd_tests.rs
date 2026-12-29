use super::*;

/// ชื่อไม่มีขีด คำนำหน้าที่คลังมีแล้วขึ้นว่าแม่นยำ ที่ยังไม่มีคงเป็นเดา (BUGS ข้อ 1396.8)
#[test]
fn known_label_turns_a_guess_into_a_sure_code() {
    let dir = std::env::temp_dir().join(format!("jav-settle-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("สร้างโฟลเดอร์เทส");
    let store = JavMetaStore::load(dir.join("jav_meta.json"));
    store
        .upsert(JavMeta {
            movie_id: "m1".into(),
            code: "MIDE-100".into(),
            ..Default::default()
        })
        .expect("บันทึกเรื่องตั้งต้น");
    let sure = |file: &str| settle(parse_name(file), &store).parsed;
    let known = sure("mide472.mp4");
    let new = sure("wanz711.mp4");
    let none = sure("holiday.mp4");
    let _ = std::fs::remove_dir_all(&dir);
    assert_eq!(known.code, "MIDE-472");
    assert_eq!(known.confidence, Confidence::Exact);
    assert_eq!(new.code, "WANZ-711");
    assert_eq!(new.confidence, Confidence::Guess);
    assert_eq!(none.confidence, Confidence::None);
}
