//! เทสแกะข้อมูลจากหน้าเว็บและ JSON ของแต่ละเว็บ หน้าเพี้ยนไม่พัง เรื่องไม่ตรงไม่เอา · แบ่งจาก audit_tests.rs ตามเรื่อง (BUGS ข้อ 748)
use super::fetch_json::parse_fanza_json;
use super::{Actress, JavMeta};

/// FANZA ตอบหลายเรื่อง เอาเรื่องที่รหัสตรง ไม่ใช่เรื่องแรก · ไม่มีเรื่องที่ตรงคืนข้อผิดพลาด (AUDIT-2026-12-12 ข้อ 11 · BUGS ข้อ 443.1)
#[test]
fn fanza_picks_matching_item_not_first() {
    let two = r#"{ "result": { "items": [
        { "content_id": "midv00048", "title": "Other movie" },
        { "content_id": "midv00408", "title": "Right movie" }
    ] } }"#;
    let m = parse_fanza_json(two, "m", "MIDV-408").unwrap_or_else(|e| panic!("{e}"));
    assert_eq!(m.title_orig, "Right movie");
    let none = r#"{ "result": { "items": [ { "content_id": "midv00048", "title": "Other movie" }, { "title": "No id" } ] } }"#;
    let e = parse_fanza_json(none, "m", "MIDV-408")
        .err()
        .unwrap_or_default();
    assert!(e.contains("FANZA ตอบมา 2 เรื่อง"), "{e}");
}

/// หน้า MGStage อ่านรหัสจากแถว 品番 · เว็บพาไปเรื่องอื่นไม่ผ่านตัวเช็กรหัส (AUDIT-2026-12-12 ข้อ 33 · BUGS ข้อ 450.6)
#[test]
fn mgstage_page_code_is_checked() {
    use super::fetch::checked_code;
    use super::fetch_html::parse_mgstage_detail;
    let page = |code: &str| {
        format!(
            "<h1 class=\"tag\">タイトル</h1><table class=\"detail_data\"><tr><th>出演：</th><td><a>女優</a></td></tr><tr><th>品番：</th><td>{code}</td></tr></table>"
        )
    };
    let ok = parse_mgstage_detail(&page("259LUXU-1234"), "m", "259LUXU-1234")
        .expect("อ่านหน้า MGStage ได้");
    assert_eq!(ok.code, "259LUXU-1234");
    assert!(checked_code(ok, "259LUXU-1234", "MGStage").is_ok());
    // อ่านได้จริงและได้รหัสของหน้านั้น ตัวเช็กรหัสจึงปฏิเสธเพราะรหัสไม่ตรง ไม่ใช่เพราะอ่านพังได้รหัสว่าง (Gemini ชี้ BUGS ข้อ 523)
    let other = parse_mgstage_detail(&page("259LUXU-1000"), "m", "259LUXU-1234")
        .expect("อ่านหน้า MGStage ที่พาไปเรื่องอื่นได้");
    assert_eq!(other.code, "259LUXU-1000");
    assert!(
        checked_code(other, "259LUXU-1234", "MGStage").is_err(),
        "เว็บพาไปเรื่องอื่น"
    );
}

/// เรื่องที่ยังไม่ออกหรือยังไม่มีนักแสดงไม่จำลงแคช · วันที่วันนี้ถูกรูปแบบ (AUDIT-2026-12-12 ข้อ 37 · BUGS ข้อ 450.10)
#[test]
fn incomplete_meta_is_not_cached() {
    use super::fetch::{cache_ok, today_ymd};
    let a = vec![Actress {
        name: "A".into(),
        ..Default::default()
    }];
    let full = JavMeta {
        release_date: "2024-07-02".into(),
        actresses: a.clone(),
        ..Default::default()
    };
    assert!(cache_ok(&full, "2026-12-12"));
    assert!(
        !cache_ok(
            &JavMeta {
                release_date: "2027-01-10".into(),
                ..full.clone()
            },
            "2026-12-12"
        ),
        "ยังไม่ออก"
    );
    assert!(
        !cache_ok(
            &JavMeta {
                release_date: String::new(),
                ..full.clone()
            },
            "2026-12-12"
        ),
        "ไม่มีวันออก"
    );
    assert!(
        !cache_ok(
            &JavMeta {
                actresses: vec![],
                ..full
            },
            "2026-12-12"
        ),
        "ยังไม่มีนักแสดง"
    );
    let t = today_ymd();
    assert!(
        t.len() == 10 && t.as_bytes()[4] == b'-' && t.as_str() > "2024-01-01",
        "{t}"
    );
}

