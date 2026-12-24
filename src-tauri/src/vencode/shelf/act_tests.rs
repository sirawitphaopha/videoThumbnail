use std::cell::RefCell;

use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::shelf::testkit::{all_are, encoded, ids, text, write};
use crate::vencode::spec::MadeFile;

struct Nest {
    dir: TempDir,
    file: PathBuf,
    /// ไฟล์ที่ส่งลงถัง
    sent: RefCell<Vec<PathBuf>>,
}

impl Nest {
    fn new(tag: &str) -> Self {
        let dir = TempDir::new(tag);
        Self {
            file: dir.path().join("encodes.json"),
            dir,
            sent: RefCell::default(),
        }
    }
    fn at(&self, name: &str) -> PathBuf {
        self.dir.path().join(name)
    }
    /// รายการที่มีทั้งต้นฉบับและไฟล์ที่แปลงบนดิสก์
    fn film(&self, id: &str) -> Encoded {
        let (src, new) = (
            self.at(&format!("{id}.ต้น.mkv")),
            self.at(&format!("{id}.mkv")),
        );
        std::fs::write(&src, format!("ต้นฉบับ {id}")).unwrap();
        std::fs::write(&new, format!("แปลง {id}")).unwrap();
        let size = |p: &Path| std::fs::metadata(p).unwrap().len();
        let mut e = encoded(id, &text(&src), &text(&new));
        e.src_size = size(&src);
        e.result.size = size(&new);
        e
    }
    fn trash(&self, ids: &[&str], needed: &[String]) -> Result<Done, String> {
        let ids: Vec<String> = ids.iter().map(ToString::to_string).collect();
        let away = |p: &Path| {
            self.sent.borrow_mut().push(p.into());
            std::fs::remove_file(p).map_err(|e| e.to_string())
        };
        trash(
            &self.file,
            &ids,
            &Bin {
                needed,
                trash: &away,
            },
        )
    }
}

fn why(done: &Done) -> Vec<(&str, &str)> {
    let all = done.refused.iter();
    all.map(|r| (r.id.as_str(), r.why.as_str())).collect()
}

#[test]
fn a_film_goes_up_and_down_without_moving_the_file() {
    let n = Nest::new("shelf-put");
    write(&n.file, vec![n.film("ก"), n.film("ข")]);
    let on = |id: &str| {
        let all = history::all(&n.file).unwrap();
        all.iter().find(|e| e.id == id).unwrap().on_shelf
    };
    let one = ["ก".to_string()];
    let done = put(&n.file, &one, true, &all_are(Away::No)).unwrap();
    assert!(done.refused.is_empty() && done.rescan);
    assert_eq!((on("ก"), on("ข")), (true, false));
    // เอาลงได้แม้ไดรฟ์ถอดอยู่
    put(&n.file, &one, false, &all_are(Away::Drive)).unwrap();
    assert!(!on("ก"));
    for (away, says) in [
        (Away::Gone, "หาไฟล์ที่แปลงไม่เจอ"),
        (Away::Drive, "ไม่ได้ต่ออยู่"),
        (Away::Slow, "ยังไม่ตอบ"),
    ] {
        let done = put(&n.file, &one, true, &all_are(away)).unwrap();
        assert!(why(&done)[0].1.contains(says), "{done:?}");
        assert!(!done.rescan && !on("ก"));
    }
    assert!(n.at("ก.mkv").is_file() && n.at("ก.ต้น.mkv").is_file());
}

#[test]
fn forgetting_leaves_the_file_alone() {
    let n = Nest::new("shelf-forget");
    let mut shown = n.film("ก");
    shown.on_shelf = true;
    write(&n.file, vec![shown, n.film("ข")]);
    assert!(!forget(&n.file, &["ข".into()]).unwrap().rescan);
    assert!(
        forget(&n.file, &["ก".into()]).unwrap().rescan,
        "อยู่บนชั้นต้องเอาลงด้วย"
    );
    assert!(ids(&n.file).is_empty());
    assert!(n.at("ก.mkv").is_file() && n.at("ข.mkv").is_file());
}

#[test]
fn trash_takes_only_the_encoded_file() {
    let n = Nest::new("shelf-trash");
    let mut shown = n.film("ก");
    shown.on_shelf = true;
    write(&n.file, vec![shown, n.film("ข"), n.film("ค")]);
    let done = n.trash(&["ก", "ค", "ไม่มีในรายการ"], &[]).unwrap();
    assert!(done.refused.is_empty() && done.rescan);
    assert_eq!(*n.sent.borrow(), [n.at("ก.mkv"), n.at("ค.mkv")]);
    assert_eq!(ids(&n.file), ["ข"]);
    for id in ["ก", "ข", "ค"] {
        let src = n.at(&format!("{id}.ต้น.mkv"));
        assert_eq!(std::fs::read_to_string(src).unwrap(), format!("ต้นฉบับ {id}"));
    }
}

