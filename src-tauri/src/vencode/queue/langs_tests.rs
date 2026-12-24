use super::super::EncodeState;
use super::super::edit::Change;
use super::super::testkit::*;
use crate::vencode::spec::{AudioRule, EncodeSpec, TrackPick};

fn list(langs: &[&str]) -> Vec<String> {
    langs.iter().map(|l| (*l).to_string()).collect()
}

/// แทร็กของไฟล์เทส เสียง 1 jpn 2 tha ซับ 3 tha 4 eng
fn kept(b: &Bench, id: &str) -> Vec<(u64, bool)> {
    let tracks = b.item(id).job.tracks;
    tracks.iter().map(|t| (t.stream, t.keep)).collect()
}

#[test]
fn only_the_chosen_languages_stay() {
    let b = bench("venc-q-lang");
    let ids = b.add(&["a", "b"]);
    let cases = [
        (
            vec!["tha"],
            vec!["eng"],
            vec![(1, false), (2, true), (3, false), (4, true)],
        ),
        // เขียนภาษาคนละแบบกับในไฟล์
        (
            vec!["ja-JP", "th"],
            vec!["Thai"],
            vec![(1, true), (2, true), (3, true), (4, false)],
        ),
        // รายการว่างคือเก็บหมด ซับปล่อยตามสวิตช์ของชุด
        (vec![], vec![], vec![(1, true), (2, true)]),
        // ไม่มีซับภาษานั้นคือไม่มีซับ
        (
            vec!["jpn"],
            vec!["kor"],
            vec![(1, true), (2, false), (3, false), (4, false)],
        ),
    ];
    for (audio, subs, want) in cases {
        let odd = b.queue.langs(&ids, &list(&audio), &list(&subs)).unwrap();
        assert!(odd.is_empty(), "{audio:?}");
        for id in &ids {
            assert_eq!(kept(&b, id), want, "{audio:?} {subs:?}");
        }
    }
}

/// ไม่มีเสียงภาษาที่เลือกเลย เก็บแทร็กแรกไว้ ไม่ปล่อยไฟล์เงียบ แล้วบอกว่าเรื่องไหน
#[test]
fn a_film_never_ends_up_silent() {
    let b = bench("venc-q-silent");
    let ids = b.add(&["a"]);
    let odd = b.queue.langs(&ids, &list(&["kor"]), &[]).unwrap();
    assert_eq!(odd, ["a"]);
    assert_eq!(kept(&b, &ids[0]), [(1, true), (2, false)]);
}

/// ค่าแปลงเสียงที่ตั้งไว้รายแทร็กไม่หายเพราะกดกฎภาษา
#[test]
fn a_track_keeps_its_own_conversion() {
    let b = bench("venc-q-conv");
    let ids = b.add(&["a"]);
    let convert = AudioRule {
        mode: "convert".into(),
        ..AudioRule::default()
    };
    let tracks = vec![TrackPick {
        stream: 2,
        keep: true,
        audio: Some(convert.clone()),
        ..TrackPick::default()
    }];
    let change = Change {
        tracks: Some(tracks),
        ..Change::default()
    };
    b.queue.set(&ids, &change).unwrap();
    b.queue.langs(&ids, &list(&["tha"]), &[]).unwrap();
    let tracks = b.item(&ids[0]).job.tracks;
    assert_eq!((tracks[0].audio.clone(), tracks[0].keep), (None, false));
    assert_eq!(
        (tracks[1].audio.clone(), tracks[1].keep),
        (Some(convert), true)
    );
}

/// ชุดจำกัดขนาดเอาเสียงแทร็กแรก เปลี่ยนไปชุดอื่นเสียงกลับมาครบ · ผู้ใช้เลือกเองแล้วโปรแกรมไม่แตะอีก
#[test]
fn a_size_preset_takes_one_voice() {
    let b = bench("venc-q-one-voice");
    let ids = b.add(&["a"]);
    let to = |mode: &str| Change {
        spec: Some(recipe(mode).spec),
        ..Change::default()
    };
    assert_eq!(kept(&b, &ids[0]), []);
    b.queue.set(&ids, &to("size")).unwrap();
    assert_eq!(kept(&b, &ids[0]), [(1, true), (2, false)]);
    b.queue.set(&ids, &to("crf")).unwrap();
    assert_eq!(kept(&b, &ids[0]), [], "เปลี่ยนชุดแล้วเสียงที่สองต้องกลับมา");

    b.queue.langs(&ids, &[], &[]).unwrap();
    b.queue.set(&ids, &to("size")).unwrap();
    assert_eq!(kept(&b, &ids[0]), [(1, true), (2, true)], "ผู้ใช้สั่งเก็บหมดแล้ว");

    let back = Change {
        tracks: Some(vec![]),
        ..Change::default()
    };
    b.queue.set(&ids, &back).unwrap();
    assert_eq!(
        kept(&b, &ids[0]),
        [(1, true), (2, false)],
        "เลิกเลือกเอง กลับไปตามชุด"
    );
}

/// กดกฎภาษาตอนไฟล์ยังอ่านไม่เสร็จ ต้องได้ผลครบทุกเรื่อง
#[test]
fn unread_files_are_read_before_choosing() {
    let b = bench("venc-q-lang-early");
    let names: Vec<String> = (0..20).map(|n| format!("n{n}")).collect();
    let names: Vec<&str> = names.iter().map(String::as_str).collect();
    let ids = b.add_as(&names, &recipe("crf")).unwrap();
    b.queue.langs(&ids, &list(&["tha"]), &[]).unwrap();
    for id in &ids {
        assert_eq!(kept(&b, id), [(1, false), (2, true)]);
    }
}

/// เรื่องที่เสร็จแล้วเปลี่ยนแทร็ก กลับไปรอทำใหม่
#[test]
fn a_finished_film_waits_again() {
    let b = bench("venc-q-lang-done");
    let ids = b.add(&["a"]);
    b.queue.start(None).unwrap();
    b.until_idle();
    b.queue.langs(&ids, &list(&["tha"]), &[]).unwrap();
    let item = b.item(&ids[0]);
    assert_eq!((item.state, item.estimate), (EncodeState::Wait, None));
    assert_eq!(
        item.job.spec,
        EncodeSpec {
            ..recipe("crf").spec
        }
    );
}
