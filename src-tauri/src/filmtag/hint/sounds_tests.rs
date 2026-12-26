use super::*;

fn row(group: usize, score: u16) -> Mix {
    std::array::from_fn(|n| if n == group { score } else { 0 })
}

#[test]
fn only_groups_that_occur_and_last() {
    let (water, quiet) = (row(2, 600), row(2, 50));
    let mut mixes = vec![quiet; 30];
    mixes[4..8].fill(water);
    // ห่างไม่ถึงนาทีรวมกัน
    mixes[10..12].fill(water);
    // โดด ๆ ไม่นับ
    mixes[20] = row(6, 900);
    let sounds = Sounded::new("ทดสอบ", mixes).groups();
    assert_eq!(sounds.len(), 1, "{sounds:?}");
    assert_eq!(sounds[0].name, "น้ำ");
    assert_eq!(sounds[0].spans, [(80.0, 240.0)]);
}

#[test]
fn talk_counts_only_when_louder_than_moaning() {
    let mut both = row(0, 500);
    both[1] = 700;
    let names = |mix: Mix| {
        let sounds = Sounded::new("ทดสอบ", vec![mix; 5]).groups();
        sounds.into_iter().map(|s| s.name).collect::<Vec<_>>()
    };
    assert_eq!(names(both), ["คราง หอบ หายใจแรง"]);
    assert_eq!(names(row(0, 500)), ["คุยกัน"]);
}

#[test]
fn a_group_takes_its_loudest_kind() {
    let mut raw = vec![-9.0f32; 527];
    raw[372] = 0.0;
    raw[288] = -1.0;
    assert_eq!(mix_of(&raw)[2], 500);
    assert_eq!(mix_of(&raw)[4], 0);
}

#[test]
fn counts_the_listens_of_a_film() {
    assert_eq!(Listener::total(0.0), 1);
    assert_eq!(Listener::total(30.2), 1);
    assert_eq!(Listener::total(30.3), 2);
}

/// ชนิดเสียงฟังที่ความดังเดิม
#[test]
fn kinds_hear_the_real_level() {
    let dir = crate::app::testkit::TempDir::new("hint-sounds");
    let film = dir.path().join("ก.mkv");
    crate::scene::testkit::ffmpeg(
        "-f lavfi -i aevalsrc='0.1*sin(2764*t)':s=48000:d=3 -c:a flac",
        &film,
    );
    let size = RATE * 4;
    let mut sound = listen(
        &crate::app::testkit::tools(),
        &film,
        0.0,
        For::Kinds,
        move |_| size,
    )
    .unwrap();
    let block = sound.next(&|| false).unwrap().unwrap();
    let (values, _) = block.as_chunks::<4>();
    let loud = values
        .iter()
        .map(|v| f32::from_le_bytes(*v))
        .fold(0.0, f32::max);
    assert!((loud - 0.1).abs() < 0.01, "{loud}");
}
