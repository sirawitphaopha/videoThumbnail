//! เทสของ library.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

fn dev_tools() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools")
}
fn movies_dir() -> PathBuf {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("หนัง");
    dunce::canonicalize(&p).unwrap_or_else(|e| {
        panic!(
            "ไม่มีไฟล์ทดสอบ {} ({e}) · รัน node scripts/make-test-media.mjs ก่อน",
            p.display()
        )
    })
}
struct Temp(PathBuf);
impl Drop for Temp {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
fn temp(name: &str) -> Temp {
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-คลัง-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).unwrap();
    Temp(d)
}

#[test]
fn scan_result_keeps_checks_finished_during_scan() {
    let mv = |id: &str, status: &str, at: Option<i64>| Movie {
        id: id.into(),
        status: status.into(),
        check: at.map(|a| serde_json::json!({ "at": a })),
        sha256: at.map(|a| format!("h{a}")),
        ..Default::default()
    };
    // ก่อนอ่าน · a ตรวจแล้วที่ 100 · b ยังไม่เคยตรวจ · c ตรวจแล้วที่ 50
    let before = vec![
        mv("a", "ok", Some(100)),
        mv("b", "unchecked", None),
        mv("c", "ok", Some(50)),
    ];
    // ระหว่างอ่าน · b ตรวจเสร็จที่ 200 ผลเสียหาย · a กับ c ไม่ได้ตรวจเพิ่ม
    let now = vec![
        mv("a", "ok", Some(100)),
        mv("b", "bad", Some(200)),
        mv("c", "ok", Some(50)),
    ];
    // ตัวอ่านเห็นไฟล์ c เปลี่ยนจึงตั้งเป็น changed · b ยังเป็นค่าตอนเริ่มอ่าน
    let mut scanned = vec![
        mv("a", "ok", Some(100)),
        mv("b", "unchecked", None),
        mv("c", "changed", Some(50)),
    ];
    keep_changes_made_during_scan(&mut scanned, &before, &now);
    assert_eq!(scanned[1].status, "bad", "ผลตรวจที่เสร็จระหว่างอ่านต้องไม่โดนทับ");
    assert_eq!(scanned[1].sha256.as_deref(), Some("h200"));
    assert_eq!(
        scanned[2].status, "changed",
        "เรื่องที่ไม่ได้ตรวจเพิ่ม ใช้ผลของตัวอ่าน"
    );
    assert_eq!(scanned[0].status, "ok");
}

/// จดคลังหลังเปลี่ยนรูปแนบระหว่างอ่านโฟลเดอร์ · ตัวอ่านต้องไม่เอาสำเนาเก่ามาทับ (ผู้ช่วยตรวจโค้ดข้อ 12)
#[test]
fn scan_result_keeps_own_edits_made_during_scan() {
    let mv = |id: &str, size: u64, sha: &str| Movie {
        id: id.into(),
        status: "ok".into(),
        size,
        sha256: Some(sha.into()),
        check: Some(serde_json::json!({ "at": 100 })),
        ..Default::default()
    };
    let before = vec![mv("a", 1000, "เก่า"), mv("b", 2000, "บี")];
    // ระหว่างอ่าน โปรแกรมเปลี่ยนรูปแนบของ a แล้วจดขนาดกับ hash ใหม่ (เวลาตรวจเท่าเดิม)
    let now = vec![mv("a", 1100, "ใหม่"), mv("b", 2000, "บี")];
    // ตัวอ่านเห็น a ตอนก่อนแก้ ได้ขนาดเก่า · b ตัวอ่านเห็นไฟล์เปลี่ยนเอง
    let mut scanned = vec![
        mv("a", 1000, "เก่า"),
        Movie {
            status: "changed".into(),
            ..mv("b", 2500, "บี")
        },
    ];
    keep_changes_made_during_scan(&mut scanned, &before, &now);
    assert_eq!(
        (scanned[0].size, scanned[0].sha256.as_deref()),
        (1100, Some("ใหม่")),
        "ของที่จดระหว่างอ่านต้องไม่โดนทับ"
    );
    assert_eq!(
        (scanned[1].size, scanned[1].status.as_str()),
        (2500, "changed"),
        "เรื่องที่ไม่ถูกแก้ระหว่างอ่าน ใช้ผลของตัวอ่าน"
    );
}

