use super::*;

/// คำตอบจริงย่อของ CAWD-308 (21 ธ.ค. 2569)
const ONE: &str = r#"{"data":{"ppvContent":{"id":"cawd00308","makerContentId":"CAWD-308","title":"ชื่อเรื่อง","description":"<p>เรื่องย่อ</p>","deliveryStartDate":"2021-12-06T15:00:00Z","makerReleasedAt":"2021-12-06T15:00:00Z","duration":9600,"maker":{"name":"kawaii"},"label":{"name":"kawaii"},"series":null,"directors":[{"name":"ผู้กำกับ"}],"actresses":[{"name":"花詠陽菜","nameRuby":"かえいひな","imageUrl":"https://x/a.jpg"}],"genres":[{"name":"単体作品"},{"name":"美少女"}],"packageImage":{"largeUrl":"https://x/pl.jpg"}}}}"#;

#[test]
fn reads_every_field() {
    let m = parse(ONE, "m1", "cawd-308").unwrap().unwrap();
    assert_eq!(m.code, "CAWD-308");
    assert_eq!(m.movie_id, "m1");
    assert_eq!(m.title_orig, "ชื่อเรื่อง");
    assert_eq!(m.plot, "เรื่องย่อ");
    // 15:00Z วันที่ 6 คือเที่ยงคืนวันที่ 7 เวลาญี่ปุ่น
    assert_eq!(m.release_date, "2021-12-07");
    assert_eq!(m.runtime, "160");
    assert_eq!(
        (m.studio.as_str(), m.label.as_str(), m.series.as_str()),
        ("kawaii", "kawaii", "")
    );
    assert_eq!(m.director, "ผู้กำกับ");
    assert_eq!(m.tags, vec!["単体作品", "美少女"]);
    assert_eq!(m.cover_url, "https://x/pl.jpg");
    // ชื่อเว็บต้องตรงกับรายชื่อที่ตัวรวมผลรู้จัก เดิมเป็นตัวเล็ก ตั้งให้ช่องไหนใช้ FANZA แล้วไม่มีผล (BUGS ข้อ 987.9)
    assert!(crate::app::javmeta::merge::SITES.contains(&m.source.as_str()));
    assert_eq!(m.source, "FANZA");
    let a = &m.actresses[0];
    assert_eq!(
        (
            a.name.as_str(),
            a.kanji.as_str(),
            a.kana.as_str(),
            a.thumb.as_str()
        ),
        ("花詠陽菜", "花詠陽菜", "かえいひな", "https://x/a.jpg")
    );
}

