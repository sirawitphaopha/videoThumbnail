//! เทสตัวอ่าน libredmm AVEntertainment DLgetchu (BUGS ข้อ 475.1) · ข้อมูลตัวอย่างเลียนโครงหน้าจริงที่ดู 12 ธ.ค. 2569 เนื้อหาสมมติ
use super::*;

const LIBRE: &str = r#"{"movie":{"code":"ABC-001","title":"題名例 女優A","release_date":"2021-02-18","runtime_minutes":147,"description":"説明","cover":{"url":"https://pics.example/abc00001pl.jpg","width":800},"review":{"average":4.22,"count":23},"actresses":[{"id":1,"name":"女優A","ruby":"じょゆうえー","image_url":"https://pics.example/a.jpg"}],"makers":[{"id":1,"name":"メーカー"}],"labels":[{"id":2,"name":"レーベル"}],"series":[],"directors":[{"id":3,"name":"監督"}],"genres":[{"id":1,"name":"ハイビジョン"},{"id":2,"name":"独占配信"},{"id":3,"name":"美少女"}]}}"#;

fn found(r: Result<Libre, String>) -> JavMeta {
    match r {
        Ok(Libre::Found(m)) => *m,
        _ => JavMeta::default(),
    }
}

#[test]
fn libredmm_movie_fields() {
    let m = found(parse_libredmm(LIBRE, "m1", "ABC-001"));
    assert_eq!(m.code, "ABC-001");
    assert_eq!(m.title_orig, "題名例");
    assert_eq!(m.runtime, "147");
    assert_eq!(m.rating, "8.4");
    assert_eq!((m.studio.as_str(), m.label.as_str(), m.director.as_str(), m.series.as_str()), ("メーカー", "レーベル", "監督", ""));
    assert_eq!(m.tags, vec!["美少女"]);
    assert_eq!(m.actresses[0].thumb, "https://pics.example/a.jpg");
    assert_eq!(m.cover_url, "https://pics.example/abc00001pl.jpg");
    assert_eq!(m.source, "libredmm");
    // ความยาวเป็นข้อความก็อ่านได้
    let m2 = found(parse_libredmm(&LIBRE.replace("\"runtime_minutes\":147", "\"runtime_minutes\":\"120\""), "m1", "ABC-001"));
    assert_eq!(m2.runtime, "120");
}

