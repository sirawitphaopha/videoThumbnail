//! ทางเดินทั้งเส้นตั้งแต่ชุดที่หน้าจอส่งมาจนได้ไฟล์ PNG กับหนังจริงที่ทำเอง
use std::sync::atomic::{AtomicBool, Ordering};

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::compare::shots::ROOM;
use crate::compare::testkit::{ROUGH, lively, remade, set_of};
use crate::scene::testkit::{X264, frame_in, numbered};

const FILM: f64 = 1.0 / 24.0;

fn desk(dir: &TempDir) -> Desk {
    let (pictures, book) = (dir.path().join("ภาพ"), dir.path().join("compares.json"));
    Desk::new(tools(), pictures, book, ROOM)
}

fn no_count(_: &Film, _: f64) -> Option<u64> {
    None
}

const CALM: (Stop, Count) = (&|| false, &no_count);

fn shoot(desk: &Desk, set: &CompareSet, at: f64, n: usize) -> CompareShot {
    asked(desk, set, at, &set.files[n].path, CALM).unwrap()
}

fn asked(
    desk: &Desk,
    set: &CompareSet,
    at: f64,
    path: &str,
    around: (Stop, Count),
) -> Result<CompareShot, Miss> {
    desk.shot(set, (at, path, desk.turn()), around)
}

fn seen(shot: &CompareShot) -> u32 {
    frame_in(&std::fs::read(&shot.file).unwrap())
}

/// ไฟล์ที่ตัดหัว เปลี่ยนเฟรมเรต และย่อ ต้องได้ภาพเดียวกับต้นฉบับทุกเวลา
#[test]
fn every_file_shows_the_same_moment() {
    let dir = TempDir::new("cmp-desk");
    let make = |name: &str, timing: &str| numbered(dir.path(), name, timing, X264);
    let base = make("ต้นฉบับ.mkv", "");
    let head = make("ตัดหัว.mkv", ",trim=start_frame=17,setpts=PTS-STARTPTS");
    let rate = make("ทีวี.mkv", ",fps=30000/1001:round=near,scale=48:32");
    let set = set_of(&[(&base, 0.0), (&head, 17.0 * FILM), (&rate, 0.0)]);
    let desk = desk(&dir);
    for n in [17, 18, 30, 47, 48, 70] {
        let at = f64::from(n) * FILM;
        let shots = [0, 1, 2].map(|i| shoot(&desk, &set, at, i));
        assert_eq!(shots.each_ref().map(seen), [n; 3]);
        assert_eq!(shots[0].frame, u64::from(n));
        assert_eq!(shots[1].frame, u64::from(n - 17), "เลขเฟรมเป็นของไฟล์นั้นเอง");
        assert!(shots[0].notes.is_empty() && shots[1].notes.is_empty());
        assert_eq!((shots[2].width, shots[2].height), (48, 32));
        assert_eq!(
            shots[2].shown,
            Size {
                width: 96,
                height: 64
            }
        );
        assert!(shots[2].notes[0].starts_with("ขยายจาก 48 × 32"));
        let png = image::open(&shots[2].file).unwrap();
        assert_eq!((png.width(), png.height()), (96, 64));
    }
    // ก่อนหัวเรื่องที่ตัดออก ไฟล์นั้นไม่มีภาพ ไฟล์อื่นยังมี
    let miss = asked(&desk, &set, 10.0 * FILM, &set.files[1].path, CALM);
    assert!(matches!(miss, Err(Miss::Broken(why)) if why.contains("อยู่นอกช่วง")));
    assert_eq!(seen(&shoot(&desk, &set, 10.0 * FILM, 0)), 10);
}

