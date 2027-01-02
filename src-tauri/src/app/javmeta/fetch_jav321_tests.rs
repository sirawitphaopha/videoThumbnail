//! เทสตัวอ่าน Jav321 (BUGS ข้อ 471.3) · หน้าตัวอย่างเลียนโครงหน้าจริง เนื้อหาสมมติ
use super::*;

const PAGE: &str = r##"<div class="panel-heading"><h3>題名の例 女優A 女優B <small>abc-001 女優A 女優B</small></h3></div><div class="panel-body"><div class="row"><div class="col-md-3"><img class="img-responsive" src="http://pics.dmm.co.jp/digital/video/abc00001/abc00001ps.jpg" onerror="x"></div><div class="col-md-9"><b>出演者</b>: <a href="/star/1/1">女優A</a> &nbsp; <a href="/star/2/1">女優B</a> &nbsp; <br><b>メーカー</b>: <a href="/company/x/1">メーカー例</a><br><b>ジャンル</b>: <a href="/genre/1/1">ジャンル一</a> <a href="/genre/2/1">ジャンル二</a><br><b>品番</b>: abc-001<br><b>配信開始日</b>: 2021-02-19<br><b>収録時間</b>: 147 minutes<br><b>平均評価</b>: 4.5<br></div></div><div class="row"><div class="col-md-12"><video controls="controls"></video><div id="ov"><div id="c"><a href="#">x</a></div></div></div></div><div class="row"><div class="col-md-12">これは説明の文章で二十文字を超える長さがあります。</div></div></div>
<div class="panel-body"><div class="thumbnail"><a href="/star/1/1"><img class="img-responsive" src="http://pics.dmm.co.jp/mono/actjpgs/joyu_a.jpg" onerror="this.onerror=null;this.src='https://www.jav321.com/mono/actjpgs/joyu_a.jpg'">女優A</a></div></div>"##;

#[test]
fn jav321_fields() {
    let m = parse_jav321(PAGE, "m5", "ABC-001").unwrap_or_default();
    assert_eq!(m.code, "ABC-001");
    assert_eq!(m.title_orig, "題名の例");
    assert_eq!(
        m.actresses
            .iter()
            .map(|a| a.kanji.as_str())
            .collect::<Vec<_>>(),
        vec!["女優A", "女優B"]
    );
    assert_eq!(
        m.actresses[0].thumb,
        "https://pics.dmm.co.jp/mono/actjpgs/joyu_a.jpg"
    );
    assert_eq!(m.actresses[1].thumb, "");
    assert_eq!(m.studio, "メーカー例");
    assert_eq!(m.tags, vec!["ジャンル一", "ジャンル二"]);
    assert_eq!(m.release_date, "2021-02-19");
    assert_eq!(m.runtime, "147");
    assert_eq!(m.rating, "9.0");
    assert_eq!(
        m.cover_url,
        "https://pics.dmm.co.jp/digital/video/abc00001/abc00001pl.jpg"
    );
    assert_eq!(m.plot, "これは説明の文章で二十文字を超える長さがあります。");
    assert_eq!(m.source, "Jav321");
    assert!(parse_jav321("<html>no result</html>", "m5", "ABC-001").is_err());
}

/// ข้อ 554 ไม่มีวิดีโอตัวอย่างยังได้เรื่องย่อ · กล่องปกมีขึ้นบรรทัดยังได้ปก · วันที่ทับเป็นขีด · นักแสดงไม่เป็นลิงก์
#[test]
fn jav321_no_video_and_loose_markup() {
    let page = PAGE
        .replace("</video>", "")
        .replace(
            "<div class=\"col-md-3\"><img",
            "<div class=\"col-md-3\">\n  <img",
        )
        .replace("2021-02-19", "2021/02/19");
    let m = parse_jav321(&page, "m5", "ABC-001").unwrap_or_default();
    assert_eq!(
        m.plot, "これは説明の文章で二十文字を超える長さがあります。",
        "ไม่มีวิดีโอยังได้เรื่องย่อ"
    );
    assert_eq!(
        m.cover_url,
        "https://pics.dmm.co.jp/digital/video/abc00001/abc00001pl.jpg"
    );
    assert_eq!(m.release_date, "2021-02-19");
    let plain = r#"<div class="col-md-9"><b>品番</b>: ABC-002<br><b>出演者</b>：女優C<br></div>"#;
    let p = parse_jav321(plain, "m6", "ABC-002").unwrap_or_default();
    assert_eq!(
        p.actresses
            .iter()
            .map(|a| a.name.as_str())
            .collect::<Vec<_>>(),
        vec!["女優C"]
    );
    let dash = r#"<div class="col-md-9"><b>品番</b>: ABC-003<br><b>出演者</b>: ----<br></div>"#;
    assert!(
        parse_jav321(dash, "m7", "ABC-003")
            .unwrap_or_default()
            .actresses
            .is_empty()
    );
}

/// เลขนักแสดง DMM จากลิงก์ /star/<เลข>/1 ของแต่ละชื่อ (BUGS ข้อ 966)
#[test]
fn jav321_keeps_dmm_id() {
    let m = parse_jav321(PAGE, "m5", "ABC-001").unwrap_or_default();
    let ids: Vec<u64> = m.actresses.iter().map(|a| a.dmm_id).collect();
    assert_eq!(ids, vec![1, 2]);
}

/// หนังที่ชื่อเรื่องเป็นชื่อนักแสดงล้วนต้องมีชื่อเรื่อง · ชื่อที่เว็บต่อท้ายยังตัด (AUDIT รอบ 1 ข้อ 103 · BUGS ข้อ 1533)
#[test]
fn a_title_that_is_only_a_name_is_not_emptied() {
    use super::super::fetch_extra::strip_names;
    let names = ["見本花".to_string(), "見本葉".to_string()];
    assert_eq!(strip_names("見本花", &names), "見本花");
    assert_eq!(strip_names("題名 見本花 見本葉", &names), "題名");
    assert_eq!(strip_names("見本花 見本葉", &names), "見本花");
}
