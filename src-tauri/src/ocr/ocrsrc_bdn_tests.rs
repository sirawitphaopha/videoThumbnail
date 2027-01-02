//! เทสของ ocrsrc.rs ส่วนเปิดไฟล์ BDN XML กับภาพ PNG (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 67)
use super::*;
use crate::app::testkit::TempDir;

fn dot(file: &Path) {
    image::RgbaImage::from_pixel(8, 4, image::Rgba([255, 255, 255, 255]))
        .save(file)
        .unwrap();
}

/// ภาพหายหรือบอกตำแหน่งเพี้ยนต้องนับแล้วบอก เวลาอ่านไม่ออกไม่กระโดดไปต้นเรื่อง
#[test]
fn lost_pictures_in_a_bdn_file_are_counted() {
    let t = TempDir::new("bdn");
    dot(&t.path().join("a.png"));
    let event = |at: &str, x: &str, f: &str| {
        format!(
            r#"<Event InTC="{at}" OutTC="00:00:09:00"><Graphic Width="8" Height="4" X="{x}" Y="10">{f}</Graphic></Event>"#
        )
    };
    let xml = t.path().join("s.xml");
    std::fs::write(
        &xml,
        format!(
            r#"<BDN><Description><Format VideoFormat="576i" FrameRate="25"/></Description><Events>{}{}{}{}</Events></BDN>"#,
            event("00:00:05:00", "20", "a.png"),
            event("พัง", "20", "a.png"),
            event("00:00:20:00", "20", "หาย.png"),
            event("00:00:30:00", "4294967290", "a.png"),
        ),
    )
    .unwrap();
    let got = from_bdn(&t.path().join("work"), &xml).unwrap();
    assert_eq!((got.items.len(), got.broken), (2, 2));
    assert!(got.items[1].img.start >= got.items[0].img.start);
}

/// 2.png มาก่อน 10.png
#[test]
fn numbered_pictures_open_in_counting_order() {
    let mut names = ["ภาพ10.png", "ภาพ2.png", "B1.png", "a3.png", "ภาพ2b.png"];
    names.sort_by_key(|n| by_number(n));
    assert_eq!(
        names,
        ["a3.png", "B1.png", "ภาพ2.png", "ภาพ2b.png", "ภาพ10.png"]
    );
}
