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
    assert_eq!((disc.broken, disc.over), (0, 0));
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

/// สารบัญของแผ่นแบบที่มี count เรื่อง ตารางเรื่องอยู่เซกเตอร์ที่สอง
fn contents(count: u16) -> Vec<u8> {
    let mut ifo = vec![0; 2 * 2048 + 16];
    ifo[..12].copy_from_slice(b"DVDVIDEO-VMG");
    ifo[0xC4..0xC8].copy_from_slice(&2u32.to_be_bytes());
    ifo[4096..4098].copy_from_slice(&count.to_be_bytes());
    ifo
}

#[test]
fn a_dvd_says_how_many_titles_it_has() {
    assert_eq!(title_count(&contents(8)), Some(8));
    assert_eq!(title_count(&contents(0)), None);
    assert_eq!(title_count(&contents(200)), None, "เกินที่แผ่นมีได้");
    assert_eq!(title_count(&contents(8)[..4097]), None, "คัดลอกมาไม่ครบ");
    assert_eq!(title_count(b"DVDVIDEO-VTS"), None);
    assert_eq!(title_count(&[]), None);
}

/// เรื่องที่สามเปิดไม่ได้ หนังหลักเรื่องที่ห้าต้องยังขึ้น (AUDIT encode ข้อ 36)
#[test]
fn a_broken_title_does_not_hide_the_ones_after_it() {
    let ask = |id: u32| match id {
        3 => Ok(None),
        4 => Err("ffprobe ไม่ตอบ".to_string()),
        6.. => Err("เกินสารบัญ".to_string()),
        _ => Ok(Some(DiscTitle {
            id,
            seconds: if id == 5 { 7200.0 } else { 20.0 },
            ..DiscTitle::default()
        })),
    };
    let found = every(Some(5), &ask).unwrap();
    let ids: Vec<u32> = found.titles.iter().map(|t| t.id).collect();
    assert_eq!((ids, found.short, found.broken), (vec![5], 2, 2));
    // ไม่มีสารบัญ ถามจนไม่มีแบบเดิม
    let found = every(None, &ask).unwrap();
    assert_eq!((found.titles.len(), found.short, found.broken), (0, 2, 0));
    let why = every(Some(2), &|_| Err("ffprobe ไม่ตอบ".into())).map(|_| ());
    assert_eq!(why.unwrap_err(), "ffprobe ไม่ตอบ");
    let why = every(Some(2), &|_| Ok(None)).map(|_| ());
    assert!(why.unwrap_err().contains("คัดลอกมาไม่ครบ"));
}