/// ข้อ 527 รหัสที่ต่อเข้าลิงก์ถูกเข้ารหัส วรรคกับอักขระพิเศษไม่ทำให้ curl พัง · รหัสปกติไม่เปลี่ยน
#[test]
fn url_part_encodes_spaces_and_specials() {
    use super::fetch::url_part;
    assert_eq!(url_part("SSIS-001"), "SSIS-001");
    assert_eq!(url_part("FC2 PPV 123456"), "FC2%20PPV%20123456");
    assert_eq!(url_part("A&B=C?#"), "A%26B%3DC%3F%23");
    assert_eq!(url_part("松"), "%E6%9D%BE");
}

/// ข้อ 538 ลิงก์เปิดหน้าต่างเว็บเข้ารหัสรหัสที่มีวรรค
#[test]
fn web_window_site_url_encodes_code() {
    use super::webview::site_url;
    assert_eq!(
        site_url("javdb", "fc2 ppv 123")
            .map(|x| x.0)
            .ok()
            .as_deref(),
        Some("https://javdb.com/search?q=FC2%20PPV%20123&f=all&locale=en")
    );
    assert_eq!(
        site_url("javbus", "SSIS-001").map(|x| x.0).ok().as_deref(),
        Some("https://www.javbus.com/SSIS-001")
    );
    assert!(site_url("javbus", "  ").is_err());
}

