//! เทสรูปนักแสดงลง .actors (BUGS ข้อ 471.2)
use super::*;
use crate::app::javmeta::{Actress, JavMeta};

fn act(name: &str, romaji: &str, kanji: &str, thumb: &str) -> Actress {
    Actress {
        name: name.into(),
        romaji: romaji.into(),
        kanji: kanji.into(),
        aliases: vec![],
        thumb: thumb.into(),
        ..Default::default()
    }
}

#[test]
fn file_name_kodi_style() {
    assert_eq!(file_name("Mizuki Mei").as_deref(), Some("Mizuki_Mei.jpg"));
    // ช่องว่างหลายตัวและแท็บกลายเป็นขีดล่างตัวเดียว ช่องว่างหัวท้ายหาย
    assert_eq!(
        file_name("  Kurimiya \t  Futaba ").as_deref(),
        Some("Kurimiya_Futaba.jpg")
    );
    // ตัวที่ Windows ห้ามหายไป ชื่อญี่ปุ่นคงเดิม
    assert_eq!(
        file_name("A:B/C\\D|E?F*G\"H<I>J").as_deref(),
        Some("ABCDEFGHIJ.jpg")
    );
    assert_eq!(file_name("美谷朱里").as_deref(), Some("美谷朱里.jpg"));
    // จุดท้ายชื่อ Windows ตัดทิ้งเอง ตัดก่อนต่อ .jpg ไม่ให้ได้ ..jpg
    assert_eq!(file_name("Jr. ").as_deref(), Some("Jr.jpg"));
    assert_eq!(file_name("   "), None);
    assert_eq!(file_name("???"), None);
}

#[test]
fn plan_skips_and_dedupes() {
    let tmp = std::env::temp_dir().join(format!("ms-actors-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&tmp);
    std::fs::create_dir_all(tmp.join(DIR)).ok();
    // มีรูปของ Old Pic อยู่แล้ว ห้ามโหลดทับ
    std::fs::write(tmp.join(DIR).join("Old_Pic.jpg"), b"x").ok();
    let m = JavMeta {
        code: "ABC-123".into(),
        actresses: vec![
            act("Mizuki Mei", "", "", "https://pics.example/mei.jpg"),
            act(
                "",
                "Kurimiya Futaba",
                "栗宮ふたば",
                "http://pics.example/futaba.jpg",
            ),
            act("No Pic", "", "", ""),
            act("Bad Scheme", "", "", "ftp://pics.example/x.jpg"),
            act("Old Pic", "", "", "https://pics.example/old.jpg"),
            act("mizuki  mei", "", "", "https://pics.example/dup.jpg"),
        ],
        ..Default::default()
    };
    let got = plan(&m, &tmp.join("ABC-123.mkv"));
    let names: Vec<String> = got
        .iter()
        .map(|(u, d)| {
            format!(
                "{u} {}",
                d.strip_prefix(&tmp)
                    .map(|p| p.display().to_string())
                    .unwrap_or_default()
            )
        })
        .collect();
    let sep = std::path::MAIN_SEPARATOR;
    assert_eq!(
        names,
        vec![
            format!("https://pics.example/mei.jpg .actors{sep}Mizuki_Mei.jpg"),
            format!("http://pics.example/futaba.jpg .actors{sep}Kurimiya_Futaba.jpg"),
        ]
    );
    let _ = std::fs::remove_dir_all(&tmp);
}

#[test]
fn file_name_matches_nfo_actor_name() {
    // ชื่อไฟล์ต้องมาจากชื่อเดียวกับ <actor><name> ใน .nfo ไม่งั้น Kodi จับรูปไม่ได้
    let m = JavMeta {
        code: "X-1".into(),
        actresses: vec![act("", "Hanasaki Rin", "花咲凛", "https://p/x.jpg")],
        ..Default::default()
    };
    let xml = crate::app::javmeta::nfo::render_nfo(&m);
    assert!(xml.contains("<name>Hanasaki Rin</name>"));
    let got = plan(&m, Path::new("/nowhere-ms/X-1.mkv"));
    assert_eq!(got.len(), 1);
    assert!(got[0].1.ends_with("Hanasaki_Rin.jpg"));
}

#[test]
fn plan_without_parent_is_empty() {
    let m = JavMeta {
        actresses: vec![act("A B", "", "", "https://p/a.jpg")],
        ..Default::default()
    };
    assert!(plan(&m, Path::new("")).is_empty());
}

/// ข้อ 539 รูปชั่วคราว Now Printing ไม่อยู่ในรายการโหลด · หน้าที่มาของรูปคือต้นทางของลิงก์
#[test]
fn plan_skips_now_printing_and_referer_is_origin() {
    use super::super::{Actress, JavMeta};
    use super::{plan, referer_of};
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-actors-np-{}", std::process::id()));
    let movie = d.join("SSIS-001.mkv");
    let a = |n: &str, u: &str| Actress {
        name: n.into(),
        romaji: n.into(),
        thumb: u.into(),
        ..Default::default()
    };
    let meta = JavMeta {
        actresses: vec![
            a(
                "A One",
                "https://pics.dmm.co.jp/mono/actjpgs/nowprinting.gif",
            ),
            a("B Two", "https://x.com/NOW_PRINTING.jpg"),
            a("C Three", "https://pics.dmm.co.jp/mono/actjpgs/c_three.jpg"),
        ],
        ..Default::default()
    };
    let got: Vec<String> = plan(&meta, &movie).into_iter().map(|(u, _)| u).collect();
    assert_eq!(
        got,
        vec!["https://pics.dmm.co.jp/mono/actjpgs/c_three.jpg".to_string()]
    );
    assert_eq!(
        referer_of("https://www.javbus.com/pics/actress/abc.jpg").as_deref(),
        Some("https://www.javbus.com/")
    );
    assert_eq!(referer_of("not a url"), None);
}

/// หน้าเว็บผิดพลาดที่ถูกบันทึกเป็น .jpg ไม่นับว่ามีรูป ต้องโหลดใหม่ · รูปจริงและไฟล์ที่อ่านเป็นรูปไม่ออกแต่ไม่ใช่หน้าเว็บ ไม่แตะ (BUGS ข้อ 1526)
#[test]
fn a_saved_error_page_is_not_a_photo() {
    let t = crate::app::testkit::TempDir::new("actors-page");
    let at = |name: &str, body: &[u8]| {
        let p = t.path().join(name);
        std::fs::write(&p, body).expect("เขียนไฟล์");
        p
    };
    assert!(!has_photo(&at("page.jpg", b"\r\n <!DOCTYPE html><html>")));
    assert!(!has_photo(&at("bom.jpg", "\u{feff}<html>".as_bytes())));
    assert!(!has_photo(&at("empty.jpg", b"")));
    assert!(!has_photo(&t.path().join("none.jpg")));
    assert!(has_photo(&at("real.jpg", &[0xff, 0xd8, 0xff, 0xe0, 0, 16])));
    // ความยาวส่วนหัวของรูปบังเอิญเป็นเลขเดียวกับเครื่องหมาย <
    assert!(has_photo(&at(
        "exif.jpg",
        &[0xff, 0xd8, 0xff, 0xe1, b'<', 16]
    )));
    assert!(has_photo(&at("theirs.jpg", b"RIFF....WEBP")));
}