/// ไฟล์ที่เพิ่มเฟรม เฟรมของต้นฉบับตกกึ่งกลางสองช่องพอดีได้ ช่องแรกยังเป็นภาพก่อนหน้า (AUDIT encode ข้อ 49)
#[test]
fn a_faster_copy_shows_the_same_picture_on_every_frame() {
    let dir = TempDir::new("cmp-desk-fast");
    let make = |name: &str, timing: &str| numbered(dir.path(), name, timing, X264);
    let base = make("ต้นฉบับ.mkv", "");
    let copies = [48, 50, 60].map(|rate| make(&format!("{rate}.mkv"), &format!(",fps={rate}")));
    let desk = desk(&dir);
    let mut files = vec![(base.as_path(), 0.0)];
    files.extend(copies.iter().map(|copy| (copy.as_path(), 0.0)));
    let set = set_of(&files);
    for n in 0..70u32 {
        let at = f64::from(n) * FILM;
        for (file, rate) in [(1, 48), (2, 50), (3, 60)] {
            assert_eq!(seen(&shoot(&desk, &set, at, file)), n, "{rate} เฟรมต่อวินาที");
        }
    }
    // กลับกัน ต้นฉบับเป็นไฟล์ที่ถี่กว่า ทุกช่องของมันต้องได้ภาพเดียวกันจากไฟล์ที่ช้ากว่า
    for (copy, rate) in copies.iter().zip([48.0, 50.0, 60.0]) {
        let set = set_of(&[(copy.as_path(), 0.0), (base.as_path(), 0.0)]);
        for slot in 0..(1.3 * rate) as u32 {
            let at = f64::from(slot) / rate;
            let shots = [0, 1].map(|file| seen(&shoot(&desk, &set, at, file)));
            assert_eq!(shots[0], shots[1], "{rate} ช่องที่ {slot}");
        }
    }
}

/// 🔴 ขนาดเท่ากันแล้วภาพต้องตรงกับที่ ffmpeg แปลงจากไฟล์ครั้งเดียวทุกจุด
#[test]
fn picture_is_exactly_what_the_file_holds() {
    let dir = TempDir::new("cmp-exact");
    let base = lively(dir.path(), "main.mkv", 3);
    let shot = shoot(&desk(&dir), &set_of(&[(&base, 0.0)]), 30.0 * FILM, 0);
    let raw = dir.path().join("raw.png");
    // ไฟล์นี้ไม่ติดป้ายสีและเล็กกว่า HD จึงเป็น BT.601
    let once = "select=eq(n\\,30),scale=in_color_matrix=bt601:in_range=tv";
    let from = base.display();
    crate::scene::testkit::ffmpeg(
        &format!("-i {from} -vf {once} -pix_fmt rgb24 -frames:v 1 -update 1"),
        &raw,
    );
    let (mine, theirs) = (image::open(&shot.file).unwrap(), image::open(&raw).unwrap());
    assert_eq!(mine.into_rgb8().as_raw(), theirs.into_rgb8().as_raw());
}

#[test]
fn lost_files_do_not_stop_the_others() {
    let dir = TempDir::new("cmp-lost");
    let make = |name: &str| numbered(dir.path(), name, "", X264);
    let (base, small) = (make("ต้นฉบับ.mkv"), make("แปลง.mkv"));
    let small = remade(
        &{
            let plain = small.with_file_name("small.mkv");
            std::fs::rename(&small, &plain).unwrap();
            plain
        },
        "smaller.mkv",
        "scale=48:32",
        X264,
    );
    let mut set = set_of(&[(&base, 0.0), (&small, 0.0)]);
    let desk = desk(&dir);
    std::fs::remove_file(&base).unwrap();
    let miss = asked(&desk, &set, 1.0, &set.files[0].path, CALM);
    assert!(matches!(miss, Err(Miss::Broken(why)) if why.contains("หาไฟล์ไม่เจอ")));
    // ต้นฉบับหาย ยังปรับให้เท่าขนาดที่จดไว้ในชุด
    let shot = shoot(&desk, &set, 1.0, 1);
    assert_eq!((seen(&shot), shot.shown.width), (24, 96));
    let miss = asked(&desk, &set, 1.0, "D:\\ไม่อยู่ในชุด.mkv", CALM);
    assert!(matches!(miss, Err(Miss::Broken(why)) if why.contains("ไม่ได้อยู่ในชุด")));
    let miss = asked(&desk, &set, f64::NAN, &set.files[1].path, CALM);
    assert!(matches!(miss, Err(Miss::Broken(_))));
    // ไม่ได้ตั้งต้นฉบับ ใช้ไฟล์ที่ละเอียดสุด
    set.base.clear();
    assert_eq!(shoot(&desk, &set, 1.0, 1).shown.width, 96);
}

