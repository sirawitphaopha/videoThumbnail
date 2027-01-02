//! เทสตัวอ่าน DLgetchu (BUGS ข้อ 475.1 · ย้ายจาก fetch_extra_tests.rs ข้อ 941) · ข้อมูลตัวอย่างเลียนโครงหน้าจริง เนื้อหาสมมติ
use super::*;

const DLG_LIST: &str = r#"<td class="waku_main"><a href="/i/item1111">別の作品</a><a href="https://dl.getchu.com/i/item4045373">【GCOS-012】作品の題名</a></td>"#;
const DLG: &str = r#"<meta property="og:title" content="【GCOS-012】作品の題名"><table><tr><td>配信開始日</td><td>2023/05/01</td></tr><tr><td>収録時間</td><td>部分 ６５分</td></tr><tr><td>作品内容</td><td>説明一<br>説明二</td></tr></table><a href="dojin_circle_detail.php?id=12">サークル名</a><a href="?genre_id=1">ジャンル一</a><a href="?genre_id=2">ジャンル二</a><img src="/data/item_img/4045000/4045373/4045373top.jpg">"#;

#[test]
fn dlgetchu_pick_and_detail() {
    assert_eq!(
        dlgetchu_pick(DLG_LIST, "GCOS-012").as_deref(),
        Some("4045373")
    );
    assert_eq!(dlgetchu_pick(DLG_LIST, "GCOS-013"), None);
    assert_eq!(fw_minutes("部分 ６５分"), "65");
    assert_eq!(fw_minutes("120 分"), "120");
    assert_eq!(fw_minutes("部分だけ"), "");
    let m = parse_dlgetchu(DLG, "m3", "GCOS-012").unwrap_or_default();
    assert_eq!(m.title_orig, "【GCOS-012】作品の題名");
    assert_eq!(m.release_date, "2023-05-01");
    assert_eq!(m.runtime, "65");
    assert_eq!(m.plot, "説明一\n説明二");
    assert_eq!(m.studio, "サークル名");
    assert_eq!(m.tags, vec!["ジャンル一", "ジャンル二"]);
    assert_eq!(
        m.cover_url,
        "https://dl.getchu.com/data/item_img/4045000/4045373/4045373top.jpg"
    );
    assert!(parse_dlgetchu(DLG, "m3", "GCOS-013").is_err());
}

/// ข้อ 550 รหัสต้องตรงเต็มตัว · 3分の1 ไม่ใช่ความยาว
#[test]
fn dlgetchu_tighter_matching() {
    let html = r#"<a href="/i/item1234">ABC-123 題名</a><a href="/i/item5678">ABC-12 題名</a>"#;
    assert_eq!(
        dlgetchu_pick(html, "ABC-12").as_deref(),
        Some("5678"),
        "ABC-12 ไม่ตรงกับ ABC-123"
    );
    assert!(contains_code("ABC-12 2nd", "ABC12"), "ขอบดูจากข้อความจริง");
    assert!(!contains_code("XABC-12", "ABC12"));
    assert!(!contains_code("ABC-123", "ABC12"));
    assert_eq!(fw_minutes("3分の1 収録時間 １２０分"), "120");
    assert_eq!(fw_minutes("0分 収録 95分"), "95", "เลขใช้ไม่ได้ดูตัวถัดไป");
}

/// ป้ายลดราคาบนหน้าเขียนวันหมดเขตกับเวลาไว้ก่อน วันออกกับความยาวต้องมาจากช่องของมัน (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 104)
#[test]
fn a_sale_banner_is_not_the_release_day() {
    let page = format!("<div>セール 2026/12/31 23時59分まで</div>{DLG}");
    let m = parse_dlgetchu(&page, "m3", "GCOS-012").unwrap_or_default();
    assert_eq!(m.release_date, "2023-05-01");
    assert_eq!(m.runtime, "65");
}
