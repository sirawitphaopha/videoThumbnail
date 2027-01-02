use super::*;

#[test]
fn episodes_of_one_show_are_recognised_by_name() {
    for (a, b) in [
        (
            "[Group] ACCA - 01 [1080p][A1B2C3D4].mkv",
            "[Group] ACCA - 12v2 [1080p][99FFEE00].mkv",
        ),
        (
            "Shirobako.S01E01.Title.One.1080p.mkv",
            "Shirobako.S01E02.Another.1080p.mkv",
        ),
        ("01.mkv", "02.mkv"),
        ("ชิโรบาโกะ ตอนที่ 3.mkv", "ชิโรบาโกะ ตอนที่ 14.mkv"),
        ("[A] Show_-_05.mkv", "[B] Show - 06 (BD).mkv"),
        ("09 - The Gate.mkv", "10 - The Road.mkv"),
        ("9.mkv", "10.mkv"),
    ] {
        assert!(same_show(a, b), "{a} กับ {b}");
    }
    for (a, b) in [
        ("Shin Godzilla (2016).mkv", "Your Name (2016).mkv"),
        ("ACCA - 01.mkv", "Shirobako - 01.mkv"),
        ("ACCA - 01.mkv", "ACCA - 01.mkv"),
        // หนังคนละเรื่องที่ชื่อขึ้นต้นด้วยเลข (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 94)
        ("12 Rivers (1999).mkv", "21 Roads (2008).mkv"),
        ("2046.mkv", "300.mkv"),
        // เลขเติมศูนย์หน้าแต่ยาวไม่เท่ากัน ไม่ใช่ชุดเดียวกัน
        ("007 - The Spy.mkv", "09 - The Gate.mkv"),
        // ไม่มีเลขตอน
        ("Menu.mkv", "Menu [x].mkv"),
    ] {
        assert!(!same_show(a, b), "{a} กับ {b}");
    }
}

#[test]
fn numbers_sort_as_numbers() {
    let mut all = vec!["ep 10", "ep 2", "Ep 1", "ep 010b", "ep 2 b"];
    all.sort_by(|a, b| in_order(a, b));
    assert_eq!(all, ["Ep 1", "ep 2", "ep 2 b", "ep 10", "ep 010b"]);
}

#[test]
fn the_nearest_episodes_come_first() {
    assert_eq!(neighbours(6, 2, 4), [1, 3, 0, 4]);
    assert_eq!(neighbours(1, 0, 4), Vec::<usize>::new());
}
