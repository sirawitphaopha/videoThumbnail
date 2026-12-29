//! เทสลำดับเว็บที่ลองตามชนิดรหัส (BUGS ข้อ 471.3) · ไม่ออกเน็ต
use super::*;

#[test]
fn first_sites_by_code_kind() {
    assert_eq!(first_site_names("fc2", "FC2-PPV-4700001"), vec!["FC2"]);
    assert_eq!(
        first_site_names("uncensored", "010123-001"),
        vec!["Caribbeancom"]
    );
    assert_eq!(first_site_names("uncensored", "010123_001"), vec!["1Pondo"]);
    assert_eq!(first_site_names("uncensored", "N1000"), vec!["Tokyo-Hot"]);
    assert_eq!(first_site_names("uncensored", "k0456"), vec!["Tokyo-Hot"]);
    assert_eq!(
        first_site_names("uncensored", "HEYDOUGA-4030-1594"),
        vec!["Heydouga"]
    );
    assert!(first_site_names("uncensored", "HEYZO-1234").is_empty());
    assert!(first_site_names("uncensored", "0101230-01").is_empty());
    assert!(first_site_names("standard", "SSIS-001").is_empty());
    assert!(first_site_names("standard", "010123-001").is_empty());
}

#[test]
fn late_sites_by_code_kind() {
    // libredmm ของรหัสค่ายทั่วไปขึ้นไปอยู่ต่อจาก FANZA แล้ว (BUGS ข้อ 986.3)
    assert_eq!(
        late_site_names("standard", true),
        vec!["Jav321", "DLgetchu", "av-wiki"]
    );
    // ไม่มีรหัสภายในข้าม Jav321
    assert_eq!(
        late_site_names("standard", false),
        vec!["DLgetchu", "av-wiki"]
    );
    assert_eq!(late_site_names("fc2", true), vec!["libredmm"]);
    // หนังสมัครเล่นของ MGStage ลอง av-wiki (BUGS ข้อ 584.131)
    assert_eq!(late_site_names("mgs", false), vec!["av-wiki"]);
    assert_eq!(
        late_site_names("uncensored", false),
        vec!["AVEntertainment"]
    );
    assert_eq!(late_site_names("mgs", true), vec!["av-wiki"]);
    let cids = vec!["ssis00001".to_string()];
    assert_eq!(
        late_sources(
            "standard",
            "SSIS-001",
            "m",
            "",
            &cids,
            &std::sync::Mutex::default()
        )
        .iter()
        .map(|(n, _)| *n)
        .collect::<Vec<_>>(),
        vec!["Jav321", "DLgetchu", "av-wiki"]
    );
    assert_eq!(
        late_sources(
            "uncensored",
            "HEYZO-1234",
            "m",
            "",
            &[],
            &std::sync::Mutex::default()
        )
        .iter()
        .map(|(n, _)| *n)
        .collect::<Vec<_>>(),
        vec!["AVEntertainment"]
    );
}

/// ข้อ 529 libredmm รอสองครั้งแล้วได้ให้ถามรหัสอื่น ต้องได้ถามรหัสนั้นจริง · รอเกินสองครั้งบอกว่ายังไม่เสร็จ · ถามรหัสอื่นครั้งเดียว
#[test]
fn libre_ask_retries_new_code_after_pending() {
    use super::libre_ask;
    let found = r#"{"movie":{"normalized_id":"ABC-001","title":"T"}}"#;
    let script = |answers: Vec<&'static str>| {
        let mut it = answers.into_iter();
        let mut asked: Vec<String> = vec![];
        let mut fetch = move |ask: &str| {
            asked.push(ask.to_string());
            it.next()
                .map(str::to_string)
                .ok_or_else(|| format!("ถามเกิน {asked:?}"))
        };
        libre_ask("ABC-001", "m", &mut fetch, &|| {})
    };
    let pend = r#"{"err":"processing"}"#;
    let works = r#"{"works":[{"code":"ABC-001~2","preferred":true}]}"#;
    let r = script(vec![pend, pend, works, found]);
    assert!(
        r.is_ok() || r.as_ref().is_err_and(|e| !e.contains("ถามเกิน")),
        "ต้องได้ถามรหัสใหม่หลังรอสองครั้ง {r:?}"
    );
    let r = script(vec![pend, pend, pend]);
    assert!(r.is_err_and(|e| e.contains("ยังเตรียมข้อมูลไม่เสร็จ")));
    let r = script(vec![works, works]);
    assert!(r.is_err_and(|e| e.contains("ไม่มีเรื่อง")), "ถามรหัสอื่นได้ครั้งเดียว");
}

/// libredmm บอกให้ถามรหัสเดิมซ้ำ จบเลยรอบเดียว ไม่ถามซ้ำเปล่า (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn libre_ask_same_code_retry_stops() {
    let mut asked = 0;
    let mut fetch = |_: &str| {
        asked += 1;
        Ok(r#"{"works":[{"code":"abc-001","preferred":true}]}"#.to_string())
    };
    let r = super::libre_ask("ABC-001", "m", &mut fetch, &|| {});
    assert!(r.is_err_and(|e| e.contains("ไม่มีเรื่อง")));
    assert_eq!(asked, 1, "ถามครั้งเดียว");
}
