use super::*;

fn tmpdir(tag: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!(
        "ชั้นหนัง-inflight-{tag}-{}",
        crate::cover::poster_image::unique()
    ));
    std::fs::create_dir_all(&d).unwrap();
    d
}
fn e(path: &Path, target: Option<&Path>, kind: Kind) -> Entry {
    Entry {
        path: path.display().to_string(),
        target: target.map(|t| t.display().to_string()),
        kind,
    }
}

/// BUGS ข้อ 162.4 · ไฟล์ทำค้างแต่ละแบบหลังไฟดับ
#[test]
fn sweep_cleans_or_restores_by_kind() {
    let d = tmpdir("sweep");
    // ① ยังเขียนไม่เสร็จ ลบ
    let temp = d.join("เพลง.partial-123.flac");
    std::fs::write(&temp, b"half").unwrap();
    // ② เขียนครบแล้ว ไฟล์เดิมลงถังขยะไปแล้ว ย้ายเข้าชื่อจริง
    let sub = d.join("เรื่อง.th.srt");
    let ready = d.join("เรื่อง.th.srt.123.partial");
    std::fs::write(&ready, b"new").unwrap();
    // ② เขียนครบแล้ว แต่ไฟล์เดิมยังอยู่ ลบไฟล์ทำค้าง ไฟล์เดิมไม่แตะ
    let kept = d.join("คงเดิม.srt");
    std::fs::write(&kept, b"orig").unwrap();
    let ready2 = d.join("คงเดิม.srt.9.partial");
    std::fs::write(&ready2, b"new").unwrap();
    // ③ ปกรุ่นก่อนที่ย้ายหลบ ปกปลายทางหาย ย้ายกลับ
    let poster = d.join("หนัง-poster.jpg");
    let old = d.join("หนัง-poster.55.old");
    std::fs::write(&old, b"oldcover").unwrap();
    // ชื่อที่ไม่ใช่แบบของโปรแกรม ห้ามแตะ แม้อยู่ในทะเบียน
    let user = d.join("ไฟล์ผู้ใช้.mkv");
    std::fs::write(&user, b"movie").unwrap();
    let notes = sweep(&[
        e(&old, Some(&poster), Kind::Old),
        e(&temp, None, Kind::Temp),
        e(&ready, Some(&sub), Kind::Ready),
        e(&ready2, Some(&kept), Kind::Ready),
        e(&user, None, Kind::Temp),
        e(&d.join("หายไปแล้ว.partial"), None, Kind::Temp),
    ]);
    assert!(!temp.exists(), "ไฟล์ที่ยังเขียนไม่เสร็จต้องถูกลบ");
    assert_eq!(
        std::fs::read(&sub).unwrap(),
        b"new",
        "ไฟล์ที่เขียนครบแล้วต้องเข้าชื่อจริง"
    );
    assert!(!ready.exists());
    assert_eq!(
        std::fs::read(&kept).unwrap(),
        b"orig",
        "ไฟล์เดิมที่ยังอยู่ห้ามโดนทับ"
    );
    assert!(!ready2.exists());
    assert_eq!(
        std::fs::read(&poster).unwrap(),
        b"oldcover",
        "ปกรุ่นก่อนต้องกลับที่เดิม"
    );
    assert!(user.exists(), "ชื่อที่ไม่ใช่ไฟล์ทำค้างห้ามลบ");
    assert_eq!(notes.len(), 4, "{notes:?}");
    let _ = std::fs::remove_dir_all(&d);
}

/// ไฟล์ใหม่เขียนครบแล้ว ปกรุ่นก่อนก็ยังค้าง · ไฟล์ใหม่เข้าที่ก่อน แล้วปกรุ่นก่อนไม่ทับ
#[test]
fn ready_wins_over_old() {
    let d = tmpdir("order");
    let poster = d.join("หนัง-poster.jpg");
    let temp = d.join("หนัง-poster.1.partial");
    let old = d.join("หนัง-poster.2.old");
    std::fs::write(&temp, b"new").unwrap();
    std::fs::write(&old, b"old").unwrap();
    sweep(&[
        e(&old, Some(&poster), Kind::Old),
        e(&temp, Some(&poster), Kind::Ready),
    ]);
    assert_eq!(std::fs::read(&poster).unwrap(), b"new");
    assert!(!old.exists() && !temp.exists());
    let _ = std::fs::remove_dir_all(&d);
}

