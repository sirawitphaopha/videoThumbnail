use crate::app::finish::Trouble;
use std::sync::atomic::{AtomicU32, Ordering};

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::disc::find::find;
use crate::vencode::disc::testkit::bluray;
use crate::vencode::testkit::{listing, read};

fn take(
    place: &Place,
    dir: &Path,
    stop: &(dyn Fn() -> bool + Sync),
) -> Result<Copied, ApplyProblem> {
    let tools = tools();
    let work = TempDir::new("disc-work");
    let told = AtomicU32::new(0);
    let emit = |s: Step| {
        told.fetch_max(s.pct as u32, Ordering::SeqCst);
    };
    let cx = Ctx {
        tools: &tools,
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop,
        emit: &emit,
    };
    let pick = Pick {
        id: 800,
        seconds: 70.0,
        dir,
        name: "หนัง",
    };
    let made = copy(&cx, place, &pick);
    assert!(made.is_err() || told.into_inner() > 0, "ต้องบอกความคืบหน้า");
    made
}

/// สองคลิปต่อกันครบทุกเฟรม ภาษากับบทมาด้วย · ทำซ้ำไม่ทับของเดิม
#[test]
fn the_film_comes_out_whole() {
    let dir = TempDir::new("disc-copy");
    let place = find(&bluray(&dir)).unwrap();
    let out = TempDir::new("disc-out");
    for name in ["หนัง.mkv", "หนัง (2).mkv"] {
        let Copied { path: made, notes } = take(&place, out.path(), &|| false).unwrap();
        assert!(notes.is_empty(), "แผ่นดีต้องไม่เตือน {notes:?}");
        assert_eq!(made.file_name().unwrap().to_string_lossy(), name);
        let info = read(&made.to_string_lossy());
        let langs: Vec<&str> = info.audio.iter().map(|a| a.tag.lang.as_str()).collect();
        assert_eq!((langs, info.chapters), (vec!["eng", "jpn"], 2));
        let frames = crate::vencode::testkit::frames_in(&made).unwrap();
        assert!((1676..=1680).contains(&frames), "{frames}");
    }
}

#[test]
fn stopping_leaves_nothing() {
    let dir = TempDir::new("disc-stop");
    let place = find(&bluray(&dir)).unwrap();
    let out = TempDir::new("disc-stop-out");
    let p = take(&place, out.path(), &|| true).unwrap_err();
    assert_eq!(p.kind, Trouble::Cancelled, "{p:?}");
    assert!(listing(out.path()).is_empty(), "{:?}", listing(out.path()));
}

/// คลิปที่สองหายไปจากแผ่น ได้หนังไม่ครบ ต้องไม่บอกว่าสำเร็จ
#[test]
fn a_disc_with_a_missing_clip_is_not_called_done() {
    let dir = TempDir::new("disc-hole");
    let place = find(&bluray(&dir)).unwrap();
    std::fs::remove_file(place.root.join("BDMV/STREAM/00002.m2ts")).unwrap();
    let out = TempDir::new("disc-hole-out");
    assert!(take(&place, out.path(), &|| false).is_err());
    assert!(listing(out.path()).is_empty());
}

/// กลางคลิปเสียเป็นช่วง ความยาวยังครบ ต้องบอก (AUDIT encode ข้อ 38)
#[test]
fn a_scratched_disc_leaves_a_note() {
    let dir = TempDir::new("disc-scratch");
    let place = find(&bluray(&dir)).unwrap();
    let clip = place.root.join("BDMV/STREAM/00001.m2ts");
    let good = std::fs::read(&clip).unwrap();
    let middle = good.len() / 2 / 192 * 192;
    let out = TempDir::new("disc-scratch-out");
    // ช่วงที่ถูกเติมศูนย์ mkvmerge ข้ามไปเงียบ ๆ กับเนื้อที่เพี้ยนแต่โครงยังดี ซึ่ง mkvmerge เตือนเอง
    for inside in [0, 40] {
        let mut data = good.clone();
        for packet in data[middle..].chunks_mut(192).take(300) {
            for (i, b) in packet.iter_mut().enumerate().skip(inside) {
                *b = if inside == 0 {
                    0
                } else {
                    b.wrapping_mul(167) ^ i as u8
                };
            }
        }
        std::fs::write(&clip, data).unwrap();
        let made = take(&place, out.path(), &|| false).unwrap();
        assert!(made.path.is_file());
        assert_eq!(made.notes.len(), 1, "{inside} {made:?}");
        assert!(made.notes[0].contains("เช็ดแผ่น"), "{:?}", made.notes);
    }
}

