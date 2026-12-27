use std::path::PathBuf;

use super::super::store::Inner;
use super::super::testkit::*;
use super::*;
use crate::scene::SceneJob;
use crate::scene::coded::{JoinJob, Part};
use crate::vencode::proof::{Item, Row, Verdict};
use crate::vencode::spec::{EncodeJob, MadeFile};

/// คิวที่มีหนึ่งเรื่องแปลงเสร็จ ต้นฉบับกับไฟล์ใหม่มีอยู่จริง
fn finished(tag: &str) -> (Bench, String, PathBuf, PathBuf) {
    let b = bench(tag);
    let (src, new) = (b.dir.path().join("ต้น.mkv"), b.dir.path().join("ใหม่.mkv"));
    std::fs::write(&src, "ต้นฉบับ").unwrap();
    std::fs::write(&new, "ไฟล์ที่แปลงแล้ว").unwrap();
    let ids = b
        .queue
        .add(vec![file(&src.to_string_lossy())], &recipe("crf"))
        .unwrap();
    b.until("อ่าน", |q| !q.items[0].unread());
    let size = |p: &Path| std::fs::metadata(p).unwrap().len();
    let made = EncodeResult {
        path: new.to_string_lossy().into(),
        size: size(&new),
        src_size: size(&src),
        ..EncodeResult::default()
    };
    b.queue
        .record(|g| {
            g.items[0].state = EncodeState::Done;
            g.items[0].result = Some(made);
        })
        .unwrap();
    let id = ids[0].clone();
    (b, id, src, new)
}

/// ผ่านครบทุกด่านแล้วลงถังครั้งเดียว กดซ้ำไม่ได้
#[test]
fn a_finished_film_can_be_trashed_once() {
    let (b, id, src, new) = finished("venc-t-ok");
    b.queue.trash_source(&id).unwrap();
    assert_eq!(*b.world.trashed.lock().unwrap(), [src]);
    assert!(new.is_file() && b.item(&id).trashed);
    assert_eq!(b.saved()["items"][0]["trashed"], true);
    let why = b.queue.trash_source(&id).unwrap_err();
    assert!(why.detail[0].contains("ไปแล้ว"));
    assert_eq!(b.world.trashed.lock().unwrap().len(), 1);
}

/// แบ่งเป็นหลายไฟล์แล้วไฟล์ที่สองหาย ต้นฉบับเป็นที่เดียวที่มีครบ
#[test]
fn a_missing_piece_keeps_the_source() {
    let (b, id, ..) = finished("venc-t-piece");
    let second = b.dir.path().join("ใหม่-002.mkv");
    let rest = MadeFile {
        path: second.to_string_lossy().into(),
        size: 3,
    };
    b.queue
        .record(|g| g.items[0].result.as_mut().unwrap().rest = vec![rest])
        .unwrap();
    let why = b.queue.trash_source(&id).unwrap_err();
    assert!(why.detail[0].contains("หาไฟล์ใหม่ไม่เจอ"), "{why:?}");
    std::fs::write(&second, "กขค").unwrap();
    let why = b.queue.trash_source(&id).unwrap_err();
    assert!(why.detail[0].contains("ขนาดไม่เท่า"), "{why:?}");
    std::fs::write(&second, "abc").unwrap();
    b.queue.trash_source(&id).unwrap();
}

/// ชั้นไฟล์ที่แปลงบอกได้ว่าต้นฉบับอยู่ในถังขยะ ไม่ใช่หายไปเฉย ๆ (BUGS ข้อ 1105)
#[test]
fn the_shelf_learns_the_source_went_to_the_bin() {
    let (b, id, ..) = finished("venc-t-shelf");
    let (item, file) = (b.item(&id), b.queue.history());
    history::add(&file, &item, item.result.as_ref().unwrap(), 1).unwrap();
    b.queue.trash_source(&id).unwrap();
    assert!(history::all(&file).unwrap()[0].trashed);
    assert_eq!(b.world.listed.load(std::sync::atomic::Ordering::SeqCst), 1);
}

