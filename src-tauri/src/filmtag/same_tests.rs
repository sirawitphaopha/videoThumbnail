use super::*;

pub fn film(id: Option<&str>, path: &str, size: u64, duration: f64) -> Film {
    Film {
        id: id.map(String::from),
        path: path.into(),
        size,
        duration,
        title: name_of(path),
        adult: true,
        missing: false,
    }
}

fn book(key: &str, film: &Film) -> Book {
    let mut book = Book {
        key: key.into(),
        ..Book::default()
    };
    note_place(&mut book, film);
    book
}

fn found<'a>(books: &'a [Book], film: &Film) -> Option<&'a str> {
    book_of(books.iter(), film).map(|b| b.key.as_str())
}

#[test]
fn same_length_shares_other_lengths_do_not() {
    let books = [book(
        "a",
        &film(Some("1"), "D:\\x\\SSIS-001.mp4", 10, 7200.0),
    )];
    let other = |name: &str, length| film(Some("2"), &format!("E:\\y\\{name}"), 99, length);
    assert_eq!(
        found(&books, &other("[4K] SSIS-001.mkv", 7200.3)),
        Some("a")
    );
    assert_eq!(found(&books, &other("SSIS-001.mkv", 7100.0)), None);
    assert_eq!(found(&books, &other("SSIS-002.mkv", 7200.0)), None);
    // แผ่นที่สองของเรื่องเดียวกันยาวเท่ากันพอดีได้ แต่คนละเนื้อ
    assert_eq!(found(&books, &other("SSIS-001-CD2.mkv", 7200.0)), None);
    // ไม่รู้ความยาวไม่เดา
    assert_eq!(found(&books, &other("SSIS-001.mkv", 0.0)), None);
}

#[test]
fn its_own_book_wins_over_a_twin() {
    let mine = film(Some("2"), "E:\\SSIS-001.mkv", 20, 7200.0);
    let twin = film(Some("1"), "D:\\SSIS-001.mp4", 10, 7200.0);
    let books = [book("twin", &twin), book("mine", &mine)];
    assert_eq!(found(&books, &mine), Some("mine"));
}

#[test]
fn a_file_moved_outside_the_program_keeps_its_book() {
    let old = film(Some("path:d:\\a.mkv"), "D:\\a.mkv", 10, 0.0);
    let mut books = [book("a", &old)];
    let new = film(Some("path:e:\\a.mkv"), "E:\\a.mkv", 10, 60.0);
    assert_eq!(found(&books, &new), Some("a"));
    note_place(&mut books[0], &new);
    assert_eq!(books[0].files.len(), 1, "ที่เดิมถูกแทน ไม่ใช่ไฟล์ที่สอง");
    assert_eq!(books[0].files[0].path, "E:\\a.mkv");
    // ชื่อเดียวกันแต่ขนาดต่าง คนละไฟล์
    assert_eq!(found(&books, &film(None, "F:\\a.mkv", 11, 60.0)), None);
}

#[test]
fn follows_renames_made_by_the_program() {
    let mut one = book("a", &film(Some("1"), "D:\\a.mp4", 10, 60.0));
    let pairs = [
        ("d:/a.mp4".to_string(), "D:\\b.mp4".to_string()),
        ("D:\\b.mp4".to_string(), "D:\\b.mkv".to_string()),
    ];
    assert!(follow(&mut one, &pairs, |path| format!("id {path}")));
    assert_eq!(one.files[0].path, "D:\\b.mkv");
    assert_eq!(one.files[0].movie.as_deref(), Some("id D:\\b.mkv"));
    assert!(!follow(&mut one, &pairs[..1], |_| String::new()));
}

