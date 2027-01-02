use serde_json::{Value, json};

use super::*;
use crate::scene::testkit::{cover, cut_file, scene, span};

fn draft(movie: Option<&str>, path: &str, from: f64, to: f64) -> Draft {
    Draft {
        movie: movie.map(String::from),
        adult: false,
        title: "ดาวเหนือ".into(),
        file: FilmFile {
            path: path.into(),
            size: 500,
            duration: 100.0,
            ..FilmFile::default()
        },
        span: span(from, to),
        now: 1_798_041_600_000,
    }
}

fn change(sent: Value) -> Change {
    serde_json::from_value(sent).unwrap()
}

/// ฉาก 10 ถึง 12 วินาที
fn filled() -> Scene {
    let mut scene = scene("s", "D:\\a.mkv", 10.0, 12.0);
    scene.name = "เปิดเรื่อง".into();
    scene.tags = vec!["ทะเล".into()];
    scene.cover = Some(cover(11.0, true));
    scene
}

#[test]
fn the_same_range_of_the_same_film_is_remembered_once() {
    let mut all = vec![];
    let first = add(&mut all, draft(Some("m1"), "D:\\a.mkv", 1.0, 2.0));
    // เรื่องเดียวกันแต่ย้ายที่แล้ว กับที่อยู่เดียวกันเขียนอีกแบบ
    assert_eq!(
        add(&mut all, draft(Some("m1"), "E:\\b.mkv", 1.0, 2.0)),
        first
    );
    assert_eq!(add(&mut all, draft(None, "d:/A.mkv", 1.0, 2.0)), first);
    assert_eq!(all.len(), 1);
    // ไฟล์นอกชั้นสองไฟล์ไม่ใช่เรื่องเดียวกันเพราะไม่มีเลขทั้งคู่
    add(&mut all, draft(None, "D:\\c.mkv", 1.0, 2.0));
    add(&mut all, draft(None, "D:\\d.mkv", 1.0, 2.0));
    add(&mut all, draft(Some("m1"), "D:\\a.mkv", 1.0, 3.0));
    assert_eq!(all.len(), 4);
}

#[test]
fn scenes_kept_in_the_same_millisecond_get_their_own_ids() {
    let mut all = vec![];
    for n in 0..3 {
        let at = f64::from(n);
        add(&mut all, draft(None, "D:\\a.mkv", at, at + 1.0));
    }
    let ids: Vec<_> = all.iter().map(|s| s.id.clone()).collect();
    assert_eq!(ids, ["1a2a3a18000-1", "1a2a3a18000-2", "1a2a3a18000-3"]);
}

#[test]
fn only_what_was_sent_changes() {
    let mut s = filled();
    let sent = change(json!({ "note": "  บรรทัดแรก\n  บรรทัดสอง \n", "liked": true }));
    sent.apply(&mut s, None).unwrap();
    let want = Scene {
        note: "บรรทัดแรก\n  บรรทัดสอง".into(),
        liked: true,
        ..filled()
    };
    assert_eq!(s, want);
    let sent = change(json!({ "name": " ท้าย  เรื่อง ", "tags": ["ฝน", " ฝน"], "poses": ["A / B"] }));
    sent.apply(&mut s, None).unwrap();
    assert_eq!(
        (s.name.as_str(), &s.tags[..], &s.poses[..]),
        (
            "ท้าย เรื่อง",
            &["ฝน".to_string()][..],
            &["A/B".to_string()][..]
        )
    );
}

#[test]
fn a_bad_change_changes_nothing() {
    for sent in [
        json!({ "name": "ใหม่", "from": null }),
        json!({ "name": "ใหม่", "to": 9.0 }),
        json!({ "name": "ใหม่", "to": 200.0 }),
        json!({ "name": "ใหม่", "frames": [5, 4] }),
    ] {
        let mut s = filled();
        assert!(change(sent.clone()).apply(&mut s, None).is_err(), "{sent}");
        assert_eq!(s, filled(), "{sent}");
    }
}

