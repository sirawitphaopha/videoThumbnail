//! ตัวอ่านแต่ละเว็บได้ช่องความยาว คะแนน เรื่องย่อ รูปนักแสดง สำหรับ .nfo แบบ Javinizer (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1)
//! ตัวอย่างหน้าเว็บเขียนตามโครงที่ Javinizer กับ JavSP อ่าน ยังไม่ได้เทียบกับหน้าจริงของทุกเว็บ ต้องลองดึงจริงบนคอม
use super::fetch_html::{
    attr_value, parse_javdb_detail, parse_javlibrary_detail, parse_mgstage_detail, push_actress,
};
use super::fetch_javbus::parse_javbus_detail;
use super::fetch_json::{parse_fanza_json, parse_r18dev_json};
use super::fields::real_date;

#[test]
fn r18_runtime_and_actress_photo() {
    let j = r#"{"dvd_id":"SSIS-001","title_ja":"t","runtime_mins":150,
        "actresses":[{"name_romaji":"Aoi Sakura","name_kanji":"葵さくら","image_url":"aoi_sakura.jpg"},
                     {"name_romaji":"B","image_url":"https://pics.dmm.co.jp/mono/actjpgs/b.jpg"},{"name_romaji":"C"}]}"#;
    let m = parse_r18dev_json(j, "m", "SSIS-001")
        .ok()
        .unwrap_or_default();
    assert_eq!(m.runtime, "150");
    assert_eq!(
        m.actresses[0].thumb, "https://pics.dmm.co.jp/mono/actjpgs/aoi_sakura.jpg",
        "ชื่อไฟล์เติมที่อยู่เต็ม"
    );
    assert_eq!(
        m.actresses[1].thumb, "https://pics.dmm.co.jp/mono/actjpgs/b.jpg",
        "ลิงก์เต็มใช้ตามเดิม"
    );
    assert_eq!(m.actresses[2].thumb, "");
}

#[test]
fn fanza_volume_and_review() {
    let j = r#"{"result":{"items":[{"content_id":"midv00408","title":"t","volume":"125","review":{"count":12,"average":"4.50"},
        "iteminfo":{"actress":[{"name":"葵"}]}}]}}"#;
    let m = parse_fanza_json(j, "m", "MIDV-408")
        .ok()
        .unwrap_or_default();
    assert_eq!(m.runtime, "125");
    assert_eq!(m.rating, "9.0", "เต็ม 5 แปลงเป็นเต็ม 10");
}

#[test]
fn javdb_duration_and_rating() {
    let h = r#"<div class="video-detail"><h2><strong class="current-title">T</strong></h2><nav class="panel movie-panel-info">
        <div class="panel-block"><strong>ID:</strong><span class="value">HEZ-945</span></div>
        <div class="panel-block"><strong>Duration:</strong><span class="value">120 minute(s)</span></div>
        <div class="panel-block"><strong>Rating:</strong><span class="value">4.37, by 120 users</span></div>
        <div class="panel-block"><strong>Maker:</strong><span class="value"><a href="/m">M</a></span></div>
        </nav></div>"#;
    let m = parse_javdb_detail(h, "m").ok().unwrap_or_default();
    assert_eq!(m.runtime, "120");
    assert_eq!(m.rating, "8.7");
}

#[test]
fn mgstage_plot_and_runtime() {
    let h = r#"<h1 class="tag">T</h1><table class="detail_data">
        <tr><th>品番：</th><td>ABW-312</td></tr>
        <tr><th>収録時間：</th><td>150min</td></tr>
        <tr><th>メーカー：</th><td><a href="/m">プレステージ</a></td></tr></table>
        <dl id="introduction"><dd><p class="txt introduction">温泉旅行で<br>起きた出来事</p></dd></dl>"#;
    let m = parse_mgstage_detail(h, "m").ok().unwrap_or_default();
    assert_eq!(m.runtime, "150");
    assert!(
        m.plot.starts_with("温泉旅行で") && m.plot.ends_with("起きた出来事"),
        "{}",
        m.plot
    );
}

#[test]
fn javbus_length() {
    let h = r#"<h3>SSIS-001 T</h3><div class="col-md-3 info">
        <p><span class="header">識別碼:</span> SSIS-001</p>
        <p><span class="header">長度:</span> 120分鐘</p>
        <p><span class="header">製作商:</span> <a href="/s">S1</a></p></div>"#;
    assert_eq!(
        parse_javbus_detail(h, "m").ok().unwrap_or_default().runtime,
        "120"
    );
}

#[test]
fn javlibrary_length_and_score() {
    let h = r##"<div id="video_title"><h3><a href="#">SSIS-001 T</a></h3></div>
        <div id="video_id"><table><tr><td class="text">SSIS-001</td></tr></table></div>
        <div id="video_length"><table><tr><td class="header">Length:</td><td><span class="text">120</span> minute(s)</td></tr></table></div>
        <div id="video_review"><table><tr><td class="header">User Rating:</td><td><span class="score">(7.80)</span></td></tr></table></div>
        <div id="video_maker"><table><tr><td class="text"><a href="#">S1</a></td></tr></table></div>"##;
    let m = parse_javlibrary_detail(h, "m").ok().unwrap_or_default();
    assert_eq!(m.runtime, "120");
    assert_eq!(m.rating, "7.8", "เต็ม 10 อยู่แล้ว");
}

