use super::*;

#[test]
fn encode_set_out_of_range_goes_back_to_default() {
    let s = EncodeSet {
        dir: "  D:\\แปลงแล้ว ".into(),
        jobs: 0,
        priority: "realtime".into(),
        ..EncodeSet::default()
    }
    .sanitized();
    assert_eq!(s.dir, "D:\\แปลงแล้ว", "ตัดช่องว่างหัวท้าย ที่อยู่ไม่เปลี่ยน");
    assert_eq!((s.jobs, s.priority.as_str()), (1, "idle"));
    // ค่าที่เคยมีช่วงทำโครงกลาง
    let old = EncodeSet {
        priority: "low".into(),
        ..EncodeSet::default()
    };
    assert_eq!(old.sanitized().priority, "idle");
    for jobs in [1, 8] {
        let ok = EncodeSet {
            jobs,
            priority: "normal".into(),
            ..EncodeSet::default()
        };
        assert_eq!(ok.clone().sanitized(), ok, "ค่าขอบช่วงใช้ได้ ต้องไม่ถูกแก้");
    }
    let over = EncodeSet {
        jobs: 9,
        ..EncodeSet::default()
    };
    assert_eq!(over.sanitized().jobs, 1);
}
