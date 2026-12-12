//! เทสของงานแก้รายงาน AUDIT-2026-12-12 ในคลังหนังผู้ใหญ่ (BUGS ข้อ 441 443 444 447 450) · แยกจาก tests.rs ให้ต่ำกว่า 450 บรรทัด
use super::fetch_json::parse_fanza_json;
use super::nfo::{parse_nfo, render_nfo};
use super::rename::{format_pattern, is_sidecar_tail};
use super::{Actress, JavMeta};

/// ดึงข้อมูลซ้ำ กรอบที่คนครอปเองหรือยืนยันแล้วคงอยู่ · เรื่องที่ยังไม่ยืนยันใช้กรอบที่ระบบเดาใหม่ (AUDIT-2026-12-12 ข้อ 8 · BUGS ข้อ 441.2)
#[test]
fn refetch_keeps_manual_crop() {
    use super::covers::CoverRec;
    use super::covers_keep::keep_manual;
    let fresh = || CoverRec { code: "ABC-001".into(), digital: Some("d.jpg".into()), dvd: Some("v.jpg".into()), chosen: "dvd".into(), x: 0.5, w: 0.47, method: "spine".into(), ..Default::default() };
    let old = CoverRec { chosen: "digital".into(), x: 0.52, w: 0.45, method: "manual".into(), confirmed: true, linked: true, geo: Some(Default::default()), ..fresh() };
    let mut r = fresh();
    keep_manual(&old, &mut r);
    assert_eq!((r.chosen.as_str(), r.x, r.w, r.method.as_str(), r.confirmed, r.linked, r.geo.is_some()), ("digital", 0.52, 0.45, "manual", true, true, true));
    // ยังไม่ยืนยัน ไม่ได้ครอปเอง ใช้ของรอบใหม่
    let guess = CoverRec { method: "aspect".into(), x: 0.1, ..fresh() };
    let mut r2 = fresh();
    keep_manual(&guess, &mut r2);
    assert_eq!((r2.x, r2.method.as_str()), (0.5, "spine"));
    // แบบที่เลือกไว้ไม่มีรูปในรอบใหม่ ใช้ของรอบใหม่
    let mut r3 = CoverRec { digital: None, ..fresh() };
    keep_manual(&old, &mut r3);
    assert_eq!(r3.chosen, "dvd");
}

/// ส่งออก .nfo ทับไฟล์เดิม แท็กที่โปรแกรมไม่ได้ดูแลคงอยู่ แท็กที่ดูแลใช้ค่าใหม่ ไม่ซ้อนสองชุด (AUDIT-2026-12-12 ข้อ 12 · BUGS ข้อ 441.3)
#[test]
fn nfo_export_keeps_foreign_tags() {
    use super::nfo::merge_nfo;
    let old = "<?xml version=\"1.0\"?>\n<movie>\n  <title>Old title</title>\n  <rating>8.5</rating>\n  <thumb aspect=\"poster\">poster.jpg</thumb>\n  <fileinfo>\n    <streamdetails><video><codec>hevc</codec></video></streamdetails>\n  </fileinfo>\n  <tag>old-tag</tag>\n  <uniqueid type=\"javdb\" default=\"true\"/>\n</movie>\n";
    let meta = JavMeta { code: "ABC-001".into(), title_en: "New title".into(), tags: vec!["new-tag".into()], ..Default::default() };
    let out = merge_nfo(old, &render_nfo(&meta));
    for keep in ["<rating>8.5</rating>", "<thumb aspect=\"poster\">poster.jpg</thumb>", "<codec>hevc</codec>", "<uniqueid type=\"javdb\" default=\"true\"/>", "<title>New title</title>", "<tag>new-tag</tag>"] {
        assert!(out.contains(keep), "ต้องมี {keep}\n{out}");
    }
    assert!(!out.contains("Old title") && !out.contains("old-tag"), "แท็กที่ดูแลใช้ค่าใหม่\n{out}");
    assert_eq!(out.matches("<fileinfo>").count(), 1);
    assert!(parse_nfo(&out, "m1").is_ok_and(|m| m.code == "ABC-001"), "ไฟล์ที่ได้อ่านกลับได้");
    // ไฟล์เดิมไม่ใช่ <movie> หรือพัง ได้ไฟล์ใหม่ล้วน (สำเนา .nfo.bak กันของหาย)
    assert_eq!(merge_nfo("<episodedetails><rating>1</rating></episodedetails>", &render_nfo(&meta)), render_nfo(&meta));
}

