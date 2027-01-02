//! เทสของ fetch_net.rs คำสั่งที่ส่งให้ curl กับหน้าเว็บที่มีไบต์เสีย (BUGS ข้อ 1534) · ไม่ต่อเน็ต
use super::*;

fn ask(proxy: &'static str) -> Ask<'static> {
    Ask {
        url: "https://a.test/[1]{2}.jpg",
        proxy,
        ua: APP_UA,
        secs: 15,
        cap: PAGE_CAP,
    }
}
fn words(cmd: &Command) -> Vec<String> {
    cmd.get_args()
        .map(|a| a.to_string_lossy().into_owned())
        .collect()
}

/// ไฟล์ตั้งค่า curl ของเครื่องไม่มีผล · มีเพดาน · ลิงก์ที่มีวงเล็บไม่ถูกตีความ
#[test]
fn every_request_ignores_the_users_curl_settings_and_has_a_limit() {
    let got = words(&ask("").curl(&[OsStr::new("-r"), OsStr::new("0-9")], true));
    assert_eq!(
        got.first().map(String::as_str),
        Some("-q"),
        "-q ต้องเป็นตัวแรก"
    );
    assert_eq!(
        got.last().map(String::as_str),
        Some("https://a.test/[1]{2}.jpg")
    );
    for pair in [
        ["--max-filesize", "8000000"],
        ["--max-time", "15"],
        ["-r", "0-9"],
        ["--doh-url", DOH_URL],
    ] {
        assert!(got.windows(2).any(|w| w == pair), "{pair:?} {got:?}");
    }
    assert!(got.iter().any(|a| a == "--globoff"));
    assert!(!got.iter().any(|a| a == "--proxy"));
    let via = words(&ask(" http://p:1 ").curl(&[], false));
    assert!(via.windows(2).any(|w| w == ["--proxy", "http://p:1"]));
    assert!(APP_UA.ends_with(env!("CARGO_PKG_VERSION")));
}

/// ทุกการขอผ่านคำสั่งเดียว ไม่มีใครประกอบ curl เอง
#[test]
fn curl_is_put_together_in_one_place() {
    let src = include_str!("fetch_net.rs");
    assert_eq!(src.matches("Command::new(").count(), 1);
}

/// ไบต์เสียตัวเดียวไม่ทิ้งทั้งหน้า · หน้าที่ไม่ได้เขียนด้วย UTF-8 ไม่รับ
#[test]
fn one_bad_byte_does_not_lose_the_page() {
    let mut page = "題名".repeat(200).into_bytes();
    page.push(0xFF);
    let text = readable(page, "https://a.test/").expect("ยังใช้ได้");
    assert!(text.starts_with("題名") && text.ends_with(char::REPLACEMENT_CHARACTER));
    let (euc, _, _) = encoding_rs::EUC_JP.encode("題名と説明");
    assert!(readable(euc.into_owned(), "https://a.test/").is_err());
}

#[test]
fn a_reply_over_the_limit_says_so() {
    let said = classify_net_err("curl: (63) Maximum file size exceeded");
    assert!(said.contains("ใหญ่ผิดปกติ"), "{said}");
}
