use std::fmt::Write;

use serde_json::{json, to_value};

use super::*;
use crate::scene::find::fake::{Room, texts};
use crate::scene::find::read::{Origin, Told};
use crate::scene::find::source::Print;

/// สัญญากับหน้าจอ 2.6-ตัวตรวจ.md ชื่อช่องผิดตัวเดียวหน้าจอว่าง
#[test]
fn the_answer_has_the_agreed_shape() {
    let room = Room::new();
    let path = room.shelve("ดาวเหนือ", false, "", "เรา\nไป ทะเล กันไหม");
    let image = room.shelve("ภาพ", true, "image", "");
    let broken = room.shelve("เสีย", true, "fail", "");
    room.shelve("ว่าง", true, "", "");
    room.index.read_all();
    let sub = path.replace(".mkv", ".th.srt");
    assert_eq!(
        to_value(room.find("ไปทะเล", Some(&path), false)).unwrap(),
        json!({
            "state": "ready", "waiting": 0, "why": "", "total": 1,
            "hits": [{
                "path": path, "movie": "0000abcd-0000", "title": "ดาวเหนือ",
                "track": 0, "file": sub, "lang": "tha", "from": 10.0, "to": 12.5,
                "parts": [{ "text": "ไป ทะเล", "hit": true }, { "text": " กันไหม", "hit": false }],
            }],
        })
    );
    assert_eq!(
        to_value(room.index.sums()).unwrap(),
        json!({
            "regular": { "done": 1, "total": 1, "image": [], "none": 0, "failed": [] },
            "adult": {
                "done": 3, "total": 3, "none": 1,
                "image": [{ "path": image, "movie": "0000abcd-0001", "title": "ภาพ" }],
                "failed": [{ "path": broken, "movie": "0000abcd-0002", "title": "เสีย", "why": "ไฟล์ซับเสีย" }],
            },
        })
    );
    room.index.library_changed();
    let news = crate::scene::find::index::News {
        adult: true,
        path: None,
        done: 1,
        total: 2,
    };
    assert_eq!(
        to_value(news).unwrap(),
        json!({ "adult": true, "path": null, "done": 1, "total": 2 })
    );
}

#[test]
fn films_come_by_title_and_lines_by_time() {
    let room = Room::new();
    room.shelve("b", false, "", "ทะเล ข1\nทะเล ข2");
    room.shelve("A", false, "", "ทะเล ก1\nภูเขา\nทะเล ก3");
    room.index.read_all();
    let all = room.find("ทะเล", None, false);
    assert_eq!(texts(&all), ["ทะเล ก1", "ทะเล ก3", "ทะเล ข1", "ทะเล ข2"]);
    let few = room.index.find(&Ask {
        q: "ทะเล".into(),
        scope: None,
        adult: false,
        limit: 3,
    });
    assert_eq!(texts(&few), ["ทะเล ก1", "ทะเล ก3", "ทะเล ข1"]);
    assert_eq!(few.total, 4, "บอกจำนวนที่เจอทั้งหมด");
}

#[test]
fn an_unfinished_library_says_how_many_are_left() {
    let room = Room::new();
    room.shelve("ก", false, "", "ทะเล");
    room.index.read_all();
    room.shelve("ข", false, "", "ทะเล");
    let found = room.find("ทะเล", None, false);
    assert_eq!(
        (found.state, found.waiting, found.total),
        (Standing::Waiting, 1, 1)
    );
    let blank = room.find(" ?! ", None, false);
    assert_eq!(
        (blank.state, blank.total),
        (Standing::Waiting, 0),
        "ไม่มีคำให้ค้น"
    );
}

/// 🔴 ข้อตกลง คลังพันเรื่องค้นไม่เกิน 200 มิลลิวินาที
#[test]
fn a_thousand_films_answer_in_time() {
    const FILMS: usize = 1000;
    const WORDS: [&str; 12] = [
        "ไม่เป็นไรหรอก",
        "กลับบ้านกันเถอะ",
        "เธออยู่ที่ไหน",
        "I don't know",
        "the last train",
        "ทะเลสวยมาก",
        "รอเดี๋ยวก่อน",
        "ใครบอกเธอ",
        "come with me",
        "それは違う",
        "ขอโทษนะ",
        "ฉันจำได้แล้ว",
    ];
    let room = Room::new();
    let regular = room.fake.dir.path().join("scene-lines/regular");
    let model = |n: usize| {
        let line = |at: usize| Line {
            origin: at % 2,
            from: at as f64 * 2.5,
            to: at as f64 * 2.5 + 2.0,
            text: format!(
                "{} {}\n{}",
                WORDS[(at * 7 + n) % 12],
                at % 97,
                WORDS[(at * 5 + n) % 12]
            ),
        };
        let origin = |track, lang: &str| Origin {
            track,
            beside: None,
            lang: lang.into(),
        };
        let mut lines: Vec<Line> = (0..2400).map(line).collect();
        if n == 7 {
            lines[1200].text = "ประโยคเดียวในคลัง".into();
        }
        let told = Told {
            kind: Kind::Lines,
            why: String::new(),
            origins: vec![origin(2, "tha"), origin(3, "eng")],
            lines,
        };
        let film = room.path("เรื่องที่ 0");
        std::fs::write(film, "").unwrap();
        let file = regular.join(format!("model-{n}.jsonl"));
        page::save(&file, &Head::new(Print::default(), &told), &told.lines).unwrap();
        file
    };
    let models: Vec<PathBuf> = (0..12).map(model).collect();
    for n in 0..FILMS {
        // ไฟล์เดียวหลายชื่อ เนื้อที่ดิสก์ไม่เพิ่ม แต่เปิดอ่านครบพันไฟล์
        let file = regular.join(format!("0000abcd-{n:04}.jsonl"));
        std::fs::hard_link(&models[n % 12], file).unwrap();
        room.fake.films.lock().unwrap().push(Film {
            id: Some(format!("0000abcd-{n:04}")),
            path: format!("D:\\หนัง\\เรื่องที่ {n}.mkv"),
            size: 1,
            duration: 7200.0,
            title: format!("เรื่องที่ {n}"),
            adult: false,
            missing: false,
        });
    }
    let timed = |q: &str| {
        let from = Instant::now();
        let found = room.find(q, None, false);
        (from.elapsed().as_millis(), found)
    };
    // ตอนเปิดโปรแกรมรู้จักทุกเรื่องแล้ว แต่ยังไม่มีอะไรอยู่ในแรม
    room.index.sync();
    let (cold, first) = timed("ทะเล");
    assert_eq!((first.hits.len(), first.waiting), (200, 0));
    let mut report = format!("ครั้งแรก {cold}");
    for q in [
        "ทะเล",
        "the",
        "ไม่",
        "ประโยคเดียวในคลัง",
        "ประโยคที่ไม่มีใครพูดในเรื่องไหนเลย",
        "違",
    ] {
        // เร็วสุดของห้ารอบ เทสอื่นที่รันพร้อมกันไม่ทำให้ตัวเลขเพี้ยน
        let best = (0..5).map(|_| timed(q).0).min().unwrap();
        write!(report, " · {q} {best} เจอ {}", timed(q).1.total).unwrap();
        assert!(best <= 200, "{report}");
    }
    println!("ค้นพันเรื่อง มิลลิวินาที {report}");
}