#[test]
fn many_scars_are_one_note() {
    let mut scars = Scars::default();
    assert_eq!(scars.note(), None);
    scars.add(1, " อ่านไม่ได้ที่ 10 ");
    scars.add(4, "อ่านไม่ได้ที่ 20");
    let note = scars.note().unwrap();
    assert!(
        note.contains("5 จุด") && note.ends_with("อ่านไม่ได้ที่ 10"),
        "{note}"
    );
}

/// รู้ก่อนเริ่มว่าต้องใช้ที่เท่าไหร่ คลิปที่เล่นซ้ำนับครั้งเดียว (AUDIT encode ข้อ 39)
#[test]
fn the_room_is_known_before_copying() {
    let dir = TempDir::new("disc-room");
    let mut place = find(&bluray(&dir)).unwrap();
    let mut pick = Pick {
        id: 800,
        seconds: 70.0,
        dir: dir.path(),
        name: "หนัง",
    };
    let clip = |name: &str| {
        let file = place.root.join("BDMV/STREAM").join(name);
        std::fs::metadata(file).unwrap().len()
    };
    let both = clip("00001.m2ts") + clip("00002.m2ts");
    assert!(both > 100_000);
    assert_eq!(room(&place, &pick), both);
    pick.id = 9;
    assert_eq!(
        room(&place, &pick),
        0,
        "อ่านรายการเล่นไม่ได้ ให้ขั้นคัดลอกบอกเหตุเอง"
    );
    let folder = dir.path().join("VIDEO_TS");
    std::fs::create_dir(&folder).unwrap();
    std::fs::write(folder.join("VTS_01_1.VOB"), vec![0; 3_000_000]).unwrap();
    place = Place {
        kind: DiscKind::Dvd,
        root: dir.path().into(),
    };
    assert_eq!(room(&place, &pick), 3_000_000, "ไม่เกินทั้งแผ่น");
    pick.seconds = 1.0;
    assert_eq!(room(&place, &pick), 1_260_000);
}

/// ชื่อที่ Windows ไม่รับต้องรู้ก่อนคัดลอก ไม่ใช่หลังคัดลอกครบทั้งแผ่นแล้วลบทิ้ง (AUDIT encode ข้อ 86)
#[test]
fn a_name_that_cannot_be_used_is_told_first() {
    let dir = TempDir::new("disc-name");
    let place = Place {
        kind: DiscKind::Bluray,
        root: dir.path().join("ไม่มีแผ่น"),
    };
    let (tools, asked) = (tools(), AtomicU32::new(0));
    let cx = Ctx {
        tools: &tools,
        work: dir.path(),
        user_encoders: dir.path(),
        priority: "normal",
        expect: None,
        stop: &|| {
            asked.fetch_add(1, Ordering::SeqCst);
            false
        },
        emit: &|_| {},
    };
    let long = "ก".repeat(300);
    let late = format!("{} ตอนที่ 1: เริ่ม", "ชื่อหนัง".repeat(6));
    for name in [long.as_str(), late.as_str()] {
        let pick = Pick {
            id: 800,
            seconds: 70.0,
            dir: dir.path(),
            name,
        };
        let p = copy(&cx, &place, &pick).unwrap_err();
        assert_eq!(p.title, "คัดลอกจากแผ่นไม่สำเร็จ");
        assert!(p.detail[0].contains("ชื่อ"), "{p:?}");
    }
    assert_eq!(asked.into_inner(), 0, "ยังไม่ได้เริ่มเครื่องมือ");
    assert!(listing(dir.path()).is_empty());
}
