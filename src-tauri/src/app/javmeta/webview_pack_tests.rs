//! เทสของ webview_pack.rs (BUGS ข้อ 987.5)
use super::*;

/// ต่อท่อนครบได้ของเดิม · ท่อนที่มาผิดตำแหน่งหรือว่างไม่ถูกต่อ
#[test]
fn parts_join_in_order() {
    let mut s = String::new();
    add_part(&mut s, r#"{"at":0,"part":"aGVs"}"#).unwrap();
    assert!(
        add_part(&mut s, r#"{"at":0,"part":"aGVs"}"#).is_err(),
        "ท่อนเก่ามาซ้ำ"
    );
    assert!(
        add_part(&mut s, r#"{"at":4,"part":""}"#).is_err(),
        "หน้าเว็บเปลี่ยนแล้ว"
    );
    add_part(&mut s, r#"{"at":4,"part":"bG8="}"#).unwrap();
    assert_eq!(unpack(&s).unwrap(), b"hello");
}

/// แต่ละท่อนสั้นกว่าที่ชื่อหน้ารับได้ รวมป้ายกับวงเล็บ JSON · วัดจากท่อนท้ายสุดที่ตัวเลขตำแหน่งยาวสุด
#[test]
fn part_fits_page_title() {
    let title = format!(
        r#"__MK_JAV__:{{"at":{MAX_LEN},"part":"{}"}}"#,
        "A".repeat(CHUNK)
    );
    assert!(title.len() < 4_000, "ยาว {} ไบต์", title.len());
    assert!(part_js(7_200).contains("slice(7200, 7200 + 3600)"));
}
