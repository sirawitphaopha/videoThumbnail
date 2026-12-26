use super::*;
use crate::vencode::codecs;

/// อาร์กิวเมนต์ของค่าชุดหนึ่ง
fn args(codec: &Codec, set: &BTreeMap<String, String>, more: &[(&str, &str)]) -> Vec<String> {
    let mut line = Line::default();
    add(&mut line, codec, set, more, &|name| name.to_string());
    line.words()
}

fn codec(id: &str) -> &'static Codec {
    codecs::find(id).unwrap()
}

fn p(list: &[(&str, &str)]) -> BTreeMap<String, String> {
    list.iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

/// ไฟล์ค่าต้องอ่านได้ครบทุกตัวเข้ารหัส ไม่งั้นทุกค่าขึ้นว่าไม่รู้จัก
#[test]
fn every_sheet_is_readable() {
    for (id, least) in [
        ("x264", 100),
        ("x265", 180),
        ("svt-av1", 90),
        ("aom", 120),
        ("rav1e", 20),
        ("vvenc", 200),
    ] {
        let n = ROUTES[id].len();
        assert!(n > least, "{id} อ่านได้แค่ {n} ค่า");
    }
}

#[test]
fn values_go_the_way_the_sheet_says() {
    let x265 = args(
        codec("x265"),
        &p(&[
            ("preset", "slow"),
            ("aq-mode", "3"),
            ("deblock", "-1:-1"),
            ("sao", "0"),
        ]),
        &[],
    );
    assert_eq!(
        x265,
        [
            "-preset",
            "slow",
            "-x265-params",
            "aq-mode=3:deblock=-1\\:-1:sao=0"
        ]
    );
    let x264 = args(
        codec("x264"),
        &p(&[("level", "4.1"), ("tune", "film")]),
        &[],
    );
    assert_eq!(
        x264,
        ["-level:v", "4.1", "-tune", "film"],
        "ไม่มีค่าในช่องรวมก็ไม่ใส่ช่องเปล่า"
    );
    let svt = args(codec("svt-av1"), &p(&[("preset", "4"), ("tune", "0")]), &[]);
    assert_eq!(
        svt,
        ["-preset", "4", "-svtav1-params", "tune=0"],
        "tune ของ SVT-AV1 เป็นเลข ffmpeg ไม่มีตัวเลือกนี้"
    );
    for (id, name) in [("aom", "cpu-used"), ("rav1e", "speed"), ("vvenc", "preset")] {
        let fast = args(codec(id), &p(&[(name, "5")]), &[]);
        assert_eq!(fast, [format!("-{name}"), "5".into()], "{id}");
    }
    // rav1e ใน ffmpeg ใช้ชื่ออีกแบบ ส่งชื่อเดิมแล้วข้ามไปเงียบ ๆ (BUGS ข้อ 1076)
    let rav1e = args(
        codec("rav1e"),
        &p(&[("keyint", "120"), ("tile-rows", "2"), ("quantizer", "80")]),
        &[],
    );
    assert_eq!(
        rav1e,
        [
            "-rav1e-params",
            "key_frame_interval=120:quantizer=80:tile_rows=2"
        ]
    );
    let slow_first = args(codec("x264"), &p(&[("slow-firstpass", "1")]), &[]);
    assert_eq!(slow_first, ["-fastfirstpass", "0"]);
    assert!(args(codec("x264"), &p(&[("slow-firstpass", "0")]), &[]).is_empty());
    let nv = args(
        codec("hevc_nvenc"),
        &p(&[("preset", "p7"), ("spatial-aq", "1")]),
        &[],
    );
    assert_eq!(nv, ["-preset", "p7", "-spatial-aq", "1"]);
    let exact = args(codec("x265"), &p(&[]), &[("lossless", "1")]);
    assert_eq!(exact, ["-x265-params", "lossless=1"]);
}

#[test]
fn unusable_values_are_named_with_a_reason() {
    let bad = refused(
        codec("x265"),
        &p(&[
            ("ctu-info", "1"),
            ("qpfile", "a"),
            ("nosuch", "1"),
            ("aq-mode", "3"),
            ("output-depth", "8"),
        ]),
    );
    let names: Vec<&str> = bad.iter().map(|b| b.0.as_str()).collect();
    assert_eq!(names, ["ctu-info", "nosuch", "output-depth", "qpfile"]);
    assert!(bad[0].1.contains("ค้าง"), "{}", bad[0].1);
    assert_eq!(refused(codec("aom"), &p(&[("sframe-mode", "1")])).len(), 1);
    // ตัวเข้ารหัสที่ชื่อค่าคือชื่อตัวเลือกของ ffmpeg ต้องแอบใส่ตัวเลือกอื่นไม่ได้
    let sneaky = refused(
        codec("vp9"),
        &p(&[("vf", "x"), ("i", "x"), ("a b", "x"), ("row-mt", "1")]),
    );
    assert_eq!(sneaky.len(), 3, "{sneaky:?}");
}

#[test]
fn typed_extra_cannot_add_a_second_output() {
    assert_eq!(split_extra("").unwrap(), Vec::<String>::new());
    assert_eq!(
        split_extra("-g 240  -metadata 'a=ข ค' -bf -1").unwrap(),
        ["-g", "240", "-metadata", "a=ข ค", "-bf", "-1"]
    );
    for bad in [
        "out.mkv",
        "-g 240 D:\\หนัง.mkv",
        "-i a.mkv",
        "-vf scale=1:1",
        "-y",
        "-g \"240",
    ] {
        assert!(split_extra(bad).is_err(), "{bad}");
    }
}

/// ใส่ป้ายสตรีมต่อท้ายหรือใช้อีกชื่อ ก็ทับช่องบนจอไม่ได้ (AUDIT encode ข้อ 34)
#[test]
fn typed_extra_cannot_replace_what_the_screen_sets() {
    let why = |text: &str| split_extra(text).unwrap_err();
    for text in [
        "-crf:v 10",
        "-b:v:0 5M",
        "-c:v:0 libx265",
        "-filter:v null",
        "-r:v 30",
    ] {
        assert!(why(text).contains("โปรแกรมตั้งให้เอง"), "{text}");
    }
    assert!(why("-vframes 100").contains("ไม่เต็มเรื่อง"));
    assert!(why("-frames:v 100").contains("ไม่เต็มเรื่อง"));
    assert!(why("-fs 100M").contains("ไม่เต็มเรื่อง"));
    assert!(why("-s 1280x720").contains("ย่อขนาด"));
    for text in ["-cq 10", "-q:v 2", "-qp 20", "-global_quality 20"] {
        assert!(why(text).contains("คุณภาพ"), "{text}");
    }
    assert!(why("-maxrate 5M").contains("เพดานบิตเรต"));
    // ชื่อที่ขึ้นต้นเหมือนกันแต่เป็นคนละตัวเลือก และค่าติดลบที่มีเครื่องหมาย : ยังใช้ได้
    for text in [
        "-bf 3",
        "-refs 4",
        "-sc_threshold 40",
        "-qmin 5",
        "-deblock -1:-1",
    ] {
        assert!(split_extra(text).is_ok(), "{text}");
    }
}
