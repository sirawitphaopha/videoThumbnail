//! เทสตัวตัดสินว่าไฟล์นิ่งแล้ว (BUGS ข้อ 1171) เวลาเป็นของสมมติ
use super::*;

fn file(name: &str, size: u64) -> (String, Shape) {
    (name.into(), Shape { size, time: 7 })
}

fn names(list: &[(String, Shape)]) -> Vec<&str> {
    list.iter().map(|(f, _)| f.as_str()).collect()
}

#[test]
fn a_file_still_growing_waits_until_ten_quiet_seconds() {
    let (mut w, seen, start) = (Waiting::default(), HashSet::new(), Instant::now());
    let mut at = |secs: u64, size: u64| {
        let made = w.ripe(
            &[file("a.mkv", size)],
            &seen,
            start + Duration::from_secs(secs),
            &|_| true,
        );
        !made.is_empty()
    };
    assert!(!at(0, 10));
    assert!(!at(9, 20));
    // โตขึ้นตอนวินาทีที่ 9 ต้องนับใหม่จากตรงนั้น
    assert!(!at(12, 20));
    assert!(!at(18, 20));
    assert!(at(19, 20));
}

#[test]
fn a_file_someone_holds_waits_and_goes_when_let_go() {
    let (mut w, seen, start) = (Waiting::default(), HashSet::new(), Instant::now());
    let list = [file("a.mkv", 10), file("b.mkv", 10)];
    w.ripe(&list, &seen, start, &|_| true);
    let later = start + QUIET;
    assert_eq!(
        names(&w.ripe(&list, &seen, later, &|f| f == "b.mkv")),
        ["b.mkv"]
    );
    assert!(!w.is_empty());
    assert_eq!(
        names(&w.ripe(&list[..1], &seen, later, &|_| true)),
        ["a.mkv"]
    );
    assert!(w.is_empty());
}

#[test]
fn seen_files_never_come_back_but_a_replaced_one_does() {
    let (mut w, start) = (Waiting::default(), Instant::now());
    let (name, shape) = file("A.mkv", 10);
    let seen = HashSet::from([mark("a.MKV", shape)]);
    let list = [(name.clone(), shape)];
    w.ripe(&list, &seen, start, &|_| true);
    assert!(w.ripe(&list, &seen, start + QUIET, &|_| true).is_empty());
    assert!(w.is_empty());
    let new = [(name, Shape { size: 11, ..shape })];
    w.ripe(&new, &seen, start, &|_| true);
    assert_eq!(w.ripe(&new, &seen, start + QUIET, &|_| true).len(), 1);
}

#[test]
fn empty_and_vanished_files_are_not_queued() {
    let (mut w, seen, start) = (Waiting::default(), HashSet::new(), Instant::now());
    let list = [file("a.mkv", 0), file("b.mkv", 5)];
    w.ripe(&list, &seen, start, &|_| true);
    assert!(
        w.ripe(&list[..1], &seen, start + QUIET, &|_| true)
            .is_empty()
    );
    // b หายไปแล้วกลับมา เริ่มนับใหม่
    assert!(
        w.ripe(&list[1..], &seen, start + QUIET, &|_| true)
            .is_empty()
    );
}
