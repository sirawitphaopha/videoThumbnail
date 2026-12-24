use super::*;
use crate::scene::find::fake::{Room, texts};
use crate::scene::find::search::Standing;

impl Index {
    /// อ่านทุกเรื่องที่ค้างจนหมด ในเธรดของเทสเอง
    pub(in crate::scene::find) fn read_all(&self) {
        self.sync();
        self.settle_doubts();
        loop {
            let job = self.state.lock().unwrap().take(false);
            let Some(job) = job else { return };
            self.work(&job);
        }
    }

    /// อ่านเฉพาะเรื่องที่มีคนรอ
    pub(in crate::scene::find) fn read_asked(&self) {
        loop {
            let job = self.state.lock().unwrap().take(true);
            let Some(job) = job else { return };
            self.work(&job);
        }
    }
}

fn news(adult: bool, path: Option<&str>, done: usize, total: usize) -> News {
    News {
        adult,
        path: path.map(String::from),
        done,
        total,
    }
}

#[test]
fn every_film_is_read_once_and_told() {
    let room = Room::new();
    let north = room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    let quiet = room.shelve("สายลม", false, "", "");
    room.index.sync();
    assert_eq!(room.news(), [news(false, None, 0, 2)], "หนังเข้าคลัง");
    room.index.read_all();
    assert_eq!(
        room.news(),
        [
            news(false, Some(&north), 1, 2),
            news(false, Some(&quiet), 2, 2)
        ]
    );
    room.index.library_changed();
    room.index.read_all();
    assert_eq!(room.reads(), ["ดาวเหนือ", "สายลม"], "ไม่มีอะไรเปลี่ยน ไม่อ่านซ้ำ");
    assert!(room.news().is_empty());
}

/// ปิดโปรแกรมกลางทางแล้วเปิดใหม่ อ่านต่อเฉพาะเรื่องที่ค้าง
#[test]
fn reading_goes_on_after_a_restart() {
    let room = Room::new();
    room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    room.shelve("สายลม", false, "image", "");
    room.shelve("ฝนสุดท้าย", false, "", "กลับจากทะเล");
    room.index.sync();
    let first = room.index.state.lock().unwrap().take(false).unwrap();
    room.index.work(&first);
    // เรื่องที่สองอ่านค้างอยู่ตอนปิด
    room.index.state.lock().unwrap().take(false).unwrap();
    let again = Room {
        index: Room::open(&room.fake),
        fake: room.fake.clone(),
    };
    assert_eq!(again.find("ทะเล", None, false).waiting, 2);
    again.index.read_all();
    assert_eq!(again.reads(), ["ดาวเหนือ", "สายลม", "ฝนสุดท้าย"]);
    assert_eq!(texts(&again.find("ทะเล", None, false)).len(), 2);
}

/// ข้อตกลง ไฟล์ซับเปลี่ยนส่งสองครั้ง ประโยคเก่าหายตั้งแต่ครั้งแรก
#[test]
fn a_changed_subtitle_leaves_at_once_and_comes_back_new() {
    let room = Room::new();
    let path = room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    room.shelve("สายลม", false, "", "");
    room.index.read_all();
    room.news();
    room.write("ดาวเหนือ", ".th.srt", "ไปทะเลมาแล้ว");
    let old = room.find("ทะเล", Some(&path), false);
    assert_eq!(
        (old.state, old.total, old.waiting),
        (Standing::Waiting, 0, 1)
    );
    assert_eq!(room.news(), [news(false, Some(&path), 1, 2)]);
    room.index.read_asked();
    assert_eq!(room.news(), [news(false, Some(&path), 2, 2)]);
    assert_eq!(
        texts(&room.find("ทะเล", Some(&path), false)),
        ["ไปทะเลมาแล้ว"]
    );

    std::fs::remove_file(room.path("ดาวเหนือ").with_file_name("ดาวเหนือ.th.srt")).unwrap();
    assert_eq!(
        room.find("ทะเล", Some(&path), false).state,
        Standing::Waiting
    );
    room.index.read_asked();
    assert_eq!(room.find("ทะเล", Some(&path), false).state, Standing::None);
}

