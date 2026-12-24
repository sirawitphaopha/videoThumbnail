use super::*;
use crate::app::testkit::TempDir;

/// ชี้โฟลเดอร์ของแผ่นหรือโฟลเดอร์ข้างในได้ผลเดียวกัน · โฟลเดอร์หนังธรรมดาไม่ใช่แผ่น
#[test]
fn any_folder_of_the_disc_will_do() {
    let dir = TempDir::new("disc-find");
    let (blue, dvd, plain) = (
        dir.path().join("ก"),
        dir.path().join("ข"),
        dir.path().join("ค"),
    );
    std::fs::create_dir_all(blue.join("BDMV/PLAYLIST")).unwrap();
    std::fs::create_dir_all(dvd.join("VIDEO_TS")).unwrap();
    std::fs::create_dir_all(&plain).unwrap();
    assert_eq!(find(&dvd), None, "ยังไม่มีสารบัญของแผ่น");
    std::fs::write(dvd.join("VIDEO_TS/VIDEO_TS.IFO"), "").unwrap();
    for at in [blue.clone(), blue.join("BDMV"), blue.join("BDMV/PLAYLIST")] {
        let place = find(&at).unwrap();
        assert_eq!((place.kind, place.root), (DiscKind::Bluray, blue.clone()));
    }
    let place = find(&dvd.join("VIDEO_TS")).unwrap();
    assert_eq!((place.kind, place.root), (DiscKind::Dvd, dvd));
    assert_eq!(find(&plain), None);
}
