use std::sync::Arc;
use std::sync::atomic::Ordering;

use super::super::testkit::*;
use super::*;
use crate::app::testkit::jpg;
use crate::vencode::testkit::ffmpeg;

/// ได้ไบต์เดิมทุกไบต์ ปกตั้งกับปกนอน MKV กับ MP4 รูปเดียวกันเก็บครั้งเดียว และไฟล์หนังไม่ถูกแตะ
#[test]
fn covers_come_out_whole_and_films_are_untouched() {
    let b = bench("covers-pull");
    let (tall, wide) = (jpg(60, 90, [200, 30, 90]), jpg(160, 90, [20, 30, 90]));
    let both = b.mkv(
        "สองปก.mkv",
        &[("cover.jpg", &tall), ("cover_land.jpg", &wide)],
    );
    let same = b.mkv("ปกซ้ำ.mkv", &[("cover.jpg", &tall)]);
    let bare = b.mkv("ไม่มีปก.mkv", &[]);
    let picture = b.dir.path().join("ปก.jpg");
    std::fs::write(&picture, &wide).unwrap();
    let mp4 = b.dir.path().join("แบบ MP4.mp4");
    ffmpeg(
        "-i @ -i @ -map 0:v -map 0:a -map 1 -c copy -disposition:v:1 attached_pic",
        &[&bare, &picture],
        &mp4,
    );
    let films = [&both, &same, &bare, &mp4];
    let before: Vec<_> = films.iter().map(|p| stamp(p)).collect();
    for (id, path) in ["สอง", "ซ้ำ", "ไม่มี", "mp4"].iter().zip(films) {
        b.want(id, path);
    }
    assert_eq!(b.stock().left, 4);
    assert_eq!(b.round(), Round::Done);
    let mut want = [name_of(&tall), name_of(&wide)];
    want.sort();
    assert_eq!(b.files(), want);
    assert_eq!(
        std::fs::read(b.covers.dir().join(name_of(&tall))).unwrap(),
        tall
    );
    let names = |id: &str| {
        b.kept(id)
            .covers
            .into_iter()
            .map(|c| c.file)
            .collect::<Vec<_>>()
    };
    assert_eq!(names("สอง"), [name_of(&tall), name_of(&wide)]);
    assert_eq!(names("ซ้ำ"), [name_of(&tall)]);
    assert_eq!(names("mp4"), [name_of(&wide)]);
    assert!(names("ไม่มี").is_empty());
    assert!((b.kept("สอง").best().unwrap().aspect - 60.0 / 90.0).abs() < 1e-3);
    let after: Vec<_> = films.iter().map(|p| stamp(p)).collect();
    assert_eq!(before, after);
    let stock = b.stock();
    assert_eq!((stock.count, stock.left, stock.on), (2, 0, true));
    assert_eq!(stock.bytes, (tall.len() + wide.len()) as u64);
    assert_eq!(
        b.world.covered.load(Ordering::SeqCst),
        0,
        "ปกของหนังไม่เปลี่ยนชั้นไฟล์ที่แปลง"
    );
}

/// งานอื่นมากลางทาง หยุดทันที แล้วทำต่อจากที่เหลือ เรื่องที่เก็บแล้วไม่ดึงซ้ำ
#[test]
fn stops_for_other_work_and_carries_on() {
    let b = bench("covers-stop");
    for n in 0..4u8 {
        let path = b.mkv(
            &format!("{n}.mkv"),
            &[("cover.jpg", &jpg(60, 90, [n * 60, 0, 0]))],
        );
        b.want(&encoded_id(&n.to_string()), &path);
    }
    b.world.busy.store(true, Ordering::SeqCst);
    assert_eq!(b.round(), Round::Stopped);
    assert!(b.files().is_empty(), "มีงานอื่นอยู่แล้ว ไม่เริ่ม");
    b.world.busy.store(false, Ordering::SeqCst);
    *b.world.enough.lock().unwrap() = Some((b.covers.dir().into(), 2));
    assert_eq!(b.round(), Round::Stopped);
    let first = b.covers.kept().unwrap().films;
    assert_eq!(first.len(), 2);
    assert_eq!(b.files().len(), 2, "ไม่มีไฟล์ครึ่งทางค้าง {:?}", b.files());
    assert_eq!(b.world.covered.load(Ordering::SeqCst), 1);
    assert_eq!(b.stock().left, 2);
    // เปิดโปรแกรมใหม่ ที่จดไว้ยังอยู่ครบ ไฟล์หนังที่เก็บแล้วหายไปก็ไม่ต้องอ่านอีก
    *b.world.enough.lock().unwrap() = None;
    let done = Path::new(&first[0].path);
    std::fs::remove_file(done).unwrap();
    let again = Covers::new(b.covers.dir().to_path_buf());
    assert_eq!(again.round(&b.world).unwrap(), Round::Done);
    let films = again.kept().unwrap().films;
    assert_eq!(films.len(), 4);
    assert!(
        films
            .iter()
            .all(|f| f.covers.len() == 1 && f.failed.is_none())
    );
}

