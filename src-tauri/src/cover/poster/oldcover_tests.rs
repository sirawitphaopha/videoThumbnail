//! เทสรายการปกเดิมที่เก็บไว้ (AUDIT-2026-12-12 ข้อ 77 · BUGS ข้อ 482.2)
use super::*;

fn e(id: &str, path: &str, sha: &str, at: i64) -> OldCover {
    OldCover {
        id: id.into(),
        path: path.into(),
        name: "cover.jpg".into(),
        mime: "image/jpeg".into(),
        file: format!("{id}.jpg"),
        sha: sha.into(),
        at,
        size: 10,
        movie: None,
    }
}

#[test]
fn same_image_of_same_movie_is_not_kept_twice() {
    let mut l = vec![];
    assert!(add_entry(&mut l, e("a", "D:\\M\\x.mkv", "s1", 1), 10).0);
    // ที่อยู่ตัวพิมพ์ต่างกันคือไฟล์เดียวกันบน Windows
    assert!(!add_entry(&mut l, e("b", "d:\\m\\X.MKV", "s1", 2), 10).0);
    // รูปเดียวกันแต่คนละเรื่อง เก็บ
    assert!(add_entry(&mut l, e("c", "D:\\M\\y.mkv", "s1", 3), 10).0);
    assert_eq!(l.len(), 2);
}

#[test]
fn keeps_ten_newest_per_movie_and_returns_the_rest() {
    let mut l = vec![];
    for i in 0..12 {
        add_entry(
            &mut l,
            e(&format!("k{i}"), "x.mkv", &format!("s{i}"), 100 + i),
            10,
        );
    }
    add_entry(&mut l, e("other", "y.mkv", "z", 1), 10);
    let mine: Vec<&str> = l
        .iter()
        .filter(|x| x.path == "x.mkv")
        .map(|x| x.id.as_str())
        .collect();
    assert_eq!(mine.len(), 10);
    assert!(
        !mine.contains(&"k0") && !mine.contains(&"k1"),
        "เก่าสุดสองรูปต้องออก"
    );
    assert!(l.iter().any(|x| x.id == "other"), "เรื่องอื่นไม่โดนลบ");
    let (_, gone) = add_entry(&mut l, e("k12", "x.mkv", "s12", 200), 10);
    assert_eq!(
        gone.iter().map(|x| x.id.as_str()).collect::<Vec<_>>(),
        ["k2"]
    );
}

#[test]
fn keep_count_comes_from_setting() {
    let mut l = vec![];
    for i in 0..5 {
        add_entry(&mut l, e(&format!("k{i}"), "x.mkv", &format!("s{i}"), i), 3);
    }
    assert_eq!(
        l.iter().map(|x| x.id.as_str()).collect::<Vec<_>>(),
        ["k2", "k3", "k4"],
        "ค่าตั้ง 3 รูป เก็บใหม่สุดสามรูป"
    );
}

/// ปกเดิมผูกกับรหัสเรื่อง เปลี่ยนชื่อไฟล์แล้วยังเป็นของเรื่องเดิม · รายการเก่าที่ไม่มีรหัสเทียบที่อยู่ ไม่สน / กับ \\ (BUGS ข้อ 601.5)
#[test]
fn old_covers_follow_the_movie_id_after_rename() {
    let mut a = e("a", "D:\\หนัง\\เก่า.mkv", "1", 1);
    a.movie = Some("m1".into());
    assert!(
        belongs(&a, "D:\\หนัง\\ชื่อใหม่.mkv", Some("m1")),
        "เปลี่ยนชื่อแล้วยังเจอ"
    );
    assert!(
        !belongs(&a, "D:\\หนัง\\เก่า.mkv", Some("m2")),
        "รหัสต่างเป็นคนละเรื่อง"
    );
    let old = e("b", "D:/หนัง/เก่า.mkv", "2", 1);
    assert!(
        belongs(&old, "d:\\หนัง\\เก่า.MKV", Some("m1")),
        "รายการเก่าเทียบที่อยู่"
    );
}

