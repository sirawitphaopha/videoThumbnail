use super::super::super::testkit::{all_are, encoded, movie};
use super::super::KeptCover;
use super::super::testkit::*;
use super::*;

/// รูปกับรายการแบบที่ตัวเก็บวางไว้ · ชื่อรูปเป็นตัวอักษรเดียวซ้ำ 64 ตัว
fn stored(b: &Bench, films: &[(&str, &str, char)]) {
    std::fs::create_dir_all(b.covers.dir()).unwrap();
    let films = films.iter().map(|(id, path, letter)| {
        let file = picture(*letter);
        std::fs::write(b.covers.dir().join(&file), letter.to_string()).unwrap();
        KeptFilm {
            id: id.to_string(),
            path: path.to_string(),
            covers: vec![KeptCover { file, aspect: 0.7 }],
            ..KeptFilm::default()
        }
    });
    let films = films.collect();
    b.covers.change(|kept| kept.films = films).unwrap();
}

fn picture(letter: char) -> String {
    format!("{}.jpg", letter.to_string().repeat(64))
}

/// ถังขยะปลอม เก็บของที่ส่งไปไว้ดู
fn bin(b: &Bench) -> impl Fn(&Path) -> Result<(), String> {
    let to = b.dir.path().join("ถัง");
    move |from| std::fs::rename(from, &to).map_err(|e| e.to_string())
}

fn letters(b: &Bench) -> String {
    b.files().iter().filter_map(|n| n.chars().next()).collect()
}

#[test]
fn only_pictures_nobody_uses_are_cleared() {
    let b = bench("covers-unused");
    let made = encoded_id("e1");
    let forgotten = encoded_id("ลืมแล้ว");
    stored(
        &b,
        &[
            ("m1", "D:\\อยู่ในคลัง.mkv", 'a'),
            ("เลขเก่า", "D:\\ย้ายคลัง.mkv", 'b'),
            ("m3", "D:\\ลบแล้วแต่แปลงไว้.mkv", 'c'),
            ("m4", "D:\\ลบแล้วไม่มีใครใช้.mkv", 'd'),
            (&made, "E:\\แปลง.mkv", 'e'),
            (&forgotten, "E:\\ลืม.mkv", 'f'),
            // เรื่องที่ลบแล้วใช้รูปเดียวกับเรื่องที่ยังอยู่
            ("m6", "D:\\ลบแล้วรูปซ้ำ.mkv", 'a'),
        ],
    );
    // รูปที่ปิดโปรแกรมก่อนจดรายการ กับไฟล์ที่ไม่ใช่ของตัวเก็บ
    std::fs::write(b.covers.dir().join(picture('0')), "0").unwrap();
    std::fs::write(b.covers.dir().join("โน้ตของผู้ใช้.txt"), "ห้ามหาย").unwrap();
    std::fs::write(b.covers.dir().join("9.jpg"), "ห้ามหาย").unwrap();
    let movies = [movie("m1", "D:\\อยู่ในคลัง.mkv"), movie("m2", "d:/ย้ายคลัง.MKV")];
    let mut e = encoded("e1", "D:\\ที่ใหม่.mkv", "E:\\แปลง.mkv");
    e.movie = Some("m3".into());
    let alive = Alive::of(&movies, &[e]);
    // ไดรฟ์ถอดหรือยังไม่ตอบ บอกไม่ได้ว่าหนังยังอยู่ไหม · หนังยังอยู่แต่เอาโฟลเดอร์ออกจากชั้น ก็ยังใช้
    for away in [Away::Drive, Away::Slow, Away::No] {
        b.covers
            .clear_unused(&alive, &all_are(away), &bin(&b))
            .unwrap();
        assert_eq!(letters(&b), "9abcdeโ", "{away:?}");
        std::fs::remove_dir_all(b.dir.path().join("ถัง")).unwrap();
        for letter in ['0', 'f'] {
            std::fs::write(b.covers.dir().join(picture(letter)), "").unwrap();
        }
    }
    b.covers
        .clear_unused(&alive, &all_are(Away::Gone), &bin(&b))
        .unwrap();
    assert_eq!(letters(&b), "9abceโ");
    let sent = b.dir.path().join("ถัง");
    assert!(sent.join(picture('d')).is_file() && sent.join("index.json").is_file());
    let kept = b.covers.kept().unwrap();
    let left: Vec<&str> = kept.films.iter().map(|f| f.id.as_str()).collect();
    assert_eq!(left, ["m1", "เลขเก่า", "m3", made.as_str()]);
    assert!(!kept.off);
    // ไม่มีอะไรให้ลบแล้ว ไม่ส่งโฟลเดอร์ว่างลงถัง
    let never = |_: &Path| Err("ไม่ควรเรียก".to_string());
    b.covers
        .clear_unused(&alive, &all_are(Away::Gone), &never)
        .unwrap();
}

