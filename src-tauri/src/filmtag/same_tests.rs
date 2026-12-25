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
