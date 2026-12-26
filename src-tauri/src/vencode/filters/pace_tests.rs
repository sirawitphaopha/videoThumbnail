use super::*;

fn tv() -> VideoTrack {
    let rate = Rational {
        num: 30_000,
        den: 1001,
    };
    VideoTrack {
        fps: rate.fps(),
        avg_fps: rate.fps(),
        peak_fps: rate.fps(),
        rate,
        bits: 8,
        chroma: "420".into(),
        ..Default::default()
    }
}

fn set(json: &str) -> PictureFilters {
    serde_json::from_str(json).unwrap()
}

fn rate(json: &str) -> Option<String> {
    Pace::of(&set(json), &tv()).grid.map(|g| g.to_string())
}

#[test]
fn each_filter_knows_its_frame_rate() {
    let r = |j| rate(j).unwrap();
    assert_eq!(r("{}"), "30000/1001");
    assert_eq!(r(r#"{ "scan": "ivtc" }"#), "24000/1001");
    assert_eq!(r(r#"{ "scan": "deint" }"#), "30000/1001");
    assert_eq!(r(r#"{ "scan": "deint", "double": true }"#), "60000/1001");
    assert_eq!(
        r(r#"{ "scan": "ivtc", "double": true }"#),
        "24000/1001",
        "สองเท่าใช้กับแก้สลับเส้นเท่านั้น"
    );
    assert_eq!(r(r#"{ "fps": { "mode": "cfr", "value": "25" } }"#), "25");
    assert_eq!(
        r(r#"{ "fps": { "mode": "smooth", "value": "23.976" } }"#),
        "24000/1001"
    );
    assert_eq!(r(r#"{ "fps": { "mode": "cap", "value": "25" } }"#), "25");
    assert_eq!(
        r(r#"{ "fps": { "mode": "cap", "value": "60" } }"#),
        "30000/1001",
        "ต่ำกว่าเพดานอยู่แล้ว"
    );
    assert_eq!(
        r(r#"{ "scan": "ivtc", "fps": { "mode": "cap", "value": "24" } }"#),
        "24000/1001",
        "เพดานดูหลังคืนฟิล์ม"
    );
    assert_eq!(
        r(r#"{ "fps": { "mode": "cfr", "value": "0/0" } }"#),
        "30000/1001",
        "เขียนไม่ถูกไม่มีผล"
    );
}

/// จำนวนเฟรมที่ตัวตรวจผลยอมรับ ต้องจับได้เมื่อตัวกรองไม่ทำงาน
#[test]
fn expected_frames_catch_a_filter_that_did_nothing() {
    let v = tv();
    let (frames, secs) = (1800, 60.06);
    let range = |j: &str| Pace::of(&set(j), &v).frame_range(&v, Some(frames), secs);
    assert!(range(r#"{ "scan": "ivtc" }"#).contains(&1440));
    assert!(
        !range(r#"{ "scan": "ivtc" }"#).contains(&1800),
        "ไม่ได้ตัดเฟรมซ้ำ"
    );
    let double = range(r#"{ "scan": "deint", "double": true }"#);
    assert!(double.contains(&3600) && !double.contains(&1800));
    let some = range(r#"{ "scan": "deint", "double": true, "onlyMarked": true }"#);
    assert!(
        some.contains(&1800)
            && some.contains(&2500)
            && some.contains(&3600)
            && !some.contains(&4000)
    );
    let film = range(r#"{ "fps": { "mode": "cfr", "value": "25" } }"#);
    assert!(film.contains(&1502) && !film.contains(&1800));
    let fewer = range(r#"{ "dedup": true }"#);
    assert!(
        fewer.contains(&3) && fewer.contains(&1800) && !fewer.contains(&2000),
        "ลบเฟรมซ้ำแล้วเฟรมเกินเดิมไม่ได้"
    );
    assert!(!Pace::of(&set("{}"), &v).changes());
    assert!(!Pace::of(&set(r#"{ "scan": "deint" }"#), &v).changes());
    // หัวไฟล์จดจำนวนเฟรมไว้ผิดเล็กน้อย งานหลายชั่วโมงต้องไม่ถูกทิ้ง
    let off = Pace::of(&set(r#"{ "scan": "ivtc" }"#), &v).frame_range(&v, Some(1700), secs);
    assert!(off.contains(&1440), "{off:?}");
}

/// เฟรมเรตแปรผันต้องคงเวลาเดิม คืนฟิล์มต้องทำให้คงที่ก่อน
#[test]
fn variable_sources_keep_their_own_times() {
    let mut v = tv();
    v.vfr = true;
    let pace = |j: &str| Pace::of(&set(j), &v);
    assert_eq!(pace("{}").grid, None);
    let cap = pace(r#"{ "fps": { "mode": "cap", "value": "25" } }"#);
    assert_eq!((cap.grid, cap.peak, cap.full), (None, 25.0, false));
    assert!(
        frame_rate(&set(r#"{ "fps": { "mode": "cap", "value": "25" } }"#), &v)
            .unwrap()
            .starts_with("select=")
    );
    assert_eq!(
        pace(r#"{ "scan": "ivtc" }"#).grid.unwrap().to_string(),
        "24000/1001"
    );
    assert_eq!(
        scan(&set(r#"{ "scan": "ivtc" }"#), &v, Path::new("x"))[0],
        "fps=fps=30000/1001"
    );
}

/// ค่าเดิมของ decimate ทิ้งเฟรมจริงในฉากเคลื่อนเร็ว ห้ามหลุดกลับไป
#[test]
fn film_never_guesses_scene_changes() {
    for (kind, bits) in [
        ("ivtc", 8),
        ("ivtcAnime", 8),
        ("ivtc", 10),
        ("ivtcAnime", 10),
    ] {
        let mut v = tv();
        v.bits = bits;
        let steps = scan(
            &set(&format!(r#"{{ "scan": "{kind}" }}"#)),
            &v,
            Path::new("x"),
        )
        .join(",");
        assert!(steps.ends_with("dupthresh=100"), "{kind} {bits} {steps}");
        assert_eq!(steps.contains("ppsrc=1"), bits > 8, "{steps}");
        // ค่าที่ยอมให้ต่างจากกรอบคือหนึ่งระดับของ 8 บิต
        assert_eq!(
            steps.contains("undershoot=4:overshoot=4"),
            bits == 10,
            "{steps}"
        );
    }
}

/// ไฟล์ที่ไม่จดลำดับครึ่งภาพ ใช้ลำดับที่วัดได้ · จดแล้วไม่แตะ
#[test]
fn measured_field_order_is_used() {
    let mut v = tv();
    let f = set(r#"{ "scan": "deint" }"#);
    assert_eq!(scan(&f, &v, Path::new("x")).len(), 1);
    v.first_field = "bff";
    assert_eq!(scan(&f, &v, Path::new("x"))[0], "setfield=bff");
    assert!(
        scan(&set("{}"), &v, Path::new("x")).is_empty(),
        "ไม่ได้แก้สลับเส้น ไม่แตะป้าย"
    );
}

/// ภาพ 10 บิตแยกเป็นสองสาย สายที่คัดต้องปล่อยเฟรมเป็นระยะ ไม่งั้นอีกสายกองในแรมตลอดช่วงภาพนิ่ง (BUGS ข้อ 1235)
#[test]
fn still_pictures_do_not_pile_up_in_memory() {
    let mut film = tv();
    let set = set(r#"{ "dedup": true }"#);
    film.bits = 10;
    assert!(dedup(&set, &film).unwrap().contains(":max=24,"));
    film.bits = 8;
    assert!(
        !dedup(&set, &film).unwrap().contains("max="),
        "สายเดียว ไม่มีอะไรกอง"
    );
}
