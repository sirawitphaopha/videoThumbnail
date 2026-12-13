//! เทสการรวมข้อมูลหลายเว็บ เลือกเว็บต่อช่องข้อมูล (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3 · merge.rs)
use super::*;

fn site(src: &str) -> JavMeta {
    JavMeta { source: src.into(), code: "SSIS-001".into(), ..Default::default() }
}
fn act(n: &str) -> Actress {
    Actress { name: n.into(), romaji: n.into(), ..Default::default() }
}
fn prio(p: &[(&str, &str)]) -> BTreeMap<String, String> {
    p.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect()
}

#[test]
fn empty_fields_filled_from_later_sites_in_fetch_order() {
    let r18 = JavMeta { title_en: "Dawn".into(), cover_url: "r18.jpg".into(), ..site("r18.dev") };
    let jdb = JavMeta { title_en: "JDB title".into(), actresses: vec![act("Aoi")], tags: vec!["Drama".into()], runtime: "120".into(), ..site("JavDB") };
    let m = merge(&[r18, jdb], &BTreeMap::new()).unwrap_or_default();
    assert_eq!(m.title_en, "Dawn", "ไม่ได้ตั้งเว็บ ใช้เว็บแรกที่มีค่า");
    assert_eq!(m.cover_url, "r18.jpg");
    assert_eq!(m.actresses.len(), 1, "เว็บแรกไม่มีนักแสดง เอาจากเว็บถัดไป");
    assert_eq!(m.tags, vec!["Drama".to_string()]);
    assert_eq!(m.runtime, "120");
    assert_eq!(m.source, "r18.dev + JavDB", "บอกทุกเว็บที่ได้ข้อมูลมา");
}

#[test]
fn chosen_site_wins_for_its_field_only() {
    let r18 = JavMeta { title_en: "Dawn".into(), actresses: vec![act("Aoi Sakura")], ..site("r18.dev") };
    let mut jl_a = act("Aoi Sakura");
    jl_a.aliases = vec!["Sakura Aoi".into()];
    let jl = JavMeta { title_en: "JL title".into(), actresses: vec![jl_a, act("Second")], ..site("JavLibrary") };
    let m = merge(&[r18.clone(), jl.clone()], &prio(&[("actresses", "JavLibrary")])).unwrap_or_default();
    assert_eq!(m.actresses.len(), 2, "นักแสดงตั้งเป็น JavLibrary ใช้รายชื่อของ JavLibrary");
    assert_eq!(m.title_en, "Dawn", "ชื่อเรื่องไม่ได้ตั้ง ยังเป็นเว็บแรก");
    let only_r18 = merge(&[r18.clone(), JavMeta { actresses: vec![], ..jl }], &prio(&[("actresses", "JavLibrary")])).unwrap_or_default();
    assert_eq!(only_r18.actresses.len(), 1, "เว็บที่ตั้งไม่มีค่า ใช้เว็บแรกที่มีค่า");
}

#[test]
fn aliases_and_photo_join_the_same_person() {
    let mut a = act("Aoi Sakura");
    a.kanji = "葵さくら".into();
    let mut b = Actress { name: "葵さくら".into(), kanji: "葵さくら".into(), thumb: "https://x/aoi.jpg".into(), ..Default::default() };
    b.aliases = vec!["Sakura".into()];
    let m = merge(&[JavMeta { actresses: vec![a], ..site("JavDB") }, JavMeta { actresses: vec![b], ..site("r18.dev") }], &BTreeMap::new()).unwrap_or_default();
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(m.actresses[0].thumb, "https://x/aoi.jpg", "รูปจากเว็บอื่นเติมให้คนเดียวกัน");
    assert_eq!(m.actresses[0].aliases, vec!["Sakura".to_string()]);
}

