//! เทสปกความละเอียดสูง XCITY av-channel กับตัวอ่านขนาด JPEG (BUGS ข้อ 475.1 475.4)
use super::*;

/// หัวไฟล์ JPEG สมมติ SOI APP0 แล้ว SOF ที่บอกกว้าง สูง
fn jpeg(marker: u8, w: u16, h: u16) -> Vec<u8> {
    let mut b = vec![0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10];
    b.extend_from_slice(&[0u8; 14]);
    b.extend_from_slice(&[0xFF, 0xC4, 0x00, 0x04, 0x00, 0x00]);
    b.extend_from_slice(&[0xFF, marker, 0x00, 0x11, 0x08]);
    b.extend_from_slice(&h.to_be_bytes());
    b.extend_from_slice(&w.to_be_bytes());
    b.extend_from_slice(&[0x03, 0x01, 0x22, 0x00]);
    b
}

#[test]
fn jpeg_size_reads_sof() {
    assert_eq!(jpeg_size(&jpeg(0xC0, 1600, 1080)), Some((1600, 1080)));
    assert_eq!(jpeg_size(&jpeg(0xC2, 800, 538)), Some((800, 538)));
    // DHT (C4) ไม่ใช่ช่องขนาด ต้องข้ามไปเจอ SOF
    assert_eq!(jpeg_size(&jpeg(0xC1, 1280, 900)), Some((1280, 900)));
    assert_eq!(jpeg_size(b"\x89PNG\r\n"), None);
    assert_eq!(jpeg_size(&jpeg(0xC0, 1600, 1080)[..20]), None);
}

#[test]
fn label_number_and_keywords() {
    assert_eq!(
        label_number("STAR-835"),
        Some(("STAR".into(), "835".into()))
    );
    assert_eq!(
        label_number("kmds00078"),
        Some(("KMDS".into(), "00078".into()))
    );
    assert_eq!(label_number("010123-001"), None);
    assert_eq!(label_number("FC2-PPV-1"), None);
    assert_eq!(avch_keywords("KMDS", "78"), vec!["KMDS-78", "KMDS-00078"]);
    assert_eq!(avch_keywords("ABCDE", "12345"), vec!["ABCDE-12345"]);
}

const XC_LIST: &str = r#"<a href="/avod/detail/?id=888">ranking outside</a><div id="searchResult"><a href="/avod/detail/?id=118151">a</a><a href="/avod/detail/?id=118151">b</a><a href="/avod/detail/?id=2">c</a><a href="/avod/detail/?id=3">d</a><a href="/avod/detail/?id=4">e</a></div><a href="/avod/detail/?id=999">outside</a>"#;
const XC_PAGE: &str = r#"<span id="hinban">STAR835</span><img src="//faws.xcity.jp/package/medium/image/maker/sod/star835/f_1.jpg"><a href="//faws.xcity.jp/package-b/large/image/maker/sod/star835/b_1.jpg">"#;

#[test]
fn xcity_links_and_spread() {
    assert_eq!(
        xcity_search_url("STAR", "835"),
        "https://xcity.jp/result/?q=STAR835&num=30"
    );
    assert_eq!(
        xcity_detail_links(XC_LIST),
        vec![
            "https://xcity.jp/avod/detail/?id=118151",
            "https://xcity.jp/avod/detail/?id=2",
            "https://xcity.jp/avod/detail/?id=3"
        ]
    );
    assert!(xcity_detail_links("<div>no result box</div>").is_empty());
    assert_eq!(
        xcity_spread(XC_PAGE, "STAR", "835").as_deref(),
        Some("https://fs.xcity.jp/imgsrc/image/maker/sod/star835/b_1.jpg")
    );
    // เลขสินค้าไม่ตรงไม่เอารูป
    assert_eq!(xcity_spread(XC_PAGE, "STAR", "836"), None);
    assert_eq!(
        xcity_spread(&XC_PAGE.replace("b_1.jpg", "b_1"), "STAR", "835").as_deref(),
        Some("https://faws.xcity.jp/package-b/large/image/maker/sod/star835/b_1")
    );
}

#[test]
fn avchannel_site_id_and_cover() {
    let page = r#"<a href="/c/KMDS-00079/">x</a><a href="/c/KMDS-00078/">y</a>"#;
    assert_eq!(
        avch_site_id(page, "KMDS", "78").as_deref(),
        Some("KMDS-00078")
    );
    assert_eq!(avch_site_id(page, "KMDS", "80"), None);
    assert_eq!(
        avch_cover("KMDS-00078"),
        "https://img2.av-channel.com/pict/K/KMDS-00078/P/pac_a.jpg"
    );
}

