//! เทสว่าเรื่องเดิมได้ของเดิมคืนครบ และเรื่องคนละเรื่องไม่ได้ของกัน (BUGS ข้อ 1518)
use super::*;
use crate::app::testkit::TempDir;
use crate::cover::link::LinkedCover;

fn film(id: &str, path: &str, size: u64, mtime: i64) -> Movie {
    let (name, ext) = split_name(Path::new(path));
    Movie {
        id: id.into(),
        path: path.into(),
        root: "D:\\หนัง".into(),
        name,
        ext,
        size,
        mtime,
        added: 500,
        status: "unchecked".into(),
        ..Default::default()
    }
}

/// เรื่องที่คนตั้งครบทุกช่องและตรวจแล้ว
fn lived_in(id: &str, path: &str) -> Movie {
    Movie {
        added: 100,
        rating: 4,
        status: "ok".into(),
        check: Some(serde_json::json!({ "at": 7 })),
        sha256: Some("h".into()),
        linked: vec![LinkedCover {
            source: "D:\\รูป.jpg".into(),
            ..Default::default()
        }],
        cover_pick: "file".into(),
        pairs: vec![crate::cover::pairs::Pair::default()],
        likes: vec![crate::grab::FrameLike {
            n: 1,
            ms: 2,
            at: None,
        }],
        ..film(id, path, 1000, 50)
    }
}

/// ทุกช่องที่ต้องตามมา เทียบทีเดียว
fn kept(m: &Movie) -> serde_json::Value {
    serde_json::json!([
        m.added,
        m.rating,
        m.status,
        m.check,
        m.sha256,
        m.linked,
        m.cover_pick,
        m.pairs,
        m.likes
    ])
}

fn back(m: Movie, old: Movie) -> (Movie, Vec<Moved>, Vec<Movie>) {
    let (mut movies, mut parked) = (vec![m], vec![park(old)]);
    let moved = restore_parked(&mut movies, &mut parked);
    (movies.remove(0), moved, parked)
}

#[test]
fn taking_a_folder_off_and_back_loses_nothing() {
    let old = lived_in("1", "D:\\หนัง\\ก.mkv");
    let (got, _, left) = back(film("1", "D:\\หนัง\\ก.mkv", 1000, 50), old.clone());
    assert_eq!(kept(&got), kept(&old));
    assert!(left.is_empty(), "คืนครบแล้วไม่ต้องจำต่อ");
}

/// คลังที่เก็บไว้เขียนเป็นไฟล์แล้วอ่านกลับได้ครบ และรายการจากรุ่นก่อนที่มีแค่บางช่องยังอ่านได้
#[test]
fn parked_films_survive_the_library_file() {
    let old = park(lived_in("1", "D:\\หนัง\\ก.mkv"));
    let text = serde_json::to_string(&old).unwrap();
    assert_eq!(serde_json::from_str::<Movie>(&text).unwrap(), old);
    let before = r#"{"id":"9","path":"D:\\A.mkv","linked":[],"coverPick":"","rating":4,"likes":[],"framesSaved":[]}"#;
    let m: Movie = serde_json::from_str(before).unwrap();
    assert_eq!((m.id.as_str(), m.rating, m.size), ("9", 4, 0));
}

/// ไฟล์ถูกแก้ระหว่างไม่อยู่บนชั้น ผลตรวจเดิมกลับมาแต่บอกว่าไฟล์เปลี่ยนหลังตรวจ
#[test]
fn a_file_edited_while_away_is_marked_changed() {
    let (got, _, _) = back(
        film("1", "D:\\หนัง\\ก.mkv", 1234, 99),
        lived_in("1", "D:\\หนัง\\ก.mkv"),
    );
    assert_eq!(
        (got.status.as_str(), got.sha256.as_deref()),
        ("changed", Some("h"))
    );
}

/// ผลตรวจใหม่กว่าที่จำไว้ ไม่โดนของเก่าทับ
#[test]
fn a_newer_check_stays() {
    let now = Movie {
        status: "bad".into(),
        check: Some(serde_json::json!({ "at": 99 })),
        ..film("1", "D:\\หนัง\\ก.mkv", 1000, 50)
    };
    let (got, _, _) = back(now, lived_in("1", "D:\\หนัง\\ก.mkv"));
    assert_eq!((got.status.as_str(), got.sha256), ("bad", None));
    assert_eq!(got.rating, 4, "ช่องที่ว่างยังได้คืน");
}

