//! เทสของ site_store.rs (BUGS ข้อ 987.5)
use super::*;

/// โฟลเดอร์ชั่วคราวของเทสหนึ่ง ลบเองเมื่อจบแม้เทสตก
struct Tmp(PathBuf);
impl Tmp {
    fn new(tag: &str) -> Self {
        let d = std::env::temp_dir().join(format!("ชั้นหนัง-sites-{tag}-{}", std::process::id()));
        fs::remove_dir_all(&d).ok();
        fs::create_dir_all(&d).expect("สร้างโฟลเดอร์เทส");
        Self(d)
    }
}
impl Drop for Tmp {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.0).ok();
    }
}

fn meta(site: &str, title: &str) -> JavMeta {
    JavMeta {
        code: "ABC-001".into(),
        source: site.into(),
        title_orig: title.into(),
        ..Default::default()
    }
}
fn html(url: &str, text: &str) -> Option<(String, Body)> {
    Some((url.into(), Body::Plain(text.as_bytes().to_vec())))
}

/// สองเว็บอยู่แยกกัน ดึงซ้ำเว็บหนึ่งไม่แตะอีกเว็บ และเปิดหน้าเว็บเดิมได้ตรงตัว
#[test]
fn sites_stay_apart_and_page_reads_back() {
    let t = Tmp::new("apart");
    put(
        &t.0,
        "ABC-001",
        meta("FANZA", "題名"),
        html("https://f.test/1", "{\"a\":1}"),
    )
    .unwrap();
    put(&t.0, "ABC-001", meta("r18.dev", "題名二"), None).unwrap();
    put(&t.0, "ABC-001", meta("FANZA", "新題名"), None).unwrap();
    let b = load(&t.0, "ABC-001").unwrap();
    assert_eq!(b.sites.len(), 2);
    assert_eq!(b.sites["FANZA"].meta.title_orig, "新題名");
    assert_eq!(b.sites["r18.dev"].meta.title_orig, "題名二");
    assert!(
        b.sites["FANZA"].page_bytes > 0,
        "รอบใหม่ไม่ได้หน้าเว็บมา หน้าเดิมยังอยู่"
    );
    let p = page(&t.0, "ABC-001", "FANZA").unwrap();
    assert_eq!(
        (p.url.as_str(), p.text.as_str()),
        ("https://f.test/1", "{\"a\":1}")
    );
    assert!(
        page(&t.0, "ABC-001", "r18.dev").is_err(),
        "เว็บที่ไม่ได้เก็บหน้าไว้บอกเหตุผล"
    );
}

/// รอบที่เว็บหนึ่งล่ม ของที่เคยได้จากเว็บนั้นไม่หาย และเหตุผลหายไปเมื่อกลับมาได้
#[test]
fn failed_site_keeps_old_data() {
    let t = Tmp::new("fail");
    let down = AskedSite {
        site: "Jav321".into(),
        err: "ตอบ 503".into(),
        ..Default::default()
    };
    put(&t.0, "ABC-001", meta("Jav321", "題名"), None).unwrap();
    put_round(
        &t.0,
        "ABC-001",
        &[meta("FANZA", "題名")],
        BTreeMap::new(),
        &[down],
    )
    .unwrap();
    let b = load(&t.0, "ABC-001").unwrap();
    assert_eq!(b.errs["Jav321"], "ตอบ 503");
    assert_eq!(b.sites["Jav321"].meta.title_orig, "題名");
    let b = put(&t.0, "ABC-001", meta("Jav321", "題名"), None).unwrap();
    assert!(b.errs.is_empty());
}

/// ชื่อเรื่องอังกฤษที่ JavLibrary วางช่องต้นฉบับ ไปอยู่ช่องอังกฤษ · ชื่อญี่ปุ่นอยู่ที่เดิม
#[test]
fn english_title_moves_to_its_own_field() {
    let mut en = meta("JavLibrary", "Free Love With The Landlady");
    tidy(&mut en);
    assert_eq!(
        (en.title_orig.as_str(), en.title_en.as_str()),
        ("", "Free Love With The Landlady")
    );
    let mut ja = meta("FANZA", "女将さんと OL");
    tidy(&mut ja);
    assert_eq!(
        (ja.title_orig.as_str(), ja.title_en.as_str()),
        ("女将さんと OL", "")
    );
}

