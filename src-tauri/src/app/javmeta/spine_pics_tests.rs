//! เทสรูปสันขนาดเล็ก (BUGS ข้อ 1382) ปกจำลองวาดเอง ไม่ใช้ปกจริง
use super::*;
use crate::app::javmeta::covers_spine::Spine;
use image::Rgb;

/// โฟลเดอร์ชั่วคราวที่ลบตัวเองแม้เทสตกกลางทาง
struct Room(PathBuf);
impl Room {
    fn new(name: &str) -> Self {
        let d = std::env::temp_dir().join(format!("ms-spine-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).expect("สร้างโฟลเดอร์ทดสอบ");
        Self(d)
    }
    fn out(&self) -> PathBuf {
        self.0.join("spines")
    }
    fn files(&self) -> Vec<String> {
        let mut v: Vec<String> = fs::read_dir(self.out())
            .expect("อ่านโฟลเดอร์")
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .filter(|n| !n.contains(".json"))
            .collect();
        v.sort();
        v
    }
}
impl Drop for Room {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// ปกกาง หลังเทา สันครึ่งบนแดงครึ่งล่างเหลือง หน้าน้ำเงิน
fn cover(room: &Room, code: &str, front: [u8; 3]) -> CoverRec {
    let path = room.0.join(format!("{code}.png"));
    RgbImage::from_fn(800, 538, |x, y| match x {
        0..=379 => Rgb([120, 120, 120]),
        380..=419 if y < 269 => Rgb([210, 20, 20]),
        380..=419 => Rgb([220, 200, 20]),
        _ => Rgb(front),
    })
    .save(&path)
    .expect("เขียนปกจำลอง");
    CoverRec {
        code: code.into(),
        chosen: "digital".into(),
        digital: Some(path.to_string_lossy().into_owned()),
        x: 0.525,
        w: 0.475,
        spine: Some(Spine {
            x: 0.475,
            w: 0.05,
            sure: true,
        }),
        ..Default::default()
    }
}

#[test]
fn cuts_the_spine_and_finds_the_colour() {
    let room = Room::new("cut");
    let got = pics(&[cover(&room, "AAA-001", [20, 60, 190])], &room.out()).expect("ทำรูปสัน");
    let img = image::open(&got[0].file).expect("เปิดรูปสัน").into_rgb8();
    assert_eq!(img.dimensions(), SIZE);
    // ขอบซ้ายขวาต้องเป็นสีสัน ไม่ติดปกหลังหรือปกหน้า
    for x in [1, 36, 70] {
        let (top, low) = (img.get_pixel(x, 200).0, img.get_pixel(x, 740).0);
        assert!(top[0] > 180 && top[1] < 60, "บนต้องแดง x={x} {top:?}");
        assert!(low[1] > 170 && low[2] < 70, "ล่างต้องเหลือง x={x} {low:?}");
    }
    let blue = u8::from_str_radix(&got[0].fill[5..7], 16).expect("รหัสสี");
    assert!(blue > 170, "สีมาจากปกหน้า ไม่ใช่สัน {}", got[0].fill);
}

/// ปกเต็มกับกรอบที่ส่งไปใส่กล่อง ต้องเป็นของรูปที่เลือกใช้อยู่ · เรื่องที่ยังไม่มีปกได้ว่าง
#[test]
fn tells_which_cover_to_wrap_the_box_in() {
    let room = Room::new("wrap");
    let full = cover(&room, "AAA-001", [20, 60, 190]);
    let none = CoverRec {
        code: "BBB-002".into(),
        ..Default::default()
    };
    let got = pics(&[full.clone(), none], &room.out()).expect("ทำรูปสัน");
    assert_eq!(Some(&got[0].cover), full.digital.as_ref());
    assert_eq!(got[0].front, [0.525, 0.475]);
    assert_eq!(got[0].spine, Some([0.475, 0.05]));
    assert_eq!((got[1].cover.as_str(), got[1].spine), ("", None));
}

#[test]
fn second_ask_reuses_and_changed_cover_replaces() {
    let room = Room::new("again");
    let rec = cover(&room, "AAA-001", [20, 60, 190]);
    let first = pics(std::slice::from_ref(&rec), &room.out()).expect("รอบแรก");
    let at = fs::metadata(&first[0].file)
        .and_then(|m| m.modified())
        .expect("เวลาไฟล์");
    let again = pics(std::slice::from_ref(&rec), &room.out()).expect("รอบสอง");
    assert_eq!(first, again);
    assert_eq!(
        fs::metadata(&again[0].file).and_then(|m| m.modified()).ok(),
        Some(at),
        "ไม่ทำซ้ำ"
    );
    // คนครอปใหม่ กรอบสันขยับ รูปใหม่มาแทน รูปเก่าไม่ค้าง
    let moved = CoverRec {
        spine: Some(Spine {
            x: 0.476,
            w: 0.048,
            sure: true,
        }),
        ..rec.clone()
    };
    let next = pics(&[moved], &room.out()).expect("หลังครอปใหม่");
    assert_ne!(next[0].file, first[0].file);
    assert_eq!(
        room.files().len(),
        2,
        "ใบเต็มกับใบย่ออย่างละใบ {:?}",
        room.files()
    );
    // ล้างแคชแล้วขอใหม่ ได้รูปคืน
    fs::remove_file(&next[0].file).expect("ลบรูปพัก");
    let back = pics(
        &[CoverRec {
            spine: Some(Spine {
                x: 0.476,
                w: 0.048,
                sure: true,
            }),
            ..rec
        }],
        &room.out(),
    );
    assert!(Path::new(&back.expect("หลังล้างแคช")[0].file).is_file());
}

#[test]
fn bad_covers_do_not_stop_the_shelf() {
    let room = Room::new("bad");
    let good = cover(&room, "AAA-001", [20, 60, 190]);
    let none = CoverRec {
        code: "AAA-002".into(),
        spine: None,
        ..cover(&room, "AAA-002", [30, 130, 60])
    };
    let broken = cover(&room, "AAA-003", [0, 0, 0]);
    fs::write(
        broken.digital.as_deref().unwrap_or_default(),
        b"not a picture",
    )
    .expect("ทำไฟล์เสีย");
    let gone = CoverRec {
        digital: Some("Z:/no/such.jpg".into()),
        ..cover(&room, "AAA-004", [0, 0, 0])
    };
    let got = pics(&[good, none, broken, gone], &room.out()).expect("ชั้นยังได้คำตอบ");
    let seen: Vec<_> = got
        .iter()
        .map(|p| (p.code.as_str(), p.file.is_empty(), p.fill.is_empty()))
        .collect();
    assert_eq!(
        seen,
        [
            ("AAA-001", false, false),
            ("AAA-002", true, false),
            ("AAA-003", true, true),
            ("AAA-004", true, true)
        ]
    );
}

#[test]
fn odd_frames_are_refused() {
    let img = RgbImage::new(100, 10);
    for (x, w) in [
        (f32::NAN, 0.1),
        (0.5, 0.0),
        (0.5, -1.0),
        (2.0, 0.5),
        (0.5, f32::INFINITY),
    ] {
        assert!(column(&img, x, w).is_none(), "{x} {w}");
    }
    assert_eq!(
        column(&img, 0.95, 0.2).map(|i| i.width()),
        Some(5),
        "เลยขอบตัดที่ขอบ"
    );
}

#[test]
fn broken_book_is_thrown_away() {
    let room = Room::new("book");
    let rec = cover(&room, "AAA-001", [20, 60, 190]);
    fs::create_dir_all(room.out()).expect("โฟลเดอร์");
    for n in ["spines.json", "spines.json.bak"] {
        fs::write(room.out().join(n), b"{oops").expect("สมุดเสีย");
    }
    assert!(
        !pics(std::slice::from_ref(&rec), &room.out()).expect("ยังได้รูป")[0]
            .file
            .is_empty()
    );
    pics(&[rec], &room.out()).expect("รอบถัดไปจดสมุดใหม่ได้");
    assert!(
        jsonfile::load::<Book>(&room.out().join("spines.json")).is_ok_and(|l| l.data.len() == 1)
    );
}

/// ก้อนรวมรูปสัน ความยาวนำหน้าทุกไฟล์ ไฟล์ที่ไม่มียาว 0 และอ่านออกนอกโฟลเดอร์ไม่ได้ (BUGS ข้อ 1401)
#[test]
fn pack_joins_files_and_stays_in_the_folder() {
    let room = Room::new("pack");
    let dir = room.out();
    fs::create_dir_all(&dir).expect("สร้างโฟลเดอร์รูปสัน");
    fs::write(dir.join("a.jpg"), b"AB").expect("เขียนไฟล์");
    fs::write(room.0.join("secret.jpg"), b"XYZ").expect("เขียนไฟล์นอกโฟลเดอร์");
    let full = dir.join("a.jpg").to_string_lossy().into_owned();
    let ask = [
        full,
        "../secret.jpg".into(),
        "none.jpg".into(),
        "a.jpg".into(),
    ];
    assert_eq!(
        pack(&ask, &dir, false),
        [
            &[2, 0, 0, 0][..],
            b"AB",
            &[0; 4],
            &[0; 4],
            &[2, 0, 0, 0],
            b"AB"
        ]
        .concat()
    );
}

/// ได้สันมาครั้งแรก ทำใบเต็มกับใบย่อพร้อมกัน เนื้อเดียวกัน (BUGS ข้อ 1428.2)
#[test]
fn makes_a_small_copy_next_to_the_full_one() {
    let room = Room::new("small");
    let got = pics(&[cover(&room, "AAA-001", [20, 60, 190])], &room.out()).expect("ทำรูปสัน");
    let img = image::open(small_of(Path::new(&got[0].file)))
        .expect("เปิดใบย่อ")
        .into_rgb8();
    assert_eq!(img.dimensions(), (36, 470));
    let (top, low) = (img.get_pixel(18, 100).0, img.get_pixel(18, 370).0);
    assert!(top[0] > 180 && top[1] < 60, "บนต้องแดง {top:?}");
    assert!(low[1] > 170 && low[2] < 70, "ล่างต้องเหลือง {low:?}");
}

/// เรื่องที่มีใบเต็มอยู่ก่อน ได้ใบย่อย้อนหลัง ใบเต็มไม่ถูกเขียนใหม่ · ทำครั้งเดียว
#[test]
fn older_spines_get_a_small_copy_without_touching_the_full_one() {
    let room = Room::new("later");
    let rec = [cover(&room, "AAA-001", [20, 60, 190])];
    let first = pics(&rec, &room.out()).expect("รอบแรก");
    let full = Path::new(&first[0].file);
    let small = small_of(full);
    fs::remove_file(&small).expect("ทำให้เหมือนของเก่าที่ยังไม่มีใบย่อ");
    let at = |p: &Path| fs::metadata(p).and_then(|m| m.modified()).expect("เวลาไฟล์");
    let was = (at(full), fs::read(full).expect("อ่านใบเต็ม"));
    pics(&rec, &room.out()).expect("รอบสอง");
    assert!(small.is_file(), "ได้ใบย่อคืน");
    assert_eq!(was, (at(full), fs::read(full).expect("อ่านใบเต็ม")));
    let made = at(&small);
    pics(&rec, &room.out()).expect("รอบสาม");
    assert_eq!(made, at(&small), "ไม่ทำซ้ำ");
}

#[test]
fn pack_prefers_the_small_copy_and_falls_back() {
    let room = Room::new("packs");
    let dir = room.out();
    fs::create_dir_all(&dir).expect("สร้างโฟลเดอร์รูปสัน");
    for (n, b) in [("a.jpg", "FULL"), ("a.s.jpg", "S"), ("b.jpg", "ONLY")] {
        fs::write(dir.join(n), b).expect("เขียนไฟล์");
    }
    let ask = ["a.jpg".to_string(), "b.jpg".to_string()];
    assert_eq!(pack(&ask, &dir, true), b"\x01\0\0\0S\x04\0\0\0ONLY");
    assert_eq!(pack(&ask, &dir, false), b"\x04\0\0\0FULL\x04\0\0\0ONLY");
}
