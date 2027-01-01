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
    assert_eq!(
        (
            m.studio.as_str(),
            m.label.as_str(),
            m.director.as_str(),
            m.series.as_str()
        ),
        ("メーカー", "レーベル", "監督", "")
    );
    assert_eq!(m.tags, vec!["美少女"]);
    assert_eq!(m.actresses[0].thumb, "https://pics.example/a.jpg");
    assert_eq!(m.cover_url, "https://pics.example/abc00001pl.jpg");
    assert_eq!(m.source, "libredmm");
    // ความยาวเป็นข้อความก็อ่านได้
    let m2 = found(parse_libredmm(
        &LIBRE.replace("\"runtime_minutes\":147", "\"runtime_minutes\":\"120\""),
        "m1",
        "ABC-001",
    ));
    assert_eq!(m2.runtime, "120");
}

#[test]
fn libredmm_retry_pending_and_missing() {
    // ตอบเนื้อว่างตอนยังเตรียมข้อมูล นับว่ากำลังเตรียม (BUGS ข้อ 940)
    assert!(matches!(
        parse_libredmm("null", "m", "ABC-001"),
        Ok(Libre::Pending)
    ));
    let works = r#"{"works":[{"code":"ABC-001~1","preferred":false},{"code":"ABC-001~2","preferred":true}]}"#;
    assert!(
        matches!(parse_libredmm(works, "m", "ABC-001"), Ok(Libre::Retry(c)) if c == "ABC-001~2")
    );
    assert!(matches!(
        parse_libredmm(r#"{"err":"processing"}"#, "m", "ABC-001"),
        Ok(Libre::Pending)
    ));
    assert!(
        parse_libredmm(
            r#"{"title":"Not Found","status":404,"detail":"movie not found"}"#,
            "m",
            "ABC-001"
        )
        .is_err()
    );
    assert!(parse_libredmm("nope", "m", "ABC-001").is_err());
}

const AVE_LIST: &str = r#"<a href="https://www.aventertainments.com/ppv/detail?pro=8608&amp;lang=2&amp;v=1">a</a><a href="https://www.aventertainments.com/ppv/detail?pro=8608&amp;lang=2&amp;v=1">b</a><a href="https://www.aventertainments.com/ppv/detail?pro=9001&amp;lang=2&amp;v=1">c</a>"#;
const AVE: &str = r#"<div class="section-title"> <h3>シリーズ例 Vol.1 : 女優乙 </h3> </div> <div class="product-description mt-20"> <p>説明文です</p> </div> <div class="product-info-block-rev mt-20"> <div class="single-info"> <span class="title">商品番号</span> <span class="tag-title">DLSKY-300 </span> </div> <div class="single-info"> <span class="title">主演女優</span> <span class="value"><a href='/ppv/idoldetail?idol=x'>女優乙</a></span> </div> <div class="single-info"> <span class="title">スタジオ</span> <span class="value"><a href='/ppv/studio?studio=1'>スカイハイ</a></span> </div> <div class="single-info"> <span class="title">シリーズ</span> <span class="value"><a href='/ppv/series?series=1'>シリーズ例</a></span> </div> <div class="single-info"> <span class="title">カテゴリ</span> <span class="value-category"> <a href="/ppv/dept?cat=1">コスプレ</a> <a href="/ppv/dept?cat=2">iPhone/iPad対応</a> <a href="/ppv/dept?cat=3">パイズリ</a> </span> </div> <div class="single-info"> <span class="title">発売日 </span> <span class="value">10/28/2014 (配信中)</span> </div> <div class="single-info"> <span class="title">収録時間 </span> <span class="value">2:00:13</span> </div> </div> <div id="PlayerCover" style="display:none;"> <img src="https://imgs02.aventertainments.com/vodimages/xlarge/sky-300.webp" class="img-fluid" /> </div>"#;

#[test]
fn ave_search_detail_and_match() {
    assert_eq!(ave_detail_links(AVE_LIST), vec!["8608", "9001"]);
    assert!(ave_same("DLSKY-300", "SKY-300", None));
    // เลขวันที่ใช้ร่วมกันหลายค่าย ต้องเป็นค่ายที่ชื่อไฟล์บอก (BUGS ข้อ 1518)
    assert!(ave_same("DL1pon_020125_001", "020125_001", Some("1Pondo")));
    assert!(!ave_same(
        "DL1pon_020125_001",
        "020125_001",
        Some("pacopacomama")
    ));
    assert!(!ave_same("DL1pon_020125_001", "020125_001", None));
    assert!(ave_same("DLcarib_020125_001", "020125-001", None));
    assert!(!ave_same("DL1pon_020125_001", "020125-001", None));
    assert!(!ave_same("DLSKY-300", "SKY-30", None));
    assert!(!ave_same("DLSKY-3000", "SKY-300", None));
    let m = parse_ave(AVE, "m2", "SKY-300", None).unwrap_or_default();
    assert_eq!(m.title_orig, "シリーズ例 Vol.1");
    assert_eq!(m.plot, "説明文です");
    assert_eq!(
        m.actresses
            .iter()
            .map(|a| a.name.as_str())
            .collect::<Vec<_>>(),
        vec!["女優乙"]
    );
    assert_eq!(
        (m.studio.as_str(), m.series.as_str()),
        ("スカイハイ", "シリーズ例")
    );
    assert_eq!(m.tags, vec!["コスプレ", "パイズリ"]);
    assert_eq!(m.release_date, "2014-10-28");
    assert_eq!(m.runtime, "120");
    assert_eq!(
        m.cover_url,
        "https://imgs02.aventertainments.com/vodimages/xlarge/sky-300.webp"
    );
    assert_eq!(m.source, "AVEntertainment");
    assert!(parse_ave(AVE, "m2", "SKY-301", None).is_err());
    assert!(parse_ave("<html>404</html>", "m2", "SKY-300", None).is_err());
    // เรื่องย่อเป็นขีดสองตัวคือไม่มี
    assert_eq!(
        parse_ave(&AVE.replace("説明文です", "--"), "m2", "SKY-300", None)
            .unwrap_or_default()
            .plot,
        ""
    );
}

/// ข้อ 550 รหัสต้องตรงเต็มตัว · 3分の1 ไม่ใช่ความยาว · Processing คือกำลังเตรียม · เลขท้าย AVE ไม่มีเลขติดหน้า
#[test]
fn extra_parsers_tighter_matching() {
    assert!(matches!(
        parse_libredmm(r#"{"err":"Processing"}"#, "m", "ABC-001"),
        Ok(Libre::Pending)
    ));
    assert!(matches!(
        parse_libredmm(r#"{"detail":"Queued"}"#, "m", "ABC-001"),
        Ok(Libre::Pending)
    ));
    assert!(!ave_same("9010123001", "010123-001", None));
    assert!(ave_same("DL010123001", "010123-001", None));
}

/// libredmm ให้คำอ่าน (ruby) กับเลขนักแสดง DMM ต้องเก็บไว้ เดิมทิ้งทั้งคู่ คานะหาย 1,127 จาก 1,127 ครั้ง (BUGS ข้อ 965 966)
#[test]
fn libredmm_keeps_kana_and_dmm_id() {
    let t = r#"{"movie":{"code":"ABC-001","title":"題名","actresses":[{"id":1021359,"name":"夏目彩春","ruby":"なつめいろは","image_url":"https://pics.dmm.co.jp/mono/actjpgs/natume_iroha.jpg"}]}}"#;
    let m = found(parse_libredmm(t, "m", "ABC-001"));
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(m.actresses[0].kana, "なつめいろは");
    assert_eq!(m.actresses[0].dmm_id, 1_021_359);
    assert_eq!(m.actresses[0].kanji, "夏目彩春");
}