/// คัดลอกทั้งคลังไปไดรฟ์ใหม่ เลข ตัวอักษรไดรฟ์ และโฟลเดอร์เปลี่ยนหมด · exFAT ปัดเวลาไปสองวินาที
#[test]
fn a_library_copied_to_a_new_drive_is_recognised() {
    let old = lived_in("1", "D:\\หนัง\\ก.mkv");
    let (got, moved, left) = back(film("77", "G:\\ใหม่\\ก.mkv", 1000, 52), old);
    assert_eq!((got.rating, got.linked.len(), got.added), (4, 1, 100));
    let want = Moved {
        was_id: "1".into(),
        was_path: "D:\\หนัง\\ก.mkv".into(),
        id: "77".into(),
        path: "G:\\ใหม่\\ก.mkv".into(),
    };
    assert_eq!(moved, vec![want]);
    assert!(left.is_empty());
}

/// สองเรื่องเข้าข่ายเหมือนกัน ไม่เดา · คนละเวลาแก้ไขคือคนละไฟล์
#[test]
fn a_look_alike_is_never_guessed() {
    let old = || park(lived_in("1", "D:\\แผ่น\\VTS_01_1.VOB"));
    let new = |id: &str, dir: &str, t: i64| film(id, &format!("{dir}\\VTS_01_1.VOB"), 1000, t);
    let mut two = vec![new("5", "G:\\ก", 50), new("6", "G:\\ข", 50)];
    let mut parked = vec![old()];
    assert!(restore_parked(&mut two, &mut parked).is_empty());
    let mut one = vec![new("5", "G:\\ก", 50)];
    let other = Movie {
        id: "2".into(),
        path: "E:\\แผ่น\\VTS_01_1.VOB".into(),
        ..old()
    };
    let mut both = vec![old(), other];
    assert!(restore_parked(&mut one, &mut both).is_empty());
    let mut later = vec![new("5", "G:\\ก", 90)];
    assert!(restore_parked(&mut later, &mut parked).is_empty());
    assert_eq!((parked.len(), both.len()), (1, 2), "ยังจำไว้ครบ");
}

/// ไดรฟ์ exFAT เอาเลขไฟล์ที่ลบแล้วมาใช้ซ้ำ หนังคนละเรื่องไม่ได้ของเรื่องเก่า
#[test]
fn a_reused_file_number_is_not_the_same_film() {
    let (got, moved, left) = back(
        film("1", "D:\\หนัง\\อื่น.mkv", 2222, 90),
        lived_in("1", "D:\\หนัง\\ก.mkv"),
    );
    assert_eq!((got.rating, moved.len(), left.len()), (0, 0, 1));
}

/// ไฟล์ที่ลบและไม่เคยมีใครแตะ ไม่จำให้รายการโต · โฟลเดอร์ที่เอาออกจำไว้ วันที่ขึ้นชั้นจะได้ไม่เปลี่ยน
#[test]
fn only_what_matters_is_remembered() {
    let plain = park(film("1", "D:\\หนัง\\ก.mkv", 1000, 50));
    assert!(!worth_keeping(&plain, &["D:\\หนัง".into()]));
    assert!(worth_keeping(&plain, &["E:\\อื่น".into()]));
    assert!(worth_keeping(
        &park(lived_in("1", "D:\\หนัง\\ก.mkv")),
        &["D:\\หนัง".into()]
    ));
}

/// ห่อเป็น MKV แล้วตั้งชื่อใหม่ เรื่องเดิมได้ที่อยู่กับเลขใหม่ทันที ของทุกอย่างอยู่ครบ
#[test]
fn a_wrapped_and_renamed_film_keeps_everything() {
    let was = lived_in("1", "D:\\หนัง\\ก.mp4");
    let mut movies = vec![film("2", "D:\\หนัง\\ข.mkv", 9, 9), was.clone()];
    let mv = Moved {
        was_id: String::new(),
        was_path: "d:\\หนัง\\ก.MP4".into(),
        id: "88".into(),
        path: "D:\\หนัง\\ชื่อใหม่ (2024).mkv".into(),
    };
    let out = relocate(&mut movies, std::slice::from_ref(&mv));
    assert_eq!(out.len(), 1);
    assert_eq!(out[0].0, "1");
    let m = &movies[1];
    assert_eq!((m.id.as_str(), m.path.as_str()), ("88", mv.path.as_str()));
    assert_eq!(
        (m.name.as_str(), m.ext.as_str(), m.year),
        ("ชื่อใหม่ (2024)", "mkv", Some(2024))
    );
    assert_eq!(kept(m), kept(&was));
    assert!(relocate(&mut movies, &[mv]).is_empty(), "บอกซ้ำไม่มีอะไรเปลี่ยน");
}

