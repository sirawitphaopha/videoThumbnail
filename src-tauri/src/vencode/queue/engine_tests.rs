//! คิวกับเครื่องยนต์จริง หนังสั้นที่สร้างเองสามไฟล์ หนึ่งไฟล์เสีย (BUGS ข้อ 1069)
use std::sync::atomic::Ordering;

use super::testkit::*;
use crate::vencode::spec::VideoSpec;
use crate::vencode::testkit::{clip, fast, frame_hashes, hash, listing};

#[test]
fn three_files_one_broken_gives_two() {
    let b = bench("venc-q-real");
    b.world.engine.store(true, Ordering::SeqCst);
    b.world.jobs(2);
    let dir = b.dir.path().join("หนัง");
    std::fs::create_dir_all(&dir).unwrap();
    let first = clip(&dir, "ตอน 1.mkv", "yuv420p");
    std::fs::copy(&first, dir.join("ตอน 3.mkv")).unwrap();
    std::fs::write(dir.join("ตอน 2.mkv"), "ไม่ใช่หนัง").unwrap();
    let before = (listing(&dir), hash(&first));

    let mut recipe = recipe("crf");
    recipe.spec.video = VideoSpec {
        encoder: "x264".into(),
        params: fast("x264"),
        ..VideoSpec::default()
    };
    let ids = b
        .queue
        .add(vec![file(&dir.to_string_lossy())], &recipe)
        .unwrap();
    assert_eq!(ids.len(), 3, "โฟลเดอร์แตกเป็นสามไฟล์");
    b.queue.start(None).unwrap();
    b.until_idle();

    assert_eq!(b.states(), "ตอน 1 done ตอน 2 fail ตอน 3 done");
    let why = b.item(&ids[1]);
    assert_eq!(why.problem.as_ref().unwrap().kind, "badsource", "{why:?}");
    let out = b.dir.path().join("แปลงแล้ว");
    assert_eq!(listing(&out), ["ตอน 1.mkv", "ตอน 3.mkv"], "ไม่มีไฟล์ทำค้าง");
    for name in ["ตอน 1.mkv", "ตอน 3.mkv"] {
        assert_eq!(frame_hashes(&out.join(name)).len(), 48);
    }
    let made = b.item(&ids[0]).result.unwrap();
    assert_eq!(made.size, std::fs::metadata(&made.path).unwrap().len());
    assert_eq!((listing(&dir), hash(&first)), before, "ต้นฉบับไม่ถูกแตะ");
    let end = b.world.ends.lock().unwrap()[0];
    assert_eq!((end.done, end.failed), (2, 1));
}
