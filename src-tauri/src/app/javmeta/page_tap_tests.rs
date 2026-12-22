//! เทสของ page_tap.rs (BUGS ข้อ 987.5)
use super::*;

/// ตัวดึงโหลดหลายหน้า (หน้าค้นหาแล้วหน้าเรื่อง) เก็บหน้าสุดท้าย · นอกช่วงเฝ้าไม่จำอะไร
#[test]
fn keeps_last_page_only_while_watching() {
    seen("https://a.test/before", b"x");
    let (out, page) = watch(|| {
        seen("https://a.test/search", b"list");
        seen("https://a.test/movie", b"movie");
        7
    });
    assert_eq!(out, 7);
    assert_eq!(
        page,
        Some(Page {
            url: "https://a.test/movie".into(),
            bytes: b"movie".to_vec()
        })
    );
    seen("https://a.test/after", b"y");
    let (_, page) = watch(|| ());
    assert_eq!(page, None, "หน้าที่โหลดนอกช่วงเฝ้าไม่หลุดเข้ารอบถัดไป");
}

/// กุญแจ FANZA ของผู้ใช้ไม่ลงไฟล์ · ลิงก์ค้นหาธรรมดาคงไว้ครบ
#[test]
fn user_keys_are_cut_from_url() {
    let (_, page) = watch(|| {
        seen(
            "https://api.dmm.com/affiliate/v3/ItemList?api_id=SECRET&affiliate_id=me-990&keyword=x",
            b"{}",
        );
    });
    let url = page.map(|p| p.url).unwrap_or_default();
    assert_eq!(url, "https://api.dmm.com/affiliate/v3/ItemList");
    let (_, page) = watch(|| seen("https://dl.getchu.com/s.php?search_keyword=A-1", b"x"));
    let url = page.map(|p| p.url).unwrap_or_default();
    assert_eq!(url, "https://dl.getchu.com/s.php?search_keyword=A-1");
}
