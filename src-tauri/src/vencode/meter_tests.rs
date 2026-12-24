use super::*;

/// ทำต่อจากครึ่งเรื่อง เวลาที่เหลือคิดจากที่ทำในรอบนี้เท่านั้น
#[test]
fn work_from_an_earlier_round_is_not_speed() {
    assert_eq!(this_round(37.5, 0.0), 37.5, "งานปกติไม่เปลี่ยน");
    assert_eq!(this_round(50.0, 50.0), 0.0);
    assert_eq!(this_round(75.0, 50.0), 50.0);
    assert_eq!(this_round(100.0, 50.0), 100.0);
}