/// งานอื่นมาตอนเครื่องมือกำลังอ่านไฟล์อยู่ หยุดกลางเรื่อง ไม่รอให้จบเรื่อง และไม่จดเรื่องที่ทำไม่ครบ
#[test]
fn a_running_tool_is_cut_short() {
    let b = bench("covers-cut");
    let path = b.mkv("ก.mkv", &[("cover.jpg", &jpg(60, 90, [9, 0, 0]))]);
    b.want("ก", &path);
    // ถามก่อนเริ่มรอบหนึ่งครั้ง ก่อนเริ่มเรื่องหนึ่งครั้ง ตั้งแต่ครั้งที่สามคือระหว่างเครื่องมือทำงาน
    b.world.busy_from.store(3, Ordering::SeqCst);
    assert_eq!(b.round(), Round::Stopped);
    assert!(b.files().is_empty() && b.covers.kept().unwrap().films.is_empty());
    b.world.busy_from.store(0, Ordering::SeqCst);
    assert_eq!(b.round(), Round::Done);
    assert_eq!((b.kept("ก").covers.len(), b.kept("ก").failed), (1, None));
}

/// ปกเสียจดเหตุผลไว้ ไม่ลองวนซ้ำทุกรอบ · เปลี่ยนปกแล้วดึงใหม่ · ดึงไม่ได้ปกเดิมยังอยู่ · สั่งเก็บใหม่ลองอีกครั้ง
#[test]
fn a_broken_cover_is_noted_and_a_new_cover_is_fetched() {
    let b = bench("covers-broken");
    let good = jpg(60, 90, [1, 2, 3]);
    let path = b.mkv("ก.mkv", &[("cover.jpg", &good)]);
    b.want("ก", &path);
    b.round();
    let broken = b.mkv("เสีย.mkv", &[("cover.jpg", b"not a picture")]);
    *b.world.wanted.lock().unwrap() = vec![];
    b.want("ก", &broken);
    assert_eq!(b.stock().left, 1, "ไฟล์เปลี่ยน ต้องดึงใหม่");
    b.round();
    let kept = b.kept("ก");
    assert!(
        kept.failed.as_ref().unwrap().contains("ไม่ใช่ไฟล์รูป"),
        "{kept:?}"
    );
    assert_eq!(kept.covers[0].file, name_of(&good));
    assert_eq!((b.stock().left, b.files().len()), (0, 1));
    b.covers.switch(true).unwrap();
    assert_eq!(b.stock().left, 1);
    let fresh = jpg(60, 90, [90, 2, 3]);
    let path = b.mkv("ใหม่.mkv", &[("cover.jpg", &fresh)]);
    *b.world.wanted.lock().unwrap() = vec![];
    b.want("ก", &path);
    b.round();
    let kept = b.kept("ก");
    assert_eq!(
        (kept.covers[0].file.as_str(), kept.failed),
        (name_of(&fresh).as_str(), None)
    );
}

/// แปลงเสร็จแล้วลบต้นฉบับทันที คิวยังมีเรื่องอื่นทำอยู่ ปกของเรื่องนั้นต้องเก็บทัน (BUGS ข้อ 1111)
#[test]
fn a_film_about_to_go_is_kept_while_other_work_runs() {
    let b = bench("covers-now");
    let path = b.mkv("ก.mkv", &[("cover.jpg", &jpg(60, 90, [1, 1, 1]))]);
    b.want(&encoded_id("ก"), &path);
    b.world.busy.store(true, Ordering::SeqCst);
    let keep = || {
        let films = b.world.wanted().unwrap();
        b.covers.now(films, &b.world)
    };
    b.covers.switch(false).unwrap();
    keep().unwrap();
    assert!(b.files().is_empty(), "ผู้ใช้ปิดการเก็บไว้");
    b.covers.switch(true).unwrap();
    b.world.full.store(true, Ordering::SeqCst);
    assert!(keep().is_err());
    b.world.full.store(false, Ordering::SeqCst);
    keep().unwrap();
    std::fs::remove_file(&path).unwrap();
    assert_eq!(b.kept(&encoded_id("ก")).covers.len(), 1);
    keep().unwrap();
    assert_eq!(
        (b.files().len(), b.world.covered.load(Ordering::SeqCst)),
        (1, 1),
        "เก็บแล้วไม่ทำซ้ำ"
    );
}

