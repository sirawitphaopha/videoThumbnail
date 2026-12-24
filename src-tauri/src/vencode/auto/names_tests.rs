//! เทสแม่แบบชื่อ (BUGS ข้อ 1171)
use std::path::{Component, Path};

use proptest::prelude::*;

use super::*;

fn facts() -> Facts {
    Facts {
        name: "หนัง A".into(),
        title: "เรื่อง A".into(),
        preset: "ดูที่ทีวี".into(),
        codec: "HEVC".into(),
        res: "1080p".into(),
        date: "2026-12-24".into(),
    }
}

fn place(folder: &str, stem: &str) -> Place {
    Place {
        folder: folder.into(),
        stem: stem.into(),
    }
}

#[test]
fn slots_are_filled_and_slashes_make_folders() {
    let made = |rule: &str| fill(rule, &facts());
    assert_eq!(made("{name}"), Ok(place("", "หนัง A")));
    assert_eq!(
        made(r"{codec}\{name} [{res}]"),
        Ok(place("HEVC", "หนัง A [1080p]"))
    );
    assert_eq!(
        made("{date}/{preset}/{title}"),
        Ok(place(r"2026-12-24\ดูที่ทีวี", "เรื่อง A"))
    );
}

#[test]
fn rules_that_cannot_work_are_told() {
    let why = |rule: &str| fill(rule, &facts()).unwrap_err();
    assert!(why("{nope}").contains("{nope}"));
    assert!(why("{name").contains("ปิดไม่ครบ"));
    assert!(why("name}").contains("ปิดไม่ครบ"));
    assert!(why("").contains("ว่าง"));
    assert!(why(r"a\\b").contains("ว่าง"));
    assert!(why(r"D:\{name}").contains(':'));
    assert!(why(r"1\2\3\4\5\6\{name}").contains("5 ชั้น"));
}

/// ถอยออกนอกโฟลเดอร์ปลายทางไม่ได้ ไม่ว่าพิมพ์เองหรือมากับชื่อเรื่อง
#[test]
fn nothing_climbs_out() {
    assert!(fill(r"..\{name}", &facts()).is_err());
    assert!(fill(r"a\..\..\{name}", &facts()).is_err());
    assert!(fill(r"\\server\share\{name}", &facts()).is_err());
    let sly = Facts {
        name: r"..\..\Windows\x".into(),
        title: "C:/a".into(),
        ..facts()
    };
    assert_eq!(fill("{name}", &sly), Ok(place("", ".._.._Windows_x")));
    assert_eq!(fill(r"{title}\{codec}", &sly), Ok(place("C__a", "HEVC")));
}

#[test]
fn names_windows_keeps_for_itself_get_a_mark() {
    let named = |name: &str| {
        let facts = Facts {
            name: name.into(),
            ..facts()
        };
        fill("{name}", &facts).map(|p| p.stem)
    };
    for (name, made) in [
        ("CON", "CON_"),
        ("nul.txt", "nul.txt_"),
        ("com1", "com1_"),
        ("LPT9", "LPT9_"),
        ("COM10", "COM10"),
        ("Console", "Console"),
    ] {
        assert_eq!(named(name).as_deref(), Ok(made));
    }
}

#[test]
fn dots_and_spaces_at_the_end_go() {
    let facts = Facts {
        name: "จบ... ".into(),
        ..facts()
    };
    assert_eq!(fill(r"ก. .\{name}", &facts), Ok(place("ก", "จบ")));
}

proptest! {
    /// ค่าอะไรมาในช่องไหน ได้ที่อยู่ใต้โฟลเดอร์ปลายทางเสมอ จำนวนชั้นเท่ากับที่แม่แบบเขียน
    #[test]
    fn any_value_stays_inside(name in ".{0,40}", title in ".{0,40}") {
        let facts = Facts { name, title, ..facts() };
        if let Ok(made) = fill(r"{title}\{name}", &facts) {
            let whole = Path::new(&made.folder).join(&made.stem);
            prop_assert_eq!(whole.components().count(), 2);
            prop_assert!(whole.components().all(|c| matches!(c, Component::Normal(_))));
        }
    }
}
