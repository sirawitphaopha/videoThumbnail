use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::testkit::listing;

const ID: &str = "enc-42";

impl Parts {
    /// ท่อนที่ไม่มีไฟล์จริง
    pub fn on_paper(out: &str, pieces: Vec<Piece>) -> Self {
        Self {
            dir: folder(Path::new(out), ID),
            book: Book { pieces, ..book(0) },
        }
    }
}

fn book(pieces: usize) -> Book {
    Book {
        version: VERSION,
        id: ID.into(),
        ext: "mkv".into(),
        pieces: vec![Piece::new(0.0, 48); pieces],
        ..Book::default()
    }
}

/// ท่อนที่วางแผนไว้สามท่อน เสร็จแล้วหนึ่ง
fn started(out: &Path) -> Parts {
    let mut parts = Parts {
        dir: folder(out, ID),
        book: book(3),
    };
    parts
        .begin(vec!["ก".into(), "ข".into(), "ค".into()])
        .unwrap();
    std::fs::write(parts.file(0), "ภาพ").unwrap();
    parts.finish(0, 9, "x264 core 165".into()).unwrap();
    parts
}

#[test]
fn the_book_survives_closing_the_program() {
    let dir = TempDir::new("venc-keep");
    let made = started(dir.path());
    let read = Parts::open(dir.path(), ID).unwrap();
    assert_eq!(read.book.pieces, made.book.pieces);
    assert_eq!(
        (read.command(1), read.encoder(), read.next()),
        ("ข", "x264 core 165", Some(1))
    );
    let kept = kept(dir.path(), ID).unwrap();
    assert_eq!((kept.done, kept.total, kept.bytes), (1, 3, 9));
    assert!(Parts::open(dir.path(), "enc-43").is_none(), "คนละเรื่อง");
}

/// ไฟดับตอนเขียนสมุด ไฟล์ชั่วคราวค้างอยู่ สมุดเดิมยังเปิดได้และเขียนต่อได้
#[test]
fn power_loss_while_writing_the_book_is_harmless() {
    let dir = TempDir::new("venc-keep-power");
    started(dir.path());
    let half = folder(dir.path(), ID).join("segments.json.tmp");
    std::fs::write(&half, "{ \"version\": 1, \"id\": \"enc-").unwrap();
    let mut read = Parts::open(dir.path(), ID).unwrap();
    assert_eq!(read.next(), Some(1));
    read.finish(1, 5, String::new()).unwrap();
    assert_eq!(Parts::open(dir.path(), ID).unwrap().next(), Some(2));
    discard(dir.path(), ID).unwrap();
    assert_eq!(listing(dir.path()), Vec::<String>::new());
}

/// ลบเฉพาะของเรา ไฟล์อื่นในโฟลเดอร์กับโฟลเดอร์ที่ไม่มีสมุดไม่ถูกแตะ
#[test]
fn only_our_own_files_are_removed() {
    let dir = TempDir::new("venc-keep-ours");
    let parts = started(dir.path());
    std::fs::write(parts.draft(1), "ค้าง").unwrap();
    for name in ["บันทึก.txt", "2024.mkv"] {
        std::fs::write(parts.dir.join(name), "ของคนอื่น").unwrap();
    }
    discard(dir.path(), ID).unwrap();
    assert_eq!(listing(&parts.dir), ["2024.mkv", "บันทึก.txt"]);
    let why = discard(dir.path(), ID).unwrap_err();
    assert!(why.contains("ไม่พบสมุด"), "{why}");
    assert_eq!(listing(&parts.dir).len(), 2);
}