#[test]
fn skipped_folders() {
    assert!(is_skipped_dir("ไฟล์เดิม"));
    assert!(is_skipped_dir("ดาวเหนือ (2023) แยกไฟล์"));
    assert!(
        is_skipped_dir("แยกไฟล์"),
        "โฟลเดอร์ตั้งต้นใหม่ของงานแยกไฟล์ ไฟล์ภาพที่แยกต้องไม่ขึ้นชั้นวาง"
    );
    assert!(is_skipped_dir("$RECYCLE.BIN"));
    assert!(!is_skipped_dir("หนังไทย"));
}

/// อ่านโฟลเดอร์ทดสอบจริง · ขึ้นชั้นครบทุกไฟล์ที่รับ · ข้ามไฟล์เดิม แยกไฟล์ และชนิดที่ไม่รับ · ปกตรงกับปกในไฟล์
#[test]
fn scan_test_media() {
    let src = movies_dir();
    let t = temp("อ่าน");
    let root = t.0.join("หนัง");
    fs::create_dir_all(root.join("ไฟล์เดิม")).unwrap();
    fs::create_dir_all(root.join("ดาวเหนือ (2023) แยกไฟล์")).unwrap();
    fs::create_dir_all(root.join("ซีรีส์").join("ซีซัน 1")).unwrap();
    let mut expect = 0;
    for e in fs::read_dir(&src).unwrap().flatten() {
        let p = e.path();
        let ext = p
            .extension()
            .map(|x| x.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        if ACCEPTED.contains(&ext.as_str()) {
            fs::copy(&p, root.join(p.file_name().unwrap())).unwrap();
            expect += 1;
        }
    }
    // ของที่ต้องไม่ขึ้นชั้น
    fs::copy(
        src.join("Clip (2015).flv"),
        root.join("ไฟล์เดิม").join("Clip (2015).flv"),
    )
    .unwrap();
    fs::copy(
        src.join("Clip (2015).flv"),
        root.join("ดาวเหนือ (2023) แยกไฟล์").join("แยก.flv"),
    )
    .unwrap();
    fs::write(root.join("โน้ต.txt"), "x").unwrap();
    // วิดีโอที่ยังเปิดไม่ได้ ไม่ขึ้นชั้นแต่ต้องนับไว้บอก (BUGS ข้อ 1424.3)
    fs::write(root.join("ซีรีส์").join("แผ่น.iso"), "x").unwrap();
    // ของในโฟลเดอร์ย่อยลึกสองชั้นต้องขึ้น
    fs::copy(
        src.join("Clip (2015).flv"),
        root.join("ซีรีส์").join("ซีซัน 1").join("ตอนที่ 1.flv"),
    )
    .unwrap();
    expect += 1;

    let thumbs = t.0.join("thumbs");
    let work = t.0.join("tmp");
    let folders = vec![root.to_string_lossy().to_string()];
    let env = ScanEnv {
        tools: &dev_tools(),
        thumbs: &thumbs,
        work: &work,
        folders: &folders,
        originals: "",
        workers: 3,
        encodes: &Encodes::default(),
    };
    let calls = Mutex::new(0usize);
    let r = scan_core(&env, vec![], &|_, _, _| {
        *calls.lock().unwrap() += 1;
    });
    assert_eq!(r.movies.len(), expect, "จำนวนเรื่องบนชั้นต้องเท่าไฟล์ที่รับ");
    assert_eq!(*calls.lock().unwrap(), expect, "ต้องแจ้งหน้าจอทีละเรื่อง");
    assert!(
        r.movies
            .iter()
            .all(|m| !m.path.contains("ไฟล์เดิม") && !m.path.contains("แยกไฟล์"))
    );
    assert!(r.movies.iter().any(|m| m.name == "ตอนที่ 1"));
    assert!(
        r.movies.iter().any(|m| m.ext == "mpeg"),
        "นามสกุล .mpeg ต้องขึ้นชั้น"
    );
    assert_eq!(
        r.folders[0],
        FolderState {
            path: folders[0].clone(),
            ok: true,
            count: expect,
            error: None,
            skipped: BTreeMap::from([("iso".to_string(), 1)]),
        }
    );

    // ปก MKV ที่มีปกอยู่แล้ว ต้องตรงกับปกที่ดึงด้วย mkvextract เองทุกไบต์
    let harbor = r
        .movies
        .iter()
        .find(|m| m.name == "Harbor Lights (2021)")
        .unwrap();
    assert!(
        harbor.has_cover && harbor.thumb.is_some(),
        "Harbor Lights ต้องมีปก: {:?}",
        harbor.error
    );
    let mine = t.0.join("ปกเทียบ.jpg");
    let mut target = std::ffi::OsString::from("1:");
    target.push(mine.as_os_str());
    crate::app::tools::run_tool(
        &dev_tools(),
        "mkvextract",
        [
            std::ffi::OsStr::new(&harbor.path),
            std::ffi::OsStr::new("attachments"),
            &target,
        ],
    )
    .unwrap();
    use sha2::Digest;
    let sha = probe::hex(&sha2::Sha256::digest(fs::read(&mine).unwrap()));
    assert_eq!(
        harbor.cover_sha256.as_deref(),
        Some(sha.as_str()),
        "ปกบนชั้นไม่ตรงกับปกในไฟล์"
    );
    assert_eq!(harbor.cover_name.as_deref(), Some("cover.jpg"));

    let dao = r
        .movies
        .iter()
        .find(|m| m.name == "ดาวเหนือ (2023)")
        .unwrap();
    assert_eq!(dao.year, Some(2023));
    assert_eq!(dao.audio.len(), 2);
    assert_eq!(dao.subs.len(), 2);
    assert!(!dao.has_cover && dao.status == "unchecked");
    assert!(
        r.movies
            .iter()
            .find(|m| m.ext == "mp4")
            .is_some_and(|m| m.video_short.as_deref() == Some("AVC 720p"))
    );

    // อ่านรอบสอง ไม่มีอะไรเปลี่ยน ต้องไม่อ่านข้อมูลไฟล์ซ้ำ (เร็ว) และคลังเท่าเดิม
    let t0 = std::time::Instant::now();
    let r2 = scan_core(&env, r.movies.clone(), &|_, _, _| {});
    assert_eq!(r2.movies.len(), expect);
    assert!(
        t0.elapsed().as_secs_f64() < 2.0,
        "อ่านรอบสองช้าเกิน {:?} แปลว่าอ่านข้อมูลไฟล์ซ้ำ",
        t0.elapsed()
    );

    // เปลี่ยนชื่อใน Explorer · เรื่องเดิม เลขเดิม ประวัติตรวจไม่หาย
    let mut with_check = r2.movies.clone();
    for m in with_check.iter_mut().filter(|m| m.name == "ดาวเหนือ (2023)") {
        m.status = "ok".into();
    }
    fs::rename(
        root.join("ดาวเหนือ (2023).mkv"),
        root.join("ดาวเหนือ (2023) 1080p.mkv"),
    )
    .unwrap();
    let r3 = scan_core(&env, with_check, &|_, _, _| {});
    let renamed = r3
        .movies
        .iter()
        .find(|m| m.name == "ดาวเหนือ (2023) 1080p")
        .expect("เรื่องที่เปลี่ยนชื่อต้องยังอยู่");
    assert_eq!(renamed.id, dao.id, "เปลี่ยนชื่อแล้วต้องเป็นเรื่องเดิม");
    assert_eq!(renamed.status, "ok", "ประวัติตรวจต้องตามไปด้วย");
    assert_eq!(r3.movies.len(), expect);

    // ไดรฟ์ถอดออก · ยังอยู่บนชั้นแบบจาง
    let gone = vec![root.to_string_lossy().to_string()];
    fs::rename(&root, t.0.join("หนัง-ถอดออก")).unwrap();
    let env2 = ScanEnv {
        folders: &gone,
        ..env
    };
    let r4 = scan_core(&env2, r3.movies.clone(), &|_, _, _| {});
    assert_eq!(r4.movies.len(), expect, "หนังของไดรฟ์ที่ถอดออกต้องยังอยู่บนชั้น");
    assert!(r4.movies.iter().all(|m| m.missing), "ต้องติดป้ายว่าหาไฟล์ไม่เจอ");
    assert!(
        !r4.folders[0].ok
            && r4.folders[0]
                .error
                .as_deref()
                .unwrap()
                .starts_with("หาโฟลเดอร์")
    );
    // ไดรฟ์ถอดออก ภาพเล็กต้องยังอยู่ เสียบกลับมาปกขึ้นทันทีไม่ต้องดึงใหม่
    let harbor_thumb = harbor.thumb.clone().unwrap();
    assert!(
        Path::new(&harbor_thumb).exists(),
        "ไดรฟ์ถอดออกแล้วภาพเล็กต้องไม่ถูกลบ"
    );

    // เอาโฟลเดอร์ออกจากชั้น · หนังหายจากชั้น ภาพเล็กของมันถูกลบ ไม่ค้างกินที่
    let none: Vec<String> = vec![];
    let env3 = ScanEnv {
        folders: &none,
        ..env2
    };
    let r5 = scan_core(&env3, r4.movies.clone(), &|_, _, _| {});
    assert!(r5.movies.is_empty(), "เอาโฟลเดอร์ออกแล้วหนังต้องหายจากชั้น");
    assert!(
        !Path::new(&harbor_thumb).exists(),
        "ภาพเล็กของหนังที่หายจากชั้นต้องถูกลบ"
    );
}

/// AUDIT ข้อ 47 · ปกที่ทำภาพเล็กไม่ได้ ไม่ทำให้อ่านไฟล์ซ้ำทุกรอบ และไม่อยู่ช่องเดียวกับอ่านไฟล์ไม่ได้
#[test]
fn cover_error_does_not_force_reread() {
    let base = Movie {
        size: 100,
        mtime: 5,
        has_cover: true,
        ..Default::default()
    };
    // ปกเสีย ภาพเล็กไม่มี ไฟล์ไม่เปลี่ยน ไม่ต้องอ่านใหม่
    let bad_cover = Movie {
        cover_error: Some("Invalid data found when processing input".into()),
        ..base.clone()
    };
    assert!(scan::unchanged(&bad_cover, 100, 5));
    // ดึงปกไม่ทันเวลาตอนเครื่องทำงานหนัก ปกไม่ได้เสีย รอบหน้าลองใหม่ (BUGS ข้อ 1109)
    let too_slow = Movie {
        cover_error: Some("mkvextract ไม่ตอบภายใน 60 วินาที".into()),
        ..base.clone()
    };
    assert!(!scan::unchanged(&too_slow, 100, 5));
    // ไฟล์เปลี่ยนแล้วอ่านใหม่ ลองทำปกอีกครั้ง
    assert!(!scan::unchanged(&bad_cover, 101, 5));
    // มีปกแต่ภาพเล็กหายโดยไม่ได้เสีย ยังอ่านใหม่เหมือนเดิม
    assert!(!scan::unchanged(&base, 100, 5));
    // อ่านไฟล์ไม่ได้ยังอ่านใหม่ทุกรอบเหมือนเดิม
    assert!(!scan::unchanged(
        &Movie {
            error: Some("x".into()),
            ..bad_cover.clone()
        },
        100,
        5
    ));
    // คลังเดิมที่ไม่มีช่องนี้อ่านได้ และไม่มีปัญหาปกไม่เขียนช่องนี้ลงคลัง
    let j = serde_json::to_value(&base).unwrap();
    assert!(j.get("coverError").is_none());
    let back: Movie = serde_json::from_value(serde_json::to_value(&bad_cover).unwrap()).unwrap();
    assert_eq!(
        back.cover_error.as_deref(),
        Some("Invalid data found when processing input")
    );
}

/// AUDIT-2026-12-12 ข้อ 16 · BUGS ข้อ 438.2 คลังอ่านไม่ได้ทั้งไฟล์หลักและสำรอง ต้องเตือน และเก็บไฟล์เสียไว้ก่อนมีอะไรเขียนทับ
#[test]
fn broken_library_is_kept_and_warned() {
    let dir = std::env::temp_dir().join(format!("ชั้นหนัง-lib-broken-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).ok();
    let p = dir.join("library.json");
    std::fs::write(&p, b"{ this is not json").ok();
    let lib = LibraryStore::load(p.clone());
    let warn = lib
        .load_warning
        .lock_or_recover()
        .clone()
        .unwrap_or_default();
    assert!(warn.contains("อ่านคลังหนังเดิมไม่ได้"), "{warn}");
    let kept: Vec<_> = std::fs::read_dir(&dir)
        .map(|r| {
            r.flatten()
                .map(|e| e.file_name().to_string_lossy().to_string())
                .filter(|n| n.starts_with("library.broken-"))
                .collect()
        })
        .unwrap_or_default();
    assert_eq!(kept.len(), 1, "{kept:?}");
    assert_eq!(
        std::fs::read(&p).ok().as_deref(),
        Some(&b"{ this is not json"[..]),
        "ตอนเปิดยังไม่แตะไฟล์เดิม"
    );
    // ไม่มีไฟล์เลย คือเครื่องใหม่ ไม่เตือน
    let fresh = LibraryStore::load(dir.join("ไม่มี").join("library.json"));
    assert!(fresh.load_warning.lock_or_recover().is_none());
    let _ = std::fs::remove_dir_all(&dir);
}

/// แก้ไฟล์เองแล้วตรวจไม่ผ่าน ชั้นวางขึ้นว่าไฟล์เปลี่ยน ไม่จดค่า hash ใหม่ · ผ่าน คงสถานะเดิม คิด hash ใหม่ (AUDIT-2026-12-12 ข้อ 15 · BUGS ข้อ 441.4)
#[test]
fn failed_own_edit_is_not_marked_ok() {
    let ok = Movie {
        status: "ok".into(),
        sha256: Some("เดิม".into()),
        ..Default::default()
    };
    assert_eq!(own_edit_status(&ok, false), ("ok".to_string(), true));
    assert_eq!(own_edit_status(&ok, true), ("changed".to_string(), false));
    let bad = Movie {
        status: "bad".into(),
        ..Default::default()
    };
    assert_eq!(
        own_edit_status(&bad, true),
        ("bad".to_string(), false),
        "เสียหายคงเสียหาย"
    );
}

/// กดดาวระหว่างอ่านโฟลเดอร์ ได้ทั้งดาวใหม่และข้อมูลไฟล์ที่เพิ่งอ่าน (BUGS ข้อ 1505)
#[test]
fn stars_given_during_scan_keep_fresh_file_facts() {
    let mv = |id: &str, size: u64, rating: u8| Movie {
        id: id.into(),
        path: format!(
            r"D:\หนัง\{}.mkv",
            if id == "เลขใหม่" {
                "ข"
            } else {
                id
            }
        ),
        size,
        rating,
        ..Default::default()
    };
    let before = vec![mv("ก", 1000, 0), mv("ข", 1000, 0)];
    let now = vec![mv("ก", 1000, 5), mv("ข", 1000, 4)];
    // ไฟล์ ก เปลี่ยนนอกโปรแกรม · ข ถูกรวมเสียงแล้วเลขประจำไฟล์เปลี่ยน
    let mut scanned = vec![mv("ก", 2500, 0), mv("เลขใหม่", 3000, 0)];
    keep_changes_made_during_scan(&mut scanned, &before, &now);
    assert_eq!((scanned[0].size, scanned[0].rating), (2500, 5));
    assert_eq!(
        (scanned[1].id.as_str(), scanned[1].size, scanned[1].rating),
        ("เลขใหม่", 3000, 4)
    );
}

/// ตรวจเสร็จกับกดดาวในรอบอ่านเดียวกัน ต้องได้ทั้งสองอย่าง
#[test]
fn a_check_and_a_star_during_the_same_scan_both_stay() {
    let mv = |rating: u8, at: Option<i64>| Movie {
        id: "ก".into(),
        rating,
        check: at.map(|at| serde_json::json!({ "at": at })),
        ..Default::default()
    };
    let mut scanned = vec![mv(0, None)];
    keep_changes_made_during_scan(&mut scanned, &[mv(0, None)], &[mv(3, Some(200))]);
    assert_eq!(scanned[0].rating, 3);
    assert!(scanned[0].check.is_some());
}

/// ให้ดาวกับจับคู่ปกระหว่างคิดค่า hash หลังเปลี่ยนปก ต้องไม่โดนสำเนาตอนเริ่มทับ (BUGS ข้อ 1518)
#[test]
fn stars_given_while_hashing_after_an_edit_stay() {
    let was = Movie {
        id: "a".into(),
        status: "ok".into(),
        sha256: Some("เก่า".into()),
        check: Some(serde_json::json!({ "at": 10 })),
        size: 100,
        ..Default::default()
    };
    // ผลอ่านไฟล์หลังแก้ ค่า hash ใหม่ ขนาดใหม่
    let read = Movie {
        sha256: Some("ใหม่".into()),
        size: 120,
        ..was.clone()
    };
    let starred = Movie {
        rating: 5,
        cover_pick: "file".into(),
        ..was.clone()
    };
    let got = with_edits_since(read.clone(), &starred, &was);
    assert_eq!((got.rating, got.cover_pick.as_str()), (5, "file"));
    assert_eq!((got.size, got.sha256.as_deref()), (120, Some("ใหม่")));
    // ตรวจไฟล์เสร็จระหว่างนั้น ใช้ผลตรวจใหม่
    let checked = Movie {
        status: "bad".into(),
        check: Some(serde_json::json!({ "at": 99 })),
        sha256: Some("จากตัวตรวจ".into()),
        ..was.clone()
    };
    let got = with_edits_since(read, &checked, &was);
    assert_eq!(
        (got.status.as_str(), got.sha256.as_deref()),
        ("bad", Some("จากตัวตรวจ"))
    );
}

/// ปิดสิทธิ์อ่านโฟลเดอร์ คืนสิทธิ์เองแม้เทสล้ม
struct Locked(PathBuf);
impl Locked {
    fn icacls(dir: &Path, args: &[&str]) {
        let r = std::process::Command::new("icacls")
            .arg(dir)
            .args(args)
            .output()
            .unwrap();
        assert!(r.status.success(), "{}", String::from_utf8_lossy(&r.stdout));
    }
    fn new(dir: &Path) -> Self {
        Self::icacls(dir, &["/deny", "*S-1-1-0:(RD)"]);
        Self(dir.to_path_buf())
    }
}
impl Drop for Locked {
    fn drop(&mut self) {
        Self::icacls(&self.0, &["/remove:d", "*S-1-1-0"]);
    }
}

/// โฟลเดอร์ย่อยอ่านไม่ได้ชั่วคราว หนังในนั้นขึ้นแบบจาง ประวัติอยู่ครบ ไม่ใช่ถูกนับว่าลบ (BUGS ข้อ 1518)
#[test]
fn films_in_an_unreadable_subfolder_stay_faded() {
    let t = temp("อ่านไม่ได้");
    let root = t.0.join("หนัง");
    let (open, shut) = (root.join("เปิด"), root.join("ปิด"));
    fs::create_dir_all(&open).unwrap();
    fs::create_dir_all(&shut).unwrap();
    let folders = vec![root.to_string_lossy().to_string()];
    let old = |dir: &Path, id: &str| Movie {
        id: id.into(),
        path: dir.join("ก.mkv").to_string_lossy().to_string(),
        root: folders[0].clone(),
        status: "ok".into(),
        sha256: Some("h".into()),
        ..Default::default()
    };
    let existing = vec![
        old(&open, "ลบแล้ว"),
        old(&shut, "ยังอยู่"),
        old(&root.join("ปิดคนละที่"), "ชื่อคล้าย"),
    ];
    let work = t.0.join("tmp");
    let env = ScanEnv {
        tools: &dev_tools(),
        thumbs: &work,
        work: &work,
        folders: &folders,
        originals: "",
        workers: 1,
        encodes: &Encodes::default(),
    };
    let _locked = Locked::new(&shut);
    let r = scan_core(&env, existing, &|_, _, _| {});
    let shown: Vec<(&str, bool, Option<&str>)> = r
        .movies
        .iter()
        .map(|m| (m.id.as_str(), m.missing, m.sha256.as_deref()))
        .collect();
    assert_eq!(shown, [("ยังอยู่", true, Some("h"))]);
    let mut parked: Vec<&str> = r.parked.iter().map(|m| m.id.as_str()).collect();
    parked.sort_unstable();
    assert_eq!(parked, ["ชื่อคล้าย", "ลบแล้ว"]);
    assert!(
        r.folders[0].ok
            && r.folders[0]
                .error
                .as_deref()
                .is_some_and(|e| e.contains("ปิด"))
    );
}

fn with_star(stars: u8) -> Vec<u8> {
    let movies = vec![Movie {
        id: "ก".into(),
        rating: stars,
        ..Default::default()
    }];
    serde_json::to_vec(&LibraryFile {
        version: 1,
        movies,
        ..Default::default()
    })
    .unwrap()
}

fn warning(lib: &LibraryStore) -> String {
    lib.load_warning
        .lock_or_recover()
        .clone()
        .unwrap_or_default()
}

/// ตัวสแกนไวรัสจับไฟล์คลังอยู่ตอนเปิด ได้ชุดสำรองมาแทน บันทึกกี่ครั้งของใหม่ก็ต้องยังอยู่ในเครื่อง (BUGS ข้อ 1526)
#[test]
fn a_library_held_at_start_is_never_lost() {
    let t = crate::app::testkit::TempDir::new("lib-held");
    let p = t.path().join("library.json");
    std::fs::write(&p, with_star(5)).unwrap();
    std::fs::write(p.with_extension("json.bak"), with_star(1)).unwrap();
    let lib = {
        let _grip = crate::app::testkit::hold_shut(&p);
        LibraryStore::load(p.clone())
    };
    assert_eq!(lib.movies.lock().unwrap()[0].rating, 1);
    assert!(
        warning(&lib).contains("โปรแกรมอื่นจับไฟล์"),
        "{}",
        warning(&lib)
    );
    lib.save().unwrap();
    lib.save().unwrap();
    let all = std::fs::read_dir(t.path()).unwrap().flatten();
    let stars: Vec<u8> = all
        .filter_map(|e| read_library(&e.path()))
        .filter_map(|l| l.movies.first().map(|m| m.rating))
        .collect();
    assert!(stars.contains(&5), "{stars:?}");
    // ปล่อยทันในสองวินาที ไม่ต้องใช้ชุดสำรองเลย
    std::fs::write(&p, with_star(4)).unwrap();
    let grip = crate::app::testkit::hold_shut(&p);
    let free = std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(400));
        drop(grip);
    });
    let lib = LibraryStore::load(p);
    free.join().unwrap();
    assert_eq!(
        (lib.movies.lock().unwrap()[0].rating, warning(&lib)),
        (4, String::new())
    );
}