/// โหลดบิตค้างไว้ทั้งคืน ไฟล์เปลี่ยนทุกวินาที ต้องไม่อ่านวน แต่เขียนจบแล้วต้องอ่านใหม่เอง
#[test]
fn a_film_still_being_written_is_read_when_it_settles() {
    let room = Room::new();
    let path = room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    room.index.read_all();
    for part in ["ครึ่ง", "ครบ"] {
        std::fs::write(&path, part).unwrap();
        room.index.touched(Path::new(&path));
        room.index.read_all();
        assert_eq!(
            room.find("ทะเล", Some(&path), false).total,
            1,
            "ใช้ของเดิมไปก่อน"
        );
    }
    assert_eq!(room.reads().len(), 1);
    assert!(
        room.index.state.lock().unwrap().doubts.any(),
        "ต้องกลับมาดูเอง"
    );
    let film = std::fs::File::options().write(true).open(&path).unwrap();
    let before = std::time::SystemTime::now() - Duration::from_secs(60);
    film.set_modified(before).unwrap();
    drop(film);
    room.index.read_all();
    assert_eq!(room.reads().len(), 1, "เขียนจบแล้วอ่านใหม่");
    assert!(!room.index.state.lock().unwrap().doubts.any());
}

/// ตัวเฝ้าโฟลเดอร์บอก หรือค้นทุกเรื่องอยู่ ก็ตามทันโดยไม่ต้องถามเรื่องนั้น
#[test]
fn a_change_is_noticed_without_asking_for_the_film() {
    let room = Room::new();
    let path = room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    room.index.read_all();
    room.write("ดาวเหนือ", ".th.srt", "ไปภูเขากัน");
    room.index.touched(Path::new(&path));
    room.index.read_all();
    assert_eq!(room.find("ภูเขา", None, false).total, 1);
    room.write("ดาวเหนือ", ".en.srt", "to the mountain");
    room.index.state.lock().unwrap().looked = None;
    room.find("mountain", None, false);
    room.index.read_all();
    assert_eq!(room.find("mountain", None, false).total, 1);
}

/// 🔴 สองคลังแยกไฟล์กัน เรื่องย้ายคลังแล้วไม่เหลืออะไรในคลังเดิม
#[test]
fn the_two_libraries_never_mix() {
    let room = Room::new();
    let plain = room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    let secret = room.shelve("ลับเฉพาะ", true, "", "ทะเลลับเฉพาะ");
    room.index.read_all();
    assert_eq!(room.kept("regular"), ["0000abcd-0000.jsonl"]);
    assert_eq!(room.kept("adult"), ["0000abcd-0001.jsonl"]);
    let paths = |adult| -> Vec<String> {
        let found = room.find("ทะเล", None, adult);
        found.hits.into_iter().map(|h| h.film.path).collect()
    };
    assert_eq!(paths(false), std::slice::from_ref(&plain));
    assert_eq!(paths(true), std::slice::from_ref(&secret));
    for (path, adult) in [(&secret, false), (&plain, true)] {
        let other = room.find("ทะเล", Some(path), adult);
        assert_eq!(
            (other.state, other.total),
            (Standing::Ready, 0),
            "ถามเรื่องของอีกคลัง"
        );
    }
    room.change("ดาวเหนือ", |film| film.adult = true);
    assert!(paths(false).is_empty(), "หายจากคลังเดิมทันทีที่เปลี่ยนป้าย");
    assert!(room.kept("regular").is_empty(), "ไฟล์ดัชนีในคลังเดิมถูกลบ");
    room.index.read_all();
    assert_eq!(paths(true).len(), 2);
    let sums = room.index.sums();
    assert_eq!((sums.regular.total, sums.adult.total), (0, 2));
}

#[test]
fn a_renamed_film_keeps_what_was_read() {
    let room = Room::new();
    room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    room.index.read_all();
    let (old, new) = (room.path("ดาวเหนือ"), room.path("ดาวใต้"));
    std::fs::rename(&old, &new).unwrap();
    std::fs::rename(old.with_extension("th.srt"), new.with_extension("th.srt")).unwrap();
    room.change("ดาวเหนือ", |film| {
        film.path = new.to_string_lossy().to_string();
        film.title = "ดาวใต้".into();
    });
    room.index.library_changed();
    room.index.read_all();
    let found = room.find("ทะเล", None, false);
    assert_eq!(room.reads(), ["ดาวเหนือ"], "ไม่ต้องอ่านใหม่");
    assert_eq!(found.hits[0].film.title, "ดาวใต้");
    let file = new.with_extension("th.srt").to_string_lossy().to_string();
    assert_eq!(found.hits[0].file, Some(file), "ที่อยู่ซับตามชื่อใหม่");
}

