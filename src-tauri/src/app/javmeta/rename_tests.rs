//! เทสตั้งชื่อไฟล์ตามรหัส ป้ายฉบับ เลขแผ่น ไฟล์ข้างเคียง และย้อนชื่อ · แบ่งจาก audit_tests.rs ตามเรื่อง (BUGS ข้อ 748)
use super::JavMeta;
use super::rename::format_pattern;
use crate::app::beside::is_sidecar_tail;

/// ตั้งชื่อตามรหัส ป้ายไม่เซ็นเซอร์ ซับจีน เลขแผ่นไม่หาย · ความละเอียดใช้จากไฟล์จริง ชื่อบอก 4K ไม่เชื่อ (BUGS ข้อ 514.1) · หนังสองแผ่นได้ชื่อไม่ชนกัน (AUDIT-2026-12-12 ข้อ 13 · BUGS ข้อ 447.1)
#[test]
fn rename_keeps_edition_and_disc() {
    use super::rename::{edition_parts, split_tail};
    assert_eq!(
        edition_parts("SSIS-001-UC.mp4", None),
        ("-UC".to_string(), String::new())
    );
    assert_eq!(edition_parts("SSIS-001-U.mkv", None).0, "-U");
    assert_eq!(edition_parts("SSIS-001-C.mp4", None).0, "-C");
    assert_eq!(
        edition_parts("SSIS-001-4K.mkv", None).0,
        "",
        "ชื่อบอก 4K ไม่เชื่อ ใช้ความละเอียดจริง (BUGS ข้อ 514.1)"
    );
    assert_eq!(
        edition_parts("SSIS-001-4K.mkv", Some((1280, 720))).0,
        "-720p",
        "ชื่อบอก 4K แต่ไฟล์จริง 720"
    );
    assert_eq!(edition_parts("SSIS-001.mkv", Some((3840, 2160))).0, "-4K");
    assert_eq!(
        edition_parts("SSIS-001-UC.mkv", Some((1920, 1080))).0,
        "-UC-1080p",
        "ป้ายฉบับก่อน ความละเอียดตาม"
    );
    assert_eq!(edition_parts("SSIS-001-leak.mkv", None).0, "-leak");
    assert_eq!(
        edition_parts("SSIS-001-CD2.mp4", None),
        (String::new(), "-cd2".to_string())
    );
    assert_eq!(
        edition_parts("SSIS-001.mp4", None),
        (String::new(), String::new())
    );
    let m = JavMeta {
        code: "SSIS-001".into(),
        title_en: "Title".into(),
        ..Default::default()
    };
    let name = |pat: &str, old: &str| {
        let (p, t) = split_tail(pat, old, None);
        format!("{}{t}", format_pattern(&p, &m, "romaji"))
    };
    assert_eq!(
        name("{code} {title}", "SSIS-001-CD1.mkv"),
        "SSIS-001 Title-cd1"
    );
    assert_ne!(
        name("{code} {title}", "SSIS-001-CD1.mkv"),
        name("{code} {title}", "SSIS-001-CD2.mkv"),
        "สองแผ่นชื่อไม่ชน"
    );
    assert_eq!(
        name("{code}{edition}{part} {title}", "SSIS-001-UC-CD2.mkv"),
        "SSIS-001-UC-cd2 Title",
        "ตัวแทนในแพตเทิร์นไม่ต่อท้ายซ้ำ"
    );
    assert_eq!(
        name("{code} {title}", "SSIS-001.mkv"),
        "SSIS-001 Title",
        "ไฟล์ไม่มีป้าย ชื่อเหมือนเดิม"
    );
}

/// ไฟล์ข้างเคียงแบบ Jellyfin Kodi ย้ายตามตอนตั้งชื่อใหม่ (AUDIT-2026-12-12 ข้อ 30 · BUGS ข้อ 450.3)
#[test]
fn sidecar_tail_accepts_jellyfin_artwork() {
    for ok in [
        "-fanart.jpg",
        "-fanart1.jpg",
        "-thumb.png",
        "-banner.jpg",
        "-clearart.png",
        "-clearlogo.png",
        "-disc.png",
        "-trailer.mp4",
        "-poster.png",
        "-landscape2.jpg",
    ] {
        assert!(is_sidecar_tail(ok), "{ok} ต้องนับเป็นไฟล์ข้างเคียง");
    }
    for bad in [
        "-behind.jpg",
        "-fanart",
        "-fanart.jp g",
        "-trailer.a.mp4",
        "-cd2.mkv",
    ] {
        assert!(!is_sidecar_tail(bad), "{bad} ต้องไม่นับ");
    }
}

