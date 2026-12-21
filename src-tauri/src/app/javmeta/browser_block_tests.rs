//! เทสป้ายลิงก์ถูกกันของหน้าต่างเว็บ (AUDIT-2026-12-12 ข้อ 76 · BUGS ข้อ 464.7 · browser_block.rs)
use super::*;

fn u(s: &str) -> Url {
    s.parse()
        .unwrap_or_else(|_| Url::parse("about:blank").unwrap_or_else(|_| panic!("url")))
}

#[test]
fn only_http_links_with_host_get_a_banner() {
    let b = blocked_of(&u("https://www.example.com/a?b=1"), "jav-tab-3", false);
    assert_eq!(
        b.as_ref().map(|x| x.host.as_str()),
        Some("example.com"),
        "ตัด www. ออกให้ตรงกับรายชื่อเว็บที่อนุญาต"
    );
    assert_eq!(b.as_ref().map(|x| x.tab.as_str()), Some("jav-tab-3"));
    assert_eq!(b.as_ref().map(|x| x.popup), Some(false));
    assert!(blocked_of(&u("http://ads.example.net/"), "t", true).is_some_and(|x| x.popup));
    assert!(blocked_of(&u("about:blank"), "t", false).is_none());
    assert!(blocked_of(&u("data:text/html,hi"), "t", false).is_none());
    assert!(blocked_of(&u("javascript:alert(1)"), "t", false).is_none());
    assert!(
        blocked_of(&u("ftp://files.example.com/x"), "t", false).is_none(),
        "มีชื่อเว็บแต่ไม่ใช่ http ไม่ขึ้นป้าย"
    );
}

#[test]
fn external_browser_gets_web_links_only() {
    assert!(external_ok("https://www.javlibrary.com/en/").is_ok());
    assert!(external_ok(" http://example.com ").is_ok());
    assert!(
        external_ok("file:///C:/Windows/System32/calc.exe").is_err(),
        "ห้ามส่งไฟล์ในเครื่องให้ตัวเปิด"
    );
    assert!(external_ok("javascript:alert(1)").is_err());
    assert!(external_ok("").is_err());
}

#[test]
fn closing_the_tab_clears_its_banner() {
    *BLOCKED.lock_or_recover() = blocked_of(&u("https://other.example/"), "jav-tab-9", false);
    forget_tab("jav-tab-1");
    assert!(current().is_some(), "ปิดแท็บอื่น ป้ายยังอยู่");
    forget_tab("jav-tab-9");
    assert!(current().is_none());
}