/// รวมหลายฉากเสร็จแล้วหนังของฉากแรกยังต้องอยู่ และหนังที่งานรวมในคิวต้องใช้ก็ส่งลงถังไม่ได้ (แผน encode ชั้น 2.5)
#[test]
fn a_joined_file_never_costs_a_film() {
    let (b, id, src, _) = finished("venc-t-join");
    let join = JoinJob {
        parts: vec![Part {
            src: src.to_string_lossy().into(),
            from: 1.0,
            to: 2.0,
        }],
        ..JoinJob::default()
    };
    let scene = Some(SceneJob::Join(join));
    let put = |scene: Option<SceneJob>| b.queue.record(|g| g.items[0].job.scene = scene).unwrap();
    put(scene.clone());
    let why = b.queue.trash_source(&id).unwrap_err();
    assert!(why.detail[0].contains("แค่ช่วง"), "{why:?}");
    // แปลงทั้งเรื่องตามปกติ แต่งานรวมที่รออยู่ใช้หนังนี้เป็นฉากที่สอง
    put(None);
    let waiting = EncodeJob {
        src: "D:\\หนัง\\อื่น.mkv".into(),
        scene,
        ..EncodeJob::default()
    };
    b.queue
        .add_job(waiting, ("รวม".into(), None, false))
        .unwrap();
    let why = b.queue.trash_source(&id).unwrap_err();
    assert!(why.detail[0].contains("ในคิว"), "{why:?}");
    assert!(b.world.trashed.lock().unwrap().is_empty());
}

/// ทุกด่าน พังทีละข้อ ต้นฉบับต้องอยู่ที่เดิมทุกครั้งพร้อมเหตุผลของข้อนั้น
#[test]
fn every_gate_keeps_the_source() {
    type Break = fn(&Bench, &Path, &Path);
    fn on(b: &Bench, change: impl FnOnce(&mut EncodeItem)) {
        b.queue.record(|g| change(&mut g.items[0])).unwrap();
    }
    let gates: [(&str, &str, Break); 14] = [
        (
            "wait",
            "ยังแปลงไม่เสร็จ",
            |b, _, _| on(b, |i| i.state = EncodeState::Wait),
        ),
        (
            "fail",
            "ยังแปลงไม่เสร็จ",
            |b, _, _| on(b, |i| i.state = EncodeState::Fail),
        ),
        (
            "noresult",
            "ยังแปลงไม่เสร็จ",
            |b, _, _| on(b, |i| i.result = None),
        ),
        ("damaged", "มีจุดเสีย", |b, _, _| {
            on(b, |i| i.result.as_mut().unwrap().damaged = true)
        }),
        ("cut", "ช่วงที่ตัดมา", |b, _, _| {
            on(b, |i| i.job.cut = Some([1.0, 2.0]))
        }),
        (
            "needed",
            "ต้องใช้ต้นฉบับนี้",
            |b, src, _| {
                let again = file(&src.to_string_lossy().to_uppercase());
                b.queue.add(vec![again], &recipe("size")).unwrap();
            },
        ),
        (
            "newgone",
            "หาไฟล์ใหม่ไม่เจอ",
            |_, _, new| std::fs::remove_file(new).unwrap(),
        ),
        ("newempty", "ว่างเปล่า", |b, _, new| {
            std::fs::write(new, "").unwrap();
            on(b, |i| i.result.as_mut().unwrap().size = 0);
        }),
        (
            "newsize",
            "ไฟล์ใหม่ขนาดไม่เท่า",
            |_, _, new| std::fs::write(new, "ครึ่ง").unwrap(),
        ),
        (
            "newdir",
            "หาไฟล์ใหม่ไม่เจอ",
            |_, _, new| {
                std::fs::remove_file(new).unwrap();
                std::fs::create_dir(new).unwrap();
            },
        ),
        (
            "srcsize",
            "ต้นฉบับขนาดไม่เท่า",
            |_, src, _| {
                std::fs::write(src, "ไฟล์อื่นที่มาแทนชื่อเดิม").unwrap();
            },
        ),
        (
            "same",
            "ไฟล์เดียวกัน",
            |b, src, _| {
                let path = src.to_string_lossy().to_string();
                on(b, |i| {
                    let made = i.result.as_mut().unwrap();
                    (made.path, made.size) = (path, made.src_size);
                });
            },
        ),
        (
            "hardlink",
            "ไฟล์เดียวกัน",
            |b, src, new| {
                std::fs::remove_file(new).unwrap();
                std::fs::hard_link(src, new).unwrap();
                on(b, |i| {
                    let made = i.result.as_mut().unwrap();
                    made.size = made.src_size;
                });
            },
        ),
        (
            "state",
            "หาเรื่องนี้ในคิวไม่เจอ",
            |b, _, _| {
                b.queue.record(|g| g.items[0].id = "อื่น".into()).unwrap();
            },
        ),
    ];
    for (tag, word, break_it) in gates {
        let (b, id, src, new) = finished(&format!("venc-t-{tag}"));
        break_it(&b, &src, &new);
        let before = std::fs::read(&src).unwrap();
        let why = b.queue.trash_source(&id).unwrap_err();
        assert_eq!(why.kind, "trash");
        assert!(why.detail[0].contains(word), "{tag} ได้เหตุผล {why:?}");
        assert!(
            b.world.trashed.lock().unwrap().is_empty(),
            "{tag} ลงถังไปแล้ว"
        );
        assert_eq!(std::fs::read(&src).unwrap(), before);
        assert!(!b.queue.view().items[0].trashed);
    }
}