/// ปกที่โปรแกรมวางข้างหนังเปลี่ยนชื่อตาม · ตัวอื่นย้ายไฟล์ให้ไปก่อนแล้ว จดที่ใหม่
#[test]
fn a_cover_beside_the_film_follows() {
    let dir = TempDir::new("beside");
    let at = |n: &str| dir.path().join(n).to_string_lossy().to_string();
    let bytes = b"cover".to_vec();
    for moved_already in [false, true] {
        let _ = fs::remove_file(at("ข-poster.jpg"));
        fs::write(
            at(if moved_already {
                "ข-poster.jpg"
            } else {
                "ก-poster.jpg"
            }),
            &bytes,
        )
        .unwrap();
        let sha = crate::media::probe::hex(&<sha2::Sha256 as sha2::Digest>::digest(&bytes));
        let mut movies = vec![Movie {
            linked: vec![LinkedCover {
                orient: "tall".into(),
                store: "beside".into(),
                owned: true,
                file: Some(at("ก-poster.jpg")),
                sha256: Some(sha),
                ..Default::default()
            }],
            ..film("1", &at("ก.mkv"), 1, 1)
        }];
        let mv = Moved {
            was_id: String::new(),
            was_path: at("ก.mkv"),
            id: "1".into(),
            path: at("ข.mkv"),
        };
        relocate(&mut movies, &[mv]);
        assert_eq!(
            movies[0].linked[0].file,
            Some(at("ข-poster.jpg")),
            "ย้ายไปก่อนแล้ว {moved_already}"
        );
        assert!(Path::new(&at("ข-poster.jpg")).exists());
    }
}

/// ห่อไฟล์เสร็จระหว่างอ่านโฟลเดอร์ ผลอ่านยังถือเลขเก่า ดาวที่อยู่กับเลขใหม่ต้องไม่หลุด และไม่ขึ้นสองใบ
#[test]
fn a_film_moved_during_a_scan_is_not_lost() {
    let before = vec![film("1", "D:\\ก.mp4", 1, 1), film("2", "D:\\ข.mkv", 1, 1)];
    let mut now = before.clone();
    now[0] = lived_in("88", "D:\\ก.mkv");
    for seen_new in [false, true] {
        let mut scanned = before.clone();
        scanned.push(film("3", "D:\\เพิ่งเจอ.mkv", 1, 1));
        if seen_new {
            scanned.push(film("88", "D:\\ก.mkv", 1, 1));
        }
        follow_relocated(&mut scanned, &before, &now);
        let mut ids: Vec<&str> = scanned.iter().map(|m| m.id.as_str()).collect();
        ids.sort_unstable();
        assert_eq!(ids, ["2", "3", "88"]);
        assert_eq!(scanned.iter().find(|m| m.id == "88").unwrap().rating, 4);
    }
}

/// โฟลเดอร์จริงบนดิสก์ เลขประจำไฟล์มาจาก Windows · อ่านโฟลเดอร์แล้วคืนของที่จำไว้ ลำดับเดียวกับ cmds.rs
struct Shelf {
    dir: TempDir,
    movies: Vec<Movie>,
    parked: Vec<Movie>,
    made: usize,
}