/// ไฟล์ใหม่ไม่มีค่าช่องไหน แท็กนั้นในไฟล์เดิมยังอยู่ · รหัสอ้างอิงคนละชนิดไม่ทับกัน (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1)
#[test]
fn nfo_keeps_old_value_when_new_field_empty() {
    use super::nfo::merge_nfo;
    let old = "<movie>\n  <rating>6.0</rating>\n  <plot>เรื่องย่อเดิม</plot>\n  <uniqueid type=\"javdb\">YwRb</uniqueid>\n  <uniqueid type=\"num\">OLD-1</uniqueid>\n  <genre>เก่า</genre>\n</movie>\n";
    let meta = JavMeta { code: "ABC-001".into(), title_en: "T".into(), rating: "8.0".into(), tags: vec!["ใหม่".into()], ..Default::default() };
    let out = merge_nfo(old, &render_nfo(&meta));
    assert!(out.contains("<plot>เรื่องย่อเดิม</plot>"), "ไม่มีเรื่องย่อใหม่ เรื่องย่อเดิมอยู่\n{out}");
    assert!(out.contains("<rating>8.0</rating>") && !out.contains("<rating>6.0</rating>"), "มีคะแนนใหม่ ใช้คะแนนใหม่\n{out}");
    assert!(out.contains("<uniqueid type=\"javdb\">YwRb</uniqueid>"), "รหัสของ JavDB อยู่\n{out}");
    assert!(!out.contains("OLD-1") && out.contains(">ABC-001</uniqueid>"), "รหัสชนิดเดียวกันใช้ค่าใหม่\n{out}");
    assert!(!out.contains("<genre>เก่า</genre>"), "แนวใช้ชุดใหม่\n{out}");
}

/// หนังรหัสเดียวกันสองไฟล์ รายการปกจำทั้งสองไฟล์ ไม่ทับด้วยไฟล์ล่าสุด (AUDIT-2026-12-12 ข้อ 9 · BUGS ข้อ 444.1)
#[test]
fn cover_rec_keeps_every_file_of_code() {
    use super::covers::CoverRec;
    use super::covers_keep::{all_ids, merge_ids};
    let cd1 = CoverRec { code: "ABC-123".into(), movie_id: "cd1".into(), movie_ids: merge_ids(None, "cd1"), ..Default::default() };
    let ids = merge_ids(Some(&cd1), "cd2");
    assert_eq!(ids, vec!["cd1".to_string(), "cd2".into()]);
    let cd2 = CoverRec { movie_id: "cd2".into(), movie_ids: ids, ..cd1.clone() };
    assert_eq!(all_ids(&cd2), vec!["cd2".to_string(), "cd1".into()], "movie_id ก่อน ไม่ซ้ำ");
    assert_eq!(merge_ids(Some(&cd2), "cd1").len(), 2, "เตรียมซ้ำไฟล์เดิมไม่เพิ่ม");
    // รายการเก่าก่อนมีช่อง movie_ids อ่านได้ ใช้ movie_id อย่างเดียว
    let old: CoverRec = serde_json::from_str(r#"{"code":"ABC-123","movieId":"cd1"}"#).unwrap_or_default();
    assert_eq!(all_ids(&old), vec!["cd1".to_string()]);
}

/// FANZA ตอบหลายเรื่อง เอาเรื่องที่รหัสตรง ไม่ใช่เรื่องแรก · ไม่มีเรื่องที่ตรงคืนข้อผิดพลาด (AUDIT-2026-12-12 ข้อ 11 · BUGS ข้อ 443.1)
#[test]
fn fanza_picks_matching_item_not_first() {
    let two = r#"{ "result": { "items": [
        { "content_id": "midv00048", "title": "Other movie" },
        { "content_id": "midv00408", "title": "Right movie" }
    ] } }"#;
    let m = parse_fanza_json(two, "m", "MIDV-408").unwrap_or_else(|e| panic!("{e}"));
    assert_eq!(m.title_orig, "Right movie");
    let none = r#"{ "result": { "items": [ { "content_id": "midv00048", "title": "Other movie" }, { "title": "No id" } ] } }"#;
    let e = parse_fanza_json(none, "m", "MIDV-408").err().unwrap_or_default();
    assert!(e.contains("FANZA ตอบมา 2 เรื่อง"), "{e}");
}