/// จดแล้วหลุดขอบเขต ชื่อออกจากทะเบียน · ready เปลี่ยนแบบ · init กวาดของรอบก่อนแล้วเริ่มทะเบียนใหม่
#[test]
fn track_ready_drop_and_init() {
    let d = tmpdir("ledger");
    let a = d.join("a.partial");
    {
        let t = track(&a, Some(&d.join("a")), Kind::Temp).unwrap();
        assert!(
            pending()
                .iter()
                .any(|x| x.path == a.display().to_string() && x.kind == Kind::Temp)
        );
        t.ready().unwrap();
        assert!(
            pending()
                .iter()
                .any(|x| x.path == a.display().to_string() && x.kind == Kind::Ready)
        );
    }
    assert!(
        !pending().iter().any(|x| x.path == a.display().to_string()),
        "จบงานแล้วชื่อต้องออก"
    );
    // ทะเบียนที่ค้างจากรอบก่อน (ไฟดับ) init กวาดแล้วไฟล์ทะเบียนว่าง
    let ledger = d.join("inflight.json");
    let left = d.join("ค้าง.partial-1.mp3");
    std::fs::write(&left, b"x").unwrap();
    std::fs::write(
        &ledger,
        serde_json::to_vec(&vec![e(&left, None, Kind::Temp)]).unwrap(),
    )
    .unwrap();
    let notes = init(ledger.clone());
    assert!(!left.exists());
    assert_eq!(notes.len(), 1);
    let now: Vec<Entry> = serde_json::from_slice(&std::fs::read(&ledger).unwrap()).unwrap();
    assert!(!now.iter().any(|x| x.path == left.display().to_string()));
    let _ = std::fs::remove_dir_all(&d);
}

/// BUGS ข้อ 1068 · ไฟดับกลางงาน encode โฟลเดอร์ชั่วคราวข้างปลายทางต้องหายไปด้วย แต่ไม่ลบไฟล์ที่ไม่ใช่ของโปรแกรม
#[test]
fn sweep_removes_job_folders_but_not_user_files() {
    let d = tmpdir("folder");
    let left = d.join("เรื่อง.partial-1");
    std::fs::create_dir_all(&left).unwrap();
    std::fs::write(left.join("partial-video0.mkv"), b"half").unwrap();
    std::fs::write(left.join("partial-x265.log.cutree"), b"stats").unwrap();
    let shared = d.join("เรื่อง.partial-2");
    std::fs::create_dir_all(&shared).unwrap();
    std::fs::write(shared.join("partial-out.mkv"), b"half").unwrap();
    std::fs::write(shared.join("ของผู้ใช้.mkv"), b"movie").unwrap();
    let plain = d.join("หนัง");
    std::fs::create_dir_all(&plain).unwrap();
    std::fs::write(plain.join("partial-1.mkv"), b"movie").unwrap();
    let notes = sweep(&[
        e(&left, None, Kind::Temp),
        e(&shared, None, Kind::Temp),
        e(&plain, None, Kind::Temp),
    ]);
    assert!(!left.exists(), "โฟลเดอร์ทำค้างต้องถูกลบ");
    assert!(!shared.join("partial-out.mkv").exists());
    assert!(shared.join("ของผู้ใช้.mkv").exists(), "ไฟล์ของผู้ใช้ห้ามลบ");
    assert!(
        plain.join("partial-1.mkv").exists(),
        "โฟลเดอร์ที่ชื่อไม่ใช่แบบของโปรแกรมห้ามแตะ"
    );
    assert_eq!(notes.len(), 1, "{notes:?}");
    let _ = std::fs::remove_dir_all(&d);
}