#[test]
fn libredmm_retry_pending_and_missing() {
    let works = r#"{"works":[{"code":"ABC-001~1","preferred":false},{"code":"ABC-001~2","preferred":true}]}"#;
    assert!(matches!(parse_libredmm(works, "m", "ABC-001"), Ok(Libre::Retry(c)) if c == "ABC-001~2"));
    assert!(matches!(parse_libredmm(r#"{"err":"processing"}"#, "m", "ABC-001"), Ok(Libre::Pending)));
    assert!(parse_libredmm(r#"{"title":"Not Found","status":404,"detail":"movie not found"}"#, "m", "ABC-001").is_err());
    assert!(parse_libredmm("nope", "m", "ABC-001").is_err());
}

const AVE_LIST: &str = r#"<a href="https://www.aventertainments.com/ppv/detail?pro=8608&amp;lang=2&amp;v=1">a</a><a href="https://www.aventertainments.com/ppv/detail?pro=8608&amp;lang=2&amp;v=1">b</a><a href="https://www.aventertainments.com/ppv/detail?pro=9001&amp;lang=2&amp;v=1">c</a>"#;
const AVE: &str = r#"<div class="section-title"> <h3>シリーズ例 Vol.1 : 女優乙 </h3> </div> <div class="product-description mt-20"> <p>説明文です</p> </div> <div class="product-info-block-rev mt-20"> <div class="single-info"> <span class="title">商品番号</span> <span class="tag-title">DLSKY-300 </span> </div> <div class="single-info"> <span class="title">主演女優</span> <span class="value"><a href='/ppv/idoldetail?idol=x'>女優乙</a></span> </div> <div class="single-info"> <span class="title">スタジオ</span> <span class="value"><a href='/ppv/studio?studio=1'>スカイハイ</a></span> </div> <div class="single-info"> <span class="title">シリーズ</span> <span class="value"><a href='/ppv/series?series=1'>シリーズ例</a></span> </div> <div class="single-info"> <span class="title">カテゴリ</span> <span class="value-category"> <a href="/ppv/dept?cat=1">コスプレ</a> <a href="/ppv/dept?cat=2">iPhone/iPad対応</a> <a href="/ppv/dept?cat=3">パイズリ</a> </span> </div> <div class="single-info"> <span class="title">発売日 </span> <span class="value">10/28/2014 (配信中)</span> </div> <div class="single-info"> <span class="title">収録時間 </span> <span class="value">2:00:13</span> </div> </div> <div id="PlayerCover" style="display:none;"> <img src="https://imgs02.aventertainments.com/vodimages/xlarge/sky-300.webp" class="img-fluid" /> </div>"#;

#[test]
fn ave_search_detail_and_match() {
    assert_eq!(ave_detail_links(AVE_LIST), vec!["8608", "9001"]);
    assert!(ave_same("DLSKY-300", "SKY-300"));
    assert!(ave_same("DL1pon_020125_001", "020125_001"));
    assert!(!ave_same("DLSKY-300", "SKY-30"));
    assert!(!ave_same("DLSKY-3000", "SKY-300"));
    let m = parse_ave(AVE, "m2", "SKY-300").unwrap_or_default();
    assert_eq!(m.title_orig, "シリーズ例 Vol.1");
    assert_eq!(m.plot, "説明文です");
    assert_eq!(m.actresses.iter().map(|a| a.name.as_str()).collect::<Vec<_>>(), vec!["女優乙"]);
    assert_eq!((m.studio.as_str(), m.series.as_str()), ("スカイハイ", "シリーズ例"));
    assert_eq!(m.tags, vec!["コスプレ", "パイズリ"]);
    assert_eq!(m.release_date, "2014-10-28");
    assert_eq!(m.runtime, "120");
    assert_eq!(m.cover_url, "https://imgs02.aventertainments.com/vodimages/xlarge/sky-300.webp");
    assert_eq!(m.source, "AVEntertainment");
    assert!(parse_ave(AVE, "m2", "SKY-301").is_err());
    assert!(parse_ave("<html>404</html>", "m2", "SKY-300").is_err());
    // เรื่องย่อเป็นขีดสองตัวคือไม่มี
    assert_eq!(parse_ave(&AVE.replace("説明文です", "--"), "m2", "SKY-300").unwrap_or_default().plot, "");
}

const DLG_LIST: &str = r#"<td class="waku_main"><a href="/i/item1111">別の作品</a><a href="https://dl.getchu.com/i/item4045373">【GCOS-012】作品の題名</a></td>"#;
const DLG: &str = r#"<meta property="og:title" content="【GCOS-012】作品の題名"><table><tr><td>配信開始日</td><td>2023/05/01</td></tr><tr><td>収録時間</td><td>部分 ６５分</td></tr><tr><td>作品内容</td><td>説明一<br>説明二</td></tr></table><a href="dojin_circle_detail.php?id=12">サークル名</a><a href="?genre_id=1">ジャンル一</a><a href="?genre_id=2">ジャンル二</a><img src="/data/item_img/4045000/4045373/4045373top.jpg">"#;

#[test]
fn dlgetchu_pick_and_detail() {
    assert_eq!(dlgetchu_pick(DLG_LIST, "GCOS-012").as_deref(), Some("4045373"));
    assert_eq!(dlgetchu_pick(DLG_LIST, "GCOS-013"), None);
    assert_eq!(fw_minutes("部分 ６５分"), "65");
    assert_eq!(fw_minutes("120 分"), "120");
    assert_eq!(fw_minutes("部分だけ"), "");
    let m = parse_dlgetchu(DLG, "m3", "GCOS-012").unwrap_or_default();
    assert_eq!(m.title_orig, "【GCOS-012】作品の題名");
    assert_eq!(m.release_date, "2023-05-01");
    assert_eq!(m.runtime, "65");
    assert_eq!(m.plot, "説明一 説明二");
    assert_eq!(m.studio, "サークル名");
    assert_eq!(m.tags, vec!["ジャンル一", "ジャンル二"]);
    assert_eq!(m.cover_url, "https://dl.getchu.com/data/item_img/4045000/4045373/4045373top.jpg");
    assert!(parse_dlgetchu(DLG, "m3", "GCOS-013").is_err());
}

/// ข้อ 550 รหัสต้องตรงเต็มตัว · 3分の1 ไม่ใช่ความยาว · Processing คือกำลังเตรียม · เลขท้าย AVE ไม่มีเลขติดหน้า
#[test]
fn extra_parsers_tighter_matching() {
    let html = r#"<a href="/i/item1234">ABC-123 題名</a><a href="/i/item5678">ABC-12 題名</a>"#;
    assert_eq!(dlgetchu_pick(html, "ABC-12").as_deref(), Some("5678"), "ABC-12 ไม่ตรงกับ ABC-123");
    assert!(contains_code("ABC-12 2nd", "ABC12"), "ขอบดูจากข้อความจริง");
    assert!(!contains_code("XABC-12", "ABC12"));
    assert!(!contains_code("ABC-123", "ABC12"));
    assert_eq!(fw_minutes("3分の1 収録時間 １２０分"), "120");
    assert_eq!(fw_minutes("0分 収録 95分"), "95", "เลขใช้ไม่ได้ดูตัวถัดไป");
    assert!(matches!(parse_libredmm(r#"{"err":"Processing"}"#, "m", "ABC-001"), Ok(Libre::Pending)));
    assert!(matches!(parse_libredmm(r#"{"detail":"Queued"}"#, "m", "ABC-001"), Ok(Libre::Pending)));
    assert!(!ave_same("9010123001", "010123-001"));
    assert!(ave_same("DL010123001", "010123-001"));
}