/// ตั้งชื่อตามรหัส ป้ายไม่เซ็นเซอร์ ซับจีน 4K เลขแผ่นไม่หาย · หนังสองแผ่นได้ชื่อไม่ชนกัน (AUDIT-2026-12-12 ข้อ 13 · BUGS ข้อ 447.1)
#[test]
fn rename_keeps_edition_and_disc() {
    use super::rename::{edition_parts, split_tail};
    assert_eq!(edition_parts("SSIS-001-UC.mp4"), ("-UC".to_string(), String::new()));
    assert_eq!(edition_parts("SSIS-001-U.mkv").0, "-U");
    assert_eq!(edition_parts("SSIS-001-C.mp4").0, "-C");
    assert_eq!(edition_parts("SSIS-001-4K.mkv").0, "-4K");
    assert_eq!(edition_parts("SSIS-001-leak.mkv").0, "-leak");
    assert_eq!(edition_parts("SSIS-001-CD2.mp4"), (String::new(), "-cd2".to_string()));
    assert_eq!(edition_parts("SSIS-001.mp4"), (String::new(), String::new()));
    let m = JavMeta { code: "SSIS-001".into(), title_en: "Title".into(), ..Default::default() };
    let name = |pat: &str, old: &str| { let (p, t) = split_tail(pat, old); format!("{}{t}", format_pattern(&p, &m, "romaji")) };
    assert_eq!(name("{code} {title}", "SSIS-001-CD1.mkv"), "SSIS-001 Title-cd1");
    assert_ne!(name("{code} {title}", "SSIS-001-CD1.mkv"), name("{code} {title}", "SSIS-001-CD2.mkv"), "สองแผ่นชื่อไม่ชน");
    assert_eq!(name("{code}{edition}{part} {title}", "SSIS-001-UC-CD2.mkv"), "SSIS-001-UC-cd2 Title", "ตัวแทนในแพตเทิร์นไม่ต่อท้ายซ้ำ");
    assert_eq!(name("{code} {title}", "SSIS-001.mkv"), "SSIS-001 Title", "ไฟล์ไม่มีป้าย ชื่อเหมือนเดิม");
}

/// ไฟล์ข้างเคียงแบบ Jellyfin Kodi ย้ายตามตอนตั้งชื่อใหม่ (AUDIT-2026-12-12 ข้อ 30 · BUGS ข้อ 450.3)
#[test]
fn sidecar_tail_accepts_jellyfin_artwork() {
    for ok in ["-fanart.jpg", "-fanart1.jpg", "-thumb.png", "-banner.jpg", "-clearart.png", "-clearlogo.png", "-disc.png", "-trailer.mp4", "-poster.png", "-landscape2.jpg"] {
        assert!(is_sidecar_tail(ok), "{ok} ต้องนับเป็นไฟล์ข้างเคียง");
    }
    for bad in ["-behind.jpg", "-fanart", "-fanart.jp g", "-trailer.a.mp4", "-cd2.mkv"] {
        assert!(!is_sidecar_tail(bad), "{bad} ต้องไม่นับ");
    }
}

