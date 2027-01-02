use super::*;
use crate::app::testkit::TempDir;

/// ไฟดับหรือไดรฟ์เต็มกลางทางต้องไม่เหลือไฟล์ชื่อจริงที่เนื้อไม่ครบ และไม่ทับของเดิม (BUGS ข้อ 1534)
#[test]
fn a_picture_gets_its_name_only_when_whole() {
    let dir = TempDir::new("grab-write");
    let path = dir.path().join("หนัง 0001.png");
    let here = || std::fs::read_dir(dir.path()).unwrap().count();
    assert_eq!(write_new(&path, b"one"), Ok(true));
    assert_eq!(write_new(&path, b"two"), Ok(false));
    assert_eq!(std::fs::read(&path).unwrap(), b"one");
    assert_eq!(here(), 1, "ไม่เหลือไฟล์ชั่วคราว");
    // ชื่อยาวเกินที่ Windows รับ เขียนไฟล์ชั่วคราวได้แต่ตั้งชื่อจริงไม่ได้ ไฟล์ชั่วคราวต้องถูกลบ
    let long = dir.path().join(format!("{}.png", "ก".repeat(300)));
    assert!(write_new(&long, b"x").is_err_and(|why| why.contains("ตั้งชื่อ")));
    assert_eq!(here(), 1);
}

/// ขอภาพพร้อมซับแต่ซับใช้ไม่ได้ ต้องบอก ไม่บันทึกภาพเปล่าที่ชื่อบอกว่ามีซับ (BUGS ข้อ 1534)
#[test]
fn a_broken_subtitle_picture_is_told() {
    let item = |ov: Option<OvGeo>| SaveItem {
        n: 1,
        ms: 0,
        ss: 0.0,
        t_sub: 0.0,
        cache: None,
        ov,
    };
    let spot = Some(OvGeo {
        x: 0,
        y: 0,
        cw: 10,
        ch: 10,
    });
    assert_eq!(sub_picture(None, &item(None)), Ok(None), "เวลานั้นไม่มีซับ");
    let good = sub_picture(Some("data:image/png;base64,QUJD"), &item(spot));
    assert_eq!(good, Ok(Some(b"ABC".to_vec())));
    for (sent, ov) in [
        (None, spot),
        (Some("data:image/png;base64,QUJD"), None),
        (Some("data:image/png;base64,***"), spot),
    ] {
        assert!(sub_picture(sent, &item(ov)).is_err(), "{sent:?}");
    }
}
