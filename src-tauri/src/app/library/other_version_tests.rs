use super::*;
use crate::app::testkit::TempDir;

fn film(id: &str) -> Movie {
    Movie {
        id: id.into(),
        path: format!("D:\\หนัง\\{id}.mkv"),
        size: 10,
        mtime: 5,
        added: 100,
        rating: 4,
        status: "ok".into(),
        sha256: Some("aa".into()),
        ..Movie::default()
    }
}

fn open(file: &Path) -> LibraryStore {
    LibraryStore::load(file.to_path_buf())
}

/// เขียนคลังแบบรุ่น 0.14.9 · เรื่องที่ออกจากชั้นเหลือแค่เลข ที่อยู่ ปก ดาว หัวใจ
fn saved_by_old(file: &Path, movies: &[Movie], parked: &serde_json::Value) {
    let old = serde_json::json!({ "version": 1, "movies": movies, "parked": parked });
    fs::write(file, old.to_string()).unwrap();
}

/// เปิดรุ่นเก่าแล้วบันทึกกี่รอบก็ตาม ผลตรวจ ค่า hash และวันที่ขึ้นชั้นของเรื่องที่ออกจากชั้นต้องกลับมา ดาวที่แก้ในรุ่นเก่าใช้ของใหม่
#[test]
fn history_comes_back_after_an_older_program_saved() {
    let dir = TempDir::new("lib-older");
    let file = dir.path().join("library.json");
    let store = open(&file);
    *store.parked.lock().unwrap() = ["a", "b", "c"].map(film).to_vec();
    store.save().unwrap();
    store.save().unwrap();
    // a แก้ดาวในรุ่นเก่า · b กลับขึ้นชั้นในรุ่นเก่า · c รุ่นเก่าทำหาย
    let back = Movie {
        added: 900,
        status: "unchecked".into(),
        sha256: None,
        ..film("b")
    };
    let a = serde_json::json!([{ "id": "a", "path": "D:\\หนัง\\a.mkv", "rating": 2 }]);
    for _ in 0..3 {
        saved_by_old(&file, std::slice::from_ref(&back), &a);
    }
    fs::copy(&file, file.with_extension("json.bak")).unwrap();
    let again = open(&file);
    let parked = again.parked.lock().unwrap().clone();
    let of = |id: &str| parked.iter().find(|p| p.id == id).unwrap().clone();
    assert_eq!(
        of("a"),
        Movie {
            rating: 2,
            ..film("a")
        }
    );
    assert_eq!(of("c"), film("c"));
    let b = again.movies.lock().unwrap()[0].clone();
    assert_eq!(
        (b.sha256.as_deref(), b.status.as_str(), b.added),
        (Some("aa"), "ok", 100)
    );
    assert_eq!(parked.len(), 2);
}

/// เปิดด้วยรุ่นเดิมไม่เอาของเก่ามาทับ เรื่องที่ล้างออกไปแล้วไม่กลับมา · คลังจากก่อนมีไฟล์แยกเปิดได้ตามเดิม
#[test]
fn nothing_is_given_back_when_this_program_wrote_last() {
    let dir = TempDir::new("lib-same");
    let file = dir.path().join("library.json");
    saved_by_old(&file, &[film("x")], &serde_json::json!([film("a")]));
    let store = open(&file);
    assert_eq!(*store.parked.lock().unwrap(), [film("a")]);
    store.save().unwrap();
    store.parked.lock().unwrap().clear();
    store.save().unwrap();
    assert!(open(&file).parked.lock().unwrap().is_empty());
}

/// ถอยมาเปิดคลังของรุ่นใหม่กว่า ไฟล์เดิมต้องอยู่ครบทุกไบต์ในอีกชื่อ และต้องบอก
#[test]
fn a_newer_library_is_copied_before_it_is_overwritten() {
    let dir = TempDir::new("lib-newer");
    let file = dir.path().join("library.json");
    let newer = r#"{"version":99,"movies":[],"parked":[],"ของใหม่":[1,2]}"#;
    fs::write(&file, newer).unwrap();
    let store = open(&file);
    let told = store.load_warning.lock().unwrap().clone().unwrap();
    assert!(told.contains("รุ่นใหม่กว่า") && told.contains("library.newer-99-"));
    store.save().unwrap();
    let copies: Vec<String> = fs::read_dir(dir.path())
        .unwrap()
        .flatten()
        .filter(|e| {
            e.file_name()
                .to_string_lossy()
                .starts_with("library.newer-99-")
        })
        .map(|e| fs::read_to_string(e.path()).unwrap())
        .collect();
    assert_eq!(copies, [newer]);
    assert!(
        open(&file).load_warning.lock().unwrap().is_none(),
        "บอกครั้งเดียว"
    );
}