/// ย้อนเปลี่ยนชื่อ ไฟล์ที่ข้ามยังจดไว้ กดย้อนซ้ำได้ · ไฟล์ที่คืนแล้วไม่จดซ้ำ (AUDIT-2026-12-12 ข้อ 29 · BUGS ข้อ 450.2)
#[test]
fn undo_keeps_skipped_for_retry() {
    use super::rename::undo_all;
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-undo-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).expect("สร้างโฟลเดอร์ทดสอบได้");
    let p = |n: &str| d.join(n).to_string_lossy().to_string();
    std::fs::write(d.join("new-a.mkv"), b"a").expect("เขียนไฟล์จำลอง a ได้");
    std::fs::write(d.join("new-b.mkv"), b"b").expect("เขียนไฟล์จำลอง b ได้");
    let log = vec![
        (p("old-a.mkv"), p("new-a.mkv")),
        (p("old-b.mkv"), p("new-b.mkv")),
    ];
    // ไฟล์ b ถูกเปิดอยู่ ย้ายไม่ได้
    let locked = p("new-b.mkv");
    let (done, left) = undo_all(&log, &|a, b| {
        if a.to_string_lossy() == locked {
            Err("ถูกเปิดอยู่".into())
        } else {
            std::fs::rename(a, b).map_err(|e| e.to_string())
        }
    });
    assert_eq!(
        (done, left.clone()),
        (1, vec![(p("old-b.mkv"), p("new-b.mkv"))])
    );
    assert!(d.join("old-a.mkv").exists());
    // ปิดโปรแกรมเล่นแล้วกดย้อนอีกครั้ง
    let (done2, left2) = undo_all(&left, &|a, b| {
        std::fs::rename(a, b).map_err(|e| e.to_string())
    });
    assert_eq!((done2, left2.len()), (1, 0));
    assert!(
        d.join("old-b.mkv").exists() && !d.join("new-b.mkv").exists(),
        "ไฟล์ b กลับชื่อเดิมบนดิสก์จริง"
    );
    let _ = std::fs::remove_dir_all(&d);
}

