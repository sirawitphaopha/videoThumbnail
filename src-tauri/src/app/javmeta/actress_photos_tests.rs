//! เทสรูปนักแสดงหลายรูปต่อคน (BUGS ข้อ 584.50 · actress_photos.rs)

use super::actress_photos::{
    SEP, drop_same, inside_photo_dir, is_photo_of, list_in, pending_in, web_file_name,
};

/// รูปครอปแบบเดิม (ชื่อเท่ากุญแจ) กับรูปใหม่ที่มีตัวคั่นนับเป็นของคนนี้ · กุญแจของอีกคนที่ขึ้นต้นเหมือนกันไม่นับ
#[test]
fn photo_of_matches_key_and_separator_only() {
    let key = "Aoi_0000000000000001";
    assert!(is_photo_of(key, key));
    assert!(is_photo_of(key, &format!("{key}{SEP}web-ab")));
    assert!(is_photo_of(key, &format!("{key}{SEP}crop-1")));
    assert!(!is_photo_of(key, "Aoi_00000000000000012"));
    assert!(!is_photo_of(key, &format!("{key}_x")));
    assert!(!is_photo_of(key, "Aoi Shino_0000000000000002"));
}

/// ลิงก์เดิมได้ชื่อไฟล์เดิม ลิงก์ต่างได้ชื่อต่าง · นามสกุลตามลิงก์ ไม่รู้จักใช้ jpg
#[test]
fn web_file_name_stable_and_keeps_extension() {
    let a = web_file_name("k", "https://pics.dmm.co.jp/mono/actjpgs/aoi_sino.jpg");
    assert_eq!(
        a,
        web_file_name("k", " https://pics.dmm.co.jp/mono/actjpgs/aoi_sino.jpg ")
    );
    assert_ne!(
        a,
        web_file_name("k", "https://pics.dmm.co.jp/mono/actjpgs/kurose_mei.jpg")
    );
    assert!(a.starts_with(&format!("k{SEP}web-")) && a.ends_with(".jpg"));
    assert!(web_file_name("k", "https://x.test/a.PNG?w=1").ends_with(".png"));
    assert!(web_file_name("k", "https://x.test/a").ends_with(".jpg"));
}

