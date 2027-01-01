//! เทสจดปกลงคลังตอนเลขของหนังเปลี่ยนหรือหนังหายระหว่างเขียนรูป และพักคู่รอยืนยันของหนังที่หาย
use super::*;
use crate::app::testkit::TempDir;

fn movie(id: &str, path: &str) -> Movie {
    Movie {
        id: id.into(),
        path: path.into(),
        ..Default::default()
    }
}

/// ปกตั้งที่เขียนไฟล์จริงไว้ในโฟลเดอร์ทดลอง
fn cover(dir: &Path, name: &str) -> LinkedCover {
    let file = dir.join(name);
    let thumb = dir.join(format!("เล็ก-{name}"));
    fs::write(&file, name).unwrap();
    fs::write(&thumb, "t").unwrap();
    LinkedCover {
        orient: "tall".into(),
        store: "beside".into(),
        owned: true,
        file: Some(file.to_string_lossy().into()),
        thumb: thumb.to_string_lossy().into(),
        ..Default::default()
    }
}

fn library(dir: &Path, movies: Vec<Movie>) -> LibraryStore {
    let lib = LibraryStore::load(dir.join("library.json"));
    *lib.movies.lock().unwrap() = movies;
    lib
}

#[test]
fn book_finds_the_movie_by_path_when_the_id_changed() {
    let dir = TempDir::new("book");
    let lib = library(dir.path(), vec![movie("ใหม่", r"D:\หนัง\ก.mkv")]);
    let c = cover(dir.path(), "ก-poster.jpg");
    let (m, gone) = book(&lib, "เก่า", r"d:\หนัง\ก.MKV", vec![c]).unwrap();
    assert_eq!((m.id.as_str(), m.linked.len(), gone.len()), ("ใหม่", 1, 0));
    assert_eq!(lib.movies.lock().unwrap()[0].linked.len(), 1);
}

#[test]
fn refused_covers_leave_no_files_behind() {
    let dir = TempDir::new("book-undo");
    let lib = library(dir.path(), vec![movie("อื่น", r"D:\หนัง\ข.mkv")]);
    let c = cover(dir.path(), "ก-poster.jpg");
    let (file, thumb) = (c.file.clone().unwrap(), c.thumb.clone());
    let back = book(&lib, "ก", r"D:\หนัง\ก.mkv", vec![c]).unwrap_err();
    undo_written(&Before::of(&[]), &back);
    assert!(!Path::new(&file).exists(), "รูปข้างหนังต้องไม่ค้าง");
    assert!(!Path::new(&thumb).exists(), "ภาพเล็กต้องไม่ค้าง");
}

#[test]
fn undo_keeps_files_the_old_cover_still_uses() {
    let dir = TempDir::new("book-keep");
    let old = cover(dir.path(), "ก-poster.jpg");
    undo_written(
        &Before::of(std::slice::from_ref(&old)),
        std::slice::from_ref(&old),
    );
    assert!(Path::new(old.file.as_deref().unwrap()).exists());
    assert!(Path::new(&old.thumb).exists());
}

/// แถวรอยืนยันที่มีรูปและครอปแล้ว
fn waiting_row(id: &str, path: &str) -> Row {
    Row {
        id: id.into(),
        movie: path.into(),
        status: "manual".into(),
        ticked: true,
        tall: Some(Pick {
            path: r"D:\รูป\ก.jpg".into(),
            geo: Some(Geometry::default()),
            ..Default::default()
        }),
        ..Default::default()
    }
}

#[test]
fn pairs_wait_until_their_movie_comes_back() {
    let (a, b) = (r"D:\หนัง\ก.mkv", r"D:\หนัง\ข.mkv");
    let blank = Row {
        tall: None,
        ..waiting_row("ข", b)
    };
    let mut d = LinkFile {
        rows: vec![waiting_row("ก", a), blank],
        ..Default::default()
    };
    refresh_rows(&mut d, &[]);
    assert_eq!((d.rows.len(), d.parked.len()), (0, 1), "แถวที่ไม่มีรูปไม่ต้องพัก");
    // เขียนลงไฟล์แล้วอ่านกลับ คู่ที่พักไว้ต้องยังอยู่
    let mut d: LinkFile = serde_json::from_slice(&serde_json::to_vec(&d).unwrap()).unwrap();
    refresh_rows(&mut d, &[movie("เลขใหม่", a)]);
    assert_eq!((d.rows.len(), d.parked.len()), (1, 0));
    assert_eq!(d.rows[0].id, "เลขใหม่");
    assert!(
        d.rows[0].tall.as_ref().unwrap().geo.is_some(),
        "ค่าครอปต้องกลับมาด้วย"
    );
}

#[test]
fn a_newer_pair_wins_over_the_parked_one() {
    let a = r"D:\หนัง\ก.mkv";
    let mut newer = waiting_row("ก", a);
    newer.title = "ใหม่".into();
    let mut d = LinkFile {
        rows: vec![newer],
        parked: vec![waiting_row("ก", a)],
        ..Default::default()
    };
    refresh_rows(&mut d, &[movie("ก", a)]);
    assert_eq!((d.rows.len(), d.parked.len()), (1, 0));
    assert_eq!(d.rows[0].title, "ใหม่");
}

#[test]
fn an_empty_row_takes_the_parked_pair_back() {
    let a = r"D:\หนัง\ก.mkv";
    let mut d = LinkFile {
        rows: vec![Row {
            tall: None,
            status: "none".into(),
            ..waiting_row("ก", a)
        }],
        parked: vec![waiting_row("ก", a)],
        ..Default::default()
    };
    refresh_rows(&mut d, &[movie("ก", a)]);
    assert_eq!((d.rows.len(), d.parked.len()), (1, 0));
    assert!(d.rows[0].tall.is_some());
}

/// รูปขนาดที่กำหนดเขียนลงดิสก์
fn picture(file: &Path, w: u32, h: u32) {
    image::RgbImage::new(w, h).save(file).unwrap();
}

#[test]
fn art_lying_the_wrong_way_cannot_fill_the_slot() {
    let dir = TempDir::new("wrong-way");
    let at = |n: &str| dir.path().join(n);
    picture(&at("ก-poster.jpg"), 160, 90);
    picture(&at("ข-poster.jpg"), 60, 90);
    picture(&at("ก-landscape.jpg"), 160, 90);
    picture(&at("ข-LANDSCAPE.jpg"), 60, 90);
    assert!(wrong_way(&at("ก-poster.jpg")));
    assert!(!wrong_way(&at("ข-poster.jpg")));
    assert!(!wrong_way(&at("ก-landscape.jpg")));
    assert!(wrong_way(&at("ข-LANDSCAPE.jpg")));
    assert!(!wrong_way(&at("ไม่มี-poster.jpg")), "อ่านไม่ได้ให้ตอนยืนยันตัดสิน");
}

#[test]
fn a_wrong_way_conflict_is_marked_on_the_row() {
    let dir = TempDir::new("wrong-row");
    let art = dir.path().join("ก-poster.jpg");
    picture(&art, 160, 90);
    let mut r = waiting_row("ก", "ก.mkv");
    let e = CoverProblem {
        msg: "ชน".into(),
        conflict: Some(art.to_string_lossy().into()),
    };
    settle_row(&mut r, Some(&e));
    assert!(r.conflict_wrong_way && r.ticked);
}