impl Shelf {
    fn new() -> Self {
        let dir = TempDir::new("same-film-shelf");
        fs::create_dir_all(dir.path().join("หนัง")).unwrap();
        Self {
            dir,
            movies: vec![],
            parked: vec![],
            made: 0,
        }
    }
    fn at(&self, name: &str) -> PathBuf {
        self.dir.path().join("หนัง").join(format!("{name}.mkv"))
    }
    /// ไฟล์ใหม่ขนาดไม่ซ้ำใคร
    fn put(&mut self, name: &str) {
        self.made += 1;
        fs::write(self.at(name), vec![1u8; 100 + self.made]).unwrap();
    }
    fn rename(&self, from: &str, to: &str) {
        fs::rename(self.at(from), self.at(to)).unwrap();
    }
    fn film(&self, name: &str) -> &Movie {
        let path = self.at(name).to_string_lossy().to_string();
        self.movies.iter().find(|m| m.path == path).unwrap()
    }
    /// หัวใจเลขนี้เป็นของเรื่องนี้ ไม่มีสองเรื่องได้เลขเดียวกัน
    fn mark(&mut self, name: &str, n: u32) {
        let id = self.film(name).id.clone();
        let m = self.movies.iter_mut().find(|m| m.id == id).unwrap();
        m.likes = vec![crate::grab::FrameLike { n, ms: 0, at: None }];
    }
    fn scan(&mut self, on: bool) -> Vec<Moved> {
        let work = self.dir.path().join("tmp");
        let folder = self.dir.path().join("หนัง").to_string_lossy().to_string();
        let folders = if on { vec![folder] } else { vec![] };
        let env = ScanEnv {
            tools: &work,
            thumbs: &work,
            work: &work,
            folders: &folders,
            originals: "",
            workers: 1,
            encodes: &Encodes::default(),
        };
        let r = scan_core(&env, std::mem::take(&mut self.movies), &|_, _, _| {});
        (self.movies, self.parked) = (r.movies, {
            let mut all = std::mem::take(&mut self.parked);
            all.retain(|o| r.parked.iter().all(|x| x.id != o.id));
            all.extend(r.parked);
            all
        });
        let mut moved = r.moved;
        moved.extend(restore_parked(&mut self.movies, &mut self.parked));
        self.parked.retain(|p| worth_keeping(p, &folders));
        moved
    }
    /// เลขเรื่อง → หัวใจที่ติดไว้
    fn marks(&self) -> HashMap<String, Vec<u32>> {
        let n = |m: &Movie| m.likes.iter().map(|l| l.n).collect();
        self.movies.iter().map(|m| (m.id.clone(), n(m))).collect()
    }
    /// เรื่องที่ไฟล์ยังอยู่ ห้ามมีใครบอกว่าย้ายไปเป็นไฟล์อื่น
    fn nobody_was_robbed(&self, moved: &[Moved], what: &str) {
        for mv in moved.iter().filter(|mv| mv.was_id != mv.id) {
            assert!(
                self.movies.iter().all(|m| m.id != mv.was_id),
                "{what} · {mv:?}"
            );
        }
    }
}

/// เก็บไฟล์เก่าไว้อีกชื่อ แล้วเอารุ่นใหม่มาวางชื่อเดิม · ทั้งตอนโฟลเดอร์อยู่บนชั้นและตอนเอาออกไปก่อน (BUGS ข้อ 1525)
#[test]
fn a_new_file_under_the_old_name_is_another_film() {
    for off in [false, true] {
        let mut shelf = Shelf::new();
        shelf.put("ก");
        shelf.scan(true);
        shelf.mark("ก", 7);
        let old = shelf.film("ก").id.clone();
        if off {
            shelf.scan(false);
        }
        shelf.rename("ก", "ก เก่า");
        shelf.put("ก");
        let moved = shelf.scan(true);
        shelf.nobody_was_robbed(&moved, "สลับรุ่น");
        assert_eq!(shelf.film("ก เก่า").id, old);
        assert_eq!(shelf.film("ก เก่า").likes.len(), 1, "ของเดิมอยู่กับไฟล์เดิม {off}");
        assert!(shelf.film("ก").likes.is_empty(), "ไฟล์ใหม่เริ่มใหม่ {off}");
    }
}

/// ไฟล์เดิมถูกแก้ป้ายในตัว (เลขไฟล์เดิม ขนาดใหม่) แล้วเปลี่ยนชื่อ ก็ยังเป็นเรื่องเดิม
#[test]
fn an_edited_and_renamed_file_still_keeps_its_own() {
    use std::io::Write;
    let mut shelf = Shelf::new();
    shelf.put("ก");
    shelf.scan(true);
    shelf.mark("ก", 7);
    let mut f = fs::OpenOptions::new()
        .append(true)
        .open(shelf.at("ก"))
        .unwrap();
    f.write_all(b"tag").unwrap();
    drop(f);
    shelf.rename("ก", "ข");
    shelf.put("ก");
    let moved = shelf.scan(true);
    shelf.nobody_was_robbed(&moved, "แก้ป้ายแล้วเปลี่ยนชื่อ");
    assert_eq!(
        (shelf.film("ข").likes.len(), shelf.film("ก").likes.len()),
        (1, 0)
    );
}