/// ย้อนเปลี่ยนชื่อ ไฟล์ที่ข้ามยังจดไว้ กดย้อนซ้ำได้ · ไฟล์ที่คืนแล้วไม่จดซ้ำ (AUDIT-2026-12-12 ข้อ 29 · BUGS ข้อ 450.2)
#[test]
fn undo_keeps_skipped_for_retry() {
    use super::rename::undo_all;
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-undo-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).ok();
    let p = |n: &str| d.join(n).to_string_lossy().to_string();
    std::fs::write(d.join("new-a.mkv"), b"a").ok();
    std::fs::write(d.join("new-b.mkv"), b"b").ok();
    let log = vec![(p("old-a.mkv"), p("new-a.mkv")), (p("old-b.mkv"), p("new-b.mkv"))];
    // ไฟล์ b ถูกเปิดอยู่ ย้ายไม่ได้
    let locked = p("new-b.mkv");
    let (done, left) = undo_all(&log, &|a, b| if a.to_string_lossy() == locked { Err("ถูกเปิดอยู่".into()) } else { std::fs::rename(a, b).map_err(|e| e.to_string()) });
    assert_eq!((done, left.clone()), (1, vec![(p("old-b.mkv"), p("new-b.mkv"))]));
    assert!(d.join("old-a.mkv").exists());
    // ปิดโปรแกรมเล่นแล้วกดย้อนอีกครั้ง
    let (done2, left2) = undo_all(&left, &|a, b| std::fs::rename(a, b).map_err(|e| e.to_string()));
    assert_eq!((done2, left2.len()), (1, 0));
    let _ = std::fs::remove_dir_all(&d);
}

/// หน้า MGStage อ่านรหัสจากแถว 品番 · เว็บพาไปเรื่องอื่นไม่ผ่านตัวเช็กรหัส (AUDIT-2026-12-12 ข้อ 33 · BUGS ข้อ 450.6)
#[test]
fn mgstage_page_code_is_checked() {
    use super::fetch::checked_code;
    use super::fetch_html::parse_mgstage_detail;
    let page = |code: &str| format!("<h1 class=\"tag\">タイトル</h1><table class=\"detail_data\"><tr><th>出演：</th><td><a>女優</a></td></tr><tr><th>品番：</th><td>{code}</td></tr></table>");
    let ok = parse_mgstage_detail(&page("259LUXU-1234"), "m", "259LUXU-1234").unwrap_or_default();
    assert_eq!(ok.code, "259LUXU-1234");
    assert!(checked_code(ok, "259LUXU-1234", "MGStage").is_ok());
    let other = parse_mgstage_detail(&page("259LUXU-1000"), "m", "259LUXU-1234").unwrap_or_default();
    assert!(checked_code(other, "259LUXU-1234", "MGStage").is_err(), "เว็บพาไปเรื่องอื่น");
}

/// แคชปกตามรหัสกับลิงก์ เว็บเปลี่ยนปกได้ไฟล์ใหม่ (AUDIT-2026-12-12 ข้อ 32 · BUGS ข้อ 450.5)
#[test]
fn cover_cache_name_follows_url() {
    use super::fetch_files::cover_cache_name;
    let a = cover_cache_name("SSIS-001", "https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001pl.jpg");
    assert_eq!(a, cover_cache_name("SSIS-001", "https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001pl.jpg"), "ลิงก์เดิมชื่อเดิม");
    assert_ne!(a, cover_cache_name("SSIS-001", "https://pics.dmm.co.jp/mono/movie/adult/ssis001/ssis001pl.jpg"), "ลิงก์ใหม่ไฟล์ใหม่");
    assert!(a.starts_with("SSIS-001-") && a.ends_with(".jpg"), "{a}");
}

/// เรื่องที่ยังไม่ออกหรือยังไม่มีนักแสดงไม่จำลงแคช · วันที่วันนี้ถูกรูปแบบ (AUDIT-2026-12-12 ข้อ 37 · BUGS ข้อ 450.10)
#[test]
fn incomplete_meta_is_not_cached() {
    use super::fetch::{cache_ok, today_ymd};
    let a = vec![Actress { name: "A".into(), ..Default::default() }];
    let full = JavMeta { release_date: "2024-07-02".into(), actresses: a.clone(), ..Default::default() };
    assert!(cache_ok(&full, "2026-12-12"));
    assert!(!cache_ok(&JavMeta { release_date: "2027-01-10".into(), ..full.clone() }, "2026-12-12"), "ยังไม่ออก");
    assert!(!cache_ok(&JavMeta { release_date: String::new(), ..full.clone() }, "2026-12-12"), "ไม่มีวันออก");
    assert!(!cache_ok(&JavMeta { actresses: vec![], ..full }, "2026-12-12"), "ยังไม่มีนักแสดง");
    let t = today_ymd();
    assert!(t.len() == 10 && t.as_bytes()[4] == b'-' && t.as_str() > "2024-01-01", "{t}");
}
