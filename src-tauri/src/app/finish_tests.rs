//! เทสขั้นจบงาน · ไฟล์เดิมต้องไม่หาย ไม่ทับไฟล์อื่น ทุกทางที่พลาดต้องบอกว่าไฟล์อยู่ไหน (BUGS ข้อ 840.5)
use super::*;
use crate::app::testkit::TempDir;
use std::fs;

/// ผลการวางไฟล์ (ที่อยู่ไฟล์ใหม่ ที่เก็บต้นฉบับ) กับคำเตือนที่บอกผู้ใช้
type Placed = (Result<(Fate, Option<String>), ApplyProblem>, Vec<String>);

/// โฟลเดอร์ที่มีหนังเดิมกับไฟล์ใหม่ที่ทำเสร็จแล้ว
struct Set {
    dir: TempDir,
    src: PathBuf,
    target: PathBuf,
    partial: PathBuf,
}

fn set(target: &str) -> Set {
    let dir = TempDir::new("finish");
    let at = |n: &str| dir.path().join(n);
    let s = Set {
        src: at("หนัง.mkv"),
        target: at(target),
        partial: at(&format!("{target}.partial")),
        dir,
    };
    fs::write(&s.src, b"old").unwrap();
    fs::write(&s.partial, b"new").unwrap();
    s
}

impl Set {
    fn keep_dir(&self) -> PathBuf {
        self.dir.path().join("ไฟล์เดิม")
    }
    fn place(&self, mode: (Original, bool)) -> Placed {
        let mut notes = vec![];
        let r = place_output(
            &self.keep_dir(),
            &self.src,
            &self.target,
            &self.partial,
            mode,
            "ไม่ถูกแตะ",
            &mut notes,
        );
        (r, notes)
    }
}

fn read(p: &Path) -> Option<Vec<u8>> {
    fs::read(p).ok()
}

/// เปิดไฟล์ค้างไว้แบบโปรแกรมเล่นหนัง อ่านร่วมได้ แต่ย้ายไม่ได้
fn hold(p: &Path) -> fs::File {
    use std::os::windows::fs::OpenOptionsExt;
    fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(p)
        .unwrap()
}

#[test]
fn same_name_keeps_the_old_file_in_its_folder() {
    let s = set("หนัง.mkv");
    let (r, _) = s.place((Original::Keep, true));
    let (kind, to) = r.unwrap();
    assert_eq!(kind, Fate::Kept);
    assert_eq!(read(&s.target), Some(b"new".to_vec()), "ชื่อจริงเป็นไฟล์ใหม่");
    assert_eq!(
        read(Path::new(&to.unwrap())),
        Some(b"old".to_vec()),
        "ไฟล์เดิมยังอยู่ครบ"
    );
    assert!(!s.partial.exists());
}

#[test]
fn keeping_never_overwrites_an_older_original() {
    let s = set("หนัง.mkv");
    fs::create_dir_all(s.keep_dir()).unwrap();
    let first = s.keep_dir().join("หนัง.mkv");
    fs::write(&first, b"first").unwrap();
    let (r, _) = s.place((Original::Keep, true));
    let to = r.unwrap().1.unwrap();
    assert_ne!(Path::new(&to), first);
    assert_eq!(
        read(&first),
        Some(b"first".to_vec()),
        "ไฟล์เดิมของรอบก่อนไม่โดนทับ"
    );
    assert_eq!(read(Path::new(&to)), Some(b"old".to_vec()));
}

#[test]
fn unverified_output_never_trashes_the_original() {
    let s = set("หนัง.mp4");
    let (r, notes) = s.place((Original::Trash, false));
    let (kind, to) = r.unwrap();
    assert_eq!(kind, Fate::Kept, "ไม่ได้ตรวจไฟล์ใหม่ ห้ามส่งไฟล์เดิมลงถังขยะ");
    assert_eq!(read(Path::new(&to.unwrap())), Some(b"old".to_vec()));
    assert!(
        notes.iter().any(|n| n.contains("ไม่ได้ตรวจไฟล์ใหม่")),
        "{notes:?}"
    );
}

