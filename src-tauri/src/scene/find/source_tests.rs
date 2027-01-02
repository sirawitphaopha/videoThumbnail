use super::*;
use crate::app::testkit::TempDir;

fn folder(names: &[&str]) -> (TempDir, Folder) {
    let dir = TempDir::new("find-source");
    for name in names {
        std::fs::write(dir.path().join(name), name.as_bytes()).unwrap();
    }
    let folder = Folder::open(dir.path()).unwrap();
    (dir, folder)
}

fn tails(folder: &Folder, film: &str) -> Vec<String> {
    let print = folder
        .print(Path::new("D:\\x").join(film).as_path())
        .unwrap();
    print.beside.into_iter().map(|b| b.tail).collect()
}

#[test]
fn finds_the_subtitles_that_belong_to_the_film() {
    let (_dir, all) = folder(&[
        "ดาวเหนือ (2023).mkv",
        "ดาวเหนือ (2023).th.srt",
        "ดาวเหนือ (2023).ass",
        "ดาวเหนือ (2023).JPSC.SMI",
        "ดาวเหนือ (2023).jpg",
        "ดาวเหนือ (2023).nfo",
        "ดาวเหนือ (2023).ตัวอย่าง ภาคต่อ.srt",
        "ดาวเหนือ (2023) ภาคพิเศษ.srt",
        "อีกเรื่อง.srt",
    ]);
    assert_eq!(
        tails(&all, "ดาวเหนือ (2023).mkv"),
        [".ass", ".JPSC.SMI", ".th.srt"]
    );
    assert!(all.print(Path::new("D:\\x\\ไม่มีเรื่องนี้.mkv")).is_none());
}

/// ชื่อที่หน้าดูหนังโหลดซับให้ ต้องค้นได้ด้วย
#[test]
fn a_language_beside_the_name_needs_no_dot() {
    let (_dir, all) = folder(&[
        "Harbor.mkv",
        "Harbor [Thai].srt",
        "Harbor_en.ass",
        "Harbor - ซับไทย.srt",
        "Harbor (Japanese) SDH.srt",
        // ของเรื่องอื่นที่ชื่อขึ้นต้นเหมือนกัน
        "Harbor มวยไทย.srt",
        "Harbor 2.srt",
        "Harbor Lights.srt",
        "Harbor [Thai] ตอนจบ.srt",
        "Harbor forced.srt",
        "Harbors.th.srt",
        "Harbor Thai.mp4",
        "Harbor Thai.srt",
    ]);
    let mut found = tails(&all, "Harbor.mkv");
    found.sort();
    assert_eq!(
        found,
        [
            " (Japanese) SDH.srt",
            " - ซับไทย.srt",
            " [Thai].srt",
            "_en.ass"
        ]
    );
}

/// Movie.5.srt เป็นของ Movie.5.mkv ไม่ใช่ของ Movie.mkv
#[test]
fn a_subtitle_of_the_next_film_is_not_ours() {
    let (_dir, all) = folder(&["เรื่อง.mkv", "เรื่อง.5.mp4", "เรื่อง.5.srt", "เรื่อง.srt"]);
    assert_eq!(tails(&all, "เรื่อง.mkv"), [".srt"]);
    assert_eq!(tails(&all, "เรื่อง.5.mp4"), [".srt"]);
}

#[test]
fn names_are_matched_without_case_but_kept_as_written() {
    let (dir, all) = folder(&["Harbor Lights.mkv", "HARBOR LIGHTS.Th.SRT"]);
    let film = dir.path().join("Harbor Lights.mkv");
    let print = all.print(&film).unwrap();
    assert_eq!(print.beside[0].tail, ".Th.SRT");
    assert!(beside_path(&film, &print.beside[0].tail).is_file());
}

#[test]
fn picture_subtitles_are_told_from_text() {
    let beside = |tail: &str| Beside {
        tail: tail.into(),
        stamp: Stamp::default(),
    };
    let dvd = [beside(".sub"), beside(".idx")];
    assert!(dvd.iter().all(|b| b.sort(&dvd) == Sort::Image));
    let old = [beside(".sub"), beside(".th.idx")];
    assert_eq!(old[0].sort(&old), Sort::Text, "ไม่มีคู่คือซับข้อความแบบเก่า");
    assert_eq!(beside(".sup").sort(&[]), Sort::Image);
    assert_eq!(beside(".th.srt").sort(&[]), Sort::Text);
    assert_eq!(beside(".th.srt").label(), ".th");
}

/// เปลี่ยนเนื้อโดยขนาดเท่าเดิมในวินาทีเดียวกัน ต้องยังเห็นว่าเปลี่ยน
#[test]
fn a_change_of_the_same_size_is_seen() {
    let (dir, before) = folder(&["เรื่อง.mkv", "เรื่อง.srt"]);
    let film = dir.path().join("เรื่อง.mkv");
    std::thread::sleep(std::time::Duration::from_millis(5));
    std::fs::write(dir.path().join("เรื่อง.srt"), "เรื่อง.sr2".as_bytes()).unwrap();
    let after = Folder::open(dir.path()).unwrap();
    let (before, after) = (before.print(&film).unwrap(), after.print(&film).unwrap());
    assert_eq!(before.beside[0].stamp.size, after.beside[0].stamp.size);
    assert_ne!(before, after);
}

#[test]
fn only_films_and_subtitles_matter() {
    for name in ["ก.MKV", "ก.th.srt", "ก.idx", "ก.smi"] {
        assert!(matters(Path::new(name)), "{name}");
    }
    for name in ["ก.jpg", "ก.partial", "ก", "ก.nfo"] {
        assert!(!matters(Path::new(name)), "{name}");
    }
}

/// ไฟล์ที่วันที่แก้ไขเก่ากว่าปี 1970 ต้องยังอยู่ในรายชื่อ (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 86)
#[test]
fn a_file_older_than_1970_is_still_there() {
    let (dir, _) = folder(&["Harbor.mkv", "Harbor.th.srt"]);
    let old = UNIX_EPOCH - Duration::from_secs(86_400 * 365 * 300);
    for name in ["Harbor.mkv", "Harbor.th.srt"] {
        let file = std::fs::File::options()
            .write(true)
            .open(dir.path().join(name));
        file.and_then(|f| f.set_modified(old)).unwrap();
    }
    let all = Folder::open(dir.path()).unwrap();
    assert_eq!(tails(&all, "Harbor.mkv"), [".th.srt"]);
}
