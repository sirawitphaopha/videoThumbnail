//! เทสของ webview_html.rs (BUGS ข้อ 931.9)

use super::super::webview_js::TITLE_PREFIX;
use super::*;

#[test]
fn scripts_use_same_prefix_as_title_reader() {
    // ป้ายในสคริปต์ไม่ตรงกับที่ตัวรอผลมองหา คำสั่งจะรอจนหมดเวลาทุกครั้ง
    assert!(START_JS.contains(TITLE_PREFIX));
    assert!(chunk_js(0).contains(TITLE_PREFIX));
    assert!(START_JS.contains("outerHTML"));
}

#[test]
fn chunk_script_starts_at_given_position() {
    let js = chunk_js(4500);
    assert!(js.contains("h.slice(4500, end)"));
    assert!(js.contains(&format!("4500 + {CHUNK}")));
}

#[test]
fn head_with_length_and_url() {
    let h = parse_head(r#"{"len":12345,"url":"https://example.com/x"}"#).unwrap();
    assert_eq!(h.len, 12345);
    assert_eq!(h.url, "https://example.com/x");
}

#[test]
fn empty_page_is_an_error_not_an_empty_result() {
    assert!(parse_head(r#"{"len":0,"url":""}"#).is_err());
}

#[test]
fn page_too_long_is_an_error_not_cut() {
    assert!(parse_head(&format!(r#"{{"len":{},"url":"u"}}"#, MAX_LEN + 1)).is_err());
}

#[test]
fn part_keeps_japanese_text_as_is() {
    let p = parse_part(r#"{"part":"<p>夏目彩春</p>","next":11}"#, 0).unwrap();
    assert_eq!(p.part, "<p>夏目彩春</p>");
    assert_eq!(p.next, 11);
}

#[test]
fn part_that_does_not_move_forward_is_an_error() {
    // ตำแหน่งถัดไปไม่เดินหน้า ลูปจะไม่จบ ต้องคืนข้อผิดพลาด
    assert!(parse_part(r#"{"part":"","next":3000}"#, 3000).is_err());
    assert!(parse_part(r#"{"part":"","next":0}"#, 1500).is_err());
}

#[test]
fn broken_json_is_an_error() {
    assert!(parse_head("ไม่ใช่ json").is_err());
    assert!(parse_part("ไม่ใช่ json", 0).is_err());
}

#[test]
fn chunk_scripts_never_restore_title_on_a_timer() {
    // ตัวตั้งเวลาคืนชื่อหน้าของท่อนก่อน ๆ ทับผลของท่อนถัดไป คำสั่งรอไม่เจอ (ค้างที่ตำแหน่ง 9,000)
    assert!(!START_JS.contains("setTimeout"));
    assert!(!chunk_js(0).contains("setTimeout"));
    assert!(CLEAR_JS.contains("__mkPrev"));
}