/// ข้อ 553 ตัดข้อความญี่ปุ่นยาวไม่พัง · HTML เพี้ยน <th</th>> ไม่พัง · ตารางอ่านถึง </table> · ชื่อนักแสดงไม่ซ้ำ
#[test]
fn html_parsers_survive_utf8_and_broken_tags() {
    use super::fetch_html::{
        parse_javdb_detail, parse_javdb_search, parse_mgstage_detail, slice_up_to,
    };
    assert_eq!(slice_up_to("あいう", 4), "あ", "ไม่ตัดกลางตัว");
    assert_eq!(slice_up_to("ab", 10), "ab");
    let jp = "あ".repeat(500);
    // ไม่มี </a> เลย ตัดที่ 1200 ไบต์ซึ่งตกกลางตัว
    let search = format!(r#"<div class="movie-list"><a href="/v/xx" {jp}"#);
    let _ = parse_javdb_search(&search, "ABC-001");
    // ปกไม่มี src ไล่หา <img ใน 800 ไบต์ถัดไปซึ่งตกกลางตัว
    let detail = format!(
        r#"<div class="video-detail"><div class="video-cover">{jp}<img src="x.jpg"></div>"#
    );
    let _ = parse_javdb_detail(&detail, "m", "ABC-001");
    let broken = r#"<table class="detail_data"><th</th>><td>x</td></table>"#;
    let _ = parse_mgstage_detail(broken, "m", "ABC-001");
    let html = r##"<h1 class="tag">題名</h1><table class="detail_data"><tr><th>品番：</th><td>ABC-001</td></tr><tr><th>出演：</th><td><a href="#">女優A</a><a href="#">女優A</a></td></tr></table><table><tr><th>品番：</th><td>ZZZ-999</td></tr></table>"##;
    let m = parse_mgstage_detail(html, "m", "ABC-001")
        .ok()
        .unwrap_or_default();
    assert_eq!(m.code, "ABC-001", "ตารางท้ายหน้าไม่เขียนทับรหัส");
    assert_eq!(m.actresses.len(), 1, "ชื่อซ้ำไม่เพิ่มสองคน");
}

/// ข้อ 555 JavBus HTML เพี้ยน <p</p>> ไม่พัง · ปกลิงก์ // · ชื่อนักแสดงในกล่อง genre ไม่ปนแท็ก · ช่องแรกชนะ
#[test]
fn javbus_broken_p_cover_and_star_genre() {
    use super::fetch_javbus::parse_javbus_detail;
    let html = r##"<h3>ABC-001 題名</h3><a class="bigImage" href="//cdn.example/a.jpg"><img></a><div class="col-md-3 info"><p</p>><pre>x</pre><p><span>製作商:</span> <a href="/studio/1">メーカー甲</a></p><p><span class="genre"><a href="/genre/1">巨乳</a></span><span class="genre"><a href="/star/9">女優A</a></span></p><p><span>製作商:</span> <a href="/studio/2">メーカー乙</a></p></div>"##;
    let m = parse_javbus_detail(html, "m", "ABC-001")
        .ok()
        .unwrap_or_default();
    assert_eq!(m.cover_url, "https://cdn.example/a.jpg");
    assert_eq!(m.tags, vec!["巨乳".to_string()], "ลิงก์ /star/ ไม่ปนแท็ก");
    assert_eq!(m.studio, "メーカー甲", "ช่องท้ายหน้าไม่เขียนทับ");
}

/// ข้อ 556 JavLibrary ค้นข้อความญี่ปุ่นยาวไม่พัง · #video_jacket_img ใน <style> ไม่ทำให้ปกว่าง · ลิงก์ / เดี่ยว · วันที่ทับ
#[test]
fn javlibrary_utf8_style_cover_and_date() {
    use super::fetch_javlibrary::{parse_javlibrary_detail, parse_javlibrary_search};
    let jp = "あ".repeat(400);
    let search = format!(r#"<div class="videos"><a href="./?v=javabc" {jp}"#);
    let _ = parse_javlibrary_search(&search, "ABC-001");
    let html = r#"<style>#video_jacket_img{width:1px}</style><div id="video_title"><h3><a href="/?v=javabc">ABC-001 題名</a></h3></div><img id="video_jacket_img" src="/img/abc001pl.jpg"><div id="video_id"><td class="text">ABC-001</td></div><div id="video_date"><td class="text">2021/02/18</td></tr>"#;
    let m = parse_javlibrary_detail(html, "m", "ABC-001")
        .ok()
        .unwrap_or_default();
    assert_eq!(m.cover_url, "https://www.javlibrary.com/img/abc001pl.jpg");
    assert_eq!(m.release_date, "2021-02-18");
}

/// ข้อ 558 r18.dev รูป nowprinting ไม่เก็บ ลิงก์ // เติม https: ชื่อซ้ำไม่เพิ่ม · FANZA volume ตัวเลข ruby ฮิระงะนะไม่ลงโรมาจิ
#[test]
fn json_sources_thumbs_volume_and_ruby() {
    use super::fetch_json::{parse_fanza_json, parse_r18dev_json, r18_thumb};
    assert_eq!(r18_thumb("nowprinting.gif"), "");
    assert_eq!(
        r18_thumb("//pics.dmm.co.jp/mono/actjpgs/a.jpg"),
        "https://pics.dmm.co.jp/mono/actjpgs/a.jpg"
    );
    assert_eq!(
        r18_thumb("a.jpg"),
        "https://pics.dmm.co.jp/mono/actjpgs/a.jpg"
    );
    let r = r#"{"dvd_id":"ABC-001","release_date":"2021/02/18 10:00","actresses":[{"name_romaji":"Aoi Rena","image_url":"nowprinting.gif"},{"name_romaji":"Aoi Rena"}]}"#;
    let m = parse_r18dev_json(r, "m", "ABC-001")
        .ok()
        .unwrap_or_default();
    assert_eq!(m.actresses.len(), 1, "ชื่อซ้ำไม่เพิ่ม");
    assert_eq!(m.actresses[0].thumb, "");
    assert_eq!(m.release_date, "2021-02-18");
    let f = r#"{"result":{"items":[{"content_id":"abc00001","title":"題名","date":"2021-02-18 10:00:00","volume":147,"iteminfo":{"actress":[{"name":"葵れな","ruby":"あおいれな"},{"name":"葵れな","ruby":"あおいれな"}]}}]}}"#;
    let g = parse_fanza_json(f, "m", " ABC-001 ")
        .ok()
        .unwrap_or_default();
    assert_eq!(g.runtime, "147", "volume ตัวเลข");
    assert_eq!(g.code, "ABC-001");
    assert_eq!(g.actresses.len(), 1);
    assert_eq!(
        (
            g.actresses[0].kanji.as_str(),
            g.actresses[0].romaji.as_str()
        ),
        ("葵れな", ""),
        "ฮิระงะนะไม่ลงโรมาจิ"
    );
}

/// ข้อ 584.24 ป้าย debut จากคำว่า Debut ทั้งคำหรือ デビュー · Debutante ไม่ใช่
#[test]
fn debut_tag_from_name() {
    use crate::media::javname::parse_name;
    let has = |n: &str| parse_name(n).tags.iter().any(|x| x == "debut");
    assert!(has("CAWB-022 Leading To Her Secret AV Debut- Sh.mp4"));
    assert!(has("CAWB-018 Makes Her AV Debut..mp4"));
    assert!(has("MIDV-001 新人 AVデビュー.mp4"));
    assert!(
        !has("SSIS-001 The Debutante Ball.mp4"),
        "Debutante ไม่ใช่คำว่า Debut"
    );
    assert!(!has("SSIS-001 Story.mp4"));
}

/// ปก MGStage หน้าจริงมีคำ link_magnify กับ enlarge_image ในสคริปต์ก่อนแท็กรูป · ไล่จนเจอแท็กจริง ไม่มีแท็กใช้ og:image
/// (BUGS ข้อ 584.176 ผ่าน VPN ญี่ปุ่นได้หน้า 200GANA-2814 แต่ปกว่าง)
#[test]
fn mgstage_cover_skips_script_and_uses_og_image() {
    use super::fetch_html::parse_mgstage_detail;
    let body = "<table class=\"detail_data\"><tr><th>品番：</th><td>200GANA-2814</td></tr></table>";
    let script = "<script>$('#sample-photo a, a.link_magnify').lightBox(); $(\"img.enlarge_image\").bind(\"click\");</script>";
    let og = "<meta property=\"og:image\" content=\"https://image.mgstage.com/images/nanpatv/200gana/2814/pb_e_200gana-2814.jpg\">";
    let only_og = format!("<html><head>{og}</head>{script}<h1 class=\"tag\">x</h1>{body}</html>");
    let m = parse_mgstage_detail(&only_og, "m", "200GANA-2814").unwrap_or_default();
    assert_eq!(
        m.cover_url,
        "https://image.mgstage.com/images/nanpatv/200gana/2814/pb_e_200gana-2814.jpg"
    );
    let with_tag = format!(
        "<html><head>{og}</head>{script}<h1 class=\"tag\">x</h1><a class=\"link_magnify\" href=\"https://image.mgstage.com/big.jpg\"><img></a>{body}</html>"
    );
    assert_eq!(
        parse_mgstage_detail(&with_tag, "m", "200GANA-2814")
            .unwrap_or_default()
            .cover_url,
        "https://image.mgstage.com/big.jpg"
    );
}
