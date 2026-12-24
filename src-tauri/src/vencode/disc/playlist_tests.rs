use proptest::prelude::*;

use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::disc::testkit::bluray;

#[test]
fn clips_and_their_length_are_read() {
    let dir = TempDir::new("disc-list");
    let all = all(&bluray(&dir));
    let numbers: Vec<u32> = all.iter().map(|(no, _)| *no).collect();
    assert_eq!(numbers, [1, 800, 801]);
    let names: Vec<&str> = all[1].1.iter().map(|c| c.name.as_str()).collect();
    assert_eq!(names, ["00001", "00002"]);
    assert!((seconds(&all[1].1) - 70.0).abs() < 0.001);
}

proptest! {
    /// ไฟล์เสียแบบไหนก็ไม่ล้ม
    #[test]
    fn a_broken_list_is_refused(mut data in proptest::collection::vec(any::<u8>(), 0..200)) {
        let _ = parse(&data);
        data.splice(0..0, *b"MPLS0200");
        let _ = parse(&data);
    }
}