/// ต้นฉบับหายไปก่อน กับโปรแกรมอื่นเปิดอยู่
#[test]
fn a_missing_or_open_source_is_left_alone() {
    let (b, id, src, _new) = finished("venc-t-open");
    let open = std::fs::File::open(&src).unwrap();
    let why = b.queue.trash_source(&id).unwrap_err();
    assert!(why.detail[0].contains("เปิดอยู่"), "{why:?}");
    drop(open);
    std::fs::remove_file(&src).unwrap();
    let why = b.queue.trash_source(&id).unwrap_err();
    assert!(why.detail[0].contains("หาไฟล์ต้นฉบับไม่เจอ"), "{why:?}");
    assert!(b.world.trashed.lock().unwrap().is_empty());
}

/// Windows ไม่ยอม ไม่จดว่าลงถังแล้ว ทั้งในคิวและในรายการไฟล์ที่แปลง กดใหม่ได้ (AUDIT encode ข้อ 79)
#[test]
fn a_refused_trash_is_not_recorded() {
    let (b, id, src, _) = finished("venc-t-full");
    let (item, file) = (b.item(&id), b.queue.history());
    history::add(&file, &item, item.result.as_ref().unwrap(), 1).unwrap();
    b.world
        .no_bin
        .store(true, std::sync::atomic::Ordering::SeqCst);
    let why = b.queue.trash_source(&id).unwrap_err();
    assert_eq!(
        (why.kind.as_str(), why.detail[0].as_str()),
        ("trash", "ถังขยะเต็ม")
    );
    assert!(src.is_file() && !b.item(&id).trashed);
    assert_eq!(b.saved()["items"][0]["trashed"], false);
    assert!(!history::all(&file).unwrap()[0].trashed);
    b.world
        .no_bin
        .store(false, std::sync::atomic::Ordering::SeqCst);
    b.queue.trash_source(&id).unwrap();
    assert!(b.item(&id).trashed);
}

/// ที่อยู่ยาวเกินกับไดรฟ์เครือข่าย ถังขยะรับไม่ได้ ลบแล้วหายถาวร
#[test]
fn places_without_a_bin_are_refused() {
    let made = |path: &Path, src: &Path| EncodeResult {
        path: path.to_string_lossy().into(),
        size: std::fs::metadata(path).unwrap().len(),
        src_size: std::fs::metadata(src).map_or(1, |m| m.len()),
        ..EncodeResult::default()
    };
    let (b, _, src, new) = finished("venc-t-refuse");
    let long = "ก".repeat(120);
    let folder = b.dir.path().join(&long).join(&long);
    std::fs::create_dir_all(&folder).unwrap();
    let far = folder.join("ต้น.mkv");
    std::fs::copy(&src, &far).unwrap();
    assert!(
        far.to_string_lossy().encode_utf16().count() >= 260,
        "{}",
        far.display()
    );
    let why = check_files(&far, &made(&new, &far)).unwrap_err();
    assert!(why.contains("ยาวเกิน"), "{why}");
    // เครือข่ายไม่มีถังขยะ ลบแล้วหายถาวร
    let shared = format!(
        "\\\\localhost\\{}",
        src.display().to_string().replacen(':', "$", 1)
    );
    if Path::new(&shared).is_file() {
        let why = check_files(Path::new(&shared), &made(&new, &src)).unwrap_err();
        assert!(why.contains("ไม่มีถังขยะ"), "{why}");
    }
}

/// 🔴 ซับหายไปหนึ่งแทร็ก หรือยังเทียบไม่ได้ ต้นฉบับต้องยังอยู่ · ของที่ตั้งว่าไม่เอาไม่ขวาง (AUDIT encode ข้อ 3 105)
#[test]
fn a_film_with_something_missing_keeps_its_source() {
    let (b, id, src, _) = finished("venc-t-proof");
    let put = |verdict| {
        let row = Row {
            item: Item::Subs,
            track: 2,
            lang: String::new(),
            title: String::new(),
            old: 900.0,
            new: 0.0,
            verdict,
        };
        let change = |g: &mut Inner| g.items[0].result.as_mut().unwrap().proof = vec![row];
        b.queue.record(change).unwrap();
    };
    for verdict in [Verdict::Lost, Verdict::Unknown] {
        put(verdict);
        let why = b.queue.trash_source(&id).unwrap_err();
        assert!(why.detail[0].contains("ไม่ครบ"), "{why:?}");
        assert!(src.exists());
    }
    put(Verdict::Left);
    b.queue.trash_source(&id).unwrap();
}