/// ข้อ 552 กล่องผลค้นหามีกล่องย่อยซ้อน · เจอ SOS ก่อน SOF คืนว่าง · ลิงก์รูปมี ?v=1
#[test]
fn hires_nested_div_sos_and_query() {
    let html = r#"<div id="searchResult"><div class="a"><div><a href="/avod/detail/?id=11">a</a></div></div><div><a href="/avod/detail/?id=22">b</a></div><a href="/avod/detail/?id=33">c</a></div>"#;
    assert_eq!(xcity_detail_links(html).len(), 3, "กล่องย่อยซ้อนไม่ตัดลิงก์");
    let mut b = vec![0xFF, 0xD8, 0xFF, 0xDA, 0x00, 0x08];
    b.extend(jpeg(0xC0, 800, 538).into_iter().skip(2));
    assert_eq!(jpeg_size(&b), None, "เจอข้อมูลภาพก่อนขนาด เลิก");
    let page = r#"<span id="hinban">STAR835</span><a href="//faws.xcity.jp/package-b/large/image/maker/sod/star835/b_1.jpg?v=1">"#;
    assert_eq!(
        xcity_spread(page, "star", "835").as_deref(),
        Some("https://fs.xcity.jp/imgsrc/image/maker/sod/star835/b_1.jpg")
    );
    assert_eq!(
        avch_cover(" kmds-00078 "),
        "https://img2.av-channel.com/pict/K/KMDS-00078/P/pac_a.jpg"
    );
}

/// ข้อ 738 ลิงก์ปกปกติของ FANZA เปลี่ยนเป็นที่เก็บรูปใหญ่ · เว็บอื่นกับปกเล็กไม่แตะ
#[test]
fn fanza_big_maps_both_shelves() {
    assert_eq!(
        fanza_big("https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001pl.jpg?v=1").as_deref(),
        Some("https://awsimgsrc.dmm.co.jp/pics_dig/digital/video/ssis00001/ssis00001pl.jpg")
    );
    assert_eq!(
        fanza_big("http://pics.dmm.co.jp/mono/movie/adult/1start290/1start290pl.jpg").as_deref(),
        Some("https://awsimgsrc.dmm.co.jp/pics_dig/mono/movie/1start290/1start290pl.jpg")
    );
    assert_eq!(
        fanza_big("https://pics.dmm.co.jp/digital/video/a/aps.jpg"),
        None
    );
    assert_eq!(fanza_big("https://c0.jdbstatic.com/covers/a/apl.jpg"), None);
}

/// ข้อ 738.2 ขนาดจริงที่เว็บตอบ ปกทั้งกล่องใช้ได้ หน้าปกแนวตั้งกับรูป 800 จุดไม่เอา
#[test]
fn only_wide_spreads_count_as_hires() {
    assert!(
        is_big_spread((3557, 2521)) && is_big_spread((2184, 1468)) && is_big_spread((1280, 860))
    );
    assert!(!is_big_spread((1778, 2522)) && !is_big_spread((800, 537)));
}

/// ถามเว็บจริงครบสามที่ · ออกเน็ต จึงรันเฉพาะตอนสั่ง `cargo test hires_live -- --ignored` (BUGS ข้อ 738.2)
#[test]
#[ignore = "ออกเน็ตไปถามเว็บจริง"]
fn hires_live_sites_still_answer() {
    let known = "https://pics.dmm.co.jp/digital/video/1start00290/1start00290pl.jpg";
    let start = hires_covers("START-290", &[known], "", &[], true);
    assert_eq!(
        start.iter().map(|x| x.0).collect::<Vec<_>>(),
        ["FANZA รูปใหญ่", "av-channel"],
        "{start:?}"
    );
    let star = hires_covers(
        "STAR-835",
        &["https://pics.dmm.co.jp/digital/video/1star00835/1star00835pl.jpg"],
        "",
        &[],
        true,
    );
    assert_eq!(
        star.iter().map(|x| x.0).collect::<Vec<_>>(),
        ["XCITY"],
        "{star:?}"
    );
}

/// ถามเว็บไม่ได้ต้องบอกว่าถามไม่ได้ ไม่ใช่ไม่มีปก · บางคำค้นถามได้และเจอ ถือว่าเจอ (BUGS ข้อ 1526)
#[test]
fn a_site_that_is_down_is_not_a_site_without_the_cover() {
    let (down, empty) = (
        |_: &str| Err::<String, _>("ล่ม".to_string()),
        |_: &str| Ok::<_, String>(String::new()),
    );
    assert_eq!(from_xcity("ABC", "1", &down), Err("ล่ม".into()));
    assert_eq!(from_xcity("ABC", "1", &empty), Ok(None));
    assert_eq!(from_avch("ABC", "1", &down, &|_| true), Err("ล่ม".into()));
    assert_eq!(from_avch("ABC", "1", &empty, &|_| true), Ok(None));
    let second = |url: &str| {
        if url.contains("00001") {
            Ok("<a href=\"/c/ABC-00001/\">".to_string())
        } else {
            Err("ล่ม".into())
        }
    };
    assert_eq!(
        from_avch("ABC", "1", &second, &|_| true),
        Ok(Some(avch_cover("ABC-00001")))
    );
    assert!(from_avch("ABC", "1", &second, &|_| false).is_err());
}
