use super::*;

fn spec(change: &str) -> AnimSpec {
    let mut all = serde_json::json!({
        "kind": "gif", "from": 10.0, "to": 20.0, "width": 640,
        "fps": { "mode": "half", "value": 0 }, "loop": 0, "speed": 1, "play": "forward",
        "quality": 90, "colors": 256, "dither": "", "motion": 100, "lossy": 100,
        "lossless": false, "bits": 8, "effort": 1,
        "picture": { "short": 0, "aspect": "", "aspectFit": "" },
        "crop": null, "burn": null, "maxKb": 0
    });
    let change: serde_json::Value = serde_json::from_str(change).unwrap();
    for (key, value) in change.as_object().unwrap() {
        all[key] = value.clone();
    }
    serde_json::from_value(all).unwrap()
}

/// ก้อนที่หน้าจอส่งจริง อ่านได้ครบทุกช่อง
#[test]
fn reads_what_the_window_sends() {
    let s = spec(
        r#"{"kind":"avif","fps":{"mode":"own","value":11.988},"loop":3,"play":"bounce","bits":10,"maxKb":2048,
            "crop":{"top":2,"bottom":0,"left":4,"right":0},"burn":{"kind":"track","stream":3}}"#,
    );
    assert_eq!((s.kind, s.rounds, s.play), (Kind::Avif, 3, Play::Bounce));
    assert_eq!((s.fps.mode, s.fps.value), (FpsMode::Own, 11.988));
    assert_eq!((s.bits, s.limit()), (10, Some(2048 * 1024)));
    assert_eq!(s.crop.map(|c| (c.top, c.left)), Some((2, 4)));
    assert_eq!(s.burn, Some(Burn::Track { stream: 3 }));
    assert_eq!(spec("{}").limit(), None);
    assert_eq!(spec("{}").check(), Ok(()));
}

/// เกินเพดานแล้วบอกเพดาน ไม่ขยับให้เงียบ ๆ
#[test]
fn over_the_cap_says_the_cap() {
    for (change, tells) in [
        (r#"{"to":10}"#, "จุดจบ"),
        (r#"{"to":5}"#, "จุดจบ"),
        (r#"{"from":-1}"#, "จุดจบ"),
        (r#"{"speed":9}"#, "0.25 ถึง 4"),
        (r#"{"speed":0}"#, "0.25 ถึง 4"),
        (r#"{"to":75}"#, "60 วินาที"),
        (r#"{"to":45,"play":"bounce"}"#, "70.0"),
        (r#"{"width":8}"#, "16 จุด"),
        (r#"{"quality":0}"#, "1 ถึง 100"),
        (r#"{"quality":101}"#, "1 ถึง 100"),
        (r#"{"colors":1}"#, "2 ถึง 256"),
        (r#"{"colors":257}"#, "2 ถึง 256"),
        (r#"{"dither":"none,drawtext=text=x"}"#, "ไล่สี"),
    ] {
        let why = spec(change).check().expect_err(change);
        assert!(why.contains(tells), "{change} {why}");
    }
    for fine in [
        r#"{"to":70}"#,
        r#"{"to":70.0004}"#,
        r#"{"to":130,"speed":2}"#,
        r#"{"to":40,"play":"bounce"}"#,
        r#"{"dither":"bayer","colors":2}"#,
    ] {
        assert_eq!(spec(fine).check(), Ok(()), "{fine}");
    }
}

/// ไม่ใช่ตัวเลขต้องไม่ผ่าน
#[test]
fn not_a_number_is_refused() {
    let bad = |change: fn(&mut AnimSpec)| {
        let mut s = spec("{}");
        change(&mut s);
        s.check().is_err()
    };
    assert!(bad(|s| s.from = f64::NAN));
    assert!(bad(|s| s.to = f64::INFINITY));
    assert!(bad(|s| s.speed = f64::NAN));
}

#[test]
fn there_and_back_skips_both_ends() {
    let frames = |once| Play::Bounce.frames(once);
    assert_eq!([1, 2, 3, 24].map(frames), [1, 2, 4, 46]);
    assert_eq!((Play::Forward.frames(24), Play::Back.frames(24)), (24, 24));
}

#[test]
fn every_kind_has_a_cap() {
    let caps = limits().unwrap();
    assert_eq!(
        (caps.of(Kind::Gif).fps, caps.of(Kind::Webp).side),
        (50.0, 16_383)
    );
    assert_eq!(caps.of(Kind::Avif).side, 65_536);
}