/// ช่องคะแนนของ JavDB มีดาวเป็น span ซ้อนข้างใน ต้องได้ตัวเลข ไม่ใช่ค่าว่าง (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn javdb_rating_with_star_span() {
    let h = r#"<div class="video-detail"><h2><strong class="current-title">T</strong></h2><nav class="panel movie-panel-info">
        <div class="panel-block"><strong>ID:</strong><span class="value">HEZ-945</span></div>
        <div class="panel-block"><strong>Rating:</strong><span class="value"><span class="score-stars"><i class="icon-star"></i></span>&nbsp;4.37, by 120 users</span></div>
        <div class="panel-block"><strong>Released Date:</strong><span class="value">N/A</span></div>
        </nav></div>"#;
    let m = parse_javdb_detail(h, "m").ok().unwrap_or_default();
    assert_eq!(m.rating, "8.7");
    assert_eq!(m.release_date, "", "N/A ไม่ใช่วันที่");
}

/// MGStage ช่องวันเริ่มขายเขียน ----/--/-- ใช้วันวางแผงแทน (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn mgstage_dash_date_falls_back() {
    let h = r#"<h1 class="tag">T</h1><table class="detail_data">
        <tr><th>品番：</th><td>ABW-312</td></tr>
        <tr><th>配信開始日：</th><td>----/--/--</td></tr>
        <tr><th>商品発売日：</th><td>2023/03/21</td></tr></table>"#;
    assert_eq!(
        parse_mgstage_detail(h, "m")
            .ok()
            .unwrap_or_default()
            .release_date,
        "2023-03-21"
    );
    assert_eq!(real_date("2023/03/21 10:00"), "2023-03-21");
    assert_eq!(real_date("----/--/--"), "");
}

/// src= ไม่จับคำ src ที่อยู่ใน data-src= (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn attr_value_skips_data_src() {
    assert_eq!(
        attr_value(r#"<img data-src="" src="https://x/a.jpg">"#, "src").as_deref(),
        Some("https://x/a.jpg")
    );
    assert_eq!(
        attr_value(
            r#"<img src="https://x/b.jpg" data-src="https://x/c.jpg">"#,
            "src"
        )
        .as_deref(),
        Some("https://x/b.jpg")
    );
    assert_eq!(
        attr_value(r#"<img data-src="https://x/c.jpg">"#, "src"),
        None
    );
}

/// ชื่อมีขีดเสียงยาวเป็นอักษรโรมัน ไม่ไปอยู่ช่องคันจิ (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn macron_name_goes_to_romaji() {
    let mut list = vec![];
    push_actress(&mut list, "Satō Shiori".into());
    assert_eq!(list[0].romaji, "Satō Shiori");
    assert_eq!(list[0].kanji, "");
}

/// ขึ้นบรรทัดในเรื่องย่อยังอยู่ ช่องอื่นคำสองฝั่งไม่ติดกัน · & ลอยตัวเดียวไม่ทำให้ทั้งข้อความไม่ถูกถอดรหัส (BUGS ข้อ 1534)
#[test]
fn line_breaks_keep_words_and_stories_apart() {
    use super::fetch_html::{clean_text, story, strip_tags};
    assert_eq!(strip_tags("<b>一</b><br>二<BR />三"), "一 二 三");
    assert_eq!(story("一<br>二<br/><br />&nbsp;<br>三"), "一\n二\n三");
    assert_eq!(
        strip_tags("<broom>一</broom>二"),
        "一二",
        "แท็กอื่นไม่ใช่ขึ้นบรรทัด"
    );
    assert_eq!(clean_text("Q & A&#39;s"), "Q & A's");
}

/// ทุกเว็บใส่ชื่อนักแสดงลงช่องเดียวกัน โรมันมีขีดเสียงยาวก็คือโรมัน (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 106)
#[test]
fn a_name_goes_to_the_same_field_from_every_site() {
    use super::fetch_html::person;
    let a = person("Satō Shiori".into(), String::new());
    assert_eq!((a.romaji.as_str(), a.kanji.as_str()), ("Satō Shiori", ""));
    let b = person("見本花子".into(), "Mihon Hanako".into());
    assert_eq!(
        (b.romaji.as_str(), b.kanji.as_str()),
        ("Mihon Hanako", "見本花子")
    );
}

#[test]
fn links_become_whole_links() {
    use super::fetch_html::full_url;
    let site = "https://a.test";
    assert_eq!(full_url(site, "//c.test/x.jpg"), "https://c.test/x.jpg");
    assert_eq!(full_url(site, "/x.jpg"), "https://a.test/x.jpg");
    assert_eq!(full_url(site, "http://b.test/x"), "http://b.test/x");
    assert_eq!(full_url(site, ""), "");
}
