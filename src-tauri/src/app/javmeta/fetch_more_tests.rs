//! เทสลำดับเว็บที่ลองตามชนิดรหัส (BUGS ข้อ 471.3) · ไม่ออกเน็ต
use super::*;

#[test]
fn first_sites_by_code_kind() {
    assert_eq!(first_site_names("fc2", "FC2-PPV-4700001"), vec!["FC2"]);
    assert_eq!(first_site_names("uncensored", "010123-001"), vec!["Caribbeancom"]);
    assert_eq!(first_site_names("uncensored", "010123_001"), vec!["1Pondo"]);
    assert_eq!(first_site_names("uncensored", "N1000"), vec!["Tokyo-Hot"]);
    assert_eq!(first_site_names("uncensored", "k0456"), vec!["Tokyo-Hot"]);
    assert!(first_site_names("uncensored", "HEYZO-1234").is_empty());
    assert!(first_site_names("uncensored", "0101230-01").is_empty());
    assert!(first_site_names("standard", "SSIS-001").is_empty());
    assert!(first_site_names("standard", "010123-001").is_empty());
}

#[test]
fn late_sites_by_code_kind() {
    assert_eq!(late_site_names("standard", true), vec!["Jav321", "libredmm", "DLgetchu"]);
    // ไม่มีรหัสภายในข้าม Jav321
    assert_eq!(late_site_names("standard", false), vec!["libredmm", "DLgetchu"]);
    assert_eq!(late_site_names("fc2", true), vec!["libredmm"]);
    assert_eq!(late_site_names("uncensored", false), vec!["AVEntertainment"]);
    assert!(late_site_names("mgs", true).is_empty());
    let cids = vec!["ssis00001".to_string()];
    assert_eq!(late_sources("standard", "SSIS-001", "m", "", &cids).iter().map(|(n, _)| *n).collect::<Vec<_>>(), vec!["Jav321", "libredmm", "DLgetchu"]);
    assert_eq!(late_sources("uncensored", "HEYZO-1234", "m", "", &[]).iter().map(|(n, _)| *n).collect::<Vec<_>>(), vec!["AVEntertainment"]);
}