#[test]
fn clearing_everything_turns_it_off_even_when_the_list_is_broken() {
    let b = bench("covers-all");
    stored(&b, &[("m1", "D:\\ก.mkv", 'a'), ("m2", "D:\\ข.mkv", 'b')]);
    let index = b.covers.dir().join("index.json");
    let _ = std::fs::remove_file(b.covers.dir().join("index.json.bak"));
    std::fs::write(&index, "เสีย").unwrap();
    assert!(b.covers.stock(vec![]).is_err());
    let alive = Alive::of(&[], &[]);
    assert!(
        b.covers
            .clear_unused(&alive, &all_are(Away::Gone), &bin(&b))
            .is_err()
    );
    assert!(b.covers.round(&b.world).is_err());
    assert_eq!(
        (letters(&b), std::fs::read_to_string(&index).unwrap()),
        ("ab".into(), "เสีย".into())
    );
    b.covers.clear_all(&bin(&b)).unwrap();
    let stock = b.covers.stock(vec![]).unwrap();
    assert_eq!((stock.count, stock.bytes, stock.on), (0, 0, false));
}

/// ถังขยะไม่รับ หรือปิดโปรแกรมก่อนส่งลงถัง ทุกอย่างกลับที่เดิม
#[test]
fn a_failed_clear_puts_everything_back() {
    let b = bench("covers-undo");
    stored(&b, &[("m1", "D:\\ก.mkv", 'a'), ("m2", "D:\\ข.mkv", 'b')]);
    let before = b.covers.kept().unwrap();
    let full = |_: &Path| Err("ถังขยะเต็ม".to_string());
    assert_eq!(b.covers.clear_all(&full), Err("ถังขยะเต็ม".into()));
    assert_eq!(
        (letters(&b), b.covers.kept().unwrap()),
        ("ab".into(), before.clone())
    );
    let bin = b.covers.dir().join("ปกเต็มที่ลบ-1");
    std::fs::create_dir(&bin).unwrap();
    for name in [picture('a'), "index.json".into()] {
        std::fs::rename(b.covers.dir().join(&name), bin.join(&name)).unwrap();
    }
    std::fs::write(b.covers.dir().join("5.part"), "ครึ่งทาง").unwrap();
    b.covers.recover();
    assert_eq!(
        (letters(&b), b.covers.kept().unwrap()),
        ("ab".into(), before)
    );
}

/// ไฟดับหลังเขียนรายการใหม่แล้วแต่ยังไม่ลงถัง รูปที่กลับมาต้องยังรู้ว่าเป็นของเรื่องไหน (AUDIT encode ข้อ 87)
#[test]
fn a_power_cut_before_the_bin_keeps_every_name() {
    let b = bench("covers-power");
    stored(&b, &[("m1", "D:\\ก.mkv", 'a'), ("m2", "D:\\ข.mkv", 'b')]);
    let before = b.covers.kept().unwrap();
    let bin = b.covers.dir().join("ปกเต็มที่ลบ-1");
    std::fs::create_dir(&bin).unwrap();
    for name in [picture('b'), "index.json".into()] {
        std::fs::rename(b.covers.dir().join(&name), bin.join(&name)).unwrap();
    }
    b.covers
        .change(|kept| {
            kept.off = before.off;
            kept.films = before.films[..1].to_vec();
        })
        .unwrap();
    b.covers.recover();
    assert_eq!(
        (letters(&b), b.covers.kept().unwrap()),
        ("ab".into(), before)
    );
    assert!(!bin.exists());
}
