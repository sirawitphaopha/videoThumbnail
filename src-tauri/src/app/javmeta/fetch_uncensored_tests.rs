//! เทสตัวอ่านเว็บหนังไม่เซ็นเซอร์ (BUGS ข้อ 471.3) · หน้าตัวอย่างเขียนเลียนโครงหน้าจริงที่ดู 12 ธ.ค. 2569 เนื้อหาสมมติ
use super::*;

#[test]
fn mmss_and_date_helpers() {
    assert_eq!(minutes_mmss("47:41"), "48");
    assert_eq!(minutes_mmss("47:12"), "47");
    assert_eq!(minutes_mmss("01:49:08"), "109");
    assert_eq!(minutes_mmss("0:10"), "");
    assert_eq!(date_of_mmddyy("010123-001"), "2023-01-01");
    assert_eq!(date_of_mmddyy("123199-001"), "1999-12-31");
    assert_eq!(date_of_mmddyy("130123-001"), "");
    assert_eq!(date_of_mmddyy("010023-001"), "");
    assert_eq!(date_of_mmddyy("01a123-001"), "");
}

const FC2: &str = r#"<html><head><meta property="og:image" content="https://storage.example/file/1.jpg"><meta name="twitter:title" content="FC2-PPV-4700001 Sample &amp; Title"><meta name="twitter:description" content="FC2-PPV-4700001 Plot line here"></head>
<section><div class="items_article_MainitemThumb"><span><img src="//thumb/1.jpg"><p class="items_article_info">47:41</p></span></div>
<div class="items_article_headerInfo"><h3>Sample <span style="zoom:0.01">**junk</span> &amp; Title</h3><a href="/users/x/" data-article-seller-name>SellerName</a></div>
<section class="items_article_TagArea"><h3>tags</h3><a class="tag tagTag" data-tag="TagA">TagA</a><a class="tag tagTag" data-tag="TagB">TagB</a></section>
<div class="items_article_softDevice"><p>販売日 : 2025/06/08</p></div></section></html>"#;

#[test]
fn fc2_number_is_after_last_dash() {
    assert_eq!(fc2_number("FC2-PPV-4700001"), "4700001");
    assert_eq!(fc2_number("FC2-PPV-123"), "123");
}

#[test]
fn fc2_reads_meta_not_hidden_text() {
    let m = parse_fc2(FC2, "m1", "FC2-PPV-4700001").unwrap_or_default();
    assert_eq!(m.code, "FC2-PPV-4700001");
    assert_eq!(m.title_orig, "Sample & Title");
    assert!(!m.title_orig.contains("junk"));
    assert_eq!(m.plot, "Plot line here");
    assert_eq!(m.release_date, "2025-06-08");
    assert_eq!(m.runtime, "48");
    assert_eq!(m.tags, vec!["TagA", "TagB"]);
    assert_eq!(m.studio, "SellerName");
    assert_eq!(m.cover_url, "https://storage.example/file/1.jpg");
    assert_eq!(m.source, "FC2");
    // เรื่องที่ถูกลบ หน้าไม่มี twitter:title ของรหัสนี้
    assert!(
        parse_fc2(
            "<title>お探しの商品が見つかりませんでした</title>",
            "m1",
            "FC2-PPV-4700001"
        )
        .is_err()
    );
    assert!(parse_fc2(FC2, "m1", "FC2-PPV-4700002").is_err());
}

/// ชื่อเรื่องที่เว็บแปลงรหัสซ้ำสองชั้น ต้องไม่เหลือ &amp; ค้าง (BUGS ข้อ 1037.3)
#[test]
fn fc2_title_encoded_twice() {
    let html = FC2.replace("Sample &amp; Title", "Sample &amp;amp; Title");
    let m = parse_fc2(&html, "m1", "FC2-PPV-4700001").unwrap_or_default();
    assert_eq!(m.title_orig, "Sample & Title");
}

const CARIB: &str = r#"<script>var x = { 'movie_id' : '010123-001' };</script><div class="movie-info section"><div class="heading"><h1 itemprop="name">タイトル例</h1></div>
<p itemprop="description">説明の文章</p><ul>
<li class="movie-spec"><span class="spec-title">出演</span><span class="spec-content"><a class="spec__tag" itemprop="actor" href="/a/1"><span itemprop="name">女優一</span></a> <a class="spec__tag" itemprop="actor" href="/a/2"><span itemprop="name">女優二</span></a></span></li>
<li class="movie-spec"><span class="spec-title">再生時間</span><span class="spec-content"><span itemprop="duration" content="T01H00M19S"> 01:00:19 </span></span></li>
<li class="movie-spec"><span class="spec-title">シリーズ</span><span class="spec-content"><a href="/series/1">シリーズ例</a></span></li>
<li class="movie-spec"><span class="spec-title">タグ</span><span class="spec-content"><a class="spec-item" href="/t1">タグ一</a><a class="spec-item" href="/t2">タグ二</a></span></li>
<li class="movie-spec"><span class="spec-title">ユーザー評価</span><span class="spec-content rating">★★★★</span></li></ul>
<div class="movie-extra">x</div></div>"#;