#[test]
fn open_original_with_same_name_is_left_alone() {
    let s = set("หนัง.mkv");
    let held = hold(&s.src);
    let (r, _) = s.place((Original::Keep, true));
    let p = r.unwrap_err();
    assert_eq!(p.title, "ย้ายไฟล์เดิมไม่สำเร็จ");
    assert!(
        p.detail.iter().any(|d| d.contains(".partial")),
        "บอกว่าไฟล์ใหม่อยู่ไหน {p:?}"
    );
    drop(held);
    assert_eq!(read(&s.src), Some(b"old".to_vec()));
    assert_eq!(
        read(&s.partial),
        Some(b"new".to_vec()),
        "ไฟล์ใหม่ที่ทำเสร็จไม่ถูกทิ้ง"
    );
}

#[test]
fn open_original_with_new_name_stays_and_is_reported() {
    let s = set("หนัง.mp4");
    let held = hold(&s.src);
    let (r, notes) = s.place((Original::Trash, true));
    assert_eq!(r.unwrap(), (Fate::None, None));
    drop(held);
    assert_eq!(read(&s.src), Some(b"old".to_vec()), "ไฟล์เดิมอยู่ที่เดิม");
    assert_eq!(read(&s.target), Some(b"new".to_vec()));
    assert!(
        notes.iter().any(|n| n.contains("ไฟล์เดิมยังอยู่ที่เดิม")),
        "{notes:?}"
    );
}

#[test]
fn existing_target_is_never_overwritten() {
    let s = set("หนัง.mp4");
    fs::write(&s.target, b"other").unwrap();
    let (r, _) = s.place((Original::Keep, true));
    assert!(r.is_err());
    assert_eq!(read(&s.target), Some(b"other".to_vec()));
    assert_eq!(read(&s.src), Some(b"old".to_vec()));
    assert_eq!(read(&s.partial), Some(b"new".to_vec()));
}

#[test]
fn missing_new_file_puts_the_original_back() {
    let s = set("หนัง.mkv");
    fs::remove_file(&s.partial).unwrap();
    let (r, _) = s.place((Original::Keep, true));
    let p = r.unwrap_err();
    assert_eq!(read(&s.src), Some(b"old".to_vec()), "ย้ายไฟล์เดิมกลับที่เดิม");
    assert!(
        p.detail.iter().any(|d| d.contains("ย้ายกลับที่เดิมแล้ว")),
        "{p:?}"
    );
}

#[test]
fn cancelled_tells_what_happened() {
    assert_eq!(cancelled("ไม่ถูกแตะ", None).detail, ["ไม่ถูกแตะ"]);
    assert_eq!(cancelled("ไม่ถูกแตะ", Some(Path::new("x"))).detail.len(), 2);
}

/// ชื่อที่ส่งให้หน้าจอกับชื่อที่คิวเก็บลงไฟล์ต้องเป็นคำเดียวกัน (BUGS ข้อ 1534)
#[test]
fn every_trouble_has_one_name() {
    use Trouble::*;
    for t in [
        Space, InUse, Exists, BadSource, Verify, Cancelled, Mp4, Tool, NoCover, Changed, Name,
        Missing, Settings, Score, Other,
    ] {
        assert_eq!(serde_json::to_value(t).unwrap(), t.as_str());
    }
}

/// ชื่อไฟล์ยาวเกือบสุดที่ Windows รับ เติมเลขกันซ้ำแล้วต้องยังสร้างได้ (BUGS ข้อ 1534)
#[test]
fn a_very_long_name_still_gets_a_free_one() {
    let dir = TempDir::new("finish-long");
    let film = dir.path().join(format!("{}.mkv", "ก".repeat(250)));
    for _ in 0..3 {
        let to = free_name(dir.path(), &film);
        fs::write(&to, b"x").unwrap();
        assert!(
            to.extension().is_some_and(|e| e == "mkv"),
            "{}",
            to.display()
        );
    }
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 3);
}
