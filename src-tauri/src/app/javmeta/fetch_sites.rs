//! ตัวดึงหน้าเว็บสี่เว็บหลัก MGStage JavDB JavBus JavLibrary แยกจาก fetch.rs ให้ไฟล์นั้นไม่เกินเส้นเตือน 450 บรรทัด
//! (BUGS ข้อ 584.130 แตะ fetch.rs เพิ่มตัวเลือกดึงทีละเว็บ · กฎขนาดไฟล์ BUGS ข้อ 173) · ทำงานเหมือนเดิมทุกบรรทัด
//! ห้ามใช้ unsafe / unwrap / expect

use super::JavMeta;
use super::fetch::{BROWSER_UA, checked_code, http_get_opts, url_part};
use super::fetch_html::{
    parse_javdb_detail, parse_javdb_search, parse_javlibrary_detail, parse_javlibrary_search,
    parse_mgstage_detail,
};
use super::fetch_javbus::parse_javbus_detail;

pub(super) fn fetch_mgstage(code: &str, movie_id: &str, proxy: &str) -> Result<JavMeta, String> {
    let url = format!(
        "https://www.mgstage.com/product/product_detail/{}/",
        url_part(code)
    );
    match http_get_opts(&url, proxy, Some("adc=1"), BROWSER_UA) {
        // หน้าที่ได้ต้องเป็นรหัสที่ขอ เว็บพาไปหน้าอื่นไม่บันทึกข้อมูลขยะ (AUDIT-2026-12-12 ข้อ 33 · BUGS ข้อ 450.6)
        Ok(html) => parse_mgstage_detail(&html, movie_id, code)
            .and_then(|m| checked_code(m, code, "MGStage")),
        Err(e) if e.contains("403") => Err("MGStage บล็อก IP นอกญี่ปุ่น (ตั้ง Proxy ญี่ปุ่นในตั้งค่าได้)".into()),
        Err(e) => Err(e),
    }
}

/// cookie มาจาก webcookie::cookie_for คุกกี้ตั้งต้นของเว็บรวมกับคุกกี้ Cloudflare ที่จดจากหน้าต่างเว็บ (AUDIT-2026-12-12 ข้อ 71)
pub(super) fn fetch_javdb(
    code: &str,
    movie_id: &str,
    proxy: &str,
    cookie: &str,
) -> Result<JavMeta, String> {
    let search_url = format!(
        "https://javdb.com/search?q={}&f=all&locale=en",
        url_part(code)
    );
    let search_html = http_get_opts(&search_url, proxy, Some(cookie), BROWSER_UA)?;
    let path =
        parse_javdb_search(&search_html, code).ok_or_else(|| format!("ไม่พบรหัส {code} บน JavDB"))?;
    let detail_url = format!("https://javdb.com{path}?locale=en");
    let detail_html = http_get_opts(&detail_url, proxy, Some(cookie), BROWSER_UA)?;
    parse_javdb_detail(&detail_html, movie_id, code)
}

pub(super) fn fetch_javbus(
    code: &str,
    movie_id: &str,
    proxy: &str,
    cookie: &str,
) -> Result<JavMeta, String> {
    let url = format!("https://www.javbus.com/{}", url_part(code));
    let html = http_get_opts(&url, proxy, Some(cookie), BROWSER_UA)?;
    parse_javbus_detail(&html, movie_id, code)
}

pub(super) fn fetch_javlibrary(
    code: &str,
    movie_id: &str,
    proxy: &str,
    cookie: &str,
) -> Result<JavMeta, String> {
    let url = format!(
        "https://www.javlibrary.com/en/vl_searchbyid.php?keyword={}",
        url_part(code)
    );
    let html = http_get_opts(&url, proxy, Some(cookie), BROWSER_UA)?;
    if html.contains("Just a moment") || html.contains("cf-challenge") {
        return Err(
            "JavLibrary ติด Cloudflare เปิดเว็บนี้ในหน้าต่างเว็บผ่านด่านครั้งหนึ่ง ตัวดึงจะใช้คุกกี้นั้นต่อ".into(),
        );
    }
    if html.contains("video_title") {
        return parse_javlibrary_detail(&html, movie_id, code);
    }
    let path = parse_javlibrary_search(&html, code)
        .ok_or_else(|| format!("ไม่พบรหัส {code} บน JavLibrary"))?;
    let detail_url = format!("https://www.javlibrary.com/en{path}");
    let detail_html = http_get_opts(&detail_url, proxy, Some(cookie), BROWSER_UA)?;
    parse_javlibrary_detail(&detail_html, movie_id, code)
}