#[test]
fn carib_reads_spec_list() {
    let m = parse_carib(CARIB, "m2", "010123-001").unwrap_or_default();
    assert_eq!(m.title_orig, "タイトル例");
    assert_eq!(m.plot, "説明の文章");
    assert_eq!(
        m.actresses
            .iter()
            .map(|a| a.kanji.as_str())
            .collect::<Vec<_>>(),
        vec!["女優一", "女優二"]
    );
    assert_eq!(m.runtime, "60");
    assert_eq!(m.series, "シリーズ例");
    assert_eq!(m.tags, vec!["タグ一", "タグ二"]);
    assert_eq!(m.rating, "8.0");
    assert_eq!(m.release_date, "2023-01-01");
    assert_eq!(m.studio, "Caribbeancom");
    assert_eq!(
        m.cover_url,
        "https://www.caribbeancom.com/moviepages/010123-001/images/l_l.jpg"
    );
    assert!(parse_carib(CARIB, "m2", "020223-002").is_err());
    assert!(parse_carib("<html>top page</html>", "m2", "010123-001").is_err());
}

const PON: &str = r#"{"MovieID":"010123_001","Title":"題名","TitleEn":"English Title","ActressesJa":["女優甲"],"ActressesEn":["Kou Joyu"],"Actor":"女優甲","Release":"2023-01-01","Desc":"説明","Duration":3174,"AvgRating":4.5,"Series":"シリーズ","ThumbHigh":"https://www.1pondo.tv/moviepages/010123_001/images/str.jpg","UCNAME":["美脚","VIP","1080p","60fps","フェラ"]}"#;

#[test]
fn d2pass_json_fields_and_site() {
    let m = parse_d2pass_json(PON, "m3", "010123_001", "1Pondo").unwrap_or_default();
    assert_eq!(m.title_orig, "題名");
    assert_eq!(m.title_en, "English Title");
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(
        (
            m.actresses[0].kanji.as_str(),
            m.actresses[0].romaji.as_str()
        ),
        ("女優甲", "Kou Joyu")
    );
    assert_eq!(m.runtime, "52");
    assert_eq!(m.rating, "9.0");
    assert_eq!(m.tags, vec!["美脚", "フェラ"]);
    assert_eq!(m.studio, "1Pondo");
    assert_eq!(m.source, "1Pondo");
    assert_eq!(m.release_date, "2023-01-01");
    // รหัสขีดกลางของ Caribbeancom ไม่ใช่เรื่องนี้
    assert!(parse_d2pass_json(PON, "m3", "010123-001", "1Pondo").is_err());
    assert!(parse_d2pass_json("{}", "m3", "010123_001", "10musume").is_err());
    assert!(parse_d2pass_json("not json", "m3", "010123_001", "10musume").is_err());
}

const TH_LIST: &str = r#"<ul class="list"><li class="detail"><a href="/product/5895/" class="rm"><div class="actor">(作品番号: n0999)</div></a></li><li class="detail"><a href="/product/5896/" class="rm"><img alt="n1000"><div class="title">T</div><div class="actor">(作品番号: n1000)</div></a></li></ul>"#;
const TH_ITEM: &str = r#"<div class="contents"><h2>題名テスト</h2><div class="sentence">一行目<br /><br />二行目</div>
<dl class="info"><dt>出演者</dt><dd><a href="/cast/1/">女優丙</a> </dd><dt>プレイ内容</dt><dd><a href="/p?1">フェラ</a> <a href="/p?2">中出し</a></dd><dt>タグ</dt><dd><a href="/t?1">中出し</a> <a href="/t?2">首輪</a></dd><dt>シリーズ</dt><dd><a href="/s?1">シリーズ乙</a></dd><dt>レーベル</dt><dd><a href="/v?1">東熱</a></dd><dt>配信開始日</dt><dd>2014/11/18</dd><dt>収録時間</dt><dd>01:49:08</dd><dt>作品番号</dt><dd>n1000</dd></dl></div>
<img src="https://my.cdn.tokyo-hot.com/media/5896/jacket/n1000.jpg">"#;

