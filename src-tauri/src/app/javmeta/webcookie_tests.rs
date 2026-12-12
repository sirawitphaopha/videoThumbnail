//! เทสคุกกี้ Cloudflare จากหน้าต่างเว็บให้ตัวดึง (AUDIT-2026-12-12 ข้อ 71 · BUGS ข้อ 464.2 · webcookie.rs)
use super::*;

fn kv(p: &[(&str, &str)]) -> Vec<(String, String)> {
    p.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect()
}

#[test]
fn only_saves_after_cloudflare_passed() {
    assert!(has_cf(&kv(&[("over18", "18"), ("cf_clearance", "abc")])));
    assert!(has_cf(&kv(&[("__cf_bm", "x")])));
    assert!(!has_cf(&kv(&[("over18", "18"), ("PHPSESSID", "s")])), "ยังไม่ผ่านด่าน ไม่จด");
    assert!(!has_cf(&kv(&[("cf_clearance", "")])), "ค่าว่างไม่นับ");
}

#[test]
fn header_skips_values_that_break_http() {
    assert_eq!(header_of(&kv(&[("a", "1"), ("cf_clearance", "x.y-z")])), "a=1; cf_clearance=x.y-z");
    assert_eq!(header_of(&kv(&[("bad;name", "1"), ("ok", "2"), ("evil", "v\r\nHost: x")])), "ok=2", "ชื่อหรือค่าที่มี ; หรือขึ้นบรรทัดทิ้ง");
}

#[test]
fn site_cookie_joins_fetcher_default() {
    assert_eq!(merge_header("over18=18", "cf_clearance=abc; __cf_bm=d"), "over18=18; cf_clearance=abc; __cf_bm=d");
    assert_eq!(merge_header("over18=18", "over18=1; cf_clearance=abc"), "over18=1; cf_clearance=abc", "ชื่อซ้ำใช้ของหน้าต่างเว็บ");
    assert_eq!(merge_header("existmag=mag", ""), "existmag=mag", "ไม่มีคุกกี้ที่จด ได้ค่าตั้งต้นเดิม");
}

#[test]
fn site_key_ignores_www_and_case() {
    assert_eq!(site_of("www.JavLibrary.com"), "javlibrary.com");
    assert_eq!(site_of("javdb.com"), "javdb.com");
}
