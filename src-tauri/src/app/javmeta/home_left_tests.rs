//! เทสของ home_left.rs ไฟดับกลางทางตอนย้ายที่เก็บ (BUGS ข้อ 1526) · ใช้ทางเชื่อมจริงของ Windows ในโฟลเดอร์ชั่วคราว
use super::super::home::{FOLDER, settle};
use super::*;
use std::sync::atomic::{AtomicUsize, Ordering};

static N: AtomicUsize = AtomicUsize::new(0);
struct Dir(PathBuf);
impl Dir {
    fn new() -> Self {
        let n = N.fetch_add(1, Ordering::SeqCst);
        let d = std::env::temp_dir().join(format!("ms-homeleft-{}-{n}", std::process::id()));
        fs::create_dir_all(d.join("local")).expect("สร้างโฟลเดอร์ทดสอบ");
        Self(d)
    }
    fn local(&self) -> PathBuf {
        self.0.join("local")
    }
    fn link(&self) -> PathBuf {
        self.local().join("jav_covers")
    }
    fn to(&self) -> PathBuf {
        self.0.join("ใหม่").join(FOLDER).join("jav_covers")
    }
    /// ใบงานย้ายออกจาก AppData ของโฟลเดอร์ปก
    fn going_out(&self) -> Part {
        Part {
            link: self.link(),
            from: self.link(),
            to: self.to(),
        }
    }
}
impl Drop for Dir {
    fn drop(&mut self) {
        for p in PARTS {
            if fs::read_link(self.local().join(p)).is_ok() {
                let _ = fs::remove_dir(self.local().join(p));
            }
        }
        let _ = fs::remove_dir_all(&self.0);
    }
}
fn put(dir: &Path, name: &str, text: &str) {
    fs::create_dir_all(dir).expect("สร้างโฟลเดอร์");
    fs::write(dir.join(name), text).expect("เขียนไฟล์");
}
fn read(dir: &Path, name: &str) -> String {
    fs::read_to_string(dir.join(name)).unwrap_or_default()
}

/// ไฟดับหลังเปลี่ยนชื่อเป็น .old ก่อนวางทางเชื่อม เปิดใหม่แล้วปกต้องกลับมาครบ ไม่ใช่คลังว่าง
#[test]
fn power_cut_before_the_link_brings_the_covers_back() {
    let d = Dir::new();
    put(&beside(&d.link(), ".old"), "covers.json", "ทะเบียน 900 เรื่อง");
    put(&d.to(), "covers.json", "ทะเบียน 900 เรื่อง");
    note(&d.local(), &[d.going_out()]).expect("จดใบงาน");
    assert_eq!(settle(&d.local()), Ok(()));
    assert_eq!(read(&d.link(), "covers.json"), "ทะเบียน 900 เรื่อง");
    assert!(!beside(&d.link(), ".old").exists());
    assert!(!d.to().exists(), "สำเนาค้างแล้วย้ายไปที่เดิมอีกไม่ได้");
    assert!(!d.local().join(FILE).exists());
}

/// ค้างจากรุ่นก่อนที่ยังไม่มีใบงาน ก็คืนให้
#[test]
fn leftovers_without_a_note_come_back_too() {
    let d = Dir::new();
    put(&beside(&d.link(), ".old"), "covers.json", "ทะเบียน");
    assert_eq!(settle(&d.local()), Ok(()));
    assert_eq!(read(&d.link(), "covers.json"), "ทะเบียน");
}

/// ไฟดับหลังสลับแล้ว ไฟล์ที่เขียนระหว่างคัดลอกยังอยู่ใน .old อย่างเดียว ต้องตามไปที่ใหม่ · ที่ใหม่แก้ไปแล้วไม่โดนทับ
#[test]
fn power_cut_after_the_switch_finishes_the_move() {
    let d = Dir::new();
    let old = beside(&d.link(), ".old");
    put(&old, "late.jpg", "มาทีหลัง");
    put(&old, "covers.json", "ของเก่า");
    put(&d.to(), "covers.json", "แก้หลังย้าย");
    let past = std::time::SystemTime::now() - std::time::Duration::from_secs(60);
    fs::File::options()
        .write(true)
        .open(old.join("covers.json"))
        .and_then(|f| f.set_modified(past))
        .expect("ตั้งเวลา");
    make_junction(&d.link(), &d.to()).expect("ทางเชื่อม");
    note(&d.local(), &[d.going_out()]).expect("จดใบงาน");
    assert_eq!(settle(&d.local()), Ok(()));
    assert_eq!(read(&d.link(), "late.jpg"), "มาทีหลัง");
    assert_eq!(read(&d.link(), "covers.json"), "แก้หลังย้าย");
    assert!(!old.exists());
}

