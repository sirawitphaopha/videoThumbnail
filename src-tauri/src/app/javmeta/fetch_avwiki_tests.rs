//! เทสตัวอ่าน av-wiki (BUGS ข้อ 584.131 · fetch_avwiki.rs) · หน้าจริงของ 200GANA-2814 ตัดมาเฉพาะหัวเรื่องกับตารางรายละเอียด อ่าน 15 ธ.ค. 2569

use super::fetch_avwiki::*;

const PAGE: &str = r##"<h1 class="entry-title">マジ軟派、初撮。 1897 仕事帰りのOLをナンパ！長身美脚のモデル体型！かつ脱がせば美乳で巨乳で美尻！お酒の勢いでワンナイトSEX！下品に喘いで何度も何度も何度も絶頂！！に出てるAV女優は誰？ 名前は？<span class="entry-subtitle">ナンパTV - 200GANA-2814</span></h1>
<dl class="dltable"><dt>メーカー</dt><dd>ナンパTV</dd><dt>素人名義</dt><dd>ゆいな 25歳 営業職</dd><dt>AV女優名</dt><dd><a href="https://av-wiki.net/av-actress/taki-yuina/" rel="tag">滝ゆいな</a></dd><dt>メーカー品番</dt><dd>200GANA-2814</dd><dt>MGS品番</dt><dd>200GANA-2814</dd><dt>シリーズ</dt><dd>マジ軟派、初撮。</dd><dt>配信開始日</dt><dd>2023-03-21</dd></dl>"##;

/// หน้าจริงได้ชื่อนักแสดงคันจิกับอักษรโรมันจากลิงก์ ค่าย ซีรีส์ วันออก ชื่อเรื่องตัดคำถามท้ายออก
#[test]
fn real_page_200gana_2814() {
    let m = parse_avwiki(PAGE, "id1", "200gana-2814").unwrap_or_default();
    assert_eq!(m.code, "200GANA-2814");
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(m.actresses[0].kanji, "滝ゆいな");
    assert_eq!(m.actresses[0].romaji, "Taki Yuina");
    assert_eq!(m.studio, "ナンパTV");
    assert_eq!(m.series, "マジ軟派、初撮。");
    assert_eq!(m.release_date, "2023-03-21");
    assert!(
        m.title_orig.starts_with("マジ軟派、初撮。 1897"),
        "{}",
        m.title_orig
    );
    assert!(!m.title_orig.contains("AV女優は誰"));
    assert_eq!(m.source, "av-wiki");
}

/// หัวเรื่องแบบใหม่ที่เว็บใช้ ลงท้ายว่ารวมชื่อนักแสดง ต้องเหลือแค่ชื่อเรื่อง (BUGS ข้อ 987.10)
#[test]
fn new_heading_tail_is_cut() {
    let page = r#"<h1 class="entry-title">ชื่อเรื่อง。 夏目彩春に出てるAV女優名まとめ<span class="entry-subtitle">アタッカーズ - ADN-356</span></h1>
<dl class="dltable"><dt>メーカー品番</dt><dd>ADN-356</dd></dl>"#;
    let m = parse_avwiki(page, "id1", "ADN-356").unwrap();
    assert_eq!(m.title_orig, "ชื่อเรื่อง。 夏目彩春");
}

/// รหัสในหน้าไม่ตรงกับที่ขอ ไม่รับ (เว็บพาไปเรื่องอื่น)
#[test]
fn other_code_rejected() {
    assert!(parse_avwiki(PAGE, "id1", "200GANA-2815").is_err());
}

/// หน้าที่ไม่มีตารางรายละเอียด (หน้าค้นหาหรือ 404) บอกว่าไม่มีเรื่อง
#[test]
fn no_table_is_not_found() {
    let e = parse_avwiki("<html><h1>ไม่พบ</h1></html>", "id1", "SIRO-1234")
        .err()
        .unwrap_or_default();
    assert!(e.contains("ไม่มีเรื่อง"), "{e}");
}

/// ที่อยู่หน้าเรื่องใช้รหัสตัวเล็ก
#[test]
fn url_is_lowercase_code() {
    assert_eq!(
        avwiki_url(" 200GANA-2814 "),
        "https://av-wiki.net/200gana-2814/"
    );
}

/// รหัสที่พิมพ์เองมีวรรคหรือทับ ลิงก์ยังเป็นลิงก์เดียว (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 106)
#[test]
fn a_typed_code_is_safe_in_the_link() {
    use super::fetch_avwiki::avwiki_url;
    assert_eq!(avwiki_url(" ABC-001 "), "https://av-wiki.net/abc-001/");
    assert_eq!(avwiki_url("A B/C"), "https://av-wiki.net/a%20b%2Fc/");
}
