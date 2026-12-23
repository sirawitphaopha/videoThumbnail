use super::*;
use crate::app::testkit::TempDir;

fn spec(crf: f64) -> EncodeSpec {
    let mut spec = EncodeSpec::default();
    spec.video.rate.crf = crf;
    spec
}

struct Shelf {
    dir: TempDir,
}

impl Shelf {
    fn new(tag: &str) -> Self {
        Self {
            dir: TempDir::new(tag),
        }
    }
    fn file(&self) -> std::path::PathBuf {
        self.dir.path().join("encode-presets.json")
    }
    fn names(&self) -> Vec<String> {
        all(&self.file())
            .unwrap()
            .into_iter()
            .map(|p| p.name)
            .collect()
    }
}

/// ชื่อซ้ำต่อท้าย (2) (3) ไม่แยกตัวใหญ่ตัวเล็ก · แก้ชุดเดิมรหัสคงเดิม ชื่อเดิมของตัวเองไม่นับว่าซ้ำ
#[test]
fn taken_names_get_a_number() {
    let s = Shelf::new("venc-mine-name");
    let first = save(&s.file(), None, "  Anime 1080p ", spec(18.0)).unwrap();
    save(&s.file(), None, "anime 1080P", spec(19.0)).unwrap();
    save(&s.file(), None, "Anime 1080p", spec(20.0)).unwrap();
    assert_eq!(
        s.names(),
        ["Anime 1080p", "anime 1080P (2)", "Anime 1080p (3)"]
    );

    let again = save(&s.file(), Some(&first.id), "Anime 1080p", spec(22.0)).unwrap();
    assert_eq!(
        (again.id.as_str(), again.name.as_str()),
        (first.id.as_str(), "Anime 1080p")
    );
    let have = all(&s.file()).unwrap();
    assert_eq!((have.len(), have[0].spec.video.rate.crf), (3, 22.0));
    let ids: std::collections::HashSet<_> = have.iter().map(|p| &p.id).collect();
    assert_eq!(ids.len(), 3);
}

#[test]
fn a_bad_name_or_a_gone_preset_is_refused() {
    let s = Shelf::new("venc-mine-bad");
    assert!(save(&s.file(), None, "   ", spec(1.0)).is_err());
    assert!(save(&s.file(), None, &"ก".repeat(101), spec(1.0)).is_err());
    assert!(save(&s.file(), Some("mine-0"), "x", spec(1.0)).is_err());
    assert!(!s.file().exists());
}

/// ส่งออกแล้วนำเข้าได้ค่าเดิมทุกช่อง ลบแล้วหายเฉพาะตัวนั้น · ขอบที่ตัดเป็นของเรื่อง ไม่ติดมากับชุด
#[test]
fn a_preset_travels_whole() {
    let s = Shelf::new("venc-mine-trip");
    let kept = save(&s.file(), None, "ของฉัน", spec(17.5)).unwrap();
    let out = s.dir.path().join("ชุด.json");
    export(&s.file(), &kept.id, &out).unwrap();
    let text = std::fs::read_to_string(&out).unwrap();
    assert!(!text.contains("crop") && !text.contains(&kept.id), "{text}");

    let back = import(&s.file(), &out).unwrap();
    assert_eq!((back.name.as_str(), &back.spec), ("ของฉัน (2)", &kept.spec));
    delete(&s.file(), &kept.id).unwrap();
    assert_eq!(s.names(), ["ของฉัน (2)"]);
    assert!(export(&s.file(), &kept.id, &out).is_err());

    // Notepad เติมป้ายต้นไฟล์
    std::fs::write(&out, format!("\u{feff}{text}")).unwrap();
    import(&s.file(), &out).unwrap();
}

/// ไฟล์นำเข้าที่ใช้ไม่ได้ทุกแบบบอกเหตุผล ชุดเดิมไม่ถูกแตะแม้ไบต์เดียว
#[test]
fn a_bad_import_changes_nothing() {
    let s = Shelf::new("venc-mine-import");
    save(&s.file(), None, "ของเดิม", spec(20.0)).unwrap();
    let before = std::fs::read(s.file()).unwrap();
    let from = s.dir.path().join("นำเข้า.json");
    let label = format!("\"kind\": \"{KIND}\", \"name\": \"x\"");
    for (text, word) in [
        ("{ ครึ่งไฟล์".to_string(), "เสีย"),
        ("{}".into(), "ไม่ใช่ชุดค่า"),
        ("[1, 2]".into(), "ไม่ใช่ชุดค่า"),
        (
            "{ \"kind\": \"อื่น\", \"name\": \"x\", \"spec\": {} }".into(),
            "ไม่ใช่ชุดค่า",
        ),
        (format!("{{ {label} }}"), "ไม่ใช่ชุดค่า"),
        (
            format!("{{ {label}, \"spec\": {{ \"video\": {{ \"encoder\": \"อนาคต\" }} }} }}"),
            "ไม่รู้จักตัวเข้ารหัส",
        ),
        (" ".repeat(2 << 20), "ใหญ่เกิน"),
    ] {
        std::fs::write(&from, &text).unwrap();
        let why = import(&s.file(), &from).unwrap_err();
        assert!(
            why.contains(word),
            "{} ได้ {why}",
            &text[..text.len().min(60)]
        );
    }
    assert!(import(&s.file(), &s.dir.path().join("ไม่มี.json")).is_err());
    assert_eq!(std::fs::read(s.file()).unwrap(), before);
}

/// ไฟล์ชุดของฉันเสีย บอก ไม่ถือว่าว่าง ไม่เขียนทับ
#[test]
fn a_broken_shelf_is_reported_and_kept() {
    let s = Shelf::new("venc-mine-broken");
    std::fs::write(s.file(), "[ เสีย").unwrap();
    assert!(all(&s.file()).is_err());
    assert!(save(&s.file(), None, "ใหม่", spec(20.0)).is_err());
    assert!(delete(&s.file(), "x").is_err());
    assert_eq!(std::fs::read_to_string(s.file()).unwrap(), "[ เสีย");
}
