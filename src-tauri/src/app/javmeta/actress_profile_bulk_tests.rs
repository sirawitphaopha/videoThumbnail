//! เทสดึงประวัตินักแสดงทุกคนทีละขั้น (BUGS ข้อ 584.119 · actress_profile_bulk.rs)

use super::actress_profile_bulk::*;

/// หน้าที่ไม่ใช่ minnano-av (ติดด่าน Cloudflare หรือแท็บอื่น) บอกให้ผ่านด่านก่อน ไม่ถือว่าไม่เจอ
#[test]
fn not_minnano_page_is_error() {
    let e = step_of(
        r#"{"html":"","url":"https://challenges.cloudflare.com/x","cands":[]}"#,
        "2026-12-15",
    )
    .err()
    .unwrap_or_default();
    assert!(e.contains("Cloudflare"), "{e}");
}

/// หน้าผลค้นหาที่เจอหลายคน ส่งรายชื่อกลับให้เลือก · พาไปคนที่ชื่อตรงคนเดียวแล้วบอก hop · ไม่เจอใครบอก none
#[test]
fn search_page_kinds() {
    let many = step_of(
        r#"{"html":"","url":"https://www.minnano-av.com/search_result.php","cands":[{"name":"甘宮みゆ","url":"https://www.minnano-av.com/actress354890.html"},{"name":"深雪しおり","url":"https://www.minnano-av.com/actress28521.html"}],"hop":false}"#,
        "2026-12-15",
    );
    assert!(
        many.as_ref()
            .is_ok_and(|s| s.kind == "many" && s.candidates.len() == 2)
    );
    let hop = step_of(
        r#"{"html":"","url":"https://www.minnano-av.com/search_result.php","cands":[{"name":"黒瀬萌衣","url":"u"}],"hop":true}"#,
        "2026-12-15",
    );
    assert!(hop.is_ok_and(|s| s.kind == "hop"));
    let none = step_of(
        r#"{"html":"","url":"https://www.minnano-av.com/search_result.php","cands":[]}"#,
        "2026-12-15",
    );
    assert!(none.is_ok_and(|s| s.kind == "none"));
}

/// ชื่อที่ค้นมีเครื่องหมายคำพูด สคริปต์ยังเป็นสตริง JSON ที่ถูกต้อง ไม่ทำสคริปต์พัง
#[test]
fn step_js_escapes_name() {
    let js = step_js("a\"b'c");
    assert!(js.contains(r#"const want = "a\"b'c";"#), "{js}");
}

/// ชั้นสแกนแทนค่าครบ ชื่อที่มีเครื่องหมายคำพูดไม่ทำโค้ดพัง ถอดแล้วไม่ใส่ใหม่ (BUGS ข้อ 584.205)
#[test]
fn scan_fx_fills_placeholders() {
    let js = scan_fx_js(true, "กำลังอ่านประวัติ A\"B");
    assert!(
        js.contains("const on = true, label = \"กำลังอ่านประวัติ A\\\"B\";"),
        "{js}"
    );
    assert!(!js.contains("__ON__") && !js.contains("__LABEL__"));
    assert!(scan_fx_js(false, "").contains("const on = false"));
}