/// กวาดไม่ได้ในรอบนี้ ชื่อยังอยู่ในทะเบียน · ลบได้แล้วหรือเหลือแต่ไฟล์ของผู้ใช้ เลิกจำ (BUGS ข้อ 1217)
#[test]
fn what_cannot_be_removed_stays_in_the_ledger() {
    use std::os::windows::fs::OpenOptionsExt;
    let d = tmpdir("left");
    let away = ('A'..='Z').map(|c| PathBuf::from(format!("{c}:\\หนัง\\เรื่อง.partial-7")));
    let away = away.into_iter().find(|p| is_away(p)).unwrap();
    let folder = |name: &str, file: &str| {
        let dir = d.join(name);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(file), b"x").unwrap();
        dir
    };
    let easy = folder("ก.partial-1", "partial-video0.mkv");
    let stuck = folder("ข.partial-2", "partial-video0.mkv");
    let shared = folder("ค.partial-3", "ของผู้ใช้.mkv");
    let mut held = std::fs::File::options();
    let held = held
        .read(true)
        .share_mode(0)
        .open(stuck.join("partial-video0.mkv"))
        .unwrap();
    let ledger = d.join("inflight.json");
    let all = [&away, &easy, &stuck, &shared].map(|p| e(p, None, Kind::Temp));
    std::fs::write(&ledger, serde_json::to_vec(&all).unwrap()).unwrap();
    let still = || {
        let now = pending();
        [&away, &easy, &stuck, &shared]
            .map(|p| now.iter().any(|x| x.path == p.display().to_string()))
    };
    init(ledger);
    assert_eq!(still(), [true, false, true, false]);
    assert_eq!(revisit(), Vec::<String>::new());
    assert_eq!(still(), [true, false, true, false], "ไดรฟ์ยังไม่กลับมา");
    drop(held);
    assert!(shared.join("ของผู้ใช้.mkv").exists());
    let _ = std::fs::remove_dir_all(&d);
}

/// ไฟดับตอนจดทะเบียน ไฟล์หลักว่างหรือขาดครึ่ง ต้องยังรู้ว่ามีอะไรค้างจากไฟล์สำรอง และไม่เอาไฟล์เสียทับไฟล์สำรองที่ดี (AUDIT encode ข้อ 74)
#[test]
fn a_torn_ledger_falls_back_to_its_copy() {
    let d = tmpdir("torn");
    let ledger = d.join("inflight.json");
    let bak = d.join("inflight.json.bak");
    let left = e(&d.join("ค้าง.partial-1.mkv"), None, Kind::Temp);
    let good = serde_json::to_vec(&[&left]).unwrap();
    assert_eq!(read(&ledger), (vec![], false), "ยังไม่เคยมีทะเบียน");
    std::fs::write(&bak, &good).unwrap();
    assert_eq!(read(&ledger), (vec![], false), "ไม่มีไฟล์หลักคือไม่มีของค้าง");
    for torn in [&b""[..], &good[..good.len() / 2], &[0; 64]] {
        std::fs::write(&ledger, torn).unwrap();
        assert_eq!(read(&ledger), (vec![left.clone()], false));
    }
    let mut s = State {
        file: Some(ledger.clone()),
        items: vec![],
        far: vec![],
        main_ok: false,
    };
    persist(&mut s);
    assert_eq!(std::fs::read(&bak).unwrap(), good);
    assert_eq!(read(&ledger), (vec![], true));
    s.items.push(left.clone());
    persist(&mut s);
    assert_eq!(read(&bak), (vec![], true), "ไฟล์สำรองช้ากว่าหนึ่งก้าว");
    assert_eq!(read(&ledger), (vec![left], true));
    let _ = std::fs::remove_dir_all(&d);
}