fn stale_after(sent: Value, cover: Cover) -> bool {
    let mut s = filled();
    s.cover = Some(cover);
    change(sent).apply(&mut s, None).unwrap();
    s.cover.unwrap().stale
}

#[test]
fn the_cover_is_chosen_again_only_when_it_has_to_be() {
    let wider = || json!({ "from": 9.0, "frames": [216, 287] });
    let later = || json!({ "from": 11.5, "frames": [276, 287] });
    assert!(stale_after(wider(), cover(11.0, true)));
    // ผู้ใช้เลือกเอง อยู่ในช่วงใหม่คงไว้ หลุดช่วงเลือกใหม่
    assert!(!stale_after(wider(), cover(11.0, false)));
    assert!(stale_after(later(), cover(11.0, false)));
    // ช่วงเท่าเดิม แค่ส่งมาด้วย
    assert!(!stale_after(
        json!({ "from": 10.0, "to": 12.0, "frames": [240, 287] }),
        cover(11.0, true)
    ));
    assert!(!stale_after(json!({ "name": "ก" }), cover(11.0, true)));
    assert!(stale_after(json!({ "coverAt": null }), cover(11.0, false)));
}

#[test]
fn the_frame_the_user_picked_becomes_the_cover() {
    let mut s = filled();
    let picked = cover(10.5, false);
    let sent = change(json!({ "coverAt": 10.5 }));
    sent.apply(&mut s, Some(picked.clone())).unwrap();
    assert_eq!(s.cover, Some(picked));
}

#[test]
fn removed_scenes_come_back_whole() {
    let mut newer = filled();
    newer.rest.insert("sound".into(), json!({ "loud": 3 }));
    let mut all = vec![scene("a", "D:\\a.mkv", 1.0, 2.0), newer.clone()];
    let gone = remove(&mut all, &["s".into(), "ไม่มี".into()]);
    assert_eq!(gone, [newer.clone()]);
    assert_eq!(all.len(), 1);

    // หน้าจอได้ที่อยู่เต็มของรูป แล้วส่งกลับมาแบบนั้น
    let mut shown = newer.clone();
    shown.cover.as_mut().unwrap().path = "C:\\ข้อมูล\\scene-covers\\s-1.jpg".into();
    let back = || SavedScene {
        scene: shown.clone(),
        here: false,
        known: None,
        unsure: vec!["D:\\x.mkv".into()],
        flaw: None,
    };
    restore(&mut all, vec![back()]);
    assert_eq!(all[1], newer);
    // กดเลิกทำซ้ำไม่ได้สองฉาก
    restore(&mut all, vec![back()]);
    assert_eq!(all.len(), 2);
}

#[test]
fn scenes_follow_a_file_the_program_renamed_or_wrapped() {
    let mut all = vec![
        scene("a", "D:\\a.mp4", 1.0, 2.0),
        scene("b", "D:\\b.mp4", 1.0, 2.0),
    ];
    let pair = |from: &str, to: &str| (from.to_string(), to.to_string());
    // เปลี่ยนชื่อต่อกันสองครั้ง
    moved(
        &mut all,
        &[
            pair("d:/A.mp4", "D:\\a.mkv"),
            pair("D:\\a.mkv", "D:\\ใหม่.mkv"),
        ],
        str::to_string,
        |_| None,
    );
    let paths: Vec<_> = all.iter().map(|s| s.file.path.as_str()).collect();
    assert_eq!(paths, ["D:\\ใหม่.mkv", "D:\\b.mp4"]);
}

