//! เทสของหน้าต่างเว็บแบบเบราว์เซอร์ (BUGS ข้อ 394.6 · browser.rs)
use super::*;
use crate::app::javmeta::browser_cmd::typed_url;

#[test]
fn typed_url_adds_https_and_rejects_other_schemes() {
    assert_eq!(
        typed_url("javlibrary.com/en/")
            .map(|u| u.to_string())
            .ok()
            .as_deref(),
        Some("https://javlibrary.com/en/")
    );
    assert_eq!(
        typed_url(" https://www.javbus.com/ABF-387 ")
            .map(|u| u.to_string())
            .ok()
            .as_deref(),
        Some("https://www.javbus.com/ABF-387")
    );
    assert!(typed_url("").is_err());
    assert!(typed_url("file:///C:/Windows").is_err());
    assert!(typed_url("javascript:alert(1)").is_err());
    // ข้อ 541 อ่านลิงก์อย่างเดียวไม่จดอนุญาต จดหลังเปิดได้จริง (allow_typed) · about เปิดได้เฉพาะหน้าเปล่า
    assert!(typed_url("about:blank").is_ok());
    assert!(typed_url("about://other").is_err());
    assert!(typed_url("about:config").is_err());
}

#[test]
fn host_rule_matches_subdomains_only() {
    assert!(host_ok("www.javbus.com", "javbus.com"));
    assert!(host_ok("javbus.com", "javbus.com"));
    assert!(!host_ok("evil-javbus.com", "javbus.com"));
    assert!(!host_ok("javbus.com", ""));
}

/// เปิดเว็บที่สองจากรหัสแล้ว เว็บแรกยังอยู่ในชุดที่อนุญาต (AUDIT-2026-12-12 ข้อ 28 · BUGS ข้อ 450.1)
#[test]
fn opened_sites_stay_allowed_as_a_set() {
    allow_host("www.javbus.com");
    allow_host("javdb.com");
    allow_host("javbus.com");
    let t = TABS.lock_or_recover();
    assert!(
        t.allowed.iter().any(|h| h == "javbus.com") && t.allowed.iter().any(|h| h == "javdb.com")
    );
    assert_eq!(
        t.allowed.iter().filter(|h| *h == "javbus.com").count(),
        1,
        "ไม่ซ้ำ"
    );
}

/// ข้อ 541 ลิงก์ ftp ไม่ผ่านแม้ชื่อเว็บตรง · อนุญาตเว็บตัวใหญ่มี www.
#[test]
fn nav_ok_rejects_ftp_and_allow_host_lowercases() {
    use super::{TABS, allow_host, nav_ok};
    let ftp: tauri::Url = "ftp://javdb.com/x".parse().expect("ลิงก์ ftp อ่านได้");
    assert!(!nav_ok(&ftp));
    allow_host("WWW.ExampleAllow.com");
    assert!(
        TABS.lock_or_recover()
            .allowed
            .iter()
            .any(|h| h == "exampleallow.com")
    );
}

/// งานดึงหาแท็บของตัวเองเจอ งานที่ยังไม่มีแท็บและงานว่างไม่ไปจับแท็บอื่น (BUGS ข้อ 968)
#[test]
fn job_label_finds_own_tab_only() {
    let t = |l: &str, j: &str| TabInfo {
        label: l.into(),
        title: String::new(),
        url: String::new(),
        loading: false,
        job: j.into(),
    };
    let list = vec![
        t("jav-tab-1", ""),
        t("jav-tab-2", "javlibrary"),
        t("jav-tab-3", "minnano"),
    ];
    assert_eq!(job_label(&list, "minnano").as_deref(), Some("jav-tab-3"));
    assert_eq!(job_label(&list, "javlibrary").as_deref(), Some("jav-tab-2"));
    assert_eq!(job_label(&list, "javbus"), None);
    assert_eq!(job_label(&list, ""), None, "งานว่างต้องไม่ไปจับแท็บทั่วไป");
}
