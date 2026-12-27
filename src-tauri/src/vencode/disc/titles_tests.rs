use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::disc::find::find;
use crate::vencode::disc::testkit::bluray;

/// ถามเรื่องในแผ่น · stop ดูจากจำนวนครั้งที่บอกความคืบหน้าแล้ว
fn ask(
    place: &Place,
    stop: &(dyn Fn(usize) -> bool + Sync),
) -> (Result<Disc, ApplyProblem>, Vec<String>) {
    let (tools, work) = (tools(), TempDir::new("disc-ask"));
    let told = std::sync::Mutex::new(vec![]);
    let seen = || told.lock().unwrap().len();
    let cx = Ctx {
        tools: &tools,
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop: &|| stop(seen()),
        emit: &|s| told.lock().unwrap().push(s.phase),
    };
    let made = look(&cx, place, "ลอง".into());
    (made, told.into_inner().unwrap())
}

/// หนังเรื่องเดียวแม้มีรายการเล่นสองเลข · ของแถมสั้นไม่แสดงแต่บอกจำนวน · ภาษากับบทมาจากแผ่น
#[test]
fn a_disc_lists_its_film_once() {
    let dir = TempDir::new("disc-titles");
    let place = find(&bluray(&dir)).unwrap();
    let (disc, told) = ask(&place, &|_| false);
    let disc = disc.unwrap();
    assert_eq!(told, ["กำลังอ่านเรื่องที่ 1 จาก 1"]);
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
    let why = ask(&place, &|_| false).0.unwrap_err();
    assert!(why.title.contains("คัดลอกมาไม่ครบ"), "{why:?}");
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
        3 => Ok(Some(None)),
        4 => Err("ffprobe ไม่ตอบ".to_string()),
        6.. => Err("เกินสารบัญ".to_string()),
        _ => Ok(Some(Some(DiscTitle {
            id,
            seconds: if id == 5 { 7200.0 } else { 20.0 },
            ..DiscTitle::default()
        }))),
    };
    let found = every(Some(5), &ask).unwrap();
    let ids: Vec<u32> = found.titles.iter().map(|t| t.id).collect();
    assert_eq!((ids, found.short, found.broken), (vec![5], 2, 2));
    // ไม่มีสารบัญ ถามจนไม่มีแบบเดิม
    let found = every(None, &ask).unwrap();
    assert_eq!((found.titles.len(), found.short, found.broken), (0, 2, 0));
    let why = every(Some(2), &|_| Err("ffprobe ไม่ตอบ".into())).map(|_| ());
    assert_eq!(why.unwrap_err(), "ffprobe ไม่ตอบ");
    let why = every(Some(2), &|_| Ok(Some(None))).map(|_| ());
    assert!(why.unwrap_err().contains("คัดลอกมาไม่ครบ"));
}

/// กดหยุดตอนอ่านแผ่น เลิกถามเรื่องที่เหลือ ไม่บอกว่าแผ่นเสีย (AUDIT encode ข้อ 86)
#[test]
fn reading_a_disc_can_be_stopped() {
    let dir = TempDir::new("disc-stop-look");
    let place = find(&bluray(&dir)).unwrap();
    let (made, told) = ask(&place, &|seen| seen > 0);
    assert_eq!(
        (made.unwrap_err().kind.as_str(), told.len()),
        ("cancelled", 1)
    );
    let asked = std::cell::Cell::new(0);
    let film = |id: u32| {
        asked.set(id);
        Ok((id < 3).then(|| Some(DiscTitle::default())))
    };
    assert_eq!(every(Some(99), &film).unwrap().short, 2);
    assert_eq!(asked.get(), 3);
}