/// ไฟล์ใหม่มาวางชื่อเดิม (เลขใหม่) จดเพิ่ม ไฟล์เก่าที่เปลี่ยนชื่อไปยังหาแท็กเจอจากเลข (BUGS ข้อ 1525)
#[test]
fn a_successor_at_the_same_path_does_not_push_the_old_file_out() {
    let old = film(Some("1"), "D:\\ก.mkv", 10, 7200.0);
    let mut books = [book("a", &old)];
    let new = film(Some("2"), "D:\\ก.mkv", 99, 7200.0);
    note_place(&mut books[0], &new);
    let renamed = film(Some("1"), "D:\\ก เก่า.mkv", 10, 7200.0);
    assert_eq!(found(&books, &renamed), Some("a"));
    assert_eq!(found(&books, &new), Some("a"));
    // จดซ้ำไม่งอกเพิ่ม
    note_place(&mut books[0], &new);
    note_place(&mut books[0], &renamed);
    assert_eq!(books[0].files.len(), 2);
}

#[test]
fn a_known_number_beats_a_book_that_only_shares_the_path() {
    let by_path = film(Some("1"), "D:\\ก.mkv", 10, 7200.0);
    let own = film(Some("2"), "D:\\เดิม.mkv", 99, 5000.0);
    let books = [book("path", &by_path), book("own", &own)];
    let now = film(Some("2"), "D:\\ก.mkv", 99, 5000.0);
    assert_eq!(found(&books, &now), Some("own"));
}

/// โปรแกรมเปลี่ยนชื่อไฟล์ใหม่ ไฟล์เก่าที่เคยอยู่ชื่อนั้นไม่ถูกลากไปด้วย
#[test]
fn renaming_the_successor_leaves_the_old_file_alone() {
    let mut one = book("a", &film(Some("1"), "D:\\ก.mkv", 10, 7200.0));
    note_place(&mut one, &film(Some("2"), "D:\\ก.mkv", 99, 7200.0));
    let pairs = [("D:\\ก.mkv".to_string(), "D:\\ข.mkv".to_string())];
    assert!(follow(&mut one, &pairs, |_| "2".into()));
    let ids: Vec<_> = one.files.iter().map(|p| p.movie.as_deref()).collect();
    assert_eq!(ids, [Some("1"), Some("2")]);
    assert_eq!(one.files[1].path, "D:\\ข.mkv");
}

/// ไฟล์จากสองแผ่นชื่อและขนาดเท่ากันพอดี แต่ยาวไม่เท่ากัน คนละเรื่อง (BUGS ข้อ 1526)
#[test]
fn full_disc_pieces_of_two_films_are_told_apart() {
    let vob = |disc: &str, id, long| {
        film(
            Some(id),
            &format!("D:\\{disc}\\VTS_01_1.VOB"),
            1_073_709_056,
            long,
        )
    };
    let books = [book("a", &vob("แผ่นหนึ่ง", "1", 1500.0))];
    assert_eq!(found(&books, &vob("แผ่นสอง", "2", 1421.0)), None);
    assert_eq!(found(&books, &vob("ที่ใหม่", "3", 1500.0)), Some("a"));
}

/// ชื่อไฟล์ลงท้ายคุณภาพ ตอนที่ยาวเท่ากันไม่ใช่เรื่องเดียวกัน (BUGS ข้อ 1526)
#[test]
fn episodes_named_by_quality_do_not_share_tags() {
    let episode = |n: u32| {
        let name = format!("D:\\เรื่อง - S01E0{n} - ตอน WEBDL-1080p.mkv");
        film(Some(&n.to_string()), &name, u64::from(n), 1440.0)
    };
    let books = [book("a", &episode(1))];
    assert_eq!(found(&books, &episode(2)), None);
}

/// เลขไฟล์ที่ไดรฟ์เอามาใช้ซ้ำ ไม่ใช่เรื่องเดิม
#[test]
fn a_reused_file_number_gets_no_tags() {
    let books = [book("a", &film(Some("1"), "E:\\เก่า.mkv", 10, 7200.0))];
    assert_eq!(
        found(&books, &film(Some("1"), "E:\\ใหม่.mkv", 20, 5400.0)),
        None
    );
    assert_eq!(
        found(&books, &film(Some("1"), "E:\\ชื่อใหม่.mkv", 10, 7200.0)),
        Some("a")
    );
}