/// เฟรมถัดไปในชุดทำรอไว้แล้ว กดแล้วได้ทันทีไม่ต้องเรียก ffmpeg
#[test]
fn next_frame_is_ready() {
    let dir = TempDir::new("cmp-next");
    let base = numbered(dir.path(), "ต้นฉบับ.mkv", "", X264);
    let mut set = set_of(&[(&base, 0.0)]);
    set.frames = vec![2.0, 0.5, 1.0];
    let desk = desk(&dir);
    shoot(&desk, &set, 0.5, 0);
    desk.ahead(&set, 0.5, &set.files[0].path, CALM);
    let closing = AtomicBool::new(true);
    let stopped = || closing.load(Ordering::SeqCst);
    let ready = asked(&desk, &set, 1.0, &set.files[0].path, (&stopped, &no_count));
    assert_eq!(seen(&ready.unwrap()), 24);
    // เฟรมที่ยังไม่ได้ทำ ตอนกำลังปิดโปรแกรมไม่เริ่มใหม่
    let late = asked(&desk, &set, 2.0, &set.files[0].path, (&stopped, &no_count));
    assert_eq!(late, Err(Miss::Stopped));
    desk.ahead(&set, 2.0, &set.files[0].path, CALM);
}

/// เฟรมเรตแปรผัน เลขเฟรมมาจากตารางเฟรม ไม่ใช่เวลาคูณเฟรมเรตเฉลี่ย
#[test]
fn uneven_film_counts_with_the_table() {
    let dir = TempDir::new("cmp-count");
    let timing = ",settb=1/1000,setpts='if(lt(N,24),N*41.667,1000+(N-24)*100)'";
    let how = format!("{X264} -enc_time_base 1/1000");
    let base = numbered(dir.path(), "แปรผัน.mkv", timing, &how);
    let set = set_of(&[(&base, 0.0)]);
    let count = |_: &Film, at: f64| Some((at * 1000.0).round() as u64);
    let shot = asked(
        &desk(&dir),
        &set,
        3.0,
        &set.files[0].path,
        (&|| false, &count),
    );
    let shot = shot.unwrap();
    assert_eq!((seen(&shot), shot.frame), (44, 3000));
}

#[test]
fn difference_uses_only_our_pictures() {
    let dir = TempDir::new("cmp-gap");
    let base = lively(dir.path(), "main.mkv", 2);
    let copy = remade(&base, "copy.mkv", "null", ROUGH);
    let set = set_of(&[(&base, 0.0), (&copy, 0.0)]);
    let desk = desk(&dir);
    let [a, b] = [0, 1].map(|n| shoot(&desk, &set, 1.0, n).file);
    let light = |file: &str| {
        let picture = image::open(file).unwrap().into_luma8();
        picture.pixels().map(|p| u64::from(p.0[0])).sum::<u64>()
    };
    assert_eq!(light(&desk.diff(&a, &a, 32.0).unwrap()), 0);
    let (weak, strong) = (
        desk.diff(&a, &b, 2.0).unwrap(),
        desk.diff(&a, &b, 16.0).unwrap(),
    );
    assert!(light(&weak) > 0 && light(&strong) > light(&weak) * 3);
    // รูปอื่นในเครื่องเปิดได้ก็จริง แต่ไม่ใช่ภาพที่โปรแกรมทำไว้
    let outside = dir.path().join("รูปอื่น.png");
    std::fs::copy(&a, &outside).unwrap();
    let refused = |a: &str, b: &str, gain: f64, why: &str| {
        let miss = desk.diff(a, b, gain).unwrap_err();
        assert!(
            matches!(&miss, Miss::Broken(w) if w.contains(why)),
            "{miss:?}"
        );
    };
    refused(&outside.to_string_lossy(), &b, 2.0, "ไม่พบภาพ");
    refused(&a, "", 2.0, "ไม่พบภาพ");
    refused(&a, &b, 99.0, "1 ถึง 32");
}

