use std::cell::RefCell;

use super::by_hundredth;

/// ขยับน้อยหรือถอยหลังไม่บอก ถึงร้อยแล้วบอกครั้งเดียวเสมอ
#[test]
fn progress_is_told_by_the_hundredth() {
    let told = RefCell::new(vec![]);
    let done = by_hundredth(|v| told.borrow_mut().push(v));
    for v in [0.0, 0.004, 0.02, 0.01, 0.995, 1.0, 1.0] {
        done(v);
    }
    assert_eq!(*told.borrow(), [0.0, 0.02, 0.995, 1.0]);
}