/// ข้อ 511 512 514.2 ป้ายในวงเล็บไม่หาย · ลดโมเสก -RM · บลูเรย์ -BD · แผ่นสองแบบ _2 · ป้ายอยู่หลังชื่อ
#[test]
fn bracket_tags_reduced_mosaic_bluray_and_underscore_disc() {
    use super::rename::{edition_parts, size_of_video, split_tail};
    use crate::media::javname::parse_name;
    let tags = |n: &str| parse_name(n).tags;
    assert!(
        tags("[Reducing Mosaic]AVOP-167 In Kdnapping.ts").contains(&"reduced-mosaic".to_string())
    );
    assert_eq!(
        parse_name("[Reducing Mosaic]AVOP-167 In Kdnapping.ts")
            .parsed
            .code,
        "AVOP-167",
        "ป้ายไม่กวนรหัส"
    );
    assert!(
        tags("FC2PPV 4929323 [Uncensored] Japanese Guy.ts").contains(&"uncensored".to_string()),
        "ป้ายในวงเล็บเหลี่ยม"
    );
    assert!(tags("[4K]EYAN-188 A Married Woman.mp4").contains(&"4k".to_string()));
    assert!(
        tags("CAWD-389 ASMR Onasapo (Blu-ray Disc), A Small Devil.mp4")
            .contains(&"bluray".to_string())
    );
    assert_eq!(
        parse_name("FC2PPV 4929849 [Debut Shoot] An Innocent _2.ts").disc,
        Some(2)
    );
    assert_eq!(
        parse_name("FC2PPV 4929849 [Debut Shoot] An Innocent .ts").disc,
        None
    );
    assert_eq!(
        parse_name("SSIS-001_1.mp4").disc,
        None,
        "_1 ไม่นับ แผ่นแรกไม่มีเลขอยู่แล้ว"
    );
    assert_eq!(
        edition_parts("[Reducing Mosaic]AVOP-167 In.ts", Some((1280, 720))).0,
        "-RM-720p"
    );
    assert_eq!(edition_parts("CAWD-389 (Blu-ray Disc).mp4", None).0, "-BD");
    assert_eq!(
        edition_parts("FC2PPV 4929849 A _2.ts", None).1,
        "-cd2",
        "ชื่อเรื่องขึ้นต้นด้วย A ไม่ใช่แผ่นที่ 1"
    );
    assert_eq!(
        edition_parts("FC2PPV 4820182 A Swollen.mp4", None).1,
        "",
        "A เป็นคำแรกของชื่อเรื่อง"
    );
    assert_eq!(
        edition_parts("SSIS-001-A.mp4", None).1,
        "-cd1",
        "A ท้ายชื่อคือแผ่นที่ 1"
    );
    assert_eq!(size_of_video("1280 × 720 H.264 High"), Some((1280, 720)));
    assert_eq!(
        size_of_video("1280 x 720 H.264"),
        Some((1280, 720)),
        "ตัว x ธรรมดา"
    );
    assert_eq!(size_of_video("H.264"), None);
    let m = JavMeta {
        code: "AVOP-167".into(),
        title_en: "Title".into(),
        ..Default::default()
    };
    let (p, tail) = split_tail(
        "{code} {title}",
        "[Reducing Mosaic]AVOP-167 In.ts",
        Some((1280, 720)),
    );
    assert_eq!(
        format!("{}{tail}", format_pattern(&p, &m, "romaji")),
        "AVOP-167 Title-RM-720p",
        "ป้ายทุกตัวอยู่หลังชื่อ"
    );
}

/// ข้อ 525 ชื่อเรื่องยาวเกิน 150 ตัวอักษร ป้ายฉบับกับเลขแผ่นต่อท้ายหลังตัดความยาว ต้องไม่หายตอนกดเปลี่ยนชื่อจริง สองแผ่นไม่ชนกัน
#[test]
fn long_title_keeps_tail_through_apply() {
    use super::rename::{RenameApplyItem, apply_all, format_pattern, split_tail};
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-longtail-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).expect("สร้างโฟลเดอร์ทดสอบได้");
    let m = JavMeta {
        code: "SSIS-001".into(),
        title_en: "Long Title ".repeat(30),
        ..Default::default()
    };
    let mut items = vec![];
    for disc in ["CD1", "CD2"] {
        let old = format!("SSIS-001-UC-{disc}.mkv");
        std::fs::write(d.join(&old), b"x").expect("เขียนไฟล์จำลองได้");
        let (pat, tail) = split_tail("{code} {title}", &old, Some((1920, 1080)));
        let stem = format!("{}{tail}", format_pattern(&pat, &m, "romaji"));
        assert!(
            stem.chars().count() > 150,
            "ชื่อยาวเกิน 150 จึงทดสอบกรณีนี้ได้ {}",
            stem.chars().count()
        );
        items.push(RenameApplyItem {
            movie_path: d.join(&old).to_string_lossy().to_string(),
            new_stem: stem,
        });
    }
    let done = apply_all(&items, &mut Notes::default());
    assert_eq!((done.done, done.left.len(), done.failed.len()), (2, 0, 0));
    let names: Vec<String> = std::fs::read_dir(&d)
        .expect("อ่านโฟลเดอร์ได้")
        .flatten()
        .map(|e| e.file_name().to_string_lossy().to_string())
        .collect();
    assert!(
        names.iter().any(|n| n.ends_with("-UC-1080p-cd1.mkv")),
        "{names:?}"
    );
    assert!(
        names.iter().any(|n| n.ends_with("-UC-1080p-cd2.mkv")),
        "{names:?}"
    );
    let _ = std::fs::remove_dir_all(&d);
}

