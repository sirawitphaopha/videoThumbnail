//! เทสของ many.rs · เรื่องที่พังไม่พาเรื่องอื่นพัง และจดคลังไม่ได้ต้องคืนปกเดิม
use super::*;

/// โฟลเดอร์ชั่วคราวของเทส ลบเองตอนจบแม้เทสตก
struct Temp(PathBuf);
impl Temp {
    fn new(name: &str) -> Self {
        let d = std::env::temp_dir().join(format!("medikammer-many-{name}-{}", std::process::id()));
        fs::create_dir_all(&d).expect("สร้างโฟลเดอร์เทส");
        Self(d)
    }
}
impl Drop for Temp {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn cover(source: &str) -> LinkedCover {
    LinkedCover {
        orient: "tall".into(),
        source: source.into(),
        thumb: format!("{source}.thumb"),
        ..Default::default()
    }
}
fn pairing(id: &str) -> Pairing {
    Pairing {
        id: id.into(),
        store: "link".into(),
        tall: None,
        wide: None,
        ready: None,
    }
}
fn library(path: PathBuf) -> LibraryStore {
    let lib = LibraryStore::load(path);
    for id in ["a", "b"] {
        lib.movies.lock().expect("ล็อกคลัง").push(Movie {
            id: id.into(),
            linked: vec![cover("เดิม")],
            ..Default::default()
        });
    }
    lib
}
fn sources(lib: &LibraryStore) -> Vec<String> {
    let list = lib.movies.lock().expect("ล็อกคลัง");
    list.iter().map(|m| m.linked[0].source.clone()).collect()
}

#[test]
fn one_failure_does_not_stop_the_rest() {
    let t = Temp::new("part");
    let file = t.0.join("library.json");
    let lib = library(file.clone());
    let list = [pairing("a"), pairing("b"), pairing("หาย")];
    let made = vec![Err("รูปเสีย".into()), Ok(vec![cover("ใหม่")]), Ok(vec![])];
    let (out, gone) = put_all(&lib, &list, made).expect("จดคลังได้");
    assert_eq!(out[0].1.as_ref().err().map(String::as_str), Some("รูปเสีย"));
    assert_eq!(out[1].1.as_ref().expect("สำเร็จ").linked[0].source, "ใหม่");
    assert!(out[2].1.is_err(), "หนังที่ไม่อยู่ในคลังต้องบอกว่าไม่สำเร็จ");
    assert_eq!(gone.len(), 1, "ปกเดิมของเรื่องที่สำเร็จเอาออกได้");
    // อ่านจากดิสก์ใหม่ ต้องได้ของที่เพิ่งจด
    assert_eq!(sources(&LibraryStore::load(file)), ["เดิม", "ใหม่"]);
}

#[test]
fn failed_save_puts_old_covers_back() {
    let t = Temp::new("fail");
    // ที่เก็บคลังอยู่ใต้ไฟล์ธรรมดา เขียนไม่ได้แน่นอน
    let block = t.0.join("ไฟล์");
    fs::write(&block, b"x").expect("เขียนไฟล์เทส");
    let lib = library(block.join("library.json"));
    let list = [pairing("a"), pairing("a"), pairing("b")];
    let made = ["1", "2", "3"].map(|s| Ok(vec![cover(s)])).into();
    assert!(put_all(&lib, &list, made).is_err());
    assert_eq!(sources(&lib), ["เดิม", "เดิม"]);
}