/// เครื่องที่งานอื่นใช้เต็ม อ่านเรื่องหนึ่งไม่ทันสองนาทีได้ จดว่าดึงไม่ได้แล้วเรื่องนั้นไม่มีปกตลอดไป
#[test]
fn a_slow_film_is_tried_again_next_time() {
    let mut b = bench("covers-slow");
    let path = b.mkv("ก.mkv", &[("cover.jpg", &jpg(60, 90, [1, 1, 1]))]);
    b.want("ก", &path);
    b.covers.patience = Duration::ZERO;
    assert_eq!(b.round(), Round::Done);
    assert!(b.covers.kept().unwrap().films.is_empty());
    assert_eq!(b.stock().left, 0);
    assert_eq!(b.round(), Round::Done, "รอบเดียวกันไม่วนลองไม่จบ");
    b.covers.patience = MOST;
    b.covers.switch(true).unwrap();
    b.round();
    assert_eq!(b.kept("ก").covers.len(), 1);
}

/// ไดรฟ์ถอดอยู่ไม่ใช่ปกเสีย เสียบกลับแล้วต้องได้ปก
#[test]
fn an_absent_film_waits_for_the_next_round() {
    let b = bench("covers-absent");
    let path = b.mkv("ก.mkv", &[("cover.jpg", &jpg(60, 90, [1, 1, 1]))]);
    b.want("ก", &path);
    let hidden = path.with_extension("ถอด");
    std::fs::rename(&path, &hidden).unwrap();
    assert_eq!(b.round(), Round::Done);
    assert!(b.covers.kept().unwrap().films.is_empty());
    assert_eq!(b.stock().left, 0, "ทำไม่ได้ตอนนี้ ไม่นับว่าค้าง");
    std::fs::rename(&hidden, &path).unwrap();
    b.round();
    assert_eq!(b.kept("ก").covers.len(), 1);
}

/// ปกหลาย GB ลงไดรฟ์ที่ใกล้เต็มทำให้ทั้งเครื่องใช้ไม่ได้
#[test]
fn a_nearly_full_drive_is_left_alone() {
    let b = bench("covers-full");
    let path = b.mkv("ก.mkv", &[("cover.jpg", &jpg(60, 90, [1, 1, 1]))]);
    b.want("ก", &path);
    b.world.full.store(true, Ordering::SeqCst);
    let why = b.covers.round(&b.world).unwrap_err();
    assert!(why.contains("ที่ว่างไม่ถึง 2 GB"), "{why}");
    assert_eq!((b.files().len(), b.stock().left), (0, 1));
    b.world.full.store(false, Ordering::SeqCst);
    assert_eq!(b.round(), Round::Done);
    assert_eq!((b.files().len(), b.stock().trouble), (1, None));
}

#[test]
fn off_stays_off_and_on_starts_at_once() {
    let b = bench("covers-off");
    let path = b.mkv("ก.mkv", &[("cover.jpg", &jpg(60, 90, [1, 1, 1]))]);
    b.want("ก", &path);
    b.covers.switch(false).unwrap();
    assert_eq!(b.round(), Round::Done);
    assert_eq!(
        (b.files().len(), b.stock().on, b.stock().left),
        (0, false, 1)
    );
    let covers = Arc::new(Covers::new(b.covers.dir().to_path_buf()));
    let world = Arc::new(Fake::default());
    world
        .wanted
        .lock()
        .unwrap()
        .clone_from(&b.world.wanted.lock().unwrap());
    {
        let (covers, world) = (covers.clone(), world.clone());
        std::thread::spawn(move || run(&covers, &*world));
    }
    covers.switch(true).unwrap();
    let started = Instant::now();
    while b.stock().left > 0 {
        assert!(started.elapsed() < Duration::from_secs(30), "ไม่เริ่มทันที");
        std::thread::sleep(Duration::from_millis(50));
    }
}
