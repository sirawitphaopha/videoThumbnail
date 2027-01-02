//! คลังที่เสียบางเรื่อง และบันทึกที่ไม่สำเร็จ (BUGS ข้อ 1534)
use super::*;
use crate::app::testkit::TempDir;

fn film(id: &str, stars: u8) -> Value {
    serde_json::json!({ "id": id, "path": format!("D:\\{id}.mkv"), "rating": stars })
}

fn write(path: &Path, movies: &[Value]) {
    let file = serde_json::json!({ "version": other_version::VERSION, "movies": movies, "parked": [], "adult_roots": ["E:\\ก"] });
    fs::write(path, file.to_string()).unwrap();
}

fn stars(lib: &LibraryStore) -> Vec<(String, u8)> {
    let list = lib.movies.lock_peek();
    let mut all: Vec<_> = list.iter().map(|m| (m.id.clone(), m.rating)).collect();
    all.sort();
    all
}

/// เรื่องเดียวผิดชนิด เรื่องอื่นต้องเป็นของล่าสุด เรื่องที่เสียเอาคืนจากไฟล์สำรอง
#[test]
fn one_torn_film_does_not_take_the_library_with_it() {
    let t = TempDir::new("lib-one-torn");
    let p = t.path().join("library.json");
    let mut torn = film("b", 4);
    torn["size"] = "ใหญ่".into();
    write(&p, &[film("a", 5), torn, film("c", 3)]);
    write(&p.with_extension("json.bak"), &[film("a", 1), film("b", 2)]);
    let lib = LibraryStore::load(p.clone());
    let want = [("a", 5), ("b", 2), ("c", 3)].map(|(id, n)| (id.to_string(), n));
    assert_eq!(stars(&lib), want);
    assert_eq!(
        *lib.adult_roots.lock_or_recover(),
        Some(vec!["E:\\ก".to_string()])
    );
    let said = lib.load_warning.lock_or_recover().clone().unwrap();
    assert!(
        said.contains("อ่านไม่ได้ 1 เรื่อง") && said.contains("ได้ 1 เรื่อง"),
        "{said}"
    );
    // ไฟล์ที่เสียเก็บไว้ และบันทึกแล้วเปิดใหม่ไม่เตือนอีก
    let kept = |e: fs::DirEntry| {
        e.file_name()
            .to_string_lossy()
            .starts_with("library.broken")
    };
    assert!(fs::read_dir(t.path()).unwrap().flatten().any(kept));
    lib.save().unwrap();
    let again = LibraryStore::load(p);
    assert_eq!(stars(&again), want);
    assert!(again.load_warning.lock_or_recover().is_none());
}

/// บันทึกไม่ได้ ดาวในโปรแกรมต้องกลับเป็นของเดิม ไม่ไปลงไฟล์กับงานถัดไป
#[test]
fn a_rating_that_was_not_saved_is_taken_back() {
    let t = TempDir::new("lib-take-back");
    let p = t.path().join("library.json");
    write(&p, &[film("a", 1)]);
    let lib = LibraryStore::load(p.clone());
    let block = p.with_extension("json.tmp");
    fs::create_dir(&block).unwrap();
    let why = lib.change_movie("a", |m| m.rating = 5).unwrap_err();
    assert!(why.starts_with("บันทึกคลังหนังไม่สำเร็จ"), "{why}");
    assert_eq!(stars(&lib), [("a".to_string(), 1)]);
    fs::remove_dir(&block).unwrap();
    assert_eq!(lib.change_movie("a", |m| m.rating = 5).unwrap().rating, 5);
    assert_eq!(stars(&LibraryStore::load(p)), [("a".to_string(), 5)]);
    assert!(lib.change_movie("ไม่มี", |_| {}).is_err());
}

/// ไฟล์ที่เขียนเองล่าสุดไม่ต้องอ่านซ้ำ · มีใครทำไฟล์เสียหลังจากนั้น ไฟล์สำรองที่ดีต้องไม่โดนทับ
#[test]
fn a_file_broken_by_someone_else_never_reaches_the_backup() {
    let t = TempDir::new("lib-stamp");
    let p = t.path().join("library.json");
    write(&p, &[film("a", 1)]);
    let lib = LibraryStore::load(p.clone());
    lib.save().unwrap();
    assert_eq!(*lib.wrote.lock_or_recover(), stamp(&p));
    fs::write(&p, "{ เสีย").unwrap();
    lib.save().unwrap();
    assert!(read_library(&p.with_extension("json.bak")).is_some());
    assert!(read_library(&p).is_some());
}

/// งานอ่านโฟลเดอร์ล้มกลางทาง ธงกำลังอ่านต้องคืน ไม่งั้นเปลี่ยนชื่อหนังไม่ได้จนปิดโปรแกรม
#[test]
fn a_scan_that_dies_gives_the_shelf_back() {
    let t = TempDir::new("lib-scan-dies");
    let lib = Arc::new(LibraryStore::load(t.path().join("library.json")));
    let reading = cmds::Reading::begin(&lib).unwrap();
    assert!(lib.is_scanning() && cmds::Reading::begin(&lib).is_none());
    let died = std::thread::spawn(move || {
        let _reading = reading;
        panic!("ล้มกลางทาง");
    });
    assert!(died.join().is_err());
    assert!(!lib.is_scanning());
}

/// คิดค่า hash ใหม่ไม่สำเร็จ ค่าเดิมต้องอยู่ให้เทียบ
#[test]
fn a_hash_that_cannot_be_read_again_is_kept() {
    let old = || Movie {
        status: "ok".into(),
        sha256: Some("เดิม".into()),
        ..Default::default()
    };
    let mut m = old();
    rehashed(&mut m, Err("ไดรฟ์หลุด".into()));
    assert_eq!(
        (m.status.as_str(), m.sha256.as_deref()),
        ("changed", Some("เดิม"))
    );
    let mut m = old();
    rehashed(&mut m, Ok("ใหม่".into()));
    assert_eq!(
        (m.status.as_str(), m.sha256.as_deref()),
        ("ok", Some("ใหม่"))
    );
}