#[test]
fn nothing_there_is_already_removed_but_an_unplugged_drive_is_not() {
    let dir = TempDir::new("venc-keep-away");
    discard(dir.path(), ID).unwrap();
    std::fs::create_dir(folder(dir.path(), ID)).unwrap();
    discard(dir.path(), ID).unwrap();
    assert_eq!(
        listing(dir.path()).len(),
        0,
        "ปิดเครื่องก่อนเขียนสมุด เหลือแค่โฟลเดอร์ว่าง"
    );
    let gone = ('A'..='Z')
        .map(|c| PathBuf::from(format!("{c}:\\หนัง")))
        .find(|p| is_away(p))
        .expect("เครื่องนี้มีไดรฟ์ครบทุกตัวอักษร");
    assert!(discard(&gone, ID).unwrap_err().contains("ไม่ได้ต่ออยู่"));
    assert_eq!(kept(&gone, ID), None);
}

/// เลขเรื่องมาจากไฟล์คิว ชี้ไปโฟลเดอร์อื่นไม่ได้ · ชื่อโฟลเดอร์ต้องเป็นแบบที่ชั้นวางกับคิวข้าม
#[test]
fn the_folder_stays_inside_and_out_of_the_library() {
    let out = Path::new("D:\\หนัง");
    assert_eq!(folder(out, "enc-42"), out.join(".encode.partial-42"));
    let odd = folder(out, "..\\..\\Windows");
    assert_eq!(odd.parent(), Some(out));
    assert!(crate::app::library::is_skipped_dir(".encode.partial-42"));
}

/// ท่อนที่ไฟล์หายหรือขนาดไม่ตรงทำใหม่ · ตรวจแล้วเลิกสงสัย
#[test]
fn a_missing_or_short_piece_is_not_done() {
    let dir = TempDir::new("venc-keep-short");
    let mut parts = started(dir.path());
    std::fs::write(parts.file(1), "ครึ่ง").unwrap();
    parts.finish(1, 4000, String::new()).unwrap();
    parts.finish(2, 10, String::new()).unwrap();
    doubt(dir.path(), ID);
    let mut parts = Parts::open(dir.path(), ID).unwrap();
    assert!(parts.in_doubt());
    parts.drop_bad(|_, _| true).unwrap();
    let done: Vec<bool> = (0..3).map(|n| parts.is_done(n)).collect();
    assert_eq!(done, [true, false, false]);
    assert!(!Parts::open(dir.path(), ID).unwrap().in_doubt());
    parts.drop_bad(|_, _| false).unwrap();
    assert_eq!(parts.next(), Some(0), "ถอดดูแล้วเสีย");
}

#[test]
fn each_change_has_its_own_reason() {
    let basis = |source: &str, tool: &str, file: &str| Basis {
        source: source.into(),
        tool: tool.into(),
        files: vec![file.into()],
    };
    let parts = Parts {
        dir: PathBuf::new(),
        book: Book {
            basis: basis("ก", "9.1", "ซับ"),
            ..book(1)
        },
    };
    assert_eq!(parts.differs(&basis("ก", "9.1", "ซับ")), None);
    assert!(
        parts
            .differs(&basis("ข", "9.1", "ซับ"))
            .unwrap()
            .contains("ต้นฉบับ")
    );
    assert!(
        parts
            .differs(&basis("ก", "9.2", "ซับ"))
            .unwrap()
            .contains("คนละรุ่น")
    );
    assert!(
        parts
            .differs(&basis("ก", "9.1", "อื่น"))
            .unwrap()
            .contains("ซับ")
    );
}

/// แบ่งไม่ได้แล้ว ท่อนที่ทำไปถูกลบ เหลือแค่สมุดที่จำเหตุผล
#[test]
fn a_barred_film_keeps_only_the_reason() {
    let dir = TempDir::new("venc-keep-bar");
    let mut parts = started(dir.path());
    parts.bar("ต้นฉบับมีจุดเสีย");
    assert_eq!(listing(&parts.dir), ["segments.json"]);
    assert_eq!(kept(dir.path(), ID), None);
    let read = Parts::open(dir.path(), ID).unwrap();
    assert_eq!(read.barred(), Some("ต้นฉบับมีจุดเสีย"));
}
