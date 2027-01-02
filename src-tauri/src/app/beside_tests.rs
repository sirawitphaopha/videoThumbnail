//! ไฟล์ข้างหนังต้องตามไปครบ ที่ไปไม่ได้ต้องบอก และไม่ทับของใคร (BUGS ข้อ 1526)
use super::*;
use crate::app::testkit::{TempDir, hold_shut};

fn folder(names: &[&str]) -> TempDir {
    let t = TempDir::new("beside");
    for name in names {
        fs::write(t.path().join(name), name).unwrap();
    }
    t
}

fn rename(t: &TempDir, from: &str, to: &str) -> Followed {
    let (old, new) = (t.path().join(from), t.path().join(to));
    let files = find(&old);
    assert_eq!(
        would_stay(&files, &new).len(),
        files.len() - can_go(&files, &new)
    );
    fs::rename(&old, &new).unwrap();
    follow(&files, &new)
}

fn can_go(files: &[Beside], to: &Path) -> usize {
    files.iter().filter(|f| way(f, to).1.is_none()).count()
}

fn names(t: &TempDir) -> Vec<String> {
    let mut all: Vec<String> = fs::read_dir(t.path())
        .unwrap()
        .map(|e| name_of(&e.unwrap().path()))
        .collect();
    all.sort();
    all
}

#[test]
fn everything_beside_the_film_follows() {
    let t = folder(&[
        "ก.mkv",
        "ก.th.srt",
        "ก.nfo",
        "ก.nfo.bak",
        "ก.nfo.1798875167192.bak",
        "ก-poster.jpg",
        "ก-poster-2.png",
        "กข.srt",
        "อื่น.srt",
    ]);
    let done = rename(&t, "ก.mkv", "ใหม่.mkv");
    assert_eq!((done.moved.len(), done.left.len()), (6, 0), "{done:?}");
    assert_eq!(
        names(&t),
        [
            "กข.srt",
            "อื่น.srt",
            "ใหม่-poster-2.png",
            "ใหม่-poster.jpg",
            "ใหม่.mkv",
            "ใหม่.nfo",
            "ใหม่.nfo.1798875167192.bak",
            "ใหม่.nfo.bak",
            "ใหม่.th.srt",
        ]
    );
}

#[test]
fn what_cannot_follow_is_named_and_nothing_is_overwritten() {
    let t = folder(&["ก.mkv", "ก.th.srt", "ก.en.srt", "ข.th.srt"]);
    let held = hold_shut(&t.path().join("ก.en.srt"));
    let done = rename(&t, "ก.mkv", "ข.mkv");
    drop(held);
    let left: Vec<&str> = done.left.iter().map(|l| l.name.as_str()).collect();
    assert_eq!(done.moved.len(), 0);
    assert!(
        left.contains(&"ก.th.srt") && left.contains(&"ก.en.srt"),
        "{left:?}"
    );
    assert_eq!(
        fs::read_to_string(t.path().join("ข.th.srt")).unwrap(),
        "ข.th.srt"
    );
}

#[test]
fn a_subtitle_shared_by_two_files_stays() {
    let t = folder(&["ก.mkv", "ก.mp4", "ก.srt"]);
    let done = rename(&t, "ก.mkv", "ข.mkv");
    assert_eq!(done.left.len(), 1);
    assert!(done.left[0].why.contains("อีกไฟล์"));
    assert!(t.path().join("ก.srt").exists());
}

/// แก้แค่ตัวพิมพ์เล็กใหญ่ ไฟล์ข้างเคียงเปลี่ยนตามได้ ไม่ใช่ชื่อชน
#[test]
fn changing_only_letter_case_is_not_a_clash() {
    let t = folder(&["abc.mkv", "abc.srt"]);
    let done = rename(&t, "abc.mkv", "ABC.mkv");
    assert_eq!(done.left, []);
    assert!(names(&t).contains(&"ABC.srt".to_string()));
}

/// ถามกี่เรื่องก็อ่านโฟลเดอร์ครั้งเดียว · ลบไฟล์หลังอ่านแล้วคำตอบต้องยังเหมือนเดิม (BUGS ข้อ 1526)
#[test]
fn one_read_answers_every_film_in_the_folder() {
    let t = folder(&[
        "A-1.mkv",
        "a-1.th.srt",
        "A-10.mkv",
        "A-10.nfo",
        "B.mkv",
        "B.srt",
    ]);
    let all = Folder::read(t.path());
    for name in ["a-1.th.srt", "A-10.nfo", "B.srt"] {
        fs::remove_file(t.path().join(name)).unwrap();
    }
    let tails = |film: &str| -> Vec<String> {
        let got = all.beside(&t.path().join(film));
        got.into_iter().map(|b| b.tail).collect()
    };
    assert_eq!(tails("A-1.mkv"), [".th.srt"], "A-10 เป็นคนละเรื่อง");
    assert_eq!(tails("A-10.mkv"), [".nfo"]);
    assert_eq!(tails("B.mkv"), [".srt"]);
}