/// ข้อ 525 โฟลเดอร์ซ้อนลึกจนเหลือที่ไม่ถึง 8 ตัวอักษร คืนชื่อว่าง ไม่บังคับตัดแบบที่ Windows รับไม่ได้
#[test]
fn fit_stem_refuses_when_no_room() {
    use super::rename::{MAX_PATH_CHARS, fit_stem};
    let deep = std::path::PathBuf::from("C:\\".to_string() + &"a".repeat(MAX_PATH_CHARS - 10));
    assert_eq!(fit_stem(&deep, "SSIS-001 Title", 5), (String::new(), true));
    assert_eq!(
        fit_stem(std::path::Path::new("C:\\x"), "SSIS-001", 5),
        ("SSIS-001".to_string(), false)
    );
}

/// ข้อ 526 ตัวแกะป้ายกับเลขแผ่น · เลขท้ายรหัสซ้ำกับส่วนหน้า · ป้ายสั้นในชื่อเรื่องไม่นับ · เลขแผ่นมีวรรค · ป้ายลดโมเสกขีดล่าง · ช่องว่างก่อนนามสกุล
#[test]
fn edition_parser_edge_cases() {
    use crate::media::javname::parse_name;
    let has = |n: &str, t: &str| parse_name(n).tags.iter().any(|x| x == t);
    assert!(
        has("259LUXU-259-C.mp4", "chinese-sub"),
        "เลข 259 ซ้ำกับส่วนหน้าของรหัส"
    );
    assert!(has("300MIUM-300-UC.mp4", "uncensored"));
    assert!(
        !has("SSIS-001 I Love U.mp4", "uncensored"),
        "U ในชื่อเรื่องไม่ใช่ป้าย"
    );
    assert!(
        !has("SSIS-001 Ch.1 Story.mp4", "chinese-sub"),
        "Ch ในชื่อเรื่องไม่ใช่ป้าย"
    );
    assert!(
        has("SSIS-001-UC.mp4", "uncensored") && has("SSIS-001-UC.mp4", "chinese-sub"),
        "ป้ายติดหลังรหัสยังได้"
    );
    assert_eq!(parse_name("SSIS-001 Part 2.mp4").disc, Some(2));
    assert_eq!(parse_name("SSIS-001 CD 2.mp4").disc, Some(2));
    assert_eq!(parse_name("SSIS-001 Disc-3.mp4").disc, Some(3));
    assert_eq!(
        parse_name("SSIS-001 Title CD2.mp4").disc,
        Some(2),
        "เลขแผ่นท้ายชื่อเรื่องยังได้"
    );
    assert!(has("[Reducing_Mosaic]AVOP-167.ts", "reduced-mosaic"));
    assert!(has("AVOP-167 Reduced-Mosaic.ts", "reduced-mosaic"));
    assert_eq!(
        parse_name("FC2PPV 4929849 An Innocent _2 .ts").disc,
        Some(2),
        "ช่องว่างก่อนนามสกุล"
    );
}

/// สมุดจดจำลอง · full จดไม่ได้ เช่นไดรฟ์ C เต็ม
#[derive(Default)]
struct Notes {
    full: bool,
    kept: Vec<super::rename::Pair>,
}
impl super::rename::Book for Notes {
    fn plan(&mut self, pairs: &[super::rename::Pair]) -> Result<(), String> {
        if self.full {
            return Err("ไดรฟ์เต็ม".into());
        }
        self.kept.extend_from_slice(pairs);
        Ok(())
    }
    fn settle(&mut self, planned: &[super::rename::Pair], real: &[super::rename::Pair]) {
        self.kept.retain(|p| !planned.contains(p));
        self.kept.extend_from_slice(real);
    }
}

fn three_films() -> (
    crate::app::testkit::TempDir,
    Vec<super::rename::RenameApplyItem>,
) {
    let t = crate::app::testkit::TempDir::new("rename-run");
    let items = ["a", "b", "c"].map(|n| {
        let p = t.path().join(format!("{n}.mkv"));
        std::fs::write(&p, n).expect("เขียนหนังทดสอบ");
        super::rename::RenameApplyItem {
            movie_path: p.to_string_lossy().to_string(),
            new_stem: format!("NEW-{n}"),
        }
    });
    std::fs::write(t.path().join("a.th.srt"), "ซับ").expect("เขียนซับ");
    (t, items.to_vec())
}

