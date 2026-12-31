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
