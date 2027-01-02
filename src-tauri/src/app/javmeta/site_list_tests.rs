//! เทสของ site_list.rs (BUGS ข้อ 1489)
use super::*;
use crate::app::javmeta::JavMeta;
use std::path::PathBuf;

/// โฟลเดอร์ชั่วคราวของเทสหนึ่ง ลบเองเมื่อจบแม้เทสตก
struct Tmp(PathBuf);
impl Tmp {
    fn new(tag: &str) -> Self {
        let d = std::env::temp_dir().join(format!("ชั้นหนัง-list-{tag}-{}", std::process::id()));
        fs::remove_dir_all(&d).ok();
        fs::create_dir_all(&d).expect("สร้างโฟลเดอร์เทส");
        Self(d)
    }
    fn put(&self, code: &str, title: &str) {
        let meta = JavMeta {
            code: code.into(),
            source: "FANZA".into(),
            title_orig: title.into(),
            plot: "เรื่องย่อ".into(),
            ..Default::default()
        };
        site_store::put(&self.0, code, meta, None).unwrap();
    }
    /// (รหัส, ชื่อเรื่อง) ของทุกเรื่องที่ส่งให้หน้าจอ
    fn titles(&self) -> Vec<(String, String)> {
        serde_json::from_str::<Vec<SiteBook>>(&json(&self.0))
            .unwrap()
            .into_iter()
            .map(|b| {
                let m = &b.sites["FANZA"].meta;
                assert!(m.plot.is_empty(), "เรื่องย่อไม่ส่งให้ตาราง");
                (b.code.clone(), m.title_orig.clone())
            })
            .collect()
    }
}
impl Drop for Tmp {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.0).ok();
    }
}
fn pair(code: &str, title: &str) -> (String, String) {
    (code.into(), title.into())
}

/// เรื่องที่เพิ่ม แก้ และหายไป เห็นตรงกับไฟล์รายเรื่องเสมอ
#[test]
fn list_follows_the_files() {
    let t = Tmp::new("follow");
    assert_eq!(json(&t.0), "[]");
    for i in 0..20 {
        t.put(&format!("AAA-{i:03}"), "題名");
    }
    assert_eq!(t.titles().len(), 20);
    t.put("AAA-003", "新題名長い");
    t.put("BBB-001", "追加");
    fs::remove_file(t.0.join("AAA-004.json")).unwrap();
    let got = t.titles();
    assert_eq!(got.len(), 20);
    assert_eq!(got[3], pair("AAA-003", "新題名長い"));
    assert_eq!(got[19], pair("BBB-001", "追加"));
    assert!(!got.iter().any(|(c, _)| c == "AAA-004"));
    assert_eq!(t.titles(), got, "รอบถัดไปจากไฟล์รวมได้เท่าเดิม");
}

/// เรื่องที่ไม่เปลี่ยนอ่านจากไฟล์รวม ไม่เปิดไฟล์รายเรื่องซ้ำ
#[test]
fn unchanged_files_come_from_the_cache() {
    let t = Tmp::new("cache");
    t.put("AAA-001", "題名");
    t.titles();
    let path = t.0.join(FILE);
    let text = fs::read_to_string(&path).unwrap();
    fs::write(&path, text.replace("題名", "จากไฟล์รวม")).unwrap();
    assert_eq!(t.titles(), [pair("AAA-001", "จากไฟล์รวม")]);
}

/// ไฟล์รวมเสีย คนละรุ่น หรือไฟล์รายเรื่องเสีย เรื่องที่ดียังขึ้นครบ
#[test]
fn broken_cache_and_broken_book_are_survived() {
    let t = Tmp::new("broken");
    t.put("AAA-001", "題名");
    t.put("AAA-002", "題名二");
    let all = t.titles();
    for bad in [
        "",
        "jav_sites 0 เก่า\nAAA-001.json\t1\t1\t{}",
        &format!("{HEAD}\nพัง\n\t\t\t"),
    ] {
        fs::write(t.0.join(FILE), bad).unwrap();
        assert_eq!(t.titles(), all);
    }
    fs::write(t.0.join("AAA-002.json"), "{พัง").unwrap();
    assert_eq!(t.titles(), [pair("AAA-001", "題名")]);
}

/// ไฟล์เสียหนึ่งไฟล์ไม่ทำให้เขียนไฟล์รวมใหม่ทุกครั้ง · แก้ให้ดีแล้วกลับขึ้นตาราง (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 102)
#[test]
fn one_torn_film_is_remembered_as_torn() {
    let t = Tmp::new("torn");
    t.put("AAA-001", "題名");
    fs::write(t.0.join("AAA-002.json"), "{ พัง").unwrap();
    assert_eq!(t.titles().len(), 1);
    // แก้เนื้อไฟล์รวมให้ต่างจากของจริง เปิดอีกครั้งต้องไม่ถูกเขียนทับ
    let cache = t.0.join(FILE);
    let marked = fs::read_to_string(&cache).unwrap().replace("題名", "印");
    assert!(marked.contains("AAA-002.json"), "ไม่จำเรื่องที่เสียไว้");
    fs::write(&cache, &marked).unwrap();
    assert_eq!(t.titles(), [pair("AAA-001", "印")]);
    assert_eq!(fs::read_to_string(&cache).unwrap(), marked);
    fs::remove_file(t.0.join("AAA-002.json")).unwrap();
    t.put("AAA-002", "直った題名");
    assert_eq!(t.titles().len(), 2);
}
