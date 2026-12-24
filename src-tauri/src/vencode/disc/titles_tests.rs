use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::disc::find::find;
use crate::vencode::disc::testkit::bluray;

/// หนังเรื่องเดียวแม้มีรายการเล่นสองเลข · ของแถมสั้นไม่แสดงแต่บอกจำนวน · ภาษากับบทมาจากแผ่น
#[test]
fn a_disc_lists_its_film_once() {
    let dir = TempDir::new("disc-titles");
    let place = find(&bluray(&dir)).unwrap();
    let disc = look(&tools(), &place, "ลอง".into()).unwrap();
    assert_eq!((disc.titles.len(), disc.short), (1, 1), "{disc:?}");
    let film = &disc.titles[0];
    assert_eq!(film.id, 800);
    assert!((film.seconds - 70.0).abs() < 0.01, "{}", film.seconds);
    assert_eq!((film.chapters, film.width, film.height), (2, 320, 180));
    assert!(film.size > 100_000);
    let langs: Vec<&str> = film.audio.iter().map(|a| a.lang.as_str()).collect();
    assert_eq!(langs, ["eng", "jpn"]);
    assert_eq!(film.audio[0].codec, "AC-3");
}

#[test]
fn a_disc_without_playlists_says_so() {
    let dir = TempDir::new("disc-empty");
    std::fs::create_dir_all(dir.path().join("BDMV/PLAYLIST")).unwrap();
    let place = find(dir.path()).unwrap();
    let why = look(&tools(), &place, String::new()).unwrap_err();
    assert!(why.contains("คัดลอกมาไม่ครบ"), "{why}");
}
