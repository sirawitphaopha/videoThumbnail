use super::*;
use crate::app::javmeta::jacket::{Kind, Look};

fn help(spine_x: f32) -> Help {
    Help {
        look: Look {
            kind: Kind::Spine,
            spine_x,
            ..Default::default()
        },
        face_x: None,
        poster_w: 0.47,
    }
}

struct Dir(std::path::PathBuf);
impl Drop for Dir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn dir() -> Dir {
    let d = std::env::temp_dir().join(format!(
        "jacket-memo-{}",
        crate::cover::poster_image::unique()
    ));
    std::fs::create_dir_all(&d).unwrap();
    Dir(d)
}

#[test]
fn remembers_each_answer_on_its_own() {
    let d = dir();
    let (file, image) = (d.0.join("memo.json"), d.0.join("a.jpg"));
    std::fs::write(&image, b"one").unwrap();
    let image = image.to_string_lossy().to_string();
    assert!(recall(&file, &image, None).is_none());
    remember(&file, &image, None, &help(0.4));
    remember(&file, &image, Some(false), &help(0.9));
    assert_eq!(recall(&file, &image, None), Some(help(0.4)));
    assert_eq!(recall(&file, &image, Some(false)), Some(help(0.9)));
    assert!(recall(&file, &image, Some(true)).is_none());
}

#[test]
fn changed_image_is_looked_at_again() {
    let d = dir();
    let (file, image) = (d.0.join("memo.json"), d.0.join("a.jpg"));
    std::fs::write(&image, b"one").unwrap();
    let path = image.to_string_lossy().to_string();
    remember(&file, &path, None, &help(0.4));
    std::fs::write(&image, b"another picture").unwrap();
    assert!(recall(&file, &path, None).is_none());
}

#[test]
fn broken_memo_only_costs_a_new_look() {
    let d = dir();
    let (file, image) = (d.0.join("memo.json"), d.0.join("a.jpg"));
    std::fs::write(&image, b"one").unwrap();
    std::fs::write(&file, "{ไม่ใช่ json").unwrap();
    let image = image.to_string_lossy();
    assert!(recall(&file, &image, None).is_none());
    // เสียทั้งไฟล์หลักและสำรอง รอบหน้าเริ่มสมุดใหม่ ไม่ใช่จำไม่ได้ตลอดไป (BUGS ข้อ 1534)
    std::fs::write(file.with_extension("json.bak"), "พัง").unwrap();
    remember(&file, &image, None, &help(0.4));
    remember(&file, &image, None, &help(0.4));
    assert_eq!(recall(&file, &image, None), Some(help(0.4)));
}