#[test]
fn keeps_fetching_while_core_fields_are_missing_or_chosen_site_untried() {
    let full = JavMeta { actresses: vec![act("A")], cover_url: "c".into(), tags: vec!["t".into()], release_date: "2024-01-01".into(), studio: "S".into(), ..site("r18.dev") };
    let tried = vec!["r18.dev".to_string()];
    assert!(!need_more(std::slice::from_ref(&full), &BTreeMap::new(), true, &tried), "ช่องหลักครบ ไม่ต้องดึงต่อ");
    let no_cast = JavMeta { actresses: vec![], ..full.clone() };
    assert!(need_more(std::slice::from_ref(&no_cast), &BTreeMap::new(), true, &tried), "ไม่มีนักแสดง ดึงเว็บถัดไป");
    assert!(!need_more(&[no_cast], &BTreeMap::new(), false, &tried), "ปิดเติมช่องว่าง เว็บแรกที่ได้จบเลยแบบเดิม");
    assert!(need_more(std::slice::from_ref(&full), &prio(&[("plot", "MGStage")]), false, &tried), "ตั้งเรื่องย่อเป็น MGStage ยังไม่ได้ลอง ดึงต่อ");
    let tried2 = vec!["r18.dev".to_string(), "MGStage".to_string()];
    assert!(!need_more(&[full], &prio(&[("plot", "MGStage")]), false, &tried2), "ลองแล้วแม้ไม่ได้ ไม่ดึงซ้ำ");
    assert!(need_more(&[], &BTreeMap::new(), false, &[]), "ยังไม่ได้สักเว็บ ดึงต่อ");
}

#[test]
fn unknown_fields_and_sites_dropped_from_setting() {
    let p = clean_priority(&prio(&[("actresses", "JavLibrary"), ("bogus", "JavDB"), ("title", "evil.com")]));
    assert_eq!(p.len(), 1);
    assert_eq!(p.get("actresses").map(String::as_str), Some("JavLibrary"));
}

#[test]
fn fill_empty_keeps_old_values() {
    let old = JavMeta { title_orig: "เดิม".into(), tags: vec!["a".into()], plot: String::new(), ..site("r18.dev") };
    let web = JavMeta { title_orig: "ใหม่".into(), tags: vec!["b".into()], plot: "ย่อ".into(), runtime: "90".into(), ..site("WebView") };
    let m = fill_empty(old, web);
    assert_eq!(m.title_orig, "เดิม");
    assert_eq!(m.tags, vec!["a".to_string()]);
    assert_eq!(m.plot, "ย่อ", "ช่องใหม่ของข้อ 70 เติมจากหน้าเว็บด้วย");
    assert_eq!(m.runtime, "90");
    assert_eq!(m.source, "r18.dev + WebView");
}

#[test]
fn cover_sources_keep_every_site_and_merge_same_url() {
    // ปกของทุกเว็บเก็บไว้ให้เลือก ลิงก์เดียวกันรวมชื่อเว็บ (BUGS ข้อ 476.1)
    let a = JavMeta { source: "r18.dev".into(), cover_url: "https://pics/x.jpg".into(), ..Default::default() };
    let b = JavMeta { source: "JavDB".into(), cover_url: "https://jdb/x.jpg".into(), ..Default::default() };
    let c = JavMeta { source: "JavBus".into(), cover_url: "https://pics/x.jpg".into(), ..Default::default() };
    let d = JavMeta { source: "JavLibrary".into(), cover_url: "".into(), ..Default::default() };
    let got = cover_sources(&[a.clone(), b.clone(), c.clone(), d]);
    assert_eq!(got.iter().map(|s| (s.site.as_str(), s.url.as_str())).collect::<Vec<_>>(), vec![("r18.dev + JavBus", "https://pics/x.jpg"), ("JavDB", "https://jdb/x.jpg")]);
    // ผลรวมเก็บรายการนี้ไว้ ปกหลักยังเป็นของเว็บแรกเหมือนเดิม
    let m = merge(&[a, b, c], &BTreeMap::new()).unwrap_or_default();
    assert_eq!(m.cover_url, "https://pics/x.jpg");
    assert_eq!(m.covers.len(), 2);
}

#[test]
fn fill_empty_keeps_old_covers_and_adds_web() {
    let old = JavMeta { source: "r18.dev".into(), cover_url: "https://pics/x.jpg".into(), ..Default::default() };
    let web = JavMeta { source: "JavDB".into(), cover_url: "https://jdb/x.jpg".into(), ..Default::default() };
    let m = fill_empty(old, web);
    assert_eq!(m.covers.iter().map(|s| s.site.as_str()).collect::<Vec<_>>(), vec!["r18.dev", "JavDB"]);
    assert_eq!(m.cover_url, "https://pics/x.jpg");
}