/// ไดรฟ์ที่ปัดเวลาขึ้นเป็นวินาทีคู่ ของใหม่กว่านิดเดียวยังไม่ใช่ของที่แก้ทีหลัง ไดรฟ์ปกติใหม่กว่าคือใหม่กว่า
#[test]
fn a_rounded_time_is_not_a_later_save() {
    let d = Dir::new();
    let (a, b) = (d.0.join("a"), d.0.join("b"));
    put(&d.0, "a", "");
    put(&d.0, "b", "");
    let at = |ms: u64| UNIX_EPOCH + Duration::from_millis(1_700_000_000_000 + ms);
    let set = |p: &Path, ms: u64| {
        let file = fs::File::options().write(true).open(p);
        file.and_then(|f| f.set_modified(at(ms))).expect("ตั้งเวลา");
    };
    set(&a, 500);
    set(&b, 2000);
    assert!(!saved_later(&a, &b), "ปัดขึ้น");
    set(&b, 700);
    assert!(saved_later(&a, &b));
    set(&b, 400);
    assert!(!saved_later(&a, &b));
}

/// ย้ายกลับ AppData แล้วไฟดับตอนถอดทางเชื่อมไปแล้ว ของจริงยังอยู่ที่เดิมนอก AppData
#[test]
fn power_cut_while_coming_home_points_back_to_the_data() {
    let d = Dir::new();
    put(&d.to(), "covers.json", "ทะเบียน");
    let moving = beside(&d.link(), ".moving");
    put(&moving, "covers.json", "ทะเบ");
    let home = Part {
        link: d.link(),
        from: d.to(),
        to: moving.clone(),
    };
    note(&d.local(), &[home]).expect("จดใบงาน");
    assert_eq!(settle(&d.local()), Ok(()));
    assert_eq!(read(&d.link(), "covers.json"), "ทะเบียน");
    assert!(!moving.exists() && d.to().is_dir());
}

/// เปิดดูปกพอดีจังหวะสลับ มีโฟลเดอร์ว่างหรือไฟล์ใหม่มาขวาง ต้องเก็บไฟล์นั้นไปด้วยแล้วทางโล่ง
#[test]
fn a_folder_in_the_way_is_cleared_without_losing_files() {
    let d = Dir::new();
    put(&d.to(), "covers.json", "ทะเบียน");
    fs::create_dir_all(d.link()).expect("โฟลเดอร์ว่าง");
    clear_way(&d.link(), &d.to()).expect("ทางโล่ง");
    assert!(!d.link().exists());
    put(&d.link(), "new.jpg", "รูปใหม่");
    clear_way(&d.link(), &d.to()).expect("ทางโล่ง");
    assert_eq!(read(&d.to(), "new.jpg"), "รูปใหม่");
    // ชื่อซ้ำแต่เนื้อไม่ตรง ของเดิมอยู่ครบ ของที่ขวางเก็บไว้ข้าง ๆ
    put(&d.link(), "covers.json", "ว่างเปล่า");
    clear_way(&d.link(), &d.to()).expect("ทางโล่ง");
    assert_eq!(read(&d.to(), "covers.json"), "ทะเบียน");
    assert_eq!(read(&beside(&d.link(), ".made1"), "covers.json"), "ว่างเปล่า");
}

/// ไดรฟ์ปลายทางไม่ได้ต่อ ใบงานต้องอยู่ต่อ ของเดิมต้องไม่ถูกลบ
#[test]
fn an_unplugged_drive_keeps_the_note_and_the_old_files() {
    let d = Dir::new();
    let old = beside(&d.link(), ".old");
    put(&old, "covers.json", "ทะเบียน");
    fs::create_dir_all(d.to()).expect("สร้างโฟลเดอร์");
    make_junction(&d.link(), &d.to()).expect("ทางเชื่อม");
    note(&d.local(), &[d.going_out()]).expect("จดใบงาน");
    fs::rename(d.0.join("ใหม่"), d.0.join("ถอดออก")).expect("แกล้งถอดไดรฟ์");
    assert!(settle(&d.local()).is_err());
    assert_eq!(read(&old, "covers.json"), "ทะเบียน");
    assert!(d.local().join(FILE).is_file());
}