#[test]
fn missing_or_other_title_is_none_not_error() {
    // เรื่องที่ร้านถอดแล้ว ตอบ null (CAWD-309)
    assert!(
        parse(r#"{"data":{"ppvContent":null}}"#, "m", "CAWD-309")
            .unwrap()
            .is_none()
    );
    // ส่งเรื่องอื่นมา ไม่รับ
    assert!(parse(ONE, "m", "CAWD-309").unwrap().is_none());
}

#[test]
fn site_error_and_broken_json_are_errors() {
    assert!(
        parse(r#"{"errors":[{"message":"bad"}]}"#, "m", "A-1")
            .unwrap_err()
            .contains("bad")
    );
    assert!(parse("<html>", "m", "A-1").is_err());
}

#[test]
fn utc_dates_turn_into_japan_days() {
    assert_eq!(jst_day("2021-12-06T15:00:00Z"), "2021-12-07");
    assert_eq!(jst_day("2021-12-06T14:59:00Z"), "2021-12-06");
    assert_eq!(jst_day("2021-12-31T15:00:00Z"), "2022-01-01");
    assert_eq!(jst_day("2024-02-28T20:00:00Z"), "2024-02-29");
    assert_eq!(jst_day("2023-02-28T20:00:00Z"), "2023-03-01");
    // วันที่ธรรมดาไม่แปลง
    assert_eq!(jst_day("2021/12/06"), "2021-12-06");
    assert_eq!(jst_day(""), "");
}

#[test]
fn inner_code_candidates_in_order_without_repeats() {
    assert_eq!(padded("CAWD-44"), "cawd00044");
    assert_eq!(padded("FC2-PPV-12"), "fc2-ppv00012");
    assert_eq!(padded("ABC"), "");
    assert_eq!(padded("ABC-12a"), "");
    let table = vec!["1cawd00044".to_string(), "cawd00044".to_string()];
    assert_eq!(
        candidates("CAWD-044", &table),
        vec!["cawd00044", "1cawd00044"]
    );
    // r18.dev บอกรหัส ลองตรงตัวกับเติมศูนย์ ตัดตัวที่ลองแล้ว
    assert_eq!(from_r18("h_308aoz313z", &[]), vec!["h_308aoz313z"]);
    assert_eq!(from_r18("cawd309", &[]), vec!["cawd309", "cawd00309"]);
    assert_eq!(
        from_r18("cawd00309", &["cawd00309".to_string()]),
        Vec::<String>::new()
    );
}

#[test]
fn blocked_answers_say_turn_on_vpn() {
    assert!(net_hint("The requested URL returned error: 403").contains("VPN"));
    assert!(!net_hint("หาเว็บไม่เจอ").contains("VPN"));
}

#[test]
fn request_body_carries_the_inner_code() {
    let v: Value = serde_json::from_str(&body_of("cawd00309")).unwrap();
    assert_eq!(
        v.pointer("/variables/id").and_then(Value::as_str),
        Some("cawd00309")
    );
    assert!(
        v.get("query")
            .and_then(Value::as_str)
            .unwrap()
            .contains("nameRuby")
    );
}

#[test]
fn not_sold_names_codes_only_when_some_were_tried() {
    assert_eq!(not_sold(&[]), "FANZA ไม่มีเรื่องนี้ในร้านดิจิทัล");
    let tried = ["ssis00001", "ssis001"].map(String::from);
    assert!(not_sold(&tried).ends_with("ลองรหัส ssis00001 ssis001"));
}

/// ช่องทางใหม่ล่ม ต้องไปใช้กุญแจ ไม่ไล่รหัสที่เหลือ · ไม่มีเรื่องในช่องทางใหม่ก็ใช้กุญแจ (BUGS ข้อ 1526)
#[test]
fn the_key_is_used_when_the_new_way_is_down() {
    let film = |site: &str| JavMeta {
        source: site.into(),
        ..Default::default()
    };
    let asked = std::cell::RefCell::new(vec![]);
    let first = || vec!["a".to_string(), "b".into()];
    let more = |tried: &[String]| {
        assert_eq!(tried, ["a", "b"]);
        vec!["c".to_string()]
    };
    let by_key = || Ok(film("กุญแจ"));
    let down = |cid: &str| {
        asked.borrow_mut().push(cid.to_string());
        Err("ล่ม".to_string())
    };
    let none = |cid: &str| {
        asked.borrow_mut().push(cid.to_string());
        Ok(None)
    };
    let source = |r: Result<JavMeta, String>| r.map(|m| m.source);
    assert_eq!(
        source(any_way(&first(), &more, &down, Some(&by_key))),
        Ok("กุญแจ".into())
    );
    assert_eq!(asked.take(), ["a"], "ล่มแล้วไม่ไล่รหัสต่อ");
    assert_eq!(
        source(any_way(&first(), &more, &down, None)),
        Err("ล่ม".into())
    );
    asked.take();
    assert_eq!(
        source(any_way(&first(), &more, &none, Some(&by_key))),
        Ok("กุญแจ".into())
    );
    assert_eq!(asked.take(), ["a", "b", "c"]);
    let why = any_way(&first(), &more, &none, None).unwrap_err();
    assert!(why.contains("a b c"), "{why}");
    let found = |cid: &str| Ok((cid == "c").then(|| film("ใหม่")));
    assert_eq!(
        source(any_way(&first(), &more, &found, None)),
        Ok("ใหม่".into())
    );
}
