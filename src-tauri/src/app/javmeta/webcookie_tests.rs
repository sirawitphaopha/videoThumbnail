//! เทสคุกกี้ Cloudflare จากหน้าต่างเว็บให้ตัวดึง (AUDIT-2026-12-12 ข้อ 71 · BUGS ข้อ 464.2 · webcookie.rs)
use super::*;

fn kv(p: &[(&str, &str)]) -> Vec<(String, String)> {
    p.iter()
        .map(|(a, b)| (a.to_string(), b.to_string()))
        .collect()
}

#[test]
fn only_saves_after_cloudflare_passed() {
    assert!(has_cf(&kv(&[("over18", "18"), ("cf_clearance", "abc")])));
    assert!(has_cf(&kv(&[("__cf_bm", "x")])));
    assert!(
        !has_cf(&kv(&[("over18", "18"), ("PHPSESSID", "s")])),
        "ยังไม่ผ่านด่าน ไม่จด"
    );
    assert!(!has_cf(&kv(&[("cf_clearance", "")])), "ค่าว่างไม่นับ");
}

#[test]
fn header_skips_values_that_break_http() {
    assert_eq!(
        header_of(&kv(&[("over18", "1"), ("cf_clearance", "x.y-z")])),
        "over18=1; cf_clearance=x.y-z"
    );
    assert_eq!(
        header_of(&kv(&[
            ("bad;name", "1"),
            ("over18", "2"),
            ("cf_clearance", "v\r\nHost: x")
        ])),
        "over18=2",
        "ชื่อหรือค่าที่มี ; หรือขึ้นบรรทัดทิ้ง"
    );
}

#[test]
fn site_cookie_joins_fetcher_default() {
    assert_eq!(
        merge_header("over18=18", "cf_clearance=abc; __cf_bm=d"),
        "over18=18; cf_clearance=abc; __cf_bm=d"
    );
    assert_eq!(
        merge_header("over18=18", "over18=1; cf_clearance=abc"),
        "over18=1; cf_clearance=abc",
        "ชื่อซ้ำใช้ของหน้าต่างเว็บ"
    );
    assert_eq!(
        merge_header("existmag=mag", ""),
        "existmag=mag",
        "ไม่มีคุกกี้ที่จด ได้ค่าตั้งต้นเดิม"
    );
}

#[test]
fn site_key_ignores_www_and_case() {
    assert_eq!(site_of("www.JavLibrary.com"), "javlibrary.com");
    assert_eq!(site_of("javdb.com"), "javdb.com");
}

/// ข้อ 537 ชื่อเว็บตัวใหญ่ตัด www. ได้ · ชื่อคุกกี้ซ้ำเก็บตัวล่าสุด · __cf_bm อย่างเดียวไม่ทับ cf_clearance · หัวว่างไม่ทับ
#[test]
fn cookie_host_dupes_and_clearance_kept() {
    use super::{header_of, should_replace, site_of};
    assert_eq!(site_of("WWW.JavDB.com"), "javdb.com");
    assert_eq!(site_of(" www.javbus.com "), "javbus.com");
    let p = |n: &str, v: &str| (n.to_string(), v.to_string());
    assert_eq!(
        header_of(&[p("over18", "1"), p("cf_clearance", "x"), p("over18", "2")]),
        "over18=2; cf_clearance=x"
    );
    assert!(
        !should_replace(Some("cf_clearance=x; __cf_bm=old"), "__cf_bm=new"),
        "มีแค่ __cf_bm ไม่ทับของที่ผ่านด่านแล้ว"
    );
    assert!(
        should_replace(Some("cf_clearance=x"), "cf_clearance=y; __cf_bm=z"),
        "ได้ cf_clearance ใหม่ ทับได้"
    );
    assert!(should_replace(None, "__cf_bm=z"), "ยังไม่มีของเดิม จดได้");
    assert!(!should_replace(Some("cf_clearance=x"), ""), "หัวว่างไม่ทับ");
}

/// คุกกี้เข้าสู่ระบบกับเว็บที่ตัวดึงไม่ได้ใช้ ไม่อยู่ในไฟล์ ทั้งที่จดใหม่และที่รุ่นก่อนจดไว้ รวมไฟล์สำรอง (AUDIT รอบ 1 ข้อ 107 · BUGS ข้อ 1533)
#[test]
fn login_cookies_never_stay_in_the_file() {
    let seen = [
        ("cf_clearance", "ผ่าน"),
        ("_session_id", "ลับ"),
        ("over18", "1"),
    ];
    assert_eq!(header_of(&kv(&seen)), "cf_clearance=ผ่าน; over18=1");

    let dir = crate::app::testkit::TempDir::new("cookie-tidy");
    let file = dir.path().join("jav_web_cookies.json");
    let saved = |cookie: &str| Saved {
        cookie: cookie.into(),
        at: "เมื่อวาน".into(),
    };
    let old = BTreeMap::from([
        (
            "javdb.com".to_string(),
            saved("cf_clearance=ก; _jdb_session=ลับ1"),
        ),
        ("bank.example".to_string(), saved("__cf_bm=ข; login=ลับ2")),
        ("javbus.com".to_string(), saved("PHPSESSID=ลับ3")),
    ]);
    let raw = serde_json::to_string(&old).unwrap();
    std::fs::write(&file, &raw).unwrap();
    std::fs::write(file.with_extension("json.bak"), &raw).unwrap();
    for _ in 0..2 {
        tidy_file(&file).unwrap();
    }
    let all: BTreeMap<String, Saved> = super::super::jsonfile::read_or_default(&file);
    assert_eq!(
        all,
        [("javdb.com".to_string(), saved("cf_clearance=ก"))].into()
    );
    for left in std::fs::read_dir(dir.path()).unwrap().flatten() {
        let text = std::fs::read_to_string(left.path()).unwrap();
        assert!(!text.contains("ลับ"), "{:?}", left.file_name());
    }
}