/// หาเจอแล้วเปิดครั้งหน้าไม่ต้องหาใหม่ เลื่อนเองแล้วจำทับของเดิม
#[test]
fn found_distance_is_remembered() {
    let dir = TempDir::new("cmp-memory");
    let base = lively(dir.path(), "main.mkv", 20);
    let copy = remade(
        &base,
        "copy.mkv",
        "trim=start_frame=12,setpts=PTS-STARTPTS",
        ROUGH,
    );
    let desk = desk(&dir);
    let [a, b] = [&base, &copy].map(|p| p.to_string_lossy().to_string());
    let prints = || [&base, &copy].map(|p| print_of(p).unwrap());
    let kept = || {
        let [a, b] = prints();
        desk.store.linked(&a, &b)
    };
    assert_eq!(kept(), None);
    let found = desk.link(&a, &b, 5.0, &|| false).unwrap();
    assert_eq!(kept(), Some((found.offset, Sure::Matched)));
    desk.keep(&a, &b, 0.75).unwrap();
    assert_eq!(kept(), Some((0.75, Sure::Manual)));
    assert!(desk.keep(&a, "D:\\ไม่มี.mkv", 1.0).is_err());
}

/// 🔴 ไฟล์หนังต้องเหมือนเดิมทุกไบต์หลังทำทุกอย่าง
#[test]
fn films_are_never_touched() {
    let dir = TempDir::new("cmp-readonly");
    let base = lively(dir.path(), "main.mkv", 14);
    let copy = remade(&base, "copy.mkv", "null", ROUGH);
    let facts = |p: &PathBuf| (std::fs::read(p).unwrap(), print_of(p));
    let before = [facts(&base), facts(&copy)];
    let desk = desk(&dir);
    let [a, b] = [&base, &copy].map(|p| p.to_string_lossy().to_string());
    let set = set_of(&[(&base, 0.0), (&copy, 0.0)]);
    let want = Want {
        dark: 1,
        bright: 1,
        fast: 1,
        likes: &[],
    };
    desk.pick(&a, &want, &|| false).unwrap();
    desk.link(&a, &b, 3.0, &|| false).unwrap();
    let shots = [0, 1].map(|n| shoot(&desk, &set, 1.0, n).file);
    desk.diff(&shots[0], &shots[1], 4.0).unwrap();
    assert!(before == [facts(&base), facts(&copy)]);
}

/// แปลงใหม่ทับชื่อเดิม ต้องได้ภาพของไฟล์ใหม่
#[test]
fn a_replaced_file_shows_its_own_picture() {
    let dir = TempDir::new("cmp-replaced");
    let path = numbered(dir.path(), "แปลง.mkv", "", X264);
    let set = set_of(&[(&path, 0.0)]);
    let desk = desk(&dir);
    assert_eq!(seen(&shoot(&desk, &set, 1.0, 0)), 24);
    let trimmed = ",trim=start_frame=10,setpts=PTS-STARTPTS";
    let new = numbered(dir.path(), "ใหม่.mkv", trimmed, X264);
    std::fs::rename(&new, &path).unwrap();
    assert_eq!(seen(&shoot(&desk, &set, 1.0, 0)), 34);
}
