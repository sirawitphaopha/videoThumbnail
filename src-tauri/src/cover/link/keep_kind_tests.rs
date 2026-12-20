//! เทสว่าชนิดไฟล์กับคุณภาพที่เลือกในหน้าครอปอยู่ต่อหลังยืนยัน (BUGS ข้อ 856 · รายงานตรวจทานข้อ 10)
//! เดิมปกที่ยืนยันแล้วไม่ได้จดไว้ เปิดครอปใหม่จากแผงรายละเอียด PNG กลับเป็น JPG
use super::*;

fn cover(file: Option<&str>, owned: bool) -> LinkedCover {
    LinkedCover {
        file: file.map(Into::into),
        owned,
        ..Default::default()
    }
}

fn reopened(c: &LinkedCover) -> (Option<String>, Option<u8>) {
    let mut pick = Pick::default();
    pick.keep_kind(c);
    (pick.format, pick.quality)
}

#[test]
fn chosen_kind_survives_confirm() {
    let c = LinkedCover {
        format: Some("png".into()),
        quality: Some(55),
        ..cover(Some("D:/x/หนัง-poster.jpg"), true)
    };
    assert_eq!(reopened(&c), (Some("png".into()), Some(55)));
}

#[test]
fn older_cover_takes_kind_from_its_own_file() {
    let kind = |f, owned| cover(f, owned).kind();
    assert_eq!(kind(Some("D:/x/a.PNG"), true).as_deref(), Some("png"));
    assert_eq!(kind(Some("D:/x/a.jpg"), true).as_deref(), Some("jpg"));
    // ไฟล์ของคนอื่น นามสกุลอื่น หรือจับคู่อย่างเดียว ไม่รู้ว่าเคยเลือกอะไร
    assert_eq!(kind(Some("D:/x/a.png"), false), None);
    assert_eq!(kind(Some("D:/x/a.webp"), true), None);
    assert_eq!(kind(None, true), None);
}

#[test]
fn library_saved_before_the_field_still_opens() {
    let old: LinkedCover = serde_json::from_str(r#"{"orient":"tall","source":"a.jpg"}"#).unwrap();
    assert_eq!((old.format, old.quality), (None, None));
}

#[test]
fn written_cover_records_the_choice() {
    let d = std::env::temp_dir().join(format!("link-kind-{}", pi::unique()));
    fs::create_dir_all(&d).unwrap();
    let src = d.join("a.png");
    image::RgbImage::from_pixel(60, 90, image::Rgb([200, 80, 120]))
        .save(&src)
        .unwrap();
    let (thumbs, covers) = (d.join("t"), d.join("c"));
    let env = WriteEnv {
        tools: &d,
        work: &d,
        thumbs: &thumbs,
        covers: &covers,
        shrink: false,
        format: "jpg",
        quality: 90,
        also_app: false,
    };
    let pick = Pick {
        path: src.to_string_lossy().into(),
        format: Some("png".into()),
        quality: Some(55),
        ..Default::default()
    };
    let made = write_cover(&env, "id", &d.join("หนัง.mkv"), "tall", &pick, "app", None);
    let _ = fs::remove_dir_all(&d);
    let made = made.unwrap_or_else(|e| panic!("{}", e.msg));
    assert_eq!(reopened(&made), (Some("png".into()), Some(55)));
}