/// หน้า EUC-JP อ่านเป็นตัวญี่ปุ่นถูก
#[test]
fn euc_jp_page_is_decoded() {
    let (bytes, _, _) = encoding_rs::EUC_JP.encode("女将さんと一泊二日");
    assert_eq!(decode(bytes.into_owned()), "女将さんと一泊二日");
}

/// รหัส HTML ที่เว็บแปลงซ้ำ ไม่ค้างในตารางเทียบข้อมูล (BUGS ข้อ 1327)
#[test]
fn site_titles_are_plain_text() {
    let t = Tmp::new("entity");
    put(&t.0, "ABC-001", meta("FC2", "素人&amp;初撮り"), None).unwrap();
    let b = load(&t.0, "ABC-001").unwrap();
    assert_eq!(b.sites["FC2"].meta.title_orig, "素人&初撮り");
}

/// ลบหน้าเว็บแล้วข้อมูลที่แกะไว้ยังอยู่ และตารางรู้ว่าไม่มีหน้าแล้ว
#[test]
fn clearing_pages_keeps_data() {
    let t = Tmp::new("clear");
    put(
        &t.0,
        "ABC-001",
        meta("FANZA", "題名"),
        html("https://f.test/1", "x"),
    )
    .unwrap();
    assert_eq!(clear_pages(&t.0), (1, 0));
    let all = list(&t.0);
    assert_eq!(all.len(), 1);
    assert_eq!(all[0].sites["FANZA"].page_bytes, 0);
    assert_eq!(all[0].sites["FANZA"].meta.title_orig, "題名");
}

/// ไฟล์ของเรื่องเสีย ไม่เขียนทับ เรื่องอื่นในตารางยังขึ้น · หน้าที่บีบมาเสียไม่ถูกเก็บ
#[test]
fn broken_files_are_not_overwritten() {
    let t = Tmp::new("broken");
    fs::write(book_path(&t.0, "BAD-001"), b"{half").unwrap();
    assert!(put(&t.0, "BAD-001", meta("FANZA", "題名"), None).is_err());
    assert_eq!(fs::read(book_path(&t.0, "BAD-001")).unwrap(), b"{half");
    let gz = Some(("https://w.test".to_string(), Body::Gz(b"not gzip".to_vec())));
    let b = put(&t.0, "ABC-001", meta("JavLibrary", "題名"), gz).unwrap();
    assert_eq!(b.sites["JavLibrary"].page_bytes, 0);
    assert_eq!(list(&t.0).len(), 1);
}

/// เว็บแรกเก็บไม่ได้ เว็บที่เหลือของเรื่องนั้นยังเก็บ แล้วบอกเหตุ (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 102)
#[test]
fn one_site_that_fails_does_not_stop_the_rest() {
    let t = Tmp::new("rest");
    let got = [meta("", "ไม่รู้เว็บ"), meta("FANZA", "題名")];
    let why = put_round(&t.0, "ABC-001", &got, BTreeMap::new(), &[]);
    assert!(why.is_err_and(|e| e.contains("ABC-001")));
    assert!(load(&t.0, "ABC-001").unwrap().sites.contains_key("FANZA"));
}

/// หน้าที่ใหญ่จนเปิดดูไม่ได้ ไม่เก็บ ข้อมูลที่แกะแล้วยังอยู่ (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 99)
#[test]
fn a_page_too_big_to_open_is_not_kept() {
    let t = Tmp::new("big");
    let big = Body::Plain(vec![b' '; MAX_PAGE as usize + 1]);
    let book = put(
        &t.0,
        "ABC-001",
        meta("FANZA", "題名"),
        Some(("u".into(), big)),
    )
    .unwrap();
    assert_eq!(book.sites["FANZA"].page_bytes, 0);
    assert!(!page_path(&t.0, "ABC-001", "FANZA").exists());
}
