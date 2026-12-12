//! เทสตัวอ่าน Jav321 (BUGS ข้อ 471.3) · หน้าตัวอย่างเลียนโครงหน้าจริง เนื้อหาสมมติ
use super::*;

const PAGE: &str = r##"<div class="panel-heading"><h3>題名の例 女優A 女優B <small>abc-001 女優A 女優B</small></h3></div><div class="panel-body"><div class="row"><div class="col-md-3"><img class="img-responsive" src="http://pics.dmm.co.jp/digital/video/abc00001/abc00001ps.jpg" onerror="x"></div><div class="col-md-9"><b>出演者</b>: <a href="/star/1/1">女優A</a> &nbsp; <a href="/star/2/1">女優B</a> &nbsp; <br><b>メーカー</b>: <a href="/company/x/1">メーカー例</a><br><b>ジャンル</b>: <a href="/genre/1/1">ジャンル一</a> <a href="/genre/2/1">ジャンル二</a><br><b>品番</b>: abc-001<br><b>配信開始日</b>: 2021-02-19<br><b>収録時間</b>: 147 minutes<br><b>平均評価</b>: 4.5<br></div></div><div class="row"><div class="col-md-12"><video controls="controls"></video><div id="ov"><div id="c"><a href="#">x</a></div></div></div></div><div class="row"><div class="col-md-12">これは説明の文章で二十文字を超える長さがあります。</div></div></div>
<div class="panel-body"><div class="thumbnail"><a href="/star/1/1"><img class="img-responsive" src="http://pics.dmm.co.jp/mono/actjpgs/joyu_a.jpg" onerror="this.onerror=null;this.src='https://www.jav321.com/mono/actjpgs/joyu_a.jpg'">女優A</a></div></div>"##;

#[test]
fn jav321_fields() {
    let m = parse_jav321(PAGE, "m5", "ABC-001").unwrap_or_default();
    assert_eq!(m.code, "ABC-001");
    assert_eq!(m.title_orig, "題名の例");
    assert_eq!(m.actresses.iter().map(|a| a.kanji.as_str()).collect::<Vec<_>>(), vec!["女優A", "女優B"]);
    assert_eq!(m.actresses[0].thumb, "https://pics.dmm.co.jp/mono/actjpgs/joyu_a.jpg");
    assert_eq!(m.actresses[1].thumb, "");
    assert_eq!(m.studio, "メーカー例");
    assert_eq!(m.tags, vec!["ジャンル一", "ジャンル二"]);
    assert_eq!(m.release_date, "2021-02-19");
    assert_eq!(m.runtime, "147");
    assert_eq!(m.rating, "9.0");
    assert_eq!(m.cover_url, "https://pics.dmm.co.jp/digital/video/abc00001/abc00001pl.jpg");
    assert_eq!(m.plot, "これは説明の文章で二十文字を超える長さがあります。");
    assert_eq!(m.source, "Jav321");
    assert!(parse_jav321("<html>no result</html>", "m5", "ABC-001").is_err());
}
