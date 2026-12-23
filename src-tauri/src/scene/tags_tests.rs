use super::*;
use crate::scene::testkit::scene;

fn tagged(made: i64, adult: bool, tags: &[&str], poses: &[&str]) -> Scene {
    let list = |words: &[&str]| words.iter().map(ToString::to_string).collect();
    let mut s = scene("s", "D:\\a.mkv", 1.0, 2.0);
    (s.made, s.adult, s.tags, s.poses) = (made, adult, list(tags), list(poses));
    s
}

fn pairs(words: &[Word]) -> Vec<(&str, usize)> {
    words.iter().map(|w| (w.name.as_str(), w.used)).collect()
}

#[test]
fn the_most_used_comes_first_and_the_sides_do_not_mix() {
    let all = [
        tagged(1, true, &["เปียก", "Office"], &["Cowgirl"]),
        tagged(3, true, &["office"], &["Cowgirl/Anal", "Cowgirl"]),
        tagged(2, false, &["ทะเล", "กลางคืน"], &[]),
        tagged(4, false, &["ทะเล"], &[]),
    ];
    let adult = Words::of(&all, true);
    // สะกดแบบที่พิมพ์ล่าสุด
    assert_eq!(pairs(&adult.tags), [("office", 2), ("เปียก", 1)]);
    assert_eq!(pairs(&adult.poses), [("Cowgirl", 2), ("Cowgirl/Anal", 1)]);
    let normal = Words::of(&all, false);
    assert_eq!(pairs(&normal.tags), [("ทะเล", 2), ("กลางคืน", 1)]);
    assert!(normal.poses.is_empty());
}