#[test]
fn films_that_left_the_shelf_leave_nothing_behind() {
    let room = Room::new();
    room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    room.shelve("สายลม", false, "", "ลมทะเล");
    room.index.read_all();
    room.fake.films.lock().unwrap().remove(0);
    room.news();
    assert_eq!(room.find("ทะเล", None, false).total, 1);
    assert_eq!(room.news(), [news(false, None, 1, 1)]);
    assert_eq!(room.kept("regular"), ["0000abcd-0001.jsonl"]);
    // เอาออกตอนโปรแกรมปิดอยู่
    room.fake.films.lock().unwrap()[0].id = Some("0000abcd-0009".into());
    let next = Room::open(&room.fake);
    next.sync();
    next.tidy();
    assert!(room.kept("regular").is_empty());
}

/// ไดรฟ์ถอดอยู่ ไม่นับว่ายังอ่านไม่ครบ เสียบกลับแล้วใช้ของเดิมได้เลย
#[test]
fn films_on_an_unplugged_drive_wait_quietly() {
    let room = Room::new();
    room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    room.shelve("สายลม", false, "", "ลมทะเล");
    room.index.read_all();
    room.change("ดาวเหนือ", |film| film.missing = true);
    let found = room.find("ทะเล", None, false);
    assert_eq!((found.state, found.total), (Standing::Ready, 1));
    room.change("ดาวเหนือ", |film| film.missing = false);
    assert_eq!(room.find("ทะเล", None, false).total, 2);
    assert_eq!(room.reads().len(), 2);
}

/// ไฟล์ขาดท้ายรู้ตอนอ่านประโยค ไฟล์ขาดตั้งแต่ต้นรู้ตอนค้น
#[test]
fn a_damaged_index_file_is_read_again_quietly() {
    for keep in [2, 1] {
        let room = Room::new();
        let path = room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
        room.index.read_all();
        let file = room.kept_file("regular", 0);
        let whole = std::fs::read_to_string(&file).unwrap();
        let rows: Vec<&str> = whole.lines().take(keep).collect();
        std::fs::write(&file, rows.join("\n")).unwrap();
        let ask = || room.find("ทะเล", Some(&path), false);
        assert!(ask().hits.is_empty());
        assert_eq!(ask().state, Standing::Waiting, "เหลือ {keep} บรรทัด");
        room.index.read_asked();
        assert_eq!(ask().hits.len(), 1);
    }
}

/// ไฟล์ที่ไม่อยู่บนชั้นแต่เปิดดูอยู่ ต้องได้คำตอบ ไม่ใช่รอไปตลอด
#[test]
fn a_film_off_the_shelf_gets_an_answer() {
    let room = Room::new();
    room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    room.index.read_all();
    room.news();
    for (title, body, lines, state) in [
        ("นอกชั้น", "", "ทะเลนอกชั้น", Standing::Ready),
        ("นอกชั้น ภาพ", "image", "", Standing::Image),
        ("นอกชั้น ว่าง", "", "", Standing::None),
        ("นอกชั้น เสีย", "fail", "", Standing::Failed),
        ("นอกชั้น ช้า", "later", "", Standing::Failed),
    ] {
        let path = room.shelve(title, false, body, lines);
        room.fake.films.lock().unwrap().pop();
        assert_eq!(
            room.find("ทะเล", Some(&path), true).state,
            Standing::Waiting
        );
        room.index.read_asked();
        assert_eq!(
            room.news(),
            [news(true, Some(&path), 0, 0)],
            "บอกคลังที่คนเปิดอยู่"
        );
        let found = room.find("ทะเล", Some(&path), true);
        assert_eq!(found.state, state, "{title}");
        assert_eq!(found.total, usize::from(state == Standing::Ready));
        assert_eq!(found.why.is_empty(), state != Standing::Failed);
    }
    assert_eq!(room.find("ทะเล", None, true).total, 0, "ไม่ขึ้นตอนค้นทุกเรื่อง");
    assert_eq!(room.find("ทะเล", None, false).total, 1);
    let gone = room.find("ทะเล", Some("D:\\ไม่มีโฟลเดอร์นี้\\หาย.mkv"), false);
    assert_eq!(gone.state, Standing::Waiting);
    room.index.read_asked();
    let gone = room.find("ทะเล", Some("D:\\ไม่มีโฟลเดอร์นี้\\หาย.mkv"), false);
    assert_eq!(gone.state, Standing::Failed);
    assert!(gone.why.contains("หาไฟล์หนังไม่เจอ"));
}

