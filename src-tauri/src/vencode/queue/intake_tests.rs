use super::super::EncodeQueue;
use super::super::testkit::*;
use super::*;
use crate::app::testkit::TempDir;

fn names(files: &[AddFile], root: &Path) -> Vec<String> {
    let root = format!("{}\\", root.display());
    files.iter().map(|f| f.path.replace(&root, "")).collect()
}

/// โฟลเดอร์แตกเป็นไฟล์วิดีโอทุกชั้น ไม่เอาไฟล์ที่กำลังเขียน ไฟล์เดิม และไฟล์ที่ไม่ใช่วิดีโอ
#[test]
fn a_folder_becomes_its_videos() {
    let dir = TempDir::new("venc-q-walk");
    let put = |path: &str| {
        let path = dir.path().join(path);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, "x").unwrap();
    };
    for path in [
        "b.MKV",
        "A.mp4",
        "โน้ต.txt",
        "ปก.jpg",
        "กำลังทำ.partial.mkv",
        "กำลังทำ.mkv.partial",
        "ใหม่.partial-1734\\partial-video0.mkv",
        "The.Partial.Truth.mkv",
        "ซีซัน 1\\ตอน 2.ts",
        "ซีซัน 1\\ตอน 1.ts",
        "ซีซัน 1\\พิเศษ\\ท้ายแผ่น.vob",
        "ไฟล์เดิม\\a.mkv",
        "a แยกไฟล์\\a.mkv",
    ] {
        put(path);
    }
    let folder = AddFile {
        adult: Some(true),
        movie: Some("ไม่ใช่ของไฟล์ข้างใน".into()),
        ..file(&dir.path().to_string_lossy())
    };
    let got = expand(vec![folder]);
    assert_eq!(
        names(&got, dir.path()),
        [
            "A.mp4",
            "b.MKV",
            "The.Partial.Truth.mkv",
            "ซีซัน 1\\ตอน 1.ts",
            "ซีซัน 1\\ตอน 2.ts",
            "ซีซัน 1\\พิเศษ\\ท้ายแผ่น.vob",
        ]
    );
    assert!(
        got.iter()
            .all(|f| f.adult == Some(true) && f.movie.is_none())
    );
}

#[test]
fn only_our_own_unfinished_names_are_skipped() {
    for name in [
        "a.partial",
        "a.mkv.partial",
        "a.partial.mkv",
        "a.partial-17",
    ] {
        assert!(unfinished(name), "{name}");
    }
    for name in [
        "a.mkv",
        "the.partial.truth.mkv",
        "partial.mkv",
        "a.partial-two.mkv",
        "a.partial-",
    ] {
        assert!(!unfinished(name), "{name}");
    }
}

/// ไฟล์ที่ยังรอหรือกำลังทำไม่ใส่ซ้ำ ที่อยู่ต่างแค่ตัวใหญ่ตัวเล็กคือไฟล์เดียวกัน · ช่วงคนละช่วงใส่ได้ · เสร็จแล้วใส่ใหม่ได้
#[test]
fn the_same_work_is_added_once() {
    let b = bench("venc-q-dup");
    let recipe = recipe("crf");
    let cut = |path: &str, cut| AddFile { cut, ..file(path) };
    let list = vec![
        file("D:\\หนัง\\A.mkv"),
        file("d:/หนัง/a.MKV"),
        cut("D:\\หนัง\\a.mkv", Some([1.0, 2.0])),
        cut("D:\\หนัง\\a.mkv", Some([1.0, 3.0])),
        cut("D:\\หนัง\\a.mkv", Some([1.0, 2.0])),
    ];
    let ids = b.queue.add(list.clone(), &recipe).unwrap();
    assert_eq!(ids.len(), 3);
    assert_eq!(
        b.queue.add(list.clone(), &recipe).unwrap(),
        Vec::<String>::new()
    );
    b.until("อ่านครบ", |q| {
        q.items.iter().all(|i| !i.unread())
    });

    b.world.act("A", Act::Hold);
    b.queue.start(Some(&ids[..1])).unwrap();
    b.until("เริ่ม", |q| is(EncodeState::Work)(&q.items[0]));
    assert!(
        b.queue.add(list.clone(), &recipe).unwrap().is_empty(),
        "กำลังทำอยู่ก็ไม่ใส่ซ้ำ"
    );
    b.world.act("A", Act::Done);
    b.until_idle();
    assert_eq!(b.queue.add(list, &recipe).unwrap().len(), 1);
    let mut all: Vec<String> = b.queue.view().items.into_iter().map(|i| i.id).collect();
    all.sort();
    all.dedup();
    assert_eq!(all.len(), 4, "เลขไม่ซ้ำ");
}

