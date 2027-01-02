//! เทสของ entity.rs (BUGS ข้อ 1327)
use super::*;
use crate::app::javmeta::{Actress, JavMetaStore};

/// โฟลเดอร์ชั่วคราว ลบเองเมื่อจบแม้เทสตก
struct Tmp(std::path::PathBuf);
impl Tmp {
    fn new() -> Self {
        let d = std::env::temp_dir().join(format!("ชั้นหนัง-entity-{}", std::process::id()));
        std::fs::remove_dir_all(&d).ok();
        std::fs::create_dir_all(&d).expect("สร้างโฟลเดอร์เทส");
        Self(d)
    }
}
impl Drop for Tmp {
    fn drop(&mut self) {
        std::fs::remove_dir_all(&self.0).ok();
    }
}

#[test]
fn peels_every_layer_and_keeps_bare_ampersand() {
    for (raw, want) in [
        ("素人&amp;初撮り", "素人&初撮り"),
        ("素人&amp;amp;初撮り", "素人&初撮り"),
        ("A &amp; B & C", "A & B & C"),
        ("&quot;題名&quot; &#39;x&#x27; &lt;3", "\"題名\" 'x' <3"),
        ("R&B; Q&A", "R&B; Q&A"),
        ("ไทย&nbsp;ไทย", "ไทย ไทย"),
        ("&", "&"),
        ("続く&hellip; 3&times;2 &hearts;", "続く… 3×2 ♥"),
        ("&;", "&;"),
        ("&#x110000; &#0; &#-1;", "&#x110000; &#0; &#-1;"),
        ("", ""),
    ] {
        assert_eq!(plain(raw), want, "{raw}");
    }
}

fn dirty() -> JavMeta {
    JavMeta {
        movie_id: "m1".into(),
        code: "FC2-PPV-1".into(),
        title_orig: "素人&amp;初撮り".into(),
        plot: "ก&amp;amp;ข".into(),
        tags: vec!["A&amp;B".into()],
        actresses: vec![Actress {
            name: "X&amp;Y".into(),
            aliases: vec!["Z&#39;".into()],
            ..Default::default()
        }],
        cover_url: "https://x.test/?a=1&amp;b=2".into(),
        ..Default::default()
    }
}
fn assert_clean(m: &JavMeta) {
    assert_eq!(m.title_orig, "素人&初撮り");
    assert_eq!(m.plot, "ก&ข");
    assert_eq!(m.tags, ["A&B"]);
    assert_eq!(m.actresses[0].name, "X&Y");
    assert_eq!(m.actresses[0].aliases, ["Z'"]);
    assert_eq!(m.cover_url, "https://x.test/?a=1&amp;b=2");
}

/// บันทึก แก้ทั้งคลัง และเปิดคลังเก่าที่ค้างอยู่ ได้ข้อความสะอาดทุกทาง
#[test]
fn every_way_into_the_library_is_clean() {
    let t = Tmp::new();
    let path = t.0.join("jav_meta.json");
    let store = JavMetaStore::load(path.clone());
    assert_clean(&store.upsert(dirty()).unwrap());

    store
        .edit_all(|m| {
            m.title_orig = "素人&amp;初撮り".into();
            true
        })
        .unwrap();
    assert_clean(&store.get("m1").unwrap());

    let old = std::collections::BTreeMap::from([("m1", dirty())]);
    std::fs::write(&path, serde_json::to_vec(&old).unwrap()).unwrap();
    assert_clean(&JavMetaStore::load(path).get("m1").unwrap());
}