#[test]
fn tokyohot_search_and_detail() {
    assert_eq!(
        parse_tokyohot_search(TH_LIST, "n1000").as_deref(),
        Some("5896")
    );
    assert_eq!(
        parse_tokyohot_search(TH_LIST, "N0999").as_deref(),
        Some("5895")
    );
    assert_eq!(parse_tokyohot_search(TH_LIST, "n1001"), None);
    let m = parse_tokyohot_detail(TH_ITEM, "m4", "n1000").unwrap_or_default();
    assert_eq!(m.title_orig, "題名テスト");
    assert_eq!(m.plot, "一行目\n二行目");
    assert_eq!(
        m.actresses
            .iter()
            .map(|a| a.name.as_str())
            .collect::<Vec<_>>(),
        vec!["女優丙"]
    );
    // แท็กก่อน แล้วเติมประเภทการเล่นที่ยังไม่ซ้ำ
    assert_eq!(m.tags, vec!["中出し", "首輪", "フェラ"]);
    assert_eq!(
        (m.series.as_str(), m.label.as_str()),
        ("シリーズ乙", "東熱")
    );
    assert_eq!(m.release_date, "2014-11-18");
    assert_eq!(m.runtime, "109");
    assert_eq!(
        m.cover_url,
        "https://my.cdn.tokyo-hot.com/media/5896/jacket/n1000.jpg"
    );
    assert_eq!(m.studio, "Tokyo-Hot");
    assert!(parse_tokyohot_detail(TH_ITEM, "m4", "n1001").is_err());
    assert!(
        parse_tokyohot_detail("ただ今サーバーが大変混み合っております", "m4", "n1000").is_err()
    );
}

/// ข้อ 531 เลข FC2 ไม่มีขีด · เลขซ้อนนำหน้า · ความยาวที่มีส่วนพัง · นักแสดง 1Pondo มีแต่ชื่ออังกฤษหรือ Actor หลายคน
#[test]
fn uncensored_edge_cases_from_review() {
    assert_eq!(
        fc2_number("FC2 PPV 4700001"),
        "4700001",
        "เลข 2 จาก FC2 ไม่ติดมา"
    );
    assert_eq!(fc2_number("FC2PPV 4700001"), "4700001");
    assert_eq!(fc2_number("FC2-PPV-4700001"), "4700001");
    assert!(
        parse_fc2(FC2, "m", "FC2-PPV-470000").is_err(),
        "470000 ไม่ตรงกับหน้าของ 4700001"
    );
    assert!(parse_fc2(FC2, "m", "FC2-PPV-4700001").is_ok());
    assert_eq!(
        minutes_mmss("1:xx:30"),
        minutes_of("1:xx:30"),
        "มีส่วนพัง ไม่อ่านเป็น 2 นาที ส่งให้ตัวอ่านทั่วไป"
    );
    assert_ne!(minutes_mmss("1:xx:30"), "2");
    assert_eq!(minutes_mmss("4294967295:00:00"), "", "ค่าล้นไม่พัง");
    let en_only = r#"{"MovieID":"010123_001","Title":"t","ActressesJa":[],"ActressesEn":["Kou Joyu"],"Release":"2023-01-01"}"#;
    let m = parse_d2pass_json(en_only, "m", "010123_001", "1Pondo").expect("อ่านได้");
    assert_eq!(
        m.actresses
            .iter()
            .map(|a| a.romaji.as_str())
            .collect::<Vec<_>>(),
        vec!["Kou Joyu"]
    );
    let actors = r#"{"MovieID":"010123_001","Title":"t","Actor":"女優甲, 女優乙、女優丙","Release":"2023-01-01"}"#;
    let m = parse_d2pass_json(actors, "m", "010123_001", "1Pondo").expect("อ่านได้");
    assert_eq!(m.actresses.len(), 3, "Actor หลายคนแยกเป็นรายคน");
}

const CARIB_EN: &str = r#"<script>var Movie = {"movie_id":"010123-001","movie_seq":"1"}</script>
<div class="movie-info section divider"><div class="heading"><h1 itemprop="name">First Day@@ The Party &amp; More</h1></div>
<ul><li><span class="spec-title">Starring:</span><a itemprop="actor" href="/a"><span itemprop="name">Hanako Sample</span></a></li></ul></div><div class="movie-download section"></div>"#;

/// หน้าอังกฤษเติมชื่อเรื่องกับชื่อโรมัน · คนละเรื่องหรือคนไม่เท่ากันไม่เติม (BUGS ข้อ 1424.3)
#[test]
fn carib_english_fills_title_and_names() {
    let page = CARIB_EN.replace('@', "\u{fffd}");
    let one = |code: &str, n: usize| JavMeta {
        code: code.into(),
        actresses: vec![person("見本花子".into(), String::new()); n],
        ..Default::default()
    };
    let mut m = one("010123-001", 1);
    carib_english(&mut m, &page);
    assert_eq!(m.title_en, "First Day The Party & More");
    assert_eq!(m.actresses[0].romaji, "Hanako Sample");
    assert_eq!(m.actresses[0].kanji, "見本花子");
    let mut other = one("020223-002", 1);
    carib_english(&mut other, &page);
    assert!(other.title_en.is_empty() && other.actresses[0].romaji.is_empty());
    let mut two = one("010123-001", 2);
    carib_english(&mut two, &page);
    assert!(!two.title_en.is_empty() && two.actresses.iter().all(|a| a.romaji.is_empty()));
}
