//! เทสของ home.rs ย้ายที่เก็บข้อมูล (BUGS ข้อ 1000.1) · ใช้โฟลเดอร์ชั่วคราวกับทางเชื่อมจริงของ Windows
use super::*;
use std::sync::atomic::AtomicUsize;

static N: AtomicUsize = AtomicUsize::new(0);
struct Dir(PathBuf);
impl Dir {
    fn new() -> Self {
        let n = N.fetch_add(1, Ordering::SeqCst);
        let d = std::env::temp_dir().join(format!("ms-home-{}-{n}", std::process::id()));
        fs::create_dir_all(d.join("local")).expect("สร้างโฟลเดอร์ทดสอบ");
        let me = Self(d);
        me.put("jav_covers/covers.json", "ทะเบียนปก");
        me.put("jav_covers/ABC-001.jpg", "รูป1");
        me.put("jav_sites/ABC-001.json", "{}");
        me.put("jav_sites/pages/ABC-001_FANZA.gz", "หน้าเว็บ");
        me.put("cache/javmeta/covers/x.jpg", "แคช");
        me.put("cache/javmeta/webview_profile/keep.db", "ล็อกอิน");
        me
    }
    fn local(&self) -> PathBuf {
        self.0.join("local")
    }
    fn put(&self, rel: &str, text: &str) {
        let p = self.local().join(rel);
        fs::create_dir_all(p.parent().expect("มีโฟลเดอร์แม่")).expect("สร้างโฟลเดอร์");
        fs::write(p, text).expect("เขียนไฟล์");
    }
    fn read(&self, rel: &str) -> String {
        fs::read_to_string(self.local().join(rel)).unwrap_or_default()
    }
    fn all_there(&self) {
        assert_eq!(self.read("jav_covers/covers.json"), "ทะเบียนปก");
        assert_eq!(self.read("jav_covers/ABC-001.jpg"), "รูป1");
        assert_eq!(self.read("jav_sites/pages/ABC-001_FANZA.gz"), "หน้าเว็บ");
        assert_eq!(self.read("cache/javmeta/covers/x.jpg"), "แคช");
        assert_eq!(self.read("cache/javmeta/webview_profile/keep.db"), "ล็อกอิน");
    }
    fn go(&self, root: Option<&Path>) -> Result<Option<String>, String> {
        move_to(
            &self.local(),
            root,
            || (),
            &|_, _, _| {},
            &AtomicBool::new(false),
        )
    }
}
impl Drop for Dir {
    fn drop(&mut self) {
        // ถอดทางเชื่อมก่อน ลบทั้งก้อนแล้วไม่ไล่ตามไปที่อื่น
        for p in PARTS {
            if fs::read_link(self.local().join(p)).is_ok() {
                let _ = fs::remove_dir(self.local().join(p));
            }
        }
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn old_paths_keep_working_after_moving_and_coming_back() {
    let d = Dir::new();
    let root = d.0.join("ที่ใหม่ & D").join(FOLDER);
    assert_eq!(d.go(Some(&root)), Ok(None));
    d.all_there();
    assert!(root.join("jav_covers").join("ABC-001.jpg").is_file());
    assert!(
        !d.local().join("jav_covers.old").exists(),
        "ของเดิมต้องถูกลบ คืนที่ว่าง"
    );
    assert!(root_now(&d.local()).is_some_and(|r| same_path(&r, &root)));
    assert_eq!(count(&d.local()).0, 5);
    // เขียนผ่านที่อยู่เดิม ไฟล์ไปอยู่ที่ใหม่
    d.put("jav_covers/NEW.jpg", "ใหม่");
    assert!(root.join("jav_covers").join("NEW.jpg").is_file());

    // ย้ายต่อไปอีกที่ แล้วกลับที่เดิม
    let second = d.0.join("สอง").join(FOLDER);
    assert_eq!(d.go(Some(&second)), Ok(None));
    d.all_there();
    assert!(!root.exists(), "โฟลเดอร์เดิมว่างแล้วต้องหายไป");
    assert_eq!(d.go(None), Ok(None));
    d.all_there();
    assert_eq!(d.read("jav_covers/NEW.jpg"), "ใหม่");
    assert_eq!(root_now(&d.local()), None);
    assert!(!second.exists());
}

#[test]
fn stopping_midway_leaves_the_original_untouched() {
    let d = Dir::new();
    let root = d.0.join("ใหม่").join(FOLDER);
    let stop = AtomicBool::new(false);
    let tick = |p: Phase, _: u64, _: u64| {
        if p == Phase::Check {
            stop.store(true, Ordering::SeqCst);
        }
    };
    let r = move_to(&d.local(), Some(&root), || (), &tick, &stop);
    assert!(r.is_err_and(|e| e.contains("ยกเลิก")));
    d.all_there();
    assert_eq!(root_now(&d.local()), None);
    assert!(!root.exists(), "สำเนาครึ่งทางต้องไม่ค้าง");
}

#[test]
fn files_written_while_copying_are_not_lost() {
    let d = Dir::new();
    let root = d.0.join("ใหม่").join(FOLDER);
    let late = || {
        d.put("jav_covers/covers.json", "ทะเบียนที่แก้ระหว่างย้าย");
        d.put("jav_covers/LATE.jpg", "มาทีหลัง");
    };
    let r = move_to(
        &d.local(),
        Some(&root),
        late,
        &|_, _, _| {},
        &AtomicBool::new(false),
    );
    assert_eq!(r, Ok(None));
    assert_eq!(d.read("jav_covers/covers.json"), "ทะเบียนที่แก้ระหว่างย้าย");
    assert_eq!(d.read("jav_covers/LATE.jpg"), "มาทีหลัง");
}

#[test]
fn refuses_a_place_that_already_has_data() {
    let d = Dir::new();
    let root = d.0.join("ใหม่").join(FOLDER);
    let theirs = root.join("jav_sites").join("ของคนอื่น.json");
    fs::create_dir_all(root.join("jav_sites")).expect("สร้างโฟลเดอร์");
    fs::write(&theirs, "ห้ามแตะ").expect("เขียนไฟล์");
    assert!(d.go(Some(&root)).is_err_and(|e| e.contains("มีข้อมูลอยู่แล้ว")));
    assert_eq!(fs::read_to_string(&theirs).expect("ไฟล์ยังอยู่"), "ห้ามแตะ");
    d.all_there();
}

#[test]
fn picked_folder_gets_its_own_subfolder_and_bad_places_are_refused() {
    let local = Path::new(r"C:\Users\a\AppData\Local\com.pkh.medikammer");
    assert_eq!(
        root_for(Path::new(r"D:\"), local),
        Ok(PathBuf::from(r"D:\Medikammer"))
    );
    assert_eq!(
        root_for(Path::new(r"D:\medikammer"), local),
        Ok(PathBuf::from(r"D:\medikammer"))
    );
    for bad in [
        r"\\nas\share",
        "ลอยๆ",
        r"D:\100%",
        r"C:\users\A\appdata\local\com.pkh.medikammer\x",
    ] {
        assert!(root_for(Path::new(bad), local).is_err(), "{bad}");
    }
}

/// ปกขนาดเต็มเพิ่มมาทีหลัง ย้ายที่เก็บไว้ก่อนแล้วต้องไม่กลับไปกองที่ไดรฟ์ C (BUGS ข้อ 1105)
#[test]
fn a_folder_added_later_joins_the_moved_store() {
    let d = Dir::new();
    assert_eq!(settle(&d.local()), Ok(()));
    assert!(
        !d.local().join("covers-full").exists(),
        "ยังไม่ได้ย้าย ไม่ต้องทำอะไร"
    );
    let root = d.0.join("ใหม่").join(FOLDER);
    assert_eq!(d.go(Some(&root)), Ok(None));
    // ที่เก็บที่ย้ายด้วยรุ่นก่อน ยังไม่มีโฟลเดอร์นี้ทั้งสองที่
    fs::remove_dir(d.local().join("covers-full")).expect("ถอดทางเชื่อม");
    fs::remove_dir(root.join("covers-full")).expect("ลบโฟลเดอร์ว่าง");
    assert_eq!(settle(&d.local()), Ok(()));
    d.put("covers-full/a.jpg", "ปกเต็ม");
    let real = root.join("covers-full").join("a.jpg");
    assert_eq!(fs::read_to_string(real).ok(), Some("ปกเต็ม".into()));
    // เปิดโปรแกรมอีกรอบ ของเดิมอยู่ครบ แล้วกลับที่เดิมได้
    assert_eq!(settle(&d.local()), Ok(()));
    assert_eq!(d.go(None), Ok(None));
    assert_eq!(d.read("covers-full/a.jpg"), "ปกเต็ม");
    d.all_there();
}

/// มีปกอยู่ในไดรฟ์ C แล้ว ไม่ย้ายเองเงียบ ๆ · กดย้ายไปที่เดิมอีกครั้ง ย้ายเฉพาะที่ยังไม่ได้ไป
#[test]
fn a_folder_with_files_stays_until_asked() {
    let d = Dir::new();
    let root = d.0.join("ใหม่").join(FOLDER);
    assert_eq!(d.go(Some(&root)), Ok(None));
    fs::remove_dir(d.local().join("covers-full")).expect("ถอดทางเชื่อม");
    d.put("covers-full/a.jpg", "ปกเต็ม");
    assert_eq!(settle(&d.local()), Ok(()));
    assert!(fs::read_link(d.local().join("covers-full")).is_err());
    assert_eq!(d.go(Some(&root)), Ok(None));
    assert!(root.join("covers-full").join("a.jpg").is_file());
    d.all_there();
}

#[test]
fn unplugged_drive_is_reported_as_missing() {
    let d = Dir::new();
    let root = d.0.join("ถอดได้").join(FOLDER);
    assert_eq!(d.go(Some(&root)), Ok(None));
    let away = d.0.join("ถอดออก");
    fs::rename(d.0.join("ถอดได้"), &away).expect("แกล้งถอดไดรฟ์");
    assert!(count(&d.local()).2);
    assert!(d.go(None).is_err(), "ของไม่อยู่ ย้ายกลับไม่ได้");
    fs::rename(&away, d.0.join("ถอดได้")).expect("เสียบกลับ");
    d.all_there();
}

/// ของที่เพิ่งบันทึกลงที่ใหม่ระหว่างขั้นลบของเดิม ห้ามโดนของเก่าเขียนทับ (BUGS ข้อ 1526)
#[test]
fn what_is_saved_during_cleaning_stays_new() {
    let d = Dir::new();
    let root = d.0.join("ใหม่").join(FOLDER);
    let fresh = "{\"ใหม่\":1}";
    let saving = |phase, _: u64, _: u64| {
        if phase == Phase::Clean {
            d.put("jav_sites/ABC-001.json", fresh);
        }
    };
    let r = move_to(
        &d.local(),
        Some(&root),
        || (),
        &saving,
        &AtomicBool::new(false),
    );
    assert_eq!(r, Ok(None));
    assert_eq!(d.read("jav_sites/ABC-001.json"), fresh);
}

/// ไดรฟ์ที่จดเวลาหยาบ เวลาไฟล์ไม่ตรงทุกไฟล์ คัดลอกเสียต้องรู้ ไม่ข้ามการเทียบ (BUGS ข้อ 1526)
#[test]
fn a_damaged_copy_is_repaired_even_when_times_differ() {
    let d = Dir::new();
    let (from, to) = (
        d.local().join("jav_covers/ABC-001.jpg"),
        d.0.join("สำเนา.jpg"),
    );
    fs::write(&to, "รูป0").expect("เขียนสำเนาที่เสีย");
    assert!(!looks_same(&from, &to) && !same_bytes(&from, &to).expect("เทียบได้"));
    check_copy(&from, &to).expect("คัดลอกใหม่");
    assert!(same_bytes(&from, &to).expect("เทียบได้"));
}
