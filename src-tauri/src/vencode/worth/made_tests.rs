use super::super::testkit::*;
use super::*;

fn seen(all: &[Encoded], away: Away) -> HashMap<PathBuf, Away> {
    let places = Made::places(all).into_iter();
    places.map(|path| (path, away)).collect()
}

/// แปลงทั้งเรื่องแล้วไม่ชวนซ้ำ · ลบไฟล์ใหม่ทิ้งแล้วกลับมาชวน ไดรฟ์ถอดหรือยังไม่ตอบไม่ใช่ลบ
#[test]
fn a_converted_film_is_not_offered_again() {
    let all = [encoded("a", 1)];
    for (away, want) in [
        (Away::No, true),
        (Away::Drive, true),
        (Away::Slow, true),
        (Away::Gone, false),
    ] {
        let made = Made::of(&all, &seen(&all, away));
        assert_eq!(made.has(&movie("a")), want, "{away:?}");
        assert!(!made.has(&movie("b")));
    }
}

/// ย้ายไฟล์แล้วเลขเรื่องยังเดิม · ไม่มีเลขเรื่องดูจากที่อยู่ ไม่สนตัวใหญ่ตัวเล็ก
#[test]
fn a_film_is_known_by_number_or_by_place() {
    let mut moved = movie("a");
    moved.path = "E:\\ที่ใหม่\\a.mkv".into();
    let made = Made::of(&[encoded("a", 1)], &HashMap::new());
    assert!(made.has(&moved));
    let mut other = encoded("a", 1);
    other.movie = None;
    let made = Made::of(&[other], &HashMap::new());
    assert!(!made.has(&moved));
    let mut upper = movie("เลขอื่น");
    upper.path = "d:/หนัง/A.MKV".into();
    assert!(made.has(&upper));
}

/// ตัดช่วง รวมฉาก หรือแค่เปลี่ยนกล่อง ต้นฉบับยังคุ้มจะแปลง · ตัวไฟล์ที่ได้ไม่ชวน
#[test]
fn a_part_of_the_film_does_not_count() {
    let cut = |e: &mut Encoded| e.cut = Some([1.0, 9.0]);
    let joined = |e: &mut Encoded| e.joined = true;
    let copied = |e: &mut Encoded| e.spec.video.encoder = "copy".into();
    for edit in [&cut as &dyn Fn(&mut Encoded), &joined, &copied] {
        let mut e = encoded("a", 1);
        edit(&mut e);
        let mut own = movie("ไฟล์ที่ได้");
        own.path.clone_from(&e.path);
        assert!(Made::places(std::slice::from_ref(&e)).is_empty());
        let made = Made::of(&[e], &HashMap::new());
        assert!(!made.has(&movie("a")));
        assert!(made.has(&own));
    }
}