/// เรื่องที่แบ่งไฟล์ ลงถังครบทุกไฟล์ ไฟล์แรกไปท้ายสุด · ไฟล์ไหนถูกแก้หรือเป็นต้นฉบับของเรื่องอื่น ไม่ลบสักไฟล์
#[test]
fn every_piece_goes_together_or_not_at_all() {
    let n = Nest::new("shelf-pieces");
    let mut film = n.film("ก");
    let second = n.at("ก-002.mkv");
    std::fs::write(&second, "ท่อนสอง").unwrap();
    film.result.rest = vec![MadeFile {
        path: text(&second),
        size: std::fs::metadata(&second).unwrap().len(),
    }];
    write(&n.file, vec![film.clone()]);
    let done = n.trash(&["ก"], &[text(&second).to_uppercase()]).unwrap();
    assert!(why(&done)[0].1.contains("ในคิวยังมี"), "{done:?}");
    film.result.rest[0].size += 1;
    write(&n.file, vec![film.clone()]);
    let done = n.trash(&["ก"], &[]).unwrap();
    assert!(why(&done)[0].1.contains("ขนาดไม่เท่า"), "{done:?}");
    assert!(n.sent.borrow().is_empty());
    film.result.rest[0].size -= 1;
    write(&n.file, vec![film]);
    assert!(n.trash(&["ก"], &[]).unwrap().refused.is_empty());
    assert_eq!(*n.sent.borrow(), [second, n.at("ก.mkv")]);
}

/// ทุกด่าน พังทีละข้อ ไฟล์ต้องอยู่ที่เดิมและรายการยังอยู่ พร้อมเหตุผลของข้อนั้น
#[test]
fn every_gate_keeps_the_file() {
    type Break = fn(&Nest, &mut Vec<Encoded>) -> Vec<String>;
    let gates: [(&str, &str, Break); 7] = [
        ("changed", "ขนาดไม่เท่า", |n, _| {
            std::fs::write(n.at("ก.mkv"), "ไฟล์อื่นที่ชื่อเดียวกัน").unwrap();
            vec![]
        }),
        (
            "gone",
            "หาไฟล์ที่แปลงไม่เจอ",
            |n, _| {
                std::fs::remove_file(n.at("ก.mkv")).unwrap();
                vec![]
            },
        ),
        (
            "folder",
            "หาไฟล์ที่แปลงไม่เจอ",
            |n, _| {
                std::fs::remove_file(n.at("ก.mkv")).unwrap();
                std::fs::create_dir(n.at("ก.mkv")).unwrap();
                vec![]
            },
        ),
        // รายการที่ชี้ไปที่ต้นฉบับเอง เช่นไฟล์ถูกแก้ด้วยมือ
        (
            "own source",
            "เป็นต้นฉบับ",
            |_, all| {
                all[0].path = all[0].src.to_uppercase().replace('\\', "/");
                all[0].result.size = all[0].src_size;
                vec![]
            },
        ),
        (
            "next source",
            "เป็นต้นฉบับ",
            |_, all| {
                let mut next = all[0].clone();
                next.id = "ต่อ".into();
                next.src = all[0].path.to_uppercase();
                next.path = "E:\\อื่น.mkv".into();
                all.push(next);
                vec![]
            },
        ),
        (
            "hard link",
            "ไฟล์เดียวกับต้นฉบับ",
            |n, all| {
                std::fs::remove_file(n.at("ก.mkv")).unwrap();
                std::fs::hard_link(n.at("ก.ต้น.mkv"), n.at("ก.mkv")).unwrap();
                all[0].result.size = all[0].src_size;
                vec![]
            },
        ),
        ("queued", "ในคิวยังมี", |_, all| {
            vec![all[0].path.to_uppercase()]
        }),
    ];
    for (name, says, spoil) in gates {
        let n = Nest::new("shelf-gate");
        let mut all = vec![n.film("ก")];
        let needed = spoil(&n, &mut all);
        write(&n.file, all.clone());
        let done = n.trash(&["ก"], &needed).unwrap();
        assert!(why(&done)[0].1.contains(says), "{name} {done:?}");
        assert!(n.sent.borrow().is_empty(), "{name}");
        assert!(ids(&n.file).contains(&"ก".to_string()), "{name}");
        assert!(n.at("ก.ต้น.mkv").is_file(), "{name}");
    }
}

#[test]
fn an_open_file_is_not_trashed() {
    let n = Nest::new("shelf-open");
    write(&n.file, vec![n.film("ก")]);
    let open = std::fs::File::open(n.at("ก.mkv")).unwrap();
    let done = n.trash(&["ก"], &[]).unwrap();
    assert!(why(&done)[0].1.contains("เปิดอยู่"), "{done:?}");
    drop(open);
    assert!(n.trash(&["ก"], &[]).unwrap().refused.is_empty());
}

/// ถังขยะไม่รับ รายการยังอยู่ · รายการอ่านไม่ได้ ไม่ลบอะไรเลย
#[test]
fn failures_lose_nothing() {
    let n = Nest::new("shelf-fail");
    write(&n.file, vec![n.film("ก")]);
    let full = |_: &Path| Err("ถังขยะเต็ม".to_string());
    let bin = Bin {
        needed: &[],
        trash: &full,
    };
    let done = trash(&n.file, &["ก".into()], &bin).unwrap();
    assert_eq!(why(&done), [("ก", "ถังขยะเต็ม")]);
    assert_eq!(ids(&n.file), ["ก"]);
    std::fs::write(&n.file, "[ เสีย").unwrap();
    let _ = std::fs::remove_file(n.file.with_extension("json.bak"));
    let one = ["ก".to_string()];
    assert!(n.trash(&["ก"], &[]).is_err());
    assert!(forget(&n.file, &one).is_err());
    assert!(put(&n.file, &one, true, &all_are(Away::No)).is_err());
    assert_eq!(std::fs::read_to_string(&n.file).unwrap(), "[ เสีย");
    assert!(n.at("ก.mkv").is_file() && n.sent.borrow().is_empty());
}
