//! เทสตัวอ่าน Heydouga · หน้าตัวอย่างเขียนเลียนโครงหน้าจริงที่ดู 29 ธ.ค. 2569 เนื้อหาสมมติ
use super::*;

const PAGE: &str = r#"<html><head><meta property="og:title" content="見本の題名_One &#45; 見本花子">
<meta property="og:url" content="https://www.heydouga.com/moviepages/4030/1594/index.html">
<meta property="og:image" content="https://image.example/contents/4030/1594/player_thumb.webp"></head>
<div id="movie-info" class="mb-4"><ul>
<li class="mb-2"><span>配信日：</span><span>2015-01-01</span></li>
<li><span>主演：</span><span><a href="/s?k=1" title="見本花子">見本花子</a></span></li>
<li>
	<span>提供元：</span>
	<span><a href="/listpages/provider_4030_1.html"
		title="sample-shop"
	>sample-shop</a></span></li>
<li><span>動画再生時間：</span><span>63 分</span></li></ul></div>
<div class="movie-info"><a title="別の作品">別の作品</a></div></html>"#;

#[test]
fn page_address_needs_two_numbers() {
    assert_eq!(
        page_url("HEYDOUGA-4030-1594").as_deref(),
        Some("https://www.heydouga.com/moviepages/4030/1594/index.html")
    );
    assert_eq!(page_url("HEYDOUGA-4030"), None);
    assert_eq!(page_url("HEYDOUGA-4030-../x"), None);
    assert_eq!(page_url("HEYZO-1594"), None);
}

#[test]
fn reads_title_cast_date_and_shop() {
    let m = parse(PAGE, "m1", "HEYDOUGA-4030-1594").expect("หน้าตัวอย่างอ่านได้");
    assert_eq!(m.code, "HEYDOUGA-4030-1594");
    assert_eq!(m.title_orig, "見本の題名_One");
    assert_eq!(m.release_date, "2015-01-01");
    assert_eq!(m.runtime, "63");
    assert_eq!(
        (m.studio.as_str(), m.label.as_str()),
        ("Heydouga", "sample-shop")
    );
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(m.actresses[0].name, "見本花子");
    assert!(m.cover_url.ends_with("/4030/1594/player_thumb.webp"));
}

/// เว็บส่งหน้าอื่นมาแทนเรื่องที่ไม่มี ต้องไม่รับ
#[test]
fn another_film_is_refused() {
    let e = parse(PAGE, "m1", "HEYDOUGA-4030-1595").expect_err("คนละเรื่อง");
    assert!(e.contains("HEYDOUGA-4030-1595"), "{e}");
    assert!(parse("<html></html>", "m1", "HEYDOUGA-4030-1594").is_err());
}
