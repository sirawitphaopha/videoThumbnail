//! เทสของ mpvwatch.rs (BUGS ข้อ 170 ขั้น 2) · ส่วนที่เล่นจริงต้องลองบนคอม Windows
use super::*;

#[test]
fn image_subs_by_codec() {
    for c in ["hdmv_pgs_subtitle", "dvd_subtitle", "dvb_subtitle"] {
        assert!(image_codec(c), "{c}");
    }
    for c in ["subrip", "ass", "webvtt", "mov_text", ""] {
        assert!(!image_codec(c), "{c}");
    }
}

/// ค่าตั้งการเล่นวิดีโอแปลงเป็นค่า mpv ถูก · ภาษาที่มีอักษรแปลกถูกทิ้ง · ขนาดซับบีบในช่วง · ค่าตั้งต้นตรงกับหน้าแก้ซับ (BUGS ข้อ 256.1)
#[test]
fn watch_prefs_to_mpv_props() {
    let get = |v: &[(&str, String)], k: &str| {
        v.iter()
            .find(|(a, _)| *a == k)
            .map(|(_, b)| b.clone())
            .unwrap_or_default()
    };
    let p = WatchPrefs {
        alang: "jpn,ja".into(),
        slang: "tha,th".into(),
        sub_off: false,
        hwdec: false,
        hdr_pass: true,
        sub_scale: 3.0,
        fill: true,
    };
    let v = prefs_props(&p);
    assert_eq!(get(&v, "alang"), "jpn,ja");
    assert_eq!(get(&v, "slang"), "tha,th");
    assert_eq!(get(&v, "hwdec"), "no");
    assert_eq!(get(&v, "target-colorspace-hint"), "yes");
    assert_eq!(get(&v, "sub-scale"), "2.00");
    assert_eq!(get(&v, "panscan"), "1.0");
    let bad = prefs_props(&WatchPrefs {
        alang: "jpn;quit".into(),
        slang: "TH".into(),
        sub_scale: f64::NAN,
        ..Default::default()
    });
    assert_eq!(get(&bad, "alang"), "");
    assert_eq!(get(&bad, "slang"), "");
    assert_eq!(get(&bad, "sub-scale"), "1.00");
    let d = default_props();
    assert_eq!(get(&d, "hwdec"), "auto-safe", "ค่าตั้งต้นตรงกับ mpvplay load");
    assert_eq!(get(&d, "sub-scale"), "1.00");
    assert_eq!(get(&d, "panscan"), "0.0");
    assert_eq!(get(&v, "sub-auto"), "fuzzy", "หน้าดูหนังโหลดซับข้างไฟล์หนัง");
    assert_eq!(
        get(&d, "sub-auto"),
        "no",
        "หน้าแก้ซับไม่โหลดซับข้างไฟล์ ตรงกับ mpvplay load"
    );
    assert_eq!(
        get(&v, "audio-file-auto"),
        "fuzzy",
        "หน้าดูหนังโหลดไฟล์เสียงแยกข้างไฟล์หนัง"
    );
    assert_eq!(get(&d, "audio-file-auto"), "no");
    // หน้าจอส่งแบบ camelCase
    let j: WatchPrefs =
        serde_json::from_str(r#"{"alang":"eng","subOff":true,"hdrPass":true,"subScale":1.5}"#)
            .unwrap_or_default();
    assert!(
        j.sub_off && j.hdr_pass && j.hwdec && (j.sub_scale - 1.5).abs() < 1e-9,
        "{j:?}"
    );
}

/// เดิมเพดานอยู่ที่ 4 เท่า ปุ่ม 8 กับ 16 เท่าของหน้าติดแท็กกดแล้วหนังเดินแค่ 4 เท่า (BUGS ข้อ 1229)
#[test]
fn sixteen_times_is_really_sixteen() {
    let of = |speed| speed_props(speed).map(|(_, value)| value);
    assert_eq!(of(16.0), ["decoder+vo", "16.00"]);
    assert_eq!(of(99.0), ["decoder+vo", "16.00"]);
    assert_eq!(of(1.5), ["vo", "1.50"], "ความเร็วปกติเห็นครบทุกเฟรมที่ถอดทัน");
    assert_eq!(of(f64::NAN), ["vo", "1.00"]);
}

/// หน้าแก้ซับกับหน้าดูหนังใช้ mpv ตัวเดียวกัน เปิดไฟล์ทุกครั้งต้องล้างค่าที่อีกหน้าตั้งไว้ (BUGS ข้อ 1526)
#[test]
fn nothing_is_left_from_the_other_page() {
    let value = |speed: f64, name: &str| {
        let props = fresh_props(speed);
        props.into_iter().find(|(k, _)| *k == name).map(|(_, v)| v)
    };
    assert_eq!(value(1.0, "sub-delay").as_deref(), Some("0"));
    assert_eq!(value(1.0, "speed").as_deref(), Some("1.00"));
    assert_eq!(value(1.0, "framedrop").as_deref(), Some("vo"));
    assert_eq!(
        value(4.0, "speed").as_deref(),
        Some("4.00"),
        "ความเร็วของหน้าดูหนังกลับมาเอง"
    );
}

/// ซับที่จับคู่ไว้หายหรือเสีย ต้องบอกชื่อ ไฟล์ที่ดียังใส่ได้ (BUGS ข้อ 1534)
#[test]
fn paired_subs_that_cannot_load_are_named() {
    let dir = crate::app::testkit::TempDir::new("watch-subs");
    let at = |name: &str| dir.path().join(name).to_string_lossy().to_string();
    std::fs::write(at("ดี.srt"), b"1").unwrap();
    std::fs::write(at("เสีย.srt"), b"1").unwrap();
    let put = |path: &str| {
        if path.contains("เสีย") {
            return Err("loading failed".to_string());
        }
        Ok(())
    };
    let subs = ["ดี.srt", "เสีย.srt", "หาย.srt"].map(at);
    assert_eq!(lost_subs(&subs, &put), ["เสีย.srt", "หาย.srt"]);
}

/// ภาพนิ่งที่เพิ่งถ่ายเป็นของคำขอที่ซ้อนกันได้ ลบเฉพาะรอบเก่า และไฟล์ที่ยังเขียนไม่ครบห้ามนับว่าเสร็จ (BUGS ข้อ 1534)
#[test]
fn stills_of_a_request_in_flight_stay() {
    let dir = crate::app::testkit::TempDir::new("watch-still");
    let put = |name: &str, body: &[u8]| {
        let path = dir.path().join(name);
        std::fs::write(&path, body).unwrap();
        path
    };
    let (new, old) = (
        put("still-ใหม่.jpg", &[0xFF, 0xD8, 1, 2, 0xFF, 0xD9]),
        put("still-เก่า.jpg", b"1"),
    );
    put("อื่น.jpg", b"1");
    let long_ago = std::time::SystemTime::now() - STILL_LIFE * 2;
    for path in [&old, &dir.path().join("อื่น.jpg")] {
        let file = std::fs::File::options().write(true).open(path).unwrap();
        file.set_modified(long_ago).unwrap();
    }
    assert_eq!(old_stills(dir.path()), [old]);
    assert!(jpg_whole(&new));
    assert!(!jpg_whole(&put("ครึ่ง.jpg", &[0xFF, 0xD8, 1, 2, 3, 4])));
    assert!(!jpg_whole(&put("ว่าง.jpg", b"")));
    assert!(!jpg_whole(&dir.path().join("ไม่มี.jpg")));
}
