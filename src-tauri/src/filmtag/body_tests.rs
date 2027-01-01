use serde_json::json;

use super::*;

fn body(value: serde_json::Value) -> Body {
    serde_json::from_value(value).unwrap()
}

fn mark(id: &str, kind: &str, name: &str, from: f64, to: f64) -> serde_json::Value {
    json!({
        "id": id, "kind": kind, "name": name, "from": from, "to": to,
        "frames": [(from * 24.0) as u32, (to * 24.0) as u32 - 1], "liked": false, "cast": [],
    })
}

fn with(spans: &[serde_json::Value], pins: &[serde_json::Value]) -> Body {
    body(json!({ "spans": spans, "pins": pins, "cuts": null, "done": false }))
}

#[test]
fn poses_never_overlap_but_actions_may() {
    let two = |kind: &str, from: f64| {
        with(
            &[
                mark("a", "pose", "Cowgirl", 10.0, 20.0),
                mark("b", kind, "Lotus", from, 30.0),
            ],
            &[],
        )
        .onto(&Book::default(), 100.0)
    };
    // ช่วงแรกจบที่เฟรมก่อน 20 ช่วงที่สองเริ่มที่ 20 พอดี ชิดกันไม่นับว่าซ้อน
    assert!(two("pose", 20.0).is_ok());
    let why = two("pose", 19.9).unwrap_err();
    assert!(why.contains("Lotus") && why.contains("Cowgirl"), "{why}");
    assert!(two("act", 12.0).is_ok());
}

#[test]
fn saved_in_time_order_with_tidy_names() {
    let book = with(
        &[
            mark("late", "act", "  Kiss  ", 50.0, 60.0),
            mark("early", "pose", " Cowgirl / Leaning Cowgirl /", 1.0, 5.0),
        ],
        &[],
    )
    .onto(&Book::default(), 100.0)
    .unwrap();
    let names: Vec<_> = book.spans.iter().map(|s| s.name.as_str()).collect();
    assert_eq!(names, ["Cowgirl/Leaning Cowgirl", "Kiss"]);
}

#[test]
fn wrong_spans_are_refused_whole() {
    let bad = [
        mark("a", "pose", " / ", 1.0, 2.0),
        mark("a", "pose", "Lotus", 5.0, 5.0),
        mark("a", "pose", "Lotus", 5.0, 200.0),
        mark("", "pose", "Lotus", 5.0, 6.0),
        json!({ "id": "a", "kind": "pose", "name": "Lotus", "from": null, "to": 3.0,
                "frames": [0, 1], "liked": false, "cast": [] }),
    ];
    for one in bad {
        let good = mark("ok", "act", "Kiss", 1.0, 2.0);
        let both = with(&[good, one.clone()], &[]);
        assert!(both.onto(&Book::default(), 100.0).is_err(), "{one}");
    }
    let twice = with(
        &[mark("a", "act", "Kiss", 1.0, 2.0)],
        &[
            json!({ "id": "a", "who": "male", "how": null, "at": 5.0, "frame": 120, "end": null, "liked": false }),
        ],
    );
    assert!(twice.onto(&Book::default(), 100.0).is_err());
}

fn pin(who: &str, at: f64, end: Option<f64>) -> Result<Pin, String> {
    let one = json!({ "id": "p", "who": who, "how": "face", "at": at, "frame": 1, "end": end, "liked": true });
    let book = with(&[], &[one]).onto(&Book::default(), 200.0)?;
    Ok(book.pins.into_iter().next().unwrap())
}

#[test]
fn only_a_man_finishes_somewhere() {
    assert_eq!(pin("male", 90.0, None).unwrap().how, Some(How::Face));
    assert_eq!(pin("swallow", 90.0, None).unwrap().how, None);
    assert!(pin("male", 500.0, None).is_err());
}

#[test]
fn chosen_end_may_come_before_the_pin_but_not_before_the_lead() {
    assert_eq!(pin("male", 90.0, Some(80.0)).unwrap().end, Some(80.0));
    assert_eq!(pin("male", 90.0, Some(30.0)).unwrap().end, None);
    assert_eq!(pin("male", 90.0, Some(900.0)).unwrap().end, None);
}

#[test]
fn cuts_are_sorted_and_inside_the_film() {
    let cuts = json!({ "spans": [], "pins": [], "cuts": [70.0, null, 0.0, 30.0, 30.0, 100.0], "done": true });
    let book = body(cuts).onto(&Book::default(), 100.0).unwrap();
    assert_eq!(book.cuts, Some(vec![30.0, 70.0]));
    assert!(book.done);
}

#[test]
fn unknown_fields_of_a_newer_version_survive() {
    let mut old = with(&[mark("a", "act", "Kiss", 1.0, 2.0)], &[])
        .onto(&Book::default(), 100.0)
        .unwrap();
    old.spans[0].rest.insert("mood".into(), json!("ดี"));
    let moved = with(&[mark("a", "act", "Kiss", 3.0, 4.0)], &[]);
    let next = moved.onto(&old, 100.0).unwrap();
    assert_eq!(next.spans[0].rest["mood"], "ดี");
    assert!((next.spans[0].span.from - 3.0).abs() < 1e-9);
}

/// แท็กจากไฟล์ 30 กับ 60 เฟรมอยู่เล่มเดียวกัน ซ้อนหรือไม่ดูที่เวลา (BUGS ข้อ 1526)
#[test]
fn spans_from_two_frame_rates_are_compared_by_time() {
    let span = |id: &str, from: f64, to: f64, rate: f64| {
        serde_json::json!({ "id": id, "kind": "pose", "name": "Cowgirl", "from": from, "to": to,
            "frames": [(from * rate) as u32, (to * rate) as u32 - 1], "liked": false, "cast": [] })
    };
    let body = |spans: Vec<Value>| -> Body {
        let all = serde_json::json!({ "spans": spans, "pins": [], "cuts": null, "done": false });
        serde_json::from_value(all).unwrap()
    };
    let apart = body(vec![
        span("a", 100.0, 110.0, 60.0),
        span("b", 150.0, 160.0, 30.0),
    ]);
    let book = apart.onto(&Book::default(), 7200.0).unwrap();
    let ids: Vec<&str> = book.spans.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(ids, ["a", "b"]);
    let over = body(vec![
        span("a", 100.0, 160.0, 30.0),
        span("b", 150.0, 170.0, 60.0),
    ]);
    assert!(over.onto(&Book::default(), 7200.0).is_err());
}
