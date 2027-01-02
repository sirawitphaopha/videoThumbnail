use serde_json::json;

use super::*;

/// หน้าจอดูช่อง kind ว่าเป็น cancelled จึงไม่ขึ้นว่าผิดพลาด (src/lib/compare/pics.ts) · ข้อผิดพลาดอื่นเป็นข้อความล้วน
#[test]
fn faults_look_like_the_screen_expects() {
    let json_of = |miss: Miss| serde_json::to_value(Fault::from(miss)).unwrap();
    assert_eq!(
        json_of(Miss::Stopped),
        json!({ "kind": "cancelled", "title": "หยุดแล้ว", "detail": [] })
    );
    assert_eq!(json_of(Miss::Broken("เหตุผล".into())), json!("เหตุผล"));
}

/// เลขเฟรมของภาพและชื่อช่องตรงกับ CompareShot ใน src/lib/api/compare.ts
#[test]
fn shot_json_matches_the_screen() {
    let shot = CompareShot {
        path: "D:\\ก.mkv".into(),
        file: "C:\\ข.png".into(),
        frame: Some(1152),
        pts: 48.0,
        kind: "P".into(),
        width: 1280,
        height: 720,
        shown: crate::compare::Size {
            width: 1920,
            height: 1080,
        },
        notes: vec!["ขยาย".into()],
    };
    assert_eq!(
        serde_json::to_value(shot).unwrap(),
        json!({
            "path": "D:\\ก.mkv", "file": "C:\\ข.png", "frame": 1152, "pts": 48.0, "type": "P",
            "width": 1280, "height": 720, "shown": { "width": 1920, "height": 1080 }, "notes": ["ขยาย"],
        })
    );
}

/// หน้าอื่นหยุดการอ่านตาราง หน้าเทียบต้องได้ก้อนว่าหยุดแล้วจึงขอใหม่เอง ล้มจริงต้องบอกเหตุ (BUGS ข้อ 1534)
#[test]
fn a_table_stopped_elsewhere_is_asked_again() {
    assert!(matches!(table_lost("stopped".into()), Fault::Replaced(_)));
    let lost = table_lost("อ่านเฟรมวิดีโอไม่ได้".into());
    assert!(matches!(lost, Fault::Why(why) if why.contains("อ่านเฟรม")));
}