#[test]
fn only_a_few_films_off_the_shelf_are_remembered() {
    let room = Room::new();
    for n in 0..GUESTS * 2 + 3 {
        let path = room.shelve(&format!("นอกชั้น {n}"), false, "", "ทะเล");
        room.fake.films.lock().unwrap().pop();
        room.find("ทะเล", Some(&path), false);
        room.index.read_asked();
        assert_eq!(room.find("ทะเล", Some(&path), false).total, 1);
        assert!(room.kept("guest").len() <= GUESTS);
    }
}

/// เครื่องแน่นไม่ใช่ไฟล์เสีย ไม่เขียนลงดิสก์ และลองใหม่เมื่อถึงเวลา ไม่วนอ่านไม่หยุด
#[test]
fn a_busy_machine_is_tried_again_later() {
    let room = Room::new();
    let path = room.shelve("ดาวเหนือ", false, "later", "ไปทะเลกัน");
    room.index.read_all();
    assert_eq!(
        room.find("ทะเล", Some(&path), false).state,
        Standing::Failed
    );
    assert!(room.kept("regular").is_empty());
    room.index.library_changed();
    room.index.read_all();
    assert_eq!(room.reads().len(), 1, "ยังไม่ถึงเวลา");
    let mut state = room.index.state.lock().unwrap();
    let entry = state.shelf(Side::Regular).all_mut().next().unwrap().1;
    entry.again = Some(Instant::now());
    drop(state);
    room.index.library_changed();
    room.index.read_all();
    assert_eq!(room.reads().len(), 1, "ถึงเวลาแล้วลองใหม่");
}

#[test]
fn a_subtitle_that_breaks_the_reader_stops_nothing_else() {
    let room = Room::new();
    let odd = room.shelve("ก ซับแปลก", false, "boom", "ทะเล");
    room.shelve("ข ปกติ", false, "", "ทะเล");
    room.index.read_all();
    let found = room.find("ทะเล", None, false);
    assert_eq!((found.state, found.total), (Standing::Ready, 1));
    assert_eq!(room.find("ทะเล", Some(&odd), false).state, Standing::Failed);
}

/// เรื่องที่คนรอมีคนอ่านให้ แม้ตัวที่อ่านทั้งคลังติดเรื่องใหญ่อยู่
#[test]
fn a_film_someone_waits_for_does_not_queue() {
    let room = Room::new();
    room.shelve("ก เรื่องใหญ่", false, "", "ทะเล");
    let path = room.shelve("ข เรื่องที่ถาม", false, "", "ทะเล");
    let long = Duration::from_secs(20);
    *room.fake.slow.lock().unwrap() = Some(("ก เรื่องใหญ่".into(), long));
    room.index.begin();
    let from = Instant::now();
    while room.find("ทะเล", Some(&path), false).total == 0 {
        assert!(from.elapsed() < long / 2, "ต้องไม่รอเรื่องใหญ่");
        std::thread::sleep(Duration::from_millis(20));
    }
    room.fake
        .closing
        .store(true, std::sync::atomic::Ordering::SeqCst);
    room.index.ring();
}

#[test]
fn memory_is_given_back_and_searching_still_works() {
    let room = Room::new();
    let path = room.shelve("ดาวเหนือ", false, "", "ไปทะเลกัน");
    room.index.read_all();
    let held = || {
        let mut state = room.index.state.lock().unwrap();
        let entry = state.shelf(Side::Regular).all().next().unwrap().1;
        entry.folded.is_some()
    };
    assert_eq!(room.find("ทะเล", Some(&path), false).total, 1);
    assert!(held(), "ค้นแล้วจำไว้");
    room.index.save_memory(Duration::from_secs(60));
    assert!(held(), "เพิ่งค้น ยังไม่คืน");
    room.index.save_memory(Duration::ZERO);
    assert!(!held());
    assert_eq!(room.find("ทะเล", Some(&path), false).total, 1);
}
