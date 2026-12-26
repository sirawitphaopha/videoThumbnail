use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::channel;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::{X264, frame_in, numbered};

fn strip(dir: &TempDir) -> Strip {
    Strip::new(dir.path().join("scene-strip"))
}

fn ask(strip: &Strip, film: &Path, times: &[f64], row: &str) -> Vec<Option<String>> {
    let want = Want {
        tools: &tools(),
        film,
        times,
        height: 65,
        row,
    };
    strip.ask(&want, &|| false)
}

fn frames(paths: &[Option<String>]) -> Vec<Option<u32>> {
    let read = |path: &String| frame_in(&std::fs::read(path).unwrap());
    paths.iter().map(|path| path.as_ref().map(read)).collect()
}

fn second(frame: u32) -> f64 {
    f64::from(frame) / 24.0
}

#[test]
fn pictures_come_in_the_order_asked() {
    let dir = TempDir::new("strip");
    let film = numbered(dir.path(), "a.mp4", "", X264);
    let times = [60, 3, 4, 3, 71].map(second);
    let paths = ask(&strip(&dir), &film, &times, "ล่าง");
    assert_eq!(frames(&paths), [60, 3, 4, 3, 71].map(Some));
    let size = image::image_dimensions(paths[0].as_ref().unwrap()).unwrap();
    assert_eq!(size, (96, 64));
    assert!(ask(&strip(&dir), &film, &[], "ล่าง").is_empty());
}

#[test]
fn the_same_picture_is_not_decoded_twice() {
    let dir = TempDir::new("strip-again");
    let film = numbered(dir.path(), "a.mp4", "", X264);
    let strip = strip(&dir);
    let first = ask(&strip, &film, &[1.0, 2.0], "ก");
    let made = || {
        std::fs::metadata(first[0].as_ref().unwrap())
            .unwrap()
            .modified()
            .unwrap()
    };
    let before = made();
    assert_eq!(ask(&strip, &film, &[1.0, 2.0], "ก"), first);
    assert_eq!(made(), before);
    // เครื่องมือหาไม่เจอแล้ว ภาพเดิมยังได้ ภาพใหม่ไม่ได้
    let want = Want {
        tools: dir.path(),
        film: &film,
        times: &[2.0, 1.0, 1.5],
        height: 65,
        row: "ข",
    };
    let again = strip.ask(&want, &|| false);
    assert_eq!(again, [first[1].clone(), first[0].clone(), None]);
}

#[test]
fn a_replaced_film_gets_new_pictures() {
    let dir = TempDir::new("strip-new");
    let film = numbered(dir.path(), "a.mkv", "", X264);
    let strip = strip(&dir);
    assert_eq!(frames(&ask(&strip, &film, &[1.0], "ก")), [Some(24)]);
    // เรื่องใหม่เล่นช้าลงครึ่งหนึ่ง
    let slow = numbered(dir.path(), "b.mkv", ",setpts=2*PTS", X264);
    std::fs::copy(slow, &film).unwrap();
    assert_eq!(frames(&ask(&strip, &film, &[1.0], "ก")), [Some(12)]);
}

#[test]
fn films_looked_at_lately_keep_their_pictures() {
    let dir = TempDir::new("strip-many");
    let strip = strip(&dir);
    let first = numbered(dir.path(), "0.mkv", "", X264);
    let films: Vec<PathBuf> = (0..=FILMS)
        .map(|n| {
            let film = dir.path().join(format!("{n}.mkv"));
            if n > 0 {
                std::fs::copy(&first, &film).unwrap();
            }
            film
        })
        .collect();
    let there = |paths: &[Option<String>]| Path::new(paths[0].as_ref().unwrap()).is_file();
    let mut made: Vec<_> = films[..FILMS]
        .iter()
        .map(|film| ask(&strip, film, &[1.0], "ก"))
        .collect();
    assert!(made.iter().all(|paths| there(paths)), "เปิดหลายเรื่องพร้อมกัน");
    // เรื่องแรกยังดูอยู่ เรื่องที่สองจึงเก่าสุด
    ask(&strip, &films[0], &[1.0], "ข");
    made.push(ask(&strip, &films[FILMS], &[1.0], "ก"));
    let left: Vec<bool> = made.iter().map(|paths| there(paths)).collect();
    let want: Vec<bool> = (0..=FILMS).map(|n| n != 1).collect();
    assert_eq!(left, want);
}

#[test]
fn past_the_end_is_none_and_the_rest_still_come() {
    let dir = TempDir::new("strip-end");
    let film = numbered(dir.path(), "a.mp4", "", X264);
    let paths = ask(&strip(&dir), &film, &[1.0, 50.0, f64::NAN], "ก");
    assert_eq!(frames(&paths), [Some(24), None, None]);
}

#[test]
fn a_new_request_ends_the_one_still_waiting_and_only_its_own_row() {
    let dir = TempDir::new("strip-turn");
    let strip = strip(&dir);
    // ช่องเต็มหมด คำขอทุกตัวต้องรอ
    let full: Vec<_> = (0..LANES).map(|_| strip.lane(&|| false).unwrap()).collect();
    let (told, ended) = channel();
    std::thread::scope(|s| {
        let wait = |row: &'static str| {
            let turn = strip.take_turn(row);
            let (strip, told) = (&strip, told.clone());
            s.spawn(move || {
                let over = || strip.latest.lock().unwrap().get(row) != Some(&turn);
                told.send((row, turn, strip.lane(&over).is_some())).unwrap();
            });
        };
        wait("ก");
        wait("ข");
        wait("ก");
        let patient = Duration::from_secs(60);
        assert_eq!(ended.recv_timeout(patient).unwrap(), ("ก", 1, false));
        drop(full);
        let mut rest = [(); 2].map(|()| ended.recv_timeout(patient).unwrap());
        rest.sort_unstable();
        assert_eq!(rest, [("ก", 2, true), ("ข", 1, true)]);
    });
    assert_eq!(*strip.busy.lock().unwrap(), 0);
}

#[test]
fn never_more_than_a_few_at_once() {
    let dir = TempDir::new("strip-lanes");
    let strip = strip(&dir);
    let (now, most) = (AtomicUsize::new(0), AtomicUsize::new(0));
    std::thread::scope(|s| {
        for _ in 0..20 {
            s.spawn(|| {
                let _lane = strip.lane(&|| false).unwrap();
                most.fetch_max(now.fetch_add(1, Ordering::SeqCst) + 1, Ordering::SeqCst);
                std::thread::yield_now();
                now.fetch_sub(1, Ordering::SeqCst);
            });
        }
    });
    assert!(most.load(Ordering::SeqCst) <= LANES);
}

#[test]
fn closing_the_program_ends_the_wait() {
    let dir = TempDir::new("strip-close");
    let strip = strip(&dir);
    let _full: Vec<_> = (0..LANES).map(|_| strip.lane(&|| false).unwrap()).collect();
    let want = Want {
        tools: dir.path(),
        film: dir.path(),
        times: &[1.0],
        height: 54,
        row: "ก",
    };
    assert_eq!(strip.ask(&want, &|| true), [None]);
}