/// รายชื่อรูปของคนหนึ่ง ไม่ปนรูปของคนอื่น ไม่เอาไฟล์ที่ยังโหลดไม่เสร็จ
#[test]
fn list_only_this_persons_finished_photos() {
    let dir = std::env::temp_dir().join(format!("mk-actress-photos-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let ok = std::fs::create_dir_all(&dir).is_ok();
    assert!(ok);
    for f in [
        "me.jpg",
        "me--web-1.jpg",
        "me--crop-2.png",
        "me--web-3.part.jpg",
        "me--web-4.jpg.123-0.partial",
        "meow.jpg",
        "other--web-1.jpg",
    ] {
        let _ = std::fs::write(dir.join(f), b"x");
    }
    let mut got: Vec<String> = list_in(&dir, "me")
        .iter()
        .filter_map(|p| {
            std::path::Path::new(p)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
        })
        .collect();
    got.sort();
    assert_eq!(got, vec!["me--crop-2.png", "me--web-1.jpg", "me.jpg"]);
    let _ = std::fs::remove_dir_all(&dir);
}

/// ลิงก์ที่ดึงลงเครื่องแล้วไม่นับ ลิงก์ใหม่นับ ลิงก์ที่ไม่ใช่ http ไม่นับ (BUGS ข้อ 584.65)
#[test]
fn pending_counts_only_new_links() {
    let dir = std::env::temp_dir().join(format!("mk-actress-pending-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    assert!(std::fs::create_dir_all(&dir).is_ok());
    let old = "https://pics.dmm.co.jp/mono/actjpgs/a.jpg".to_string();
    let new = "https://pics.dmm.co.jp/mono/actjpgs/b.jpg".to_string();
    let _ = std::fs::write(dir.join(web_file_name("me", &old)), b"x");
    assert_eq!(pending_in(&dir, "me", std::slice::from_ref(&old)), 0);
    assert_eq!(
        pending_in(&dir, "me", &[old, new.clone(), "ftp://x".into()]),
        1
    );
    // ลิงก์ซ้ำ (ต่างแค่ช่องว่าง) นับครั้งเดียว (Gemini ชุดแรก BUGS ข้อ 592)
    assert_eq!(
        pending_in(&dir, "me", &[new.clone(), new.clone(), format!(" {new} ")]),
        1
    );
    let _ = std::fs::remove_dir_all(&dir);
}

/// ตัวกันลบ ลบได้เฉพาะไฟล์ในโฟลเดอร์รูปนักแสดงตรง ๆ · ไฟล์นอกโฟลเดอร์ ทางออกด้วย .. โฟลเดอร์ลูก และตัวโฟลเดอร์เองไม่ได้ (BUGS ข้อ 584.128 ข้อ 6)
#[test]
fn remove_guard_only_files_directly_in_photo_dir() {
    let root = std::env::temp_dir().join(format!("mk-actress-guard-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    let dir = root.join("actresses");
    assert!(std::fs::create_dir_all(dir.join("sub")).is_ok());
    let _ = std::fs::write(dir.join("me--web-1.jpg"), b"x");
    let _ = std::fs::write(dir.join("sub").join("x.jpg"), b"x");
    let _ = std::fs::write(root.join("outside.jpg"), b"x");
    let s = |p: std::path::PathBuf| p.to_string_lossy().to_string();
    assert!(inside_photo_dir(&dir, &s(dir.join("me--web-1.jpg"))).is_ok());
    assert!(inside_photo_dir(&dir, &s(root.join("outside.jpg"))).is_err());
    assert!(inside_photo_dir(&dir, &s(dir.join("..").join("outside.jpg"))).is_err());
    assert!(inside_photo_dir(&dir, &s(dir.join("sub").join("x.jpg"))).is_err());
    assert!(inside_photo_dir(&dir, &s(dir.join("sub"))).is_err());
    assert!(inside_photo_dir(&dir, &s(dir.join("nope.jpg"))).is_err());
    let _ = std::fs::remove_dir_all(&root);
}

fn temp(name: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!("mk-actress-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    assert!(std::fs::create_dir_all(&dir).is_ok());
    dir
}

/// คนละลิงก์แต่ไฟล์เดียวกัน เก็บใบเดียว ลิงก์ที่สองนับว่าดึงแล้ว · ลบรูปที่เก็บไว้ ดึงใหม่ได้ (BUGS ข้อ 1417.5)
#[test]
fn same_bytes_from_two_links_keep_one_file() {
    let dir = temp("same");
    let one = "https://pics.dmm.co.jp/mono/actjpgs/a.jpg".to_string();
    let two = "https://awsimgsrc.dmm.co.jp/pics_dig/mono/actjpgs/a.jpg".to_string();
    let (p1, p2) = (
        dir.join(web_file_name("me", &one)),
        dir.join(web_file_name("me", &two)),
    );
    let _ = std::fs::write(&p1, b"photo");
    assert!(!drop_same(&dir, "me", &p1), "ใบแรกไม่มีใครซ้ำ");
    let _ = std::fs::write(&p2, b"photo");
    assert!(drop_same(&dir, "me", &p2));
    assert_eq!(list_in(&dir, "me"), vec![p1.to_string_lossy().to_string()]);
    assert_eq!(pending_in(&dir, "me", &[one.clone(), two.clone()]), 0);
    let _ = std::fs::remove_file(&p1);
    assert_eq!(pending_in(&dir, "me", &[one, two]), 2);
    let _ = std::fs::remove_dir_all(&dir);
}

/// ขนาดเท่ากันแต่เนื้อต่าง เก็บทั้งสองใบ · รูปเหมือนกันของคนอื่นไม่เกี่ยว
#[test]
fn different_photo_or_other_person_is_kept() {
    let dir = temp("differ");
    let new = dir.join(format!("me{SEP}web-2.jpg"));
    let _ = std::fs::write(dir.join(format!("me{SEP}web-1.jpg")), b"aaaa");
    let _ = std::fs::write(dir.join(format!("you{SEP}web-1.jpg")), b"bbbb");
    let _ = std::fs::write(&new, b"bbbb");
    assert!(!drop_same(&dir, "me", &new));
    assert!(new.is_file());
    assert_eq!(list_in(&dir, "me").len(), 2);
    let _ = std::fs::remove_dir_all(&dir);
}

/// ไฟล์โหลดค้างเก่ากว่าสิบนาทีถูกลบ ไฟล์ที่กำลังโหลดกับรูปจริงอยู่ครบ (BUGS ข้อ 1526)
#[test]
fn only_old_half_downloads_are_swept() {
    use super::fetch_net::{loading, sweep_partials};
    let t = crate::app::testkit::TempDir::new("sweep");
    let names = [
        "a.jpg",
        "a.jpg.9-1.partial",
        "a.jpg.9-2.partial",
        "mine.partial",
    ];
    for n in names {
        std::fs::write(t.path().join(n), b"x").expect("เขียนไฟล์");
    }
    let hour_ago = std::time::SystemTime::now() - std::time::Duration::from_secs(3600);
    for n in ["a.jpg", "a.jpg.9-1.partial", "mine.partial"] {
        let f = std::fs::File::options().write(true).open(t.path().join(n));
        f.and_then(|f| f.set_modified(hour_ago)).expect("ตั้งเวลา");
    }
    assert_eq!(sweep_partials(t.path()), 1);
    let left: Vec<bool> = names.iter().map(|n| t.path().join(n).is_file()).collect();
    assert_eq!(left, [true, false, true, true]);
    assert!(!loading(&t.path().join("mine.partial")), "ไม่ใช่ชื่อที่ตัวโหลดตั้ง");
}
