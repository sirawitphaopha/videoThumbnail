use super::*;
use crate::app::testkit::TempDir;

#[test]
fn goes_on_from_the_last_finished_piece() {
    let dir = TempDir::new("hint-work");
    let path = dir.path().join("ลึก").join("look.jsonl");
    let mut work: Pieces<u32> = Pieces::open(&path, "ก|1").unwrap();
    work.push(7).unwrap();
    work.push(8).unwrap();
    drop(work);
    // ไฟดับกลางบรรทัด
    let mut file = OpenOptions::new().append(true).open(&path).unwrap();
    file.write_all(b"9").unwrap();
    drop(file);
    let mut work: Pieces<u32> = Pieces::open(&path, "ก|1").unwrap();
    assert_eq!(work.done, [7, 8]);
    work.push(10).unwrap();
    drop(work);
    let work: Pieces<u32> = Pieces::open(&path, "ก|1").unwrap();
    assert_eq!(work.done, [7, 8, 10]);
}

#[test]
fn another_film_or_model_starts_over() {
    let dir = TempDir::new("hint-work");
    let path = dir.path().join("look.jsonl");
    let mut work: Pieces<u32> = Pieces::open(&path, "ก|1").unwrap();
    work.push(7).unwrap();
    drop(work);
    let mut work: Pieces<u32> = Pieces::open(&path, "ก|2").unwrap();
    assert!(work.done.is_empty());
    work.push(3).unwrap();
    drop(work);
    let work: Pieces<u32> = Pieces::open(&path, "ก|2").unwrap();
    assert_eq!(work.done, [3]);
}

#[test]
fn a_spoiled_line_drops_only_what_follows() {
    let dir = TempDir::new("hint-work");
    let path = dir.path().join("hear.jsonl");
    std::fs::write(&path, "\"x\"\n\"ดี\"\nเสีย\n\"หลัง\"\n").unwrap();
    let work: Pieces<String> = Pieces::open(&path, "x").unwrap();
    assert_eq!(work.done, ["ดี"]);
    assert_eq!(std::fs::read(&path).unwrap(), "\"x\"\n\"ดี\"\n".as_bytes());
}