/// ไฟล์หลักหาย หรือหายทั้งคู่แต่ยังมีสำเนารายชั่วโมง ต้องได้ของคืนและต้องบอก (BUGS ข้อ 1526)
#[test]
fn a_missing_library_comes_back_from_the_nearest_copy_and_says_so() {
    let t = crate::app::testkit::TempDir::new("lib-gone");
    let p = t.path().join("library.json");
    std::fs::write(p.with_extension("json.bak"), with_star(3)).unwrap();
    let lib = LibraryStore::load(p.clone());
    assert_eq!(lib.movies.lock().unwrap()[0].rating, 3);
    assert!(warning(&lib).contains("หายไป"), "{}", warning(&lib));

    std::fs::remove_file(p.with_extension("json.bak")).unwrap();
    let copies = t.path().join(snapshots::DIR);
    std::fs::create_dir_all(&copies).unwrap();
    std::fs::write(copies.join(snapshots::name_at(2000)), with_star(2)).unwrap();
    let lib = LibraryStore::load(p.clone());
    assert_eq!(lib.movies.lock().unwrap()[0].rating, 2);
    assert!(
        warning(&lib).contains(&snapshots::name_at(2000)),
        "{}",
        warning(&lib)
    );
}

/// ไฟล์หลักเสียแต่สำรองดี ไฟล์ที่เสียต้องเก็บไว้ เผื่อกู้ของช่วงท้าย (BUGS ข้อ 1526)
#[test]
fn a_broken_library_is_kept_even_when_the_backup_works() {
    let t = crate::app::testkit::TempDir::new("lib-torn");
    let p = t.path().join("library.json");
    std::fs::write(&p, b"{ torn").unwrap();
    std::fs::write(p.with_extension("json.bak"), with_star(3)).unwrap();
    let lib = LibraryStore::load(p);
    lib.save().unwrap();
    let kept = std::fs::read_dir(t.path())
        .unwrap()
        .flatten()
        .any(|e| std::fs::read(e.path()).unwrap() == b"{ torn");
    assert!(kept);
}

/// จดว่าโฟลเดอร์ไหนเป็นคลังผู้ใหญ่ เปิดครั้งหน้ายังรู้ · ไฟล์จากรุ่นก่อนไม่มีช่องนี้ ต้องได้ว่าไม่รู้ ไม่ใช่ว่าไม่มี (BUGS ข้อ 1526)
#[test]
fn which_folders_are_adult_is_remembered() {
    let t = crate::app::testkit::TempDir::new("lib-adult");
    let p = t.path().join("library.json");
    std::fs::write(&p, br#"{"version":1,"movies":[]}"#).unwrap();
    let lib = LibraryStore::load(p.clone());
    assert_eq!(*lib.adult_roots.lock_or_recover(), None);
    *lib.adult_roots.lock_or_recover() = Some(vec!["E:\\ผู้ใหญ่".into()]);
    lib.save().unwrap();
    let again = LibraryStore::load(p);
    assert_eq!(
        *again.adult_roots.lock_or_recover(),
        Some(vec!["E:\\ผู้ใหญ่".into()])
    );
}
