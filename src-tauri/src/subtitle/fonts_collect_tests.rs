use super::*;
use crate::app::testkit::TempDir;

const ASS: &str = "[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Courier New,40,0,0
Style: Other,ฟอนต์สมมติ,40,0,0
";

#[test]
fn fonts_go_beside_the_sub_without_overwriting() {
    let t = TempDir::new("fonts-collect");
    let sub = t.path().join("ซับ.ass");
    let want = Collected {
        files: 1,
        lost: vec!["ฟอนต์สมมติ".into()],
    };
    assert_eq!(collect(&sub, ASS, None).unwrap(), want);
    let count = || {
        std::fs::read_dir(t.path().join("fonts"))
            .unwrap()
            .flatten()
            .count()
    };
    assert_eq!(count(), 1);
    // เก็บซ้ำไม่งอกไฟล์เพิ่ม
    assert_eq!(collect(&sub, ASS, None).unwrap(), want);
    assert_eq!(count(), 1);
    // ไฟล์ชื่อเดียวกันของคนอื่นต้องอยู่ครบ
    let folder = t.path().join("fonts");
    let font = Path::new(r"C:\Windows\Fonts\georgia.ttf");
    std::fs::write(folder.join("georgia.ttf"), b"mine").unwrap();
    copy_in(font, &folder).unwrap();
    assert_eq!(std::fs::read(folder.join("georgia.ttf")).unwrap(), b"mine");
    assert!(folder.join("georgia (2).ttf").exists());
}

/// ฟอนต์ที่เครื่องไหนก็ไม่ได้ลงไว้ ตัวปกติของ Georgia ที่เปลี่ยนชื่อข้างในเป็นชื่อยาวเท่ากัน
fn renamed_georgia() -> Vec<u8> {
    let mut font = std::fs::read(r"C:\Windows\Fonts\georgia.ttf").unwrap();
    let wide = |s: &str| {
        s.encode_utf16()
            .flat_map(u16::to_be_bytes)
            .collect::<Vec<u8>>()
    };
    for (old, new) in [
        (wide("Georgia"), wide("Qeorgia")),
        (b"Georgia".to_vec(), b"Qeorgia".to_vec()),
    ] {
        let spots: Vec<usize> = (0..font.len() - old.len())
            .filter(|at| font[*at..].starts_with(&old))
            .collect();
        for at in spots {
            font[at..at + new.len()].copy_from_slice(&new);
        }
    }
    font
}

/// หนังแนบมาแต่ตัวปกติ ซับขอตัวหนา ใช้ตัวปกติได้ ไม่บอกว่าหาไม่เจอ (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 53)
#[test]
fn a_regular_font_from_the_film_stands_in_for_bold() {
    let t = TempDir::new("fonts-bold");
    let film = t.path().join("film");
    std::fs::create_dir(&film).unwrap();
    let sub = t.path().join("a.ass");
    std::fs::write(film.join("g.ttf"), renamed_georgia()).unwrap();
    let want = |bold| crate::subtitle::fonts::FontWant {
        name: "Qeorgia".into(),
        bold,
        italic: false,
    };
    let both = [want(true), want(false)];
    assert_eq!(files_for(&sub, None, &both), [None, None], "เครื่องนี้ไม่มีฟอนต์นี้");
    let mine = Some(film.join("g.ttf"));
    assert_eq!(files_for(&sub, Some(&film), &both), [mine.clone(), mine]);
}