/// อ่าน index.json ไม่ได้ ใช้ .bak · ไม่ได้ทั้งคู่คืนข้อผิดพลาด ไม่ถือว่าว่าง (BUGS ข้อ 601.5)
#[test]
fn broken_index_uses_backup_or_refuses() {
    let d = std::env::temp_dir().join(format!("ms-oldidx-{}", std::process::id()));
    struct Gone(std::path::PathBuf);
    impl Drop for Gone {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
    let _g = Gone(d.clone());
    std::fs::create_dir_all(&d).unwrap();
    assert_eq!(load_strict(&d), Ok(vec![]), "ยังไม่มีไฟล์ได้ว่าง");
    std::fs::write(d.join("index.json"), b"{broken").unwrap();
    assert!(load_strict(&d).is_err(), "เสียและไม่มี .bak ต้องไม่ถือว่าว่าง");
    std::fs::write(
        d.join("index.json.bak"),
        serde_json::to_vec(&vec![e("x", "a.mkv", "1", 1)]).unwrap(),
    )
    .unwrap();
    assert_eq!(load_strict(&d).map(|v| v.len()), Ok(1), "ใช้สำเนา .bak");
}

/// สถานะของเรื่องในหน้าต่างล้างปกเดิม ไฟล์อยู่ · ไดรฟ์ไม่ได้เสียบ · ไดรฟ์อยู่แต่หาไฟล์ไม่เจอ (BUGS ข้อ 601.5.1)
#[test]
fn old_cover_group_state_tells_offline_from_missing() {
    let have = |list: &'static [&'static str]| {
        move |p: &std::path::Path| list.iter().any(|x| p == std::path::Path::new(x))
    };
    assert_eq!(
        group_state("E:\\หนัง\\a.mkv", &have(&["E:\\หนัง\\a.mkv", "E:\\"])),
        "lib"
    );
    assert_eq!(group_state("E:\\หนัง\\a.mkv", &have(&["D:\\"])), "offline");
    assert_eq!(group_state("E:\\หนัง\\a.mkv", &have(&["E:\\"])), "missing");
}

/// รวมไฟล์แล้วเรื่องได้เลขใหม่ ปกเดิมต้องตามไป · ที่หลุดไปก่อนหน้านี้หาเจอจากที่อยู่ (BUGS ข้อ 1526)
#[test]
fn old_covers_follow_a_film_that_got_a_new_number() {
    let one = |id: &str, movie: &str, path: &str| -> OldCover {
        serde_json::from_value(serde_json::json!({
            "id": id, "path": path, "name": "cover.jpg", "mime": "image/jpeg", "file": "", "sha": id, "at": 1, "size": 1, "movie": movie,
        }))
        .unwrap()
    };
    let mut list = vec![one("1", "เก่า", r"D:\ก.mkv"), one("2", "อื่น", r"D:\ข.mkv")];
    let new_ids = HashMap::from([("เก่า".to_string(), "ใหม่".to_string())]);
    assert!(renumber(&mut list, &new_ids));
    assert!(belongs(&list[0], r"D:\ก.mkv", Some("ใหม่")));
    assert!(belongs(&list[1], r"D:\ข.mkv", Some("อื่น")));
    assert!(!renumber(&mut list, &new_ids), "ไม่มีอะไรเปลี่ยน ไม่ต้องเขียนไฟล์");

    let film = |id: &str, path: &str| crate::app::library::Movie {
        id: id.into(),
        path: path.into(),
        ..Default::default()
    };
    let films = [
        film("เลขล่าสุด", r"d:\ก.MKV"),
        film("อื่น", r"D:\ย้ายแล้ว.mkv"),
        film("มาแทน", r"D:\ข.mkv"),
    ];
    assert!(adopt(&mut list, &films));
    assert_eq!(list[0].movie.as_deref(), Some("เลขล่าสุด"));
    assert_eq!(
        list[1].movie.as_deref(),
        Some("อื่น"),
        "เรื่องเดิมยังอยู่ในคลัง หนังใหม่ในที่อยู่เดิมไม่ได้ปกไป"
    );
}
