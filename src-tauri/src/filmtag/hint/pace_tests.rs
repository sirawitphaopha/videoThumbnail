use super::*;
use crate::app::testkit::TempDir;

const FINE: HintSet = HintSet {
    look: Some(5),
    hear: Some(Hear::Two),
    sounds: true,
};

#[test]
fn guesses_from_the_numbers_of_the_report() {
    let fast = HintSet {
        look: Some(10),
        ..HintSet::default()
    };
    let rates = Rates::guessed(true);
    // สองชั่วโมง 720 ภาพ ภาพละ 1.4 วินาที
    assert!((rates.guess(&fast, 7200.0) - 1008.0).abs() < 0.1);
    assert_eq!(
        tasks(&FINE, 7200.0).iter().map(|t| t.1).collect::<Vec<_>>(),
        [1440, 480, 480, 360]
    );
    let slow = Rates::guessed(false);
    assert!(slow.guess(&FINE, 7200.0) > 5.0 * rates.guess(&FINE, 7200.0));
}

#[test]
fn remembers_what_this_machine_did() {
    let dir = TempDir::new("hint-pace");
    let file = dir.path().join("pace.json");
    let pace = Pace::open(&file, true);
    let first = pace.rates();
    // ทำไม่กี่ชิ้นยังไม่จำ เวลาเปิดโมเดลปนอยู่
    let lap = Lap::start(&pace, Task::Look, 100);
    assert_eq!(lap.rate(105), 1.4);
    lap.end(105);
    assert_eq!(pace.rates(), first);
    let lap = Lap::start(&pace, Task::Look, 100);
    std::thread::sleep(std::time::Duration::from_millis(60));
    lap.end(130);
    let learned = Pace::open(&file, true).rates().of(Task::Look);
    assert!((0.002..0.02).contains(&learned), "{learned}");
    std::fs::write(&file, "เสีย").unwrap();
    assert_eq!(Pace::open(&file, true).rates(), first);
}