/// ไฟล์เก่าหายไปแล้วจริง ไฟล์ใหม่ชื่อเดิมยังได้ของเดิมต่อเหมือนที่เคย (ห่อใหม่ด้วยโปรแกรมอื่น)
#[test]
fn a_replaced_file_still_inherits() {
    let mut shelf = Shelf::new();
    shelf.put("ก");
    shelf.scan(true);
    shelf.mark("ก", 7);
    let old = shelf.film("ก").id.clone();
    shelf.put("ใหม่");
    fs::remove_file(shelf.at("ก")).unwrap();
    shelf.rename("ใหม่", "ก");
    let moved = shelf.scan(true);
    assert_eq!(shelf.film("ก").likes.len(), 1);
    assert_eq!((moved.len(), moved[0].was_id.as_str()), (1, old.as_str()));
}

/// จัดไฟล์เองสารพัดแบบติดกัน 40 ชุด · ของที่ติดไว้อยู่กับไฟล์เดิมเสมอ ไม่ไปโผล่สองเรื่อง
#[test]
fn whatever_people_do_to_files_marks_stay_with_their_own() {
    const NAMES: [&str; 5] = ["ก", "ข", "ค", "ง", "จ"];
    for seed in 1..=40u64 {
        let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
        let mut roll = move |n: usize| {
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            (x >> 20) as usize % n
        };
        let mut shelf = Shelf::new();
        for (n, name) in NAMES[..3].iter().enumerate() {
            shelf.put(name);
            shelf.scan(true);
            shelf.mark(name, n as u32 + 1);
        }
        let mut on = true;
        for step in 0..14 {
            let (a, b) = (NAMES[roll(5)], NAMES[roll(5)]);
            let (has_a, has_b) = (shelf.at(a).exists(), shelf.at(b).exists());
            match roll(5) {
                0 if has_a && !has_b => shelf.rename(a, b),
                1 if !has_a => shelf.put(a),
                2 if has_a && has_b && a != b => {
                    shelf.rename(a, "พัก");
                    shelf.rename(b, a);
                    shelf.rename("พัก", b);
                }
                3 if has_a && !has_b => {
                    shelf.rename(a, b);
                    shelf.put(a);
                }
                4 => on = !on,
                _ => continue,
            }
            if roll(3) == 0 {
                continue;
            }
            let before = shelf.marks();
            let what = format!("ชุด {seed} ขั้น {step}");
            let moved = shelf.scan(on);
            shelf.nobody_was_robbed(&moved, &what);
            let now = shelf.marks();
            for (id, marks) in before.iter().filter(|(id, _)| now.contains_key(*id)) {
                assert_eq!(&now[id], marks, "{what}");
            }
            let mut all: Vec<u32> = now.into_values().flatten().collect();
            let count = all.len();
            all.sort_unstable();
            all.dedup();
            assert_eq!(all.len(), count, "{what} ของเรื่องเดียวไปอยู่สองเรื่อง");
            if on {
                assert_eq!(all, [1, 2, 3], "{what} ไม่มีอะไรหาย");
            }
        }
    }
}

/// ไดรฟ์ exFAT จำด้วยที่อยู่ เปลี่ยนชื่อเองแล้วยังรู้ว่าเป็นเรื่องเดิมจากขนาดกับเวลา · มีสองเรื่องเข้าข่ายไม่เดา (BUGS ข้อ 1526)
#[test]
fn a_rename_on_a_drive_without_lasting_numbers_is_followed() {
    let at = |path: &str| format!("path:{}", path.to_lowercase());
    let (old, new) = (r"F:\หนัง\ก.mkv", r"F:\หนัง\ข.mkv");
    let (got, moved, _) = back(film(&at(new), new, 1111, 77), {
        let mut m = lived_in(&at(old), old);
        (m.size, m.mtime) = (1111, 77);
        m
    });
    assert_eq!(moved.len(), 1);
    assert!(got.rating > 0);

    let mut two = vec![
        film(&at(new), new, 1111, 77),
        film(&at(r"F:\หนัง\ค.mkv"), r"F:\หนัง\ค.mkv", 1111, 77),
    ];
    let mut parked = vec![{
        let mut m = lived_in(&at(old), old);
        (m.size, m.mtime) = (1111, 77);
        m
    }];
    assert!(restore_parked(&mut two, &mut parked).is_empty());
}
