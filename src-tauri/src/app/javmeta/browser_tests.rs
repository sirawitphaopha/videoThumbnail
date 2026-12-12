//! เทสของหน้าต่างเว็บแบบเบราว์เซอร์ (BUGS ข้อ 394.6 · browser.rs)
use super::*;

#[test]
fn typed_url_adds_https_and_rejects_other_schemes() {
    assert_eq!(typed_url("javlibrary.com/en/").map(|u| u.to_string()).ok().as_deref(), Some("https://javlibrary.com/en/"));
    assert_eq!(typed_url(" https://www.javbus.com/ABF-387 ").map(|u| u.to_string()).ok().as_deref(), Some("https://www.javbus.com/ABF-387"));
    assert!(typed_url("").is_err());
    assert!(typed_url("file:///C:/Windows").is_err());
    assert!(typed_url("javascript:alert(1)").is_err());
    assert!(TABS.lock_or_recover().allowed.iter().any(|h| h == "javlibrary.com"));
}

#[test]
fn host_rule_matches_subdomains_only() {
    assert!(host_ok("www.javbus.com", "javbus.com"));
    assert!(host_ok("javbus.com", "javbus.com"));
    assert!(!host_ok("evil-javbus.com", "javbus.com"));
    assert!(!host_ok("javbus.com", ""));
}
