//! เทสของ turn.rs (BUGS ข้อ 1526)
use super::*;
use std::sync::atomic::{AtomicUsize, Ordering};

#[test]
fn the_same_job_runs_one_at_a_time() {
    let (now, most) = (AtomicUsize::new(0), AtomicUsize::new(0));
    std::thread::scope(|s| {
        for _ in 0..6 {
            s.spawn(|| {
                let _turn = take("turn-test-same", &|| false).expect("ไม่ได้สั่งหยุด");
                most.fetch_max(now.fetch_add(1, Ordering::SeqCst) + 1, Ordering::SeqCst);
                std::thread::sleep(Duration::from_millis(5));
                now.fetch_sub(1, Ordering::SeqCst);
            });
        }
    });
    assert_eq!(most.load(Ordering::SeqCst), 1);
}

#[test]
fn other_jobs_do_not_wait_and_a_waiter_can_give_up() {
    let _first = take("turn-test-a", &|| false);
    assert!(take("turn-test-b", &|| false).is_some());
    assert!(take("turn-test-a", &|| true).is_none());
}