/// จดประวัติไม่ได้ต้องไม่แตะไฟล์ ไม่งั้นเปลี่ยนไปแล้วย้อนไม่ได้ (BUGS ข้อ 1526)
#[test]
fn no_note_no_rename() {
    let (t, items) = three_films();
    let mut book = Notes {
        full: true,
        ..Default::default()
    };
    let done = super::rename::apply_all(&items, &mut book);
    assert_eq!((done.done, done.failed.len()), (0, 3));
    assert!(done.failed.iter().all(|f| f.why.contains("ไดรฟ์เต็ม")));
    assert!(t.path().join("a.mkv").is_file() && t.path().join("a.th.srt").is_file());
}

/// เรื่องกลางชุดเปลี่ยนไม่ได้ เรื่องอื่นต้องทำต่อ และบอกชื่อเรื่องที่ไม่ได้พร้อมเหตุผล
#[test]
fn one_bad_film_does_not_stop_the_rest() {
    let (t, mut items) = three_films();
    std::fs::write(t.path().join("NEW-b.mkv"), "มีอยู่แล้ว").expect("เขียนไฟล์ขวาง");
    items.insert(
        0,
        super::rename::RenameApplyItem {
            movie_path: t.path().join("หาย.mkv").to_string_lossy().to_string(),
            new_stem: "X".into(),
        },
    );
    let mut book = Notes::default();
    let done = super::rename::apply_all(&items, &mut book);
    let names: Vec<&str> = done.failed.iter().map(|f| f.name.as_str()).collect();
    assert_eq!((done.done, names), (2, vec!["หาย.mkv", "b.mkv"]));
    assert!(t.path().join("NEW-c.mkv").is_file() && t.path().join("NEW-a.th.srt").is_file());
    assert_eq!(book.kept, done.moved, "ที่จดไว้ต้องตรงกับที่ย้ายจริง");
    assert_eq!(done.moved.len(), 3);
}

/// จดไว้ก่อนย้ายแล้วไฟดับ ชื่อเดิมยังอยู่ กดย้อนต้องไม่ขึ้นว่าย้อนไม่ได้
#[test]
fn a_noted_but_never_made_rename_is_not_an_error() {
    let (t, _) = three_films();
    let at = |n: &str| t.path().join(n).to_string_lossy().to_string();
    let log = vec![(at("a.mkv"), at("NEW-a.mkv"))];
    let (done, left) = super::rename::undo_all(&log, &|_, _| Err("ไม่ควรเรียก".into()));
    assert_eq!((done, left.len()), (0, 0));
}

/// แก้แค่ตัวพิมพ์เล็กใหญ่ได้ ซับตามไปด้วย และย้อนกลับได้ (AUDIT รอบ 1 ข้อ 113 · BUGS ข้อ 1533)
#[test]
fn only_the_case_of_a_name_can_change() {
    use super::rename::{RenameApplyItem, apply_all, move_safe, undo_all};
    let t = crate::app::testkit::TempDir::new("rename-case");
    for name in ["abc-001.mkv", "abc-001.th.srt"] {
        std::fs::write(t.path().join(name), name).unwrap();
    }
    let on_disk = || {
        let files = std::fs::read_dir(t.path()).unwrap().flatten();
        let mut names: Vec<String> = files
            .map(|e| e.file_name().to_string_lossy().to_string())
            .collect();
        names.sort();
        names
    };
    let item = RenameApplyItem {
        movie_path: t.path().join("abc-001.mkv").to_string_lossy().to_string(),
        new_stem: "ABC-001".into(),
    };
    let done = apply_all(&[item], &mut Notes::default());
    assert_eq!((done.done, done.failed.len()), (1, 0));
    assert_eq!(on_disk(), ["ABC-001.mkv", "ABC-001.th.srt"]);
    assert_eq!(undo_all(&done.moved, &move_safe), (2, vec![]));
    assert_eq!(on_disk(), ["abc-001.mkv", "abc-001.th.srt"]);
    assert_eq!(
        super::rename::clean_filename("ABC\u{200b}-001\u{feff}"),
        "ABC-001"
    );
}
