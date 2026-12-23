use std::io::Cursor;

use proptest::prelude::*;

use super::super::testkit::{ffmpeg, numbers};
use super::*;
use crate::app::testkit::{TempDir, tools};

fn close(found: Found, frames: u64, seconds: f64) {
    assert_eq!(found.frames, frames, "{found:?}");
    assert!((found.seconds - seconds).abs() < 0.03, "{found:?}");
}

/// ไฟล์ที่ทำด้วยคำสั่งตรง ๆ รู้คำตอบอยู่แล้ว · AVIF นับสายที่สอง
#[test]
fn counts_real_files() {
    let dir = TempDir::new("anim-count");
    let source = numbers("160x90", "12", 2.0);
    for (name, how, kind) in [
        ("a.gif", "-c:v gif", Kind::Gif),
        ("b.webp", "-c:v libwebp_anim -pix_fmt yuv420p", Kind::Webp),
        (
            "c.webp",
            "-c:v libwebp_anim -lossless 1 -pix_fmt bgra",
            Kind::Webp,
        ),
        (
            "d.avif",
            "-c:v libsvtav1 -preset 12 -pix_fmt yuv420p",
            Kind::Avif,
        ),
    ] {
        let file = dir.path().join(name);
        ffmpeg(&format!("-f lavfi -i {source} {how} @"), &[&file]);
        let found = measure(kind, &file, &tools()).unwrap();
        close(found, 24, 2.0);
        assert_eq!(found.size, Size { w: 160, h: 90 }, "{name}");
    }
}

/// เฟรมเดียวเป็นภาพนิ่ง ไม่มีเวลา ทั้งแบบเสียและไม่เสียคุณภาพ
#[test]
fn a_single_picture_counts_as_one() {
    let dir = TempDir::new("anim-one");
    let source = numbers("162x90", "12", 1.0);
    for (name, how) in [
        ("a.webp", "-c:v libwebp_anim -pix_fmt yuv420p"),
        ("b.webp", "-c:v libwebp_anim -lossless 1 -pix_fmt bgra"),
        ("c.avif", "-c:v libsvtav1 -preset 12 -pix_fmt yuv420p"),
    ] {
        let file = dir.path().join(name);
        ffmpeg(
            &format!("-f lavfi -i {source} -frames:v 1 {how} @"),
            &[&file],
        );
        let kind = if name.ends_with("avif") {
            Kind::Avif
        } else {
            Kind::Webp
        };
        let found = measure(kind, &file, &tools()).unwrap();
        assert_eq!(
            (found.frames, found.size),
            (1, Size { w: 162, h: 90 }),
            "{name}"
        );
        assert_eq!(found.seconds, 0.0);
    }
}

/// ไฟล์ขาดท้ายหรือไม่ใช่ชนิดนั้น ต้องไม่นับว่าใช้ได้ · ตัดทุกความยาว ห้ามล้มและห้ามวนไม่จบ
#[test]
fn torn_files_never_pass() {
    let dir = TempDir::new("anim-torn");
    let source = numbers("64x36", "12", 0.5);
    for (name, how, kind) in [
        ("a.gif", "-c:v gif", Kind::Gif),
        ("b.webp", "-c:v libwebp_anim -pix_fmt yuv420p", Kind::Webp),
    ] {
        let file = dir.path().join(name);
        ffmpeg(&format!("-f lavfi -i {source} {how} @"), &[&file]);
        let whole = std::fs::read(&file).unwrap();
        let cut = dir.path().join(format!("ขาด-{name}"));
        for long in (0..whole.len()).step_by(whole.len() / 40 + 1) {
            std::fs::write(&cut, &whole[..long]).unwrap();
            assert!(measure(kind, &cut, &tools()).is_err(), "{name} {long}");
        }
        let other = if kind == Kind::Gif {
            Kind::Webp
        } else {
            Kind::Gif
        };
        assert!(measure(other, &file, &tools()).is_err(), "{name}");
    }
}

/// ไฟล์ AVIF ที่ขาดหรือไม่ใช่วิดีโอ ได้น้อยกว่าที่ตั้งหรืออ่านไม่ได้ ไม่มีทางได้ครบ
#[test]
fn a_torn_avif_never_counts_in_full() {
    let dir = TempDir::new("anim-torn-avif");
    let file = dir.path().join("a.avif");
    let source = numbers("64x36", "12", 1.0);
    ffmpeg(
        &format!("-f lavfi -i {source} -c:v libsvtav1 -preset 12 -pix_fmt yuv420p @"),
        &[&file],
    );
    let whole = std::fs::read(&file).unwrap();
    for part in [10, 50, 80, 97] {
        let cut = dir.path().join("ขาด.avif");
        std::fs::write(&cut, &whole[..whole.len() * part / 100]).unwrap();
        let found = measure(Kind::Avif, &cut, &tools());
        assert!(found.map_or(true, |f| f.frames < 12), "{part}");
    }
    let text = dir.path().join("จด.avif");
    std::fs::write(&text, "ไม่ใช่ภาพ").unwrap();
    assert!(measure(Kind::Avif, &text, &tools()).is_err());
}

/// ไบต์มั่วที่ขึ้นต้นเหมือนของจริง ต้องไม่ล้มและไม่วนไม่จบ
fn looks_like(head: &'static [u8]) -> impl Strategy<Value = Vec<u8>> {
    // ก้อนที่ตัวอ่านรู้จักโผล่บ่อย จึงเข้าไปถึงข้างใน
    let known = prop::sample::select(vec![
        b"\x21\xF9\x04".to_vec(),
        vec![0x2C],
        vec![0x21, 0xFE],
        vec![0],
        b"VP8X\x0A\0\0\0".to_vec(),
        b"ANMF\x18\0\0\0".to_vec(),
        b"VP8L\x05\0\0\0".to_vec(),
        b"VP8 \xFF\xFF\xFF\xFF".to_vec(),
    ]);
    let any = prop::collection::vec(any::<u8>(), 0..24);
    let rest = prop::collection::vec(prop_oneof![known, any], 0..24);
    rest.prop_map(move |rest| [head, &rest.concat()].concat())
}

proptest! {
    #[test]
    fn wild_gifs_never_break(bytes in looks_like(b"GIF89a\x10\0\x10\0\0\0\0")) {
        if let Ok(found) = gif(&mut Cursor::new(bytes)) {
            prop_assert!(found.seconds >= 0.0 && found.size.w == 16);
        }
    }

    #[test]
    fn wild_webps_never_break(bytes in looks_like(b"RIFF\x04\0\0\0WEBP")) {
        if let Ok(found) = webp(&mut Cursor::new(bytes)) {
            prop_assert!(found.seconds >= 0.0 && found.size.w <= 1 << 24);
        }
    }
}