/// ไฟล์ที่ตัดไว้ถูกเปลี่ยนชื่อจากในโปรแกรมก็ตามไป ลงถังขยะแล้วหลุดจากฉาก
#[test]
fn cut_files_follow_a_rename_and_leave_with_the_bin() {
    let mut all = vec![scene("a", "D:\\หนัง.mkv", 1.0, 2.0)];
    all[0].files = vec![cut_file("D:\\คลิป\\1.mkv", 5), cut_file("D:\\คลิป\\2.mkv", 6)];
    moved(
        &mut all,
        &[("d:/คลิป/1.MKV".into(), "D:\\คลิป\\ใหม่.mkv".into())],
        str::to_string,
        |_| None,
    );
    let paths =
        |all: &[Scene]| -> Vec<String> { all[0].files.iter().map(|f| f.path.clone()).collect() };
    assert_eq!(paths(&all), ["D:\\คลิป\\ใหม่.mkv", "D:\\คลิป\\2.mkv"]);
    assert_eq!(all[0].file.path, "D:\\หนัง.mkv");
    forget_files(&mut all, &HashSet::from([key("D:/คลิป/ใหม่.mkv")]));
    assert_eq!(paths(&all), ["D:\\คลิป\\2.mkv"]);
}

/// หนังไม่อยู่บนชั้น หน้าจอได้เลขว่าง เลิกทำการลบแล้วเลขที่จำไว้ต้องกลับมา (BUGS ข้อ 1526)
#[test]
fn undoing_a_removal_remembers_the_film() {
    let back = SavedScene {
        scene: scene("a", "E:\\x.mkv", 1.0, 2.0),
        known: Some("เลข".into()),
        here: false,
        unsure: vec![],
        flaw: None,
    };
    let mut all = vec![];
    restore(&mut all, vec![back]);
    assert_eq!(all[0].movie.as_deref(), Some("เลข"));
}

/// ใส่โปสเตอร์ให้คลิปหรือห่อหนังใหม่ ขนาดที่จดไว้ตามไป ไฟล์อื่นไม่โดน (AUDIT รอบ 3 ข้อ 82 · BUGS ข้อ 1533)
#[test]
fn sizes_follow_a_file_the_program_changed() {
    let mut s = filled();
    s.file.path = "D:\\หนัง.mp4".into();
    s.files = vec![
        cut_file("D:\\คลิป\\1.mkv", 10),
        cut_file("D:\\คลิป\\2.mkv", 20),
    ];
    let mut all = vec![s];
    resized(&mut all, "d:\\คลิป\\1.MKV", 15);
    let bytes = |all: &[Scene]| all[0].files.iter().map(|f| f.bytes).collect::<Vec<_>>();
    assert_eq!(bytes(&all), [15, 20]);
    let wrapped = [("D:\\หนัง.mp4".to_string(), "D:\\หนัง.mkv".to_string())];
    moved(&mut all, &wrapped, |_| "เลขใหม่".into(), |_| Some(640));
    assert_eq!((all[0].file.size, bytes(&all)), (640, vec![15, 20]));
    // ไดรฟ์หลุดพอดี อ่านขนาดไม่ได้คงของเดิม
    let back = [("D:\\หนัง.mkv".to_string(), "D:\\ก.mkv".to_string())];
    moved(&mut all, &back, |_| "เลขใหม่".into(), |_| None);
    assert_eq!(all[0].file.size, 640);
}

/// ช่วงที่แก้มือมาจนกลับด้านไม่รับเข้า ฉากปกติยังกลับมา (BUGS ข้อ 1534)
#[test]
fn a_scene_with_its_ends_swapped_does_not_come_back() {
    let back = |scene: Scene| SavedScene {
        scene,
        here: false,
        known: None,
        unsure: vec![],
        flaw: None,
    };
    let mut all = vec![];
    let good = scene("ดี", "D:\\a.mkv", 1.0, 2.0);
    let mut frames = scene("เฟรมกลับ", "D:\\a.mkv", 1.0, 2.0);
    frames.span.frames = [9, 3];
    let times = scene("เวลากลับ", "D:\\a.mkv", 5.0, 2.0);
    restore(&mut all, [good, frames, times].map(back).into());
    assert_eq!(all.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), ["ดี"]);
}
