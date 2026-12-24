use super::*;
use crate::app::testkit::TempDir;

fn line(from: f64, text: &str) -> Line {
    Line {
        origin: 0,
        from,
        to: from + 1.0,
        text: text.into(),
    }
}

fn sample() -> (Head, Vec<Line>) {
    let lines = vec![
        line(1.234, "ไป ทะเล\nกันไหม"),
        line(5.0, "\"คำพูด\" \\ {ไม่ใช่ป้าย}"),
    ];
    let told = Told {
        kind: Kind::Lines,
        why: String::new(),
        origins: vec![Origin {
            track: 2,
            beside: None,
            lang: "tha".into(),
        }],
        lines: lines.clone(),
    };
    (Head::new(Print::default(), &told), lines)
}

#[test]
fn what_is_saved_comes_back() {
    let dir = TempDir::new("find-page");
    let file = dir.path().join("a.jsonl");
    let (saved, all) = sample();
    save(&file, &saved, &all).unwrap();
    assert_eq!(head(&file), Some(saved.clone()));
    assert_eq!(lines(&file, &saved), Some(all.clone()));
    let words = fold(all.iter().map(|line| line.text.as_str()));
    assert_eq!(folded(&file, &saved), Some(words));
}

/// ไฟล์ขาดท้าย เนื้อเพี้ยน ว่าง หรือของรุ่นก่อน ถือว่ายังไม่ได้อ่าน
#[test]
fn a_damaged_file_is_the_same_as_no_file() {
    let dir = TempDir::new("find-page-bad");
    let file = dir.path().join("a.jsonl");
    let (saved, all) = sample();
    assert_eq!(head(&file), None);
    save(&file, &saved, &all).unwrap();
    let whole = std::fs::read_to_string(&file).unwrap();
    let rows: Vec<&str> = whole.lines().collect();
    for (name, broken) in [
        ("ขาดหนึ่งประโยค", rows[..3].join("\n")),
        ("ขาดกลางประโยค", whole[..whole.len() - 9].to_string()),
        ("ที่มาไม่มีจริง", whole.replace("{\"o\":0", "{\"o\":7")),
        (
            "ของเรื่องที่อ่านใหม่แล้ว",
            whole.replacen("\"size\":0", "\"size\":1", 1),
        ),
    ] {
        assert_ne!(broken, whole, "{name}");
        std::fs::write(&file, broken).unwrap();
        assert_eq!(lines(&file, &saved), None, "{name}");
    }
    std::fs::write(&file, rows[0]).unwrap();
    assert_eq!(folded(&file, &saved), None, "เหลือแต่หัว");
    for broken in [
        "",
        "ไม่ใช่ JSON",
        &whole.replacen("\"version\":1", "\"version\":0", 1),
    ] {
        std::fs::write(&file, broken).unwrap();
        assert_eq!(head(&file), None, "{broken}");
    }
}