/// ไฟล์รุ่นก่อนที่ถังขยะรับไม่ได้เพราะที่อยู่ยาว ห้ามลบถาวร และต้องบอกตามจริง (BUGS ข้อ 1416 1526)
#[test]
fn an_old_file_the_bin_refuses_is_not_deleted() {
    let t = crate::app::testkit::TempDir::new("inflight-long");
    let deep = t.path().join("ก".repeat(120)).join("ข".repeat(120));
    std::fs::create_dir_all(&deep).unwrap();
    let (old, now) = (deep.join("ปก.1.old.jpg"), deep.join("ปก.jpg"));
    std::fs::write(&old, "รุ่นก่อน").unwrap();
    std::fs::write(&now, "รุ่นนี้").unwrap();
    let said = sweep(&[e(&old, Some(&now), Kind::Old)]);
    assert!(old.exists());
    assert!(said.len() == 1 && said[0].contains("ยาวเกิน"), "{said:?}");
    // แทนปกใหม่ก็เหมือนกัน รุ่นก่อนยังอยู่ข้างกัน
    crate::cover::link::replace_own(&now, b"new").unwrap();
    let kept = std::fs::read_dir(&deep)
        .unwrap()
        .flatten()
        .any(|f| std::fs::read(f.path()).unwrap() == "รุ่นนี้".as_bytes());
    assert!(kept);
}

/// รอให้เนื้อลงดิสก์ก่อนบอกว่าพร้อม · ไฟล์ที่โปรแกรมอื่นจับอยู่ไม่ใช่ไฟล์เสีย งานไปต่อได้ เนื้อไม่เปลี่ยน (BUGS ข้อ 1532)
#[test]
fn waiting_for_the_disk_never_harms_the_file() {
    use std::os::windows::fs::OpenOptionsExt;
    let d = tmpdir("disk");
    let file = d.join("a.partial");
    std::fs::write(&file, b"whole").unwrap();
    assert_eq!(on_disk(&file), Ok(()));
    let held = std::fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(&file)
        .unwrap();
    assert_eq!(on_disk(&file), Ok(()));
    drop(held);
    assert_eq!(std::fs::read(&file).unwrap(), b"whole");
    let _ = std::fs::remove_dir_all(&d);
}

/// โฟลเดอร์ของตัวแปลงซับภาพลบทั้งโฟลเดอร์ ไฟล์ข้างในชื่อตามซับของผู้ใช้ · ชื่อคล้ายกันแต่ไม่ใช่ของโปรแกรมไม่แตะ (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 41)
#[test]
fn a_half_made_subtitle_folder_goes_whole() {
    let d = tmpdir("workshop");
    let ours = d.join(".imgconv-12-3.partial");
    std::fs::create_dir_all(ours.join("ซับ")).unwrap();
    std::fs::write(ours.join("ซับ").join("ซับ_0001.png"), b"half").unwrap();
    let theirs = d.join("งาน.imgconv-1.partial");
    std::fs::create_dir_all(&theirs).unwrap();
    std::fs::write(theirs.join("ของผู้ใช้.png"), b"x").unwrap();
    sweep(&[e(&ours, None, Kind::Temp), e(&theirs, None, Kind::Temp)]);
    assert!(!ours.exists());
    assert!(theirs.join("ของผู้ใช้.png").exists());
    let _ = std::fs::remove_dir_all(&d);
}

/// ทุกที่ที่ตั้งชื่อ .partial ข้างไฟล์ของผู้ใช้ต้องจดทะเบียน ไม่งั้นไฟดับแล้วค้างตลอดไป (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 41)
#[test]
fn every_partial_beside_a_user_file_is_in_the_ledger() {
    fn walk(dir: &Path, out: &mut Vec<PathBuf>) {
        for e in std::fs::read_dir(dir).unwrap().flatten() {
            let p = e.path();
            if p.is_dir() {
                walk(&p, out);
            } else if p.extension().is_some_and(|x| x == "rs") {
                out.push(p);
            }
        }
    }
    let mut files = vec![];
    walk(
        &Path::new(env!("CARGO_MANIFEST_DIR")).join("src"),
        &mut files,
    );
    let missed: Vec<_> = files
        .iter()
        .filter(|p| !p.to_string_lossy().ends_with("tests.rs"))
        .filter(|p| {
            let src = std::fs::read_to_string(p).unwrap();
            src.contains("subdoc::partial_of(") && !src.contains("inflight::track(")
        })
        .collect();
    assert!(missed.is_empty(), "{missed:?}");
}