/// ข้อมูลจากชั้นวางตามเรื่องไป ชื่อที่ว่างใช้ชื่อไฟล์
#[test]
fn shelf_details_follow_the_item() {
    let b = bench("venc-q-shelf");
    let sent: AddFile = serde_json::from_str(
        r#"{ "path": "D:\\หนัง\\a.b.mkv", "movie": "m1", "adult": true, "title": "ชื่อบนชั้น" }"#,
    )
    .unwrap();
    let bare: AddFile = serde_json::from_str(r#"{ "path": "D:\\หนัง\\c.d.mkv" }"#).unwrap();
    b.queue.add(vec![sent, bare], &recipe("crf")).unwrap();
    let items = b.queue.view().items;
    let of = |i: usize| {
        (
            items[i].title.as_str(),
            items[i].movie.as_deref(),
            items[i].adult,
        )
    };
    assert_eq!(of(0), ("ชื่อบนชั้น", Some("m1"), true));
    assert_eq!(of(1), ("c.d", None, false));
    assert!(items[0].added > 1_700_000_000_000);
    assert_eq!(
        (items[0].preset.as_str(), items[0].preset_name.as_str()),
        ("test-crf", "ชุด crf")
    );
}

/// ลากไฟล์มาเองไม่มีใครบอกว่ามาจากคลังไหน คิวดูจากโฟลเดอร์ · หน้าจอบอกมาแล้วเชื่อหน้าจอ
#[test]
fn dropped_files_know_their_library() {
    let b = bench("venc-q-library");
    let file = |path: &str, adult| AddFile {
        path: path.into(),
        adult,
        ..AddFile::default()
    };
    let list = vec![
        file("D:\\คลังผู้ใหญ่\\ก.mkv", None),
        file("D:\\หนัง\\ข.mkv", None),
        file("D:\\คลังผู้ใหญ่\\ค.mkv", Some(false)),
    ];
    b.queue.add(list, &recipe("crf")).unwrap();
    let adult: Vec<bool> = b.queue.view().items.iter().map(|i| i.adult).collect();
    assert_eq!(adult, [true, false, false]);
}

/// อ่านเบื้องหลังครบทุกไฟล์ ไฟล์ละครั้ง แม้ใส่เพิ่มระหว่างอ่าน · บันทึกน้อยครั้งกว่าจำนวนไฟล์มาก
#[test]
fn many_files_are_read_once_each() {
    let b = bench("venc-q-many");
    let names: Vec<String> = (0..60).map(|n| format!("n{n}")).collect();
    let names: Vec<&str> = names.iter().map(String::as_str).collect();
    b.add_as(&names[..40], &recipe("crf")).unwrap();
    b.add(&names[20..]);
    let mut reads = b.world.reads.lock().unwrap().clone();
    assert_eq!(reads.len(), 60);
    reads.sort();
    reads.dedup();
    assert_eq!(reads.len(), 60);
    // ผลอ่านกับผลหาขอบดำส่งเฉพาะเรื่องที่รู้เพิ่ม ทั้งคิวส่งแค่ตอนใส่ไฟล์
    let said = b.world.said.lock().unwrap().len();
    assert_eq!(said, 2, "ส่งทั้งคิวกี่ครั้ง");
}

/// ไฟล์จริงอ่านช้ากว่าที่รวบส่งทัน ไฟล์คิวต้องไม่ถูกเขียนใหม่ทุกเรื่อง และหน้าจอได้เฉพาะเรื่องที่เปลี่ยน (BUGS ข้อ 1235)
#[test]
fn slow_reads_do_not_rewrite_the_queue_each_time() {
    let b = bench("venc-q-gather");
    b.world.slow_reads.store(120, Ordering::SeqCst);
    b.world.slow_looks.store(true, Ordering::SeqCst);
    let names: Vec<String> = (0..16).map(|n| format!("n{n}")).collect();
    let names: Vec<&str> = names.iter().map(String::as_str).collect();
    b.add_as(&names, &recipe("crf")).unwrap();
    let known = |q: &EncodeQueue| q.items.iter().filter(|i| i.source.is_some()).count();
    b.until("อ่านได้ครึ่งหนึ่ง", |q| {
        known(q) >= 8
    });
    let written = |b: &Bench| {
        let items = b.saved()["items"].as_array().unwrap().clone();
        items.iter().filter(|i| !i["source"].is_null()).count()
    };
    assert_eq!(written(&b), 0, "ยังไม่ครบสามวินาที ไม่เขียนทั้งก้อน");
    b.until("อ่านครบ", |q| known(q) == 16);
    b.until("เขียนลงไฟล์", |_| {
        b.queue.look(|g| !g.unsaved).unwrap()
    });
    assert_eq!(written(&b), 16);
    let learned = b.world.learned.lock().unwrap().clone();
    assert_eq!(learned.iter().flatten().count(), 16, "ส่งเรื่องละครั้ง");
    assert!(learned.iter().flatten().all(|i| i.source.is_some()));
    b.world.slow_looks.store(false, Ordering::SeqCst);
}

/// ไฟล์ที่ทำให้ตัวอ่านล้ม ไม่ลากไฟล์อื่นค้างไปด้วย
#[test]
fn a_crash_while_reading_is_only_a_bad_file() {
    let b = bench("venc-q-crash");
    let ids = b.add(&["ล้มตอนอ่าน", "b", "c"]);
    assert!(b.item(&ids[0]).bad.unwrap().contains("ผิดพลาด"));
    assert!(ids[1..].iter().all(|id| b.item(id).source.is_some()));
}

/// ปิดโปรแกรมก่อนอ่านไฟล์เสร็จ เปิดมาอ่านต่อ ไม่ค้างว่ากำลังอ่านตลอดไป
#[test]
fn unread_files_are_read_after_reopening() {
    let b = bench("venc-q-resume");
    let text = r#"{ "items": [ { "id": "enc-1", "title": "a", "job": { "src": "D:\\a.mkv" } } ] }"#;
    std::fs::write(b.queue_file(), text).unwrap();
    let b = b.reopen();
    b.until("อ่านต่อ", |q| q.items[0].source.is_some());
}

/// กดเริ่มซ้ำไม่อ่านไฟล์เดิมใหม่ ไฟล์เปลี่ยนแล้วอ่านใหม่
#[test]
fn unchanged_files_are_not_read_again() {
    let b = bench("venc-q-cache");
    let path = b.dir.path().join("จริง.mkv");
    std::fs::write(&path, "x").unwrap();
    let read = || {
        b.queue
            .sources
            .read(&*b.queue.host, &path.to_string_lossy())
    };
    let reads = || b.world.reads.lock().unwrap().len();
    read().unwrap();
    read().unwrap();
    assert_eq!(reads(), 1);
    std::fs::write(&path, "ยาวขึ้น").unwrap();
    read().unwrap();
    assert_eq!(reads(), 2);
}
