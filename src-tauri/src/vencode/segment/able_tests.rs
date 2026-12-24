use super::*;
use crate::scene::SceneJob;
use crate::vencode::source::SubTrack;
use crate::vencode::spec::Borders;
use crate::vencode::testkit::paper;

/// หนังสองชั่วโมง
fn film() -> SourceInfo {
    let mut src = paper();
    src.duration = 7200.0;
    src.subs = vec![SubTrack {
        stream: 3,
        text: false,
        ..SubTrack::default()
    }];
    src
}

fn job(encoder: &str) -> EncodeJob {
    let mut j = EncodeJob::default();
    j.spec.video.encoder = encoder.into();
    j
}

#[test]
fn every_reason_not_to_divide_is_told() {
    let set = |change: fn(&mut EncodeJob)| {
        let mut j = job("x265");
        change(&mut j);
        why_not(&j, &film(), LONG).unwrap_or_default()
    };
    assert_eq!(set(|_| {}), "", "หนังปกติแบ่งได้");
    type Case = (fn(&mut EncodeJob), &'static str);
    let list: [Case; 18] = [
        (|j| j.spec.video.encoder = "vvenc".into(), "H.266 ใน MKV"),
        (
            |j| {
                j.scene = Some(SceneJob::Clip {
                    id: "s1".into(),
                    frames: [0, 9],
                })
            },
            "หน้าฉาก",
        ),
        (|j| j.spec.video.encoder = "copy".into(), "คัดลอกภาพ"),
        (|j| j.spec.video.encoder = "hevc_nvenc".into(), "การ์ดจอ"),
        (|j| j.spec.video.exe = "a".into(), "เพิ่มเอง"),
        (
            |j| j.spec.video.encoder = "prores".into(),
            "ProRes ยังไม่ได้ลอง",
        ),
        (|j| j.spec.container = "raw".into(), "วิดีโอล้วน"),
        (|j| j.spec.video.rate.mode = "bitrate".into(), "บิตเรต"),
        (|j| j.spec.video.rate.mode = "size".into(), "ขนาดไฟล์"),
        (|j| j.spec.picture.filters.scan = "ivtc".into(), "คืนฟิล์ม"),
        (|j| j.spec.picture.filters.scan = "deint".into(), "สลับเส้น"),
        (
            |j| j.spec.picture.filters.noise.kind = "hqdn3d".into(),
            "ลดนอยส์",
        ),
        (|j| j.spec.picture.filters.dedup = true, "ลบเฟรมซ้ำ"),
        (|j| j.burn = Some(Burn::Track { stream: 3 }), "ซับภาพ"),
        (
            |j| {
                j.spec
                    .video
                    .params
                    .insert("force-key-frames".into(), "3".into());
            },
            "force-key-frames",
        ),
        (
            |j| {
                j.spec
                    .video
                    .params
                    .insert("film-grain-table".into(), "a.tbl".into());
            },
            "film-grain-table",
        ),
        (|j| j.spec.video.extra = "-g 240".into(), "พิมพ์เพิ่มเอง"),
        (|j| j.cut = Some([0.0, 200.0]), "สั้น"),
    ];
    for (change, word) in list {
        let why = set(change);
        assert!(why.contains(word), "{word} ได้ {why}");
    }
    let mut uneven = film();
    uneven.video.vfr = true;
    assert_eq!(why_not(&job("x265"), &uneven, LONG).unwrap(), UNEVEN);
}

/// ค่าที่ไม่เกี่ยวกับเวลาหรือเฟรมข้างเคียงไม่ขวาง
#[test]
fn harmless_settings_still_divide() {
    let mut j = job("svt-av1");
    j.spec
        .video
        .params
        .insert("film-grain-table".into(), "iso:800".into());
    // ระดับเกรนของ SVT-AV1 ไม่ใช่ไฟล์เกรนของ x265
    j.spec.video.params.insert("film-grain".into(), "8".into());
    j.spec.video.params.insert("preset".into(), "4".into());
    j.spec.video.rate.mode = "score".into();
    j.spec.picture.filters.noise.kind = "nlmeans".into();
    j.spec.picture.filters.fade_in = 2.0;
    j.crop = Some(Borders::default());
    j.cut = Some([0.0, 3000.0]);
    assert_eq!(why_not(&j, &film(), LONG), None);
}

#[test]
fn the_switch_answers_for_now() {
    let ask = |rule, seconds, kept| {
        let mut j = job("x265");
        j.segments = rule;
        answer(&j, &film(), Known { seconds, kept }, 1)
    };
    let auto = SegmentRule::Auto;
    let told = ask(auto, None, false);
    assert!(
        told.can && !told.on && told.why.contains("ตอนเริ่ม"),
        "{told:?}"
    );
    let told = ask(auto, Some(1800.0), false);
    assert!(
        told.can && !told.on && told.why.contains("หนึ่งชั่วโมง"),
        "{told:?}"
    );
    let told = ask(auto, Some(7200.0), false);
    assert!(
        told.on && told.why.is_empty() && told.together >= 1,
        "{told:?}"
    );
    assert!(ask(auto, Some(1800.0), true).on, "มีท่อนค้างอยู่ ทำต่อเสมอ");
    assert!(ask(SegmentRule::On, None, false).on);
    let off = ask(SegmentRule::Off, Some(7200.0), true);
    assert!(off.can && !off.on && off.why.is_empty());

    let card = answer(&job("hevc_nvenc"), &film(), Known::default(), 1);
    assert_eq!((card.can, card.on, card.together), (false, false, 1));
    assert_eq!(card.why, "การเข้ารหัสด้วยการ์ดจอแบ่งท่อนไม่ได้ จึงทำรวดเดียว");
    let sent = serde_json::to_value(card).unwrap();
    assert!(
        ["can", "on", "why", "together"]
            .iter()
            .all(|k| sent.get(k).is_some())
    );
}

#[test]
fn pieces_stay_between_two_and_five_minutes() {
    assert_eq!(count(239.0, LONG), 1);
    for secs in [240.0, 350.0, 361.0, 539.0, 5400.0, 7200.0] {
        let each = secs / count(secs, LONG) as f64;
        // จุดตัดเลื่อนได้ข้างละไม่เกินสามสิบวินาที
        assert!((120.0..=270.0).contains(&each), "{secs} ท่อนละ {each}");
    }
}

/// คิวทำหลายเรื่องพร้อมกัน แต่ละเรื่องได้ส่วนแบ่งของเครื่อง ไม่ต่ำกว่าหนึ่ง
#[test]
fn several_films_share_the_machine() {
    let (j, src) = (job("x265"), film());
    let v = VideoJob::new(&j, &src).unwrap();
    assert!(together(&v, 1) >= together(&v, 2));
    assert_eq!(together(&v, 8), 1);
    assert_eq!(together(&v, 0), together(&v, 1));
}
