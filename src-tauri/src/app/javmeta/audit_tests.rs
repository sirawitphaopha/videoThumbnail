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

/// ตั้งชื่อตามรหัส ป้ายไม่เซ็นเซอร์ ซับจีน เลขแผ่นไม่หาย · ความละเอียดใช้จากไฟล์จริง ชื่อบอก 4K ไม่เชื่อ (BUGS ข้อ 514.1) · หนังสองแผ่นได้ชื่อไม่ชนกัน (AUDIT-2026-12-12 ข้อ 13 · BUGS ข้อ 447.1)
#[test]
fn rename_keeps_edition_and_disc() {
    use super::rename::{edition_parts, split_tail};
    assert_eq!(edition_parts("SSIS-001-UC.mp4", None), ("-UC".to_string(), String::new()));
    assert_eq!(edition_parts("SSIS-001-U.mkv", None).0, "-U");
    assert_eq!(edition_parts("SSIS-001-C.mp4", None).0, "-C");
    assert_eq!(edition_parts("SSIS-001-4K.mkv", None).0, "", "ชื่อบอก 4K ไม่เชื่อ ใช้ความละเอียดจริง (BUGS ข้อ 514.1)");
    assert_eq!(edition_parts("SSIS-001-4K.mkv", Some((1280, 720))).0, "-720p", "ชื่อบอก 4K แต่ไฟล์จริง 720");
    assert_eq!(edition_parts("SSIS-001.mkv", Some((3840, 2160))).0, "-4K");
    assert_eq!(edition_parts("SSIS-001-UC.mkv", Some((1920, 1080))).0, "-UC-1080p", "ป้ายฉบับก่อน ความละเอียดตาม");
    assert_eq!(edition_parts("SSIS-001-leak.mkv", None).0, "-leak");
    assert_eq!(edition_parts("SSIS-001-CD2.mp4", None), (String::new(), "-cd2".to_string()));
    assert_eq!(edition_parts("SSIS-001.mp4", None), (String::new(), String::new()));
    let m = JavMeta { code: "SSIS-001".into(), title_en: "Title".into(), ..Default::default() };
    let name = |pat: &str, old: &str| { let (p, t) = split_tail(pat, old, None); format!("{}{t}", format_pattern(&p, &m, "romaji")) };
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
    std::fs::create_dir_all(&d).expect("สร้างโฟลเดอร์ทดสอบได้");
    let p = |n: &str| d.join(n).to_string_lossy().to_string();
    std::fs::write(d.join("new-a.mkv"), b"a").expect("เขียนไฟล์จำลอง a ได้");
    std::fs::write(d.join("new-b.mkv"), b"b").expect("เขียนไฟล์จำลอง b ได้");
    let log = vec![(p("old-a.mkv"), p("new-a.mkv")), (p("old-b.mkv"), p("new-b.mkv"))];
    // ไฟล์ b ถูกเปิดอยู่ ย้ายไม่ได้
    let locked = p("new-b.mkv");
    let (done, left) = undo_all(&log, &|a, b| if a.to_string_lossy() == locked { Err("ถูกเปิดอยู่".into()) } else { std::fs::rename(a, b).map_err(|e| e.to_string()) });
    assert_eq!((done, left.clone()), (1, vec![(p("old-b.mkv"), p("new-b.mkv"))]));
    assert!(d.join("old-a.mkv").exists());
    // ปิดโปรแกรมเล่นแล้วกดย้อนอีกครั้ง
    let (done2, left2) = undo_all(&left, &|a, b| std::fs::rename(a, b).map_err(|e| e.to_string()));
    assert_eq!((done2, left2.len()), (1, 0));
    assert!(d.join("old-b.mkv").exists() && !d.join("new-b.mkv").exists(), "ไฟล์ b กลับชื่อเดิมบนดิสก์จริง");
    let _ = std::fs::remove_dir_all(&d);
}

/// หน้า MGStage อ่านรหัสจากแถว 品番 · เว็บพาไปเรื่องอื่นไม่ผ่านตัวเช็กรหัส (AUDIT-2026-12-12 ข้อ 33 · BUGS ข้อ 450.6)
#[test]
fn mgstage_page_code_is_checked() {
    use super::fetch::checked_code;
    use super::fetch_html::parse_mgstage_detail;
    let page = |code: &str| format!("<h1 class=\"tag\">タイトル</h1><table class=\"detail_data\"><tr><th>出演：</th><td><a>女優</a></td></tr><tr><th>品番：</th><td>{code}</td></tr></table>");
    let ok = parse_mgstage_detail(&page("259LUXU-1234"), "m", "259LUXU-1234").expect("อ่านหน้า MGStage ได้");
    assert_eq!(ok.code, "259LUXU-1234");
    assert!(checked_code(ok, "259LUXU-1234", "MGStage").is_ok());
    // อ่านได้จริงและได้รหัสของหน้านั้น ตัวเช็กรหัสจึงปฏิเสธเพราะรหัสไม่ตรง ไม่ใช่เพราะอ่านพังได้รหัสว่าง (Gemini ชี้ BUGS ข้อ 523)
    let other = parse_mgstage_detail(&page("259LUXU-1000"), "m", "259LUXU-1234").expect("อ่านหน้า MGStage ที่พาไปเรื่องอื่นได้");
    assert_eq!(other.code, "259LUXU-1000");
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

/// ข้อ 511 512 514.2 ป้ายในวงเล็บไม่หาย · ลดโมเสก -RM · บลูเรย์ -BD · แผ่นสองแบบ _2 · ป้ายอยู่หลังชื่อ
#[test]
fn bracket_tags_reduced_mosaic_bluray_and_underscore_disc() {
    use super::rename::{edition_parts, size_of_video, split_tail};
    use crate::media::javname::parse_name;
    let tags = |n: &str| parse_name(n).tags;
    assert!(tags("[Reducing Mosaic]AVOP-167 In Kdnapping.ts").contains(&"reduced-mosaic".to_string()));
    assert_eq!(parse_name("[Reducing Mosaic]AVOP-167 In Kdnapping.ts").parsed.code, "AVOP-167", "ป้ายไม่กวนรหัส");
    assert!(tags("FC2PPV 4929323 [Uncensored] Japanese Guy.ts").contains(&"uncensored".to_string()), "ป้ายในวงเล็บเหลี่ยม");
    assert!(tags("[4K]EYAN-188 A Married Woman.mp4").contains(&"4k".to_string()));
    assert!(tags("CAWD-389 ASMR Onasapo (Blu-ray Disc), A Small Devil.mp4").contains(&"bluray".to_string()));
    assert_eq!(parse_name("FC2PPV 4929849 [Debut Shoot] An Innocent _2.ts").disc, Some(2));
    assert_eq!(parse_name("FC2PPV 4929849 [Debut Shoot] An Innocent .ts").disc, None);
    assert_eq!(parse_name("SSIS-001_1.mp4").disc, None, "_1 ไม่นับ แผ่นแรกไม่มีเลขอยู่แล้ว");
    assert_eq!(edition_parts("[Reducing Mosaic]AVOP-167 In.ts", Some((1280, 720))).0, "-RM-720p");
    assert_eq!(edition_parts("CAWD-389 (Blu-ray Disc).mp4", None).0, "-BD");
    assert_eq!(edition_parts("FC2PPV 4929849 A _2.ts", None).1, "-cd2", "ชื่อเรื่องขึ้นต้นด้วย A ไม่ใช่แผ่นที่ 1");
    assert_eq!(edition_parts("FC2PPV 4820182 A Swollen.mp4", None).1, "", "A เป็นคำแรกของชื่อเรื่อง");
    assert_eq!(edition_parts("SSIS-001-A.mp4", None).1, "-cd1", "A ท้ายชื่อคือแผ่นที่ 1");
    assert_eq!(size_of_video("1280 × 720 H.264 High"), Some((1280, 720)));
    assert_eq!(size_of_video("1280 x 720 H.264"), Some((1280, 720)), "ตัว x ธรรมดา");
    assert_eq!(size_of_video("H.264"), None);
    let m = JavMeta { code: "AVOP-167".into(), title_en: "Title".into(), ..Default::default() };
    let (p, tail) = split_tail("{code} {title}", "[Reducing Mosaic]AVOP-167 In.ts", Some((1280, 720)));
    assert_eq!(format!("{}{tail}", format_pattern(&p, &m, "romaji")), "AVOP-167 Title-RM-720p", "ป้ายทุกตัวอยู่หลังชื่อ");
}

/// ข้อ 525 ชื่อเรื่องยาวเกิน 150 ตัวอักษร ป้ายฉบับกับเลขแผ่นต่อท้ายหลังตัดความยาว ต้องไม่หายตอนกดเปลี่ยนชื่อจริง สองแผ่นไม่ชนกัน
#[test]
fn long_title_keeps_tail_through_apply() {
    use super::rename::{apply_all, format_pattern, split_tail, RenameApplyItem};
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-longtail-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).expect("สร้างโฟลเดอร์ทดสอบได้");
    let m = JavMeta { code: "SSIS-001".into(), title_en: "Long Title ".repeat(30), ..Default::default() };
    let mut items = vec![];
    for disc in ["CD1", "CD2"] {
        let old = format!("SSIS-001-UC-{disc}.mkv");
        std::fs::write(d.join(&old), b"x").expect("เขียนไฟล์จำลองได้");
        let (pat, tail) = split_tail("{code} {title}", &old, Some((1920, 1080)));
        let stem = format!("{}{tail}", format_pattern(&pat, &m, "romaji"));
        assert!(stem.chars().count() > 150, "ชื่อยาวเกิน 150 จึงทดสอบกรณีนี้ได้ {}", stem.chars().count());
        items.push(RenameApplyItem { movie_path: d.join(&old).to_string_lossy().to_string(), new_stem: stem });
    }
    let mut log = vec![];
    let done = apply_all(items, &mut log, &mut |_| {}).expect("เปลี่ยนชื่อสองแผ่นได้ ไม่ชนกัน");
    assert_eq!(done, 2);
    let names: Vec<String> = std::fs::read_dir(&d).expect("อ่านโฟลเดอร์ได้").flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
    assert!(names.iter().any(|n| n.ends_with("-UC-1080p-cd1.mkv")), "{names:?}");
    assert!(names.iter().any(|n| n.ends_with("-UC-1080p-cd2.mkv")), "{names:?}");
    let _ = std::fs::remove_dir_all(&d);
}

/// ข้อ 525 โฟลเดอร์ซ้อนลึกจนเหลือที่ไม่ถึง 8 ตัวอักษร คืนชื่อว่าง ไม่บังคับตัดแบบที่ Windows รับไม่ได้
#[test]
fn fit_stem_refuses_when_no_room() {
    use super::rename::{fit_stem, MAX_PATH_CHARS};
    let deep = std::path::PathBuf::from("C:\\".to_string() + &"a".repeat(MAX_PATH_CHARS - 10));
    assert_eq!(fit_stem(&deep, "SSIS-001 Title", 5), (String::new(), true));
    assert_eq!(fit_stem(std::path::Path::new("C:\\x"), "SSIS-001", 5), ("SSIS-001".to_string(), false));
}

/// ข้อ 526 ตัวแกะป้ายกับเลขแผ่น · เลขท้ายรหัสซ้ำกับส่วนหน้า · ป้ายสั้นในชื่อเรื่องไม่นับ · เลขแผ่นมีวรรค · ป้ายลดโมเสกขีดล่าง · ช่องว่างก่อนนามสกุล
#[test]
fn edition_parser_edge_cases() {
    use crate::media::javname::parse_name;
    let has = |n: &str, t: &str| parse_name(n).tags.iter().any(|x| x == t);
    assert!(has("259LUXU-259-C.mp4", "chinese-sub"), "เลข 259 ซ้ำกับส่วนหน้าของรหัส");
    assert!(has("300MIUM-300-UC.mp4", "uncensored"));
    assert!(!has("SSIS-001 I Love U.mp4", "uncensored"), "U ในชื่อเรื่องไม่ใช่ป้าย");
    assert!(!has("SSIS-001 Ch.1 Story.mp4", "chinese-sub"), "Ch ในชื่อเรื่องไม่ใช่ป้าย");
    assert!(has("SSIS-001-UC.mp4", "uncensored") && has("SSIS-001-UC.mp4", "chinese-sub"), "ป้ายติดหลังรหัสยังได้");
    assert_eq!(parse_name("SSIS-001 Part 2.mp4").disc, Some(2));
    assert_eq!(parse_name("SSIS-001 CD 2.mp4").disc, Some(2));
    assert_eq!(parse_name("SSIS-001 Disc-3.mp4").disc, Some(3));
    assert_eq!(parse_name("SSIS-001 Title CD2.mp4").disc, Some(2), "เลขแผ่นท้ายชื่อเรื่องยังได้");
    assert!(has("[Reducing_Mosaic]AVOP-167.ts", "reduced-mosaic"));
    assert!(has("AVOP-167 Reduced-Mosaic.ts", "reduced-mosaic"));
    assert_eq!(parse_name("FC2PPV 4929849 An Innocent _2 .ts").disc, Some(2), "ช่องว่างก่อนนามสกุล");
}

/// ข้อ 527 รหัสที่ต่อเข้าลิงก์ถูกเข้ารหัส วรรคกับอักขระพิเศษไม่ทำให้ curl พัง · รหัสปกติไม่เปลี่ยน
#[test]
fn url_part_encodes_spaces_and_specials() {
    use super::fetch::url_part;
    assert_eq!(url_part("SSIS-001"), "SSIS-001");
    assert_eq!(url_part("FC2 PPV 123456"), "FC2%20PPV%20123456");
    assert_eq!(url_part("A&B=C?#"), "A%26B%3DC%3F%23");
    assert_eq!(url_part("松"), "%E6%9D%BE");
}

/// ข้อ 538 ลิงก์เปิดหน้าต่างเว็บเข้ารหัสรหัสที่มีวรรค
#[test]
fn web_window_site_url_encodes_code() {
    use super::webview::site_url;
    assert_eq!(site_url("javdb", "fc2 ppv 123").map(|x| x.0).ok().as_deref(), Some("https://javdb.com/search?q=FC2%20PPV%20123&f=all&locale=en"));
    assert_eq!(site_url("javbus", "SSIS-001").map(|x| x.0).ok().as_deref(), Some("https://www.javbus.com/SSIS-001"));
    assert!(site_url("javbus", "  ").is_err());
}

/// ข้อ 543 ครอปรูปขนาด 0 ไม่พัง · ค่า NaN Infinity ใช้ทั้งรูป · ลายน้ำดูเฉพาะชื่อเว็บ
#[test]
fn crop_geo_survives_zero_and_nan_and_watermark_by_host() {
    use super::covers_img::{crop_geo, watermark_of};
    use crate::cover::poster_image::Geometry;
    let empty = image::RgbImage::new(0, 0);
    let g = Geometry { mode: "crop".into(), x: 0.1, y: 0.1, w: 0.5, h: 0.5, ..Default::default() };
    assert_eq!(crop_geo(&empty, &g).dimensions(), (0, 0));
    let img = image::RgbImage::new(100, 80);
    let nan = Geometry { mode: "crop".into(), x: f64::NAN, y: f64::INFINITY, w: f64::NAN, h: f64::NEG_INFINITY, tilt: f64::NAN, ..Default::default() };
    assert_eq!(crop_geo(&img, &nan).dimensions(), (100, 80), "ค่าเพี้ยนใช้ทั้งรูป ไม่ใช่ 1×1");
    assert_eq!(watermark_of("https://pics.dmm.co.jp/x.jpg?ref=javdb"), None, "javdb ในส่วนท้ายลิงก์ของเว็บอื่นไม่นับ");
    assert_eq!(watermark_of("https://c0.jdbstatic.com/covers/ab.jpg"), Some("javdb.com"));
    assert_eq!(watermark_of("https://www.javbus.com/pics/cover/x.jpg"), Some("javbus.com"));
}

/// ข้อ 544 รายการไฟล์ของรหัสตัดช่องว่างก่อนเช็กว่าง · keep_manual ไม่ยกผลเทียบปกเดิมของรอบเก่ามา
#[test]
fn cover_ids_trim_and_existing_not_carried() {
    use super::covers::CoverRec;
    use super::covers_keep::{all_ids, keep_manual, merge_ids};
    let r = CoverRec { movie_id: " m1 ".into(), movie_ids: vec!["  ".into(), "m1".into(), "m2".into()], ..Default::default() };
    assert_eq!(all_ids(&r), vec!["m1".to_string(), "m2".to_string()]);
    assert_eq!(merge_ids(Some(&r), "  "), vec!["m1".to_string(), "m2".to_string()], "ช่องว่างไม่เพิ่ม");
    let old = CoverRec { digital: Some("d.jpg".into()), chosen: "digital".into(), method: "manual".into(), existing: Some(crate::media::imghash::Compare { dhash: 0, ahash: 0, verdict: "same".into() }), ..Default::default() };
    let mut fresh = CoverRec { digital: Some("d.jpg".into()), chosen: "digital".into(), existing: None, ..Default::default() };
    keep_manual(&old, &mut fresh);
    assert!(fresh.existing.is_none(), "ผลเทียบของรอบเก่าไม่ถูกยกมา (คิดใหม่ใน covers.rs)");
}

/// ข้อ 546 รหัสในลิงก์ปกตัดที่ ? # · ลิงก์ปกเล็ก · รหัสปกดีวีดีสร้างเฉพาะรหัสที่ถูกรูปแบบ
#[test]
fn cover_url_helpers_validate() {
    use super::covers_url::{cid_in_url, dvd_cids_with, ps_url};
    assert_eq!(cid_in_url("https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001pl.jpg").as_deref(), Some("ssis00001"));
    assert_eq!(cid_in_url("https://pics.dmm.co.jp/digital/video/ssis00001?x=1").as_deref(), Some("ssis00001"));
    assert_eq!(cid_in_url("https://example.com/a.jpg"), None);
    assert_eq!(ps_url("https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001pl.jpg").as_deref(), Some("https://pics.dmm.co.jp/digital/video/ssis00001/ssis00001ps.jpg"));
    assert_eq!(ps_url("https://other.com/xpl.jpg"), None);
    assert_eq!(dvd_cids_with("", "SSIS-001", None), vec!["ssis001".to_string(), "ssis00001".to_string()]);
    assert_eq!(dvd_cids_with("1", "START-608", Some("1start00608")), vec!["1start608".to_string(), "1start00608".to_string()]);
    assert!(dvd_cids_with("", "FC2-PPV-123456", None).is_empty(), "ชื่อค่ายมีขีด FC2-PPV ไม่ใช่ตัวอักษรตัวเลขล้วน");
    assert!(dvd_cids_with("", "SSIS-", None).is_empty(), "ไม่มีเลขเรื่อง");
    assert_eq!(dvd_cids_with("", "SSIS-001", Some("")), vec!["ssis001".to_string(), "ssis00001".to_string()], "รหัสดิจิทัลว่างไม่เพิ่ม");
}

/// ข้อ 551 ชื่อแคชปกต่างกันเมื่อลิงก์ต่าง · นามสกุลรูปนักแสดงตัวเล็กเฉพาะที่รู้จัก
#[test]
fn cover_cache_name_and_photo_ext() {
    use super::fetch_files::{cover_cache_name, photo_ext};
    use std::path::Path;
    let a = cover_cache_name("ABC-001", "https://a.example/1.jpg");
    let b = cover_cache_name("ABC-001", "https://a.example/2.jpg");
    assert_ne!(a, b, "รหัสเดียวกันคนละลิงก์ได้ชื่อต่างกัน");
    assert_eq!(a, cover_cache_name("ABC-001", "https://a.example/1.jpg"), "ลิงก์เดิมได้ชื่อเดิม");
    assert!(a.ends_with(".jpg"));
    assert_eq!(photo_ext(Path::new("x.PNG")), "png");
    assert_eq!(photo_ext(Path::new("x.exe")), "jpg");
    assert_eq!(photo_ext(Path::new("x")), "jpg");
}

/// ข้อ 553 ตัดข้อความญี่ปุ่นยาวไม่พัง · HTML เพี้ยน <th</th>> ไม่พัง · ตารางอ่านถึง </table> · ชื่อนักแสดงไม่ซ้ำ
#[test]
fn html_parsers_survive_utf8_and_broken_tags() {
    use super::fetch_html::{parse_javdb_detail, parse_javdb_search, parse_mgstage_detail, slice_up_to};
    assert_eq!(slice_up_to("あいう", 4), "あ", "ไม่ตัดกลางตัว");
    assert_eq!(slice_up_to("ab", 10), "ab");
    let jp = "あ".repeat(500);
    // ไม่มี </a> เลย ตัดที่ 1200 ไบต์ซึ่งตกกลางตัว
    let search = format!(r#"<div class="movie-list"><a href="/v/xx" {jp}"#);
    let _ = parse_javdb_search(&search, "ABC-001");
    // ปกไม่มี src ไล่หา <img ใน 800 ไบต์ถัดไปซึ่งตกกลางตัว
    let detail = format!(r#"<div class="video-detail"><div class="video-cover">{jp}<img src="x.jpg"></div>"#);
    let _ = parse_javdb_detail(&detail, "m", "ABC-001");
    let broken = r#"<table class="detail_data"><th</th>><td>x</td></table>"#;
    let _ = parse_mgstage_detail(broken, "m", "ABC-001");
    let html = r##"<h1 class="tag">題名</h1><table class="detail_data"><tr><th>品番：</th><td>ABC-001</td></tr><tr><th>出演：</th><td><a href="#">女優A</a><a href="#">女優A</a></td></tr></table><table><tr><th>品番：</th><td>ZZZ-999</td></tr></table>"##;
    let m = parse_mgstage_detail(html, "m", "ABC-001").ok().unwrap_or_default();
    assert_eq!(m.code, "ABC-001", "ตารางท้ายหน้าไม่เขียนทับรหัส");
    assert_eq!(m.actresses.len(), 1, "ชื่อซ้ำไม่เพิ่มสองคน");
}

/// ข้อ 555 JavBus HTML เพี้ยน <p</p>> ไม่พัง · ปกลิงก์ // · ชื่อนักแสดงในกล่อง genre ไม่ปนแท็ก · ช่องแรกชนะ
#[test]
fn javbus_broken_p_cover_and_star_genre() {
    use super::fetch_javbus::parse_javbus_detail;
    let html = r##"<h3>ABC-001 題名</h3><a class="bigImage" href="//cdn.example/a.jpg"><img></a><div class="col-md-3 info"><p</p>><pre>x</pre><p><span>製作商:</span> <a href="/studio/1">メーカー甲</a></p><p><span class="genre"><a href="/genre/1">巨乳</a></span><span class="genre"><a href="/star/9">女優A</a></span></p><p><span>製作商:</span> <a href="/studio/2">メーカー乙</a></p></div>"##;
    let m = parse_javbus_detail(html, "m", "ABC-001").ok().unwrap_or_default();
    assert_eq!(m.cover_url, "https://cdn.example/a.jpg");
    assert_eq!(m.tags, vec!["巨乳".to_string()], "ลิงก์ /star/ ไม่ปนแท็ก");
    assert_eq!(m.studio, "メーカー甲", "ช่องท้ายหน้าไม่เขียนทับ");
}

/// ข้อ 556 JavLibrary ค้นข้อความญี่ปุ่นยาวไม่พัง · #video_jacket_img ใน <style> ไม่ทำให้ปกว่าง · ลิงก์ / เดี่ยว · วันที่ทับ
#[test]
fn javlibrary_utf8_style_cover_and_date() {
    use super::fetch_javlibrary::{parse_javlibrary_detail, parse_javlibrary_search};
    let jp = "あ".repeat(400);
    let search = format!(r#"<div class="videos"><a href="./?v=javabc" {jp}"#);
    let _ = parse_javlibrary_search(&search, "ABC-001");
    let html = r#"<style>#video_jacket_img{width:1px}</style><div id="video_title"><h3><a href="/?v=javabc">ABC-001 題名</a></h3></div><img id="video_jacket_img" src="/img/abc001pl.jpg"><div id="video_id"><td class="text">ABC-001</td></div><div id="video_date"><td class="text">2021/02/18</td></tr>"#;
    let m = parse_javlibrary_detail(html, "m", "ABC-001").ok().unwrap_or_default();
    assert_eq!(m.cover_url, "https://www.javlibrary.com/img/abc001pl.jpg");
    assert_eq!(m.release_date, "2021-02-18");
}

/// ข้อ 558 r18.dev รูป nowprinting ไม่เก็บ ลิงก์ // เติม https: ชื่อซ้ำไม่เพิ่ม · FANZA volume ตัวเลข ruby ฮิระงะนะไม่ลงโรมาจิ
#[test]
fn json_sources_thumbs_volume_and_ruby() {
    use super::fetch_json::{parse_fanza_json, parse_r18dev_json, r18_thumb};
    assert_eq!(r18_thumb("nowprinting.gif"), "");
    assert_eq!(r18_thumb("//pics.dmm.co.jp/mono/actjpgs/a.jpg"), "https://pics.dmm.co.jp/mono/actjpgs/a.jpg");
    assert_eq!(r18_thumb("a.jpg"), "https://pics.dmm.co.jp/mono/actjpgs/a.jpg");
    let r = r#"{"dvd_id":"ABC-001","release_date":"2021/02/18 10:00","actresses":[{"name_romaji":"Aoi Rena","image_url":"nowprinting.gif"},{"name_romaji":"Aoi Rena"}]}"#;
    let m = parse_r18dev_json(r, "m", "ABC-001").ok().unwrap_or_default();
    assert_eq!(m.actresses.len(), 1, "ชื่อซ้ำไม่เพิ่ม");
    assert_eq!(m.actresses[0].thumb, "");
    assert_eq!(m.release_date, "2021-02-18");
    let f = r#"{"result":{"items":[{"content_id":"abc00001","title":"題名","date":"2021-02-18 10:00:00","volume":147,"iteminfo":{"actress":[{"name":"葵れな","ruby":"あおいれな"},{"name":"葵れな","ruby":"あおいれな"}]}}]}}"#;
    let g = parse_fanza_json(f, "m", " ABC-001 ").ok().unwrap_or_default();
    assert_eq!(g.runtime, "147", "volume ตัวเลข");
    assert_eq!(g.code, "ABC-001");
    assert_eq!(g.actresses.len(), 1);
    assert_eq!((g.actresses[0].kanji.as_str(), g.actresses[0].romaji.as_str()), ("葵れな", ""), "ฮิระงะนะไม่ลงโรมาจิ");
}

/// ข้อ 565 ชื่อญี่ปุ่นอย่างเดียวส่งออกแล้วอ่านกลับ ชื่ออังกฤษยังว่าง · <altname> ไม่ทับชื่อหลัก · <Title> ตัวใหญ่ไม่ต่อท้ายซ้ำ · วันที่ทับ
#[test]
fn nfo_roundtrip_altname_and_case() {
    use super::nfo::merge_nfo;
    let m = JavMeta { code: "ABC-001".into(), title_orig: "題名".into(), ..Default::default() };
    let back = parse_nfo(&render_nfo(&m), "m").ok().unwrap_or_default();
    assert_eq!((back.title_orig.as_str(), back.title_en.as_str()), ("題名", ""), "ชื่ออังกฤษไม่เปื้อนชื่อญี่ปุ่น");
    let xml = "<movie><premiered>2021/02/18 10:00</premiered><actor><name>Aoi Rena</name><altname>Rena Aoi</altname><altname>葵れな</altname></actor></movie>";
    let p = parse_nfo(xml, "m").ok().unwrap_or_default();
    let a = &p.actresses[0];
    assert_eq!((a.romaji.as_str(), a.kanji.as_str()), ("Aoi Rena", "葵れな"), "ชื่อหลักไม่ถูกทับ");
    assert_eq!(a.aliases, vec!["Rena Aoi".to_string()], "ชื่ออังกฤษอีกแบบเป็นชื่ออื่น");
    assert_eq!(p.release_date, "2021-02-18");
    let old = "<movie>\n  <Title>เก่า</Title>\n  <Custom>x</Custom>\n</movie>";
    let out = merge_nfo(old, &render_nfo(&m));
    assert!(!out.contains("<Title>"), "แท็กตัวใหญ่ที่โปรแกรมดูแลอยู่แล้วไม่ต่อท้ายซ้ำ");
    assert!(out.contains("<Custom>x</Custom>"), "แท็กที่ไม่ได้ดูแลยังคงอยู่");
}

/// ข้อ 573.6 ส่งออก .nfo ทับไฟล์ที่ Jellyfin เขียนไว้จริง แท็กที่โปรแกรมไม่ได้ดูแลคงอยู่ แท็กที่ดูแลไม่ซ้ำ ไม่มีแท็กของเดิมสองชุด
#[test]
fn nfo_export_over_jellyfin_file() {
    use super::nfo::merge_nfo;
    let jellyfin = "<?xml version=\"1.0\" encoding=\"utf-8\" standalone=\"yes\"?>\n<movie>\n  <plot><![CDATA[เรื่องย่อเดิม]]></plot>\n  <lockdata>false</lockdata>\n  <dateadded>2024-01-02 03:04:05</dateadded>\n  <title>Old Title</title>\n  <originaltitle>題名旧</originaltitle>\n  <rating>7.5</rating>\n  <year>2021</year>\n  <runtime>120</runtime>\n  <uniqueid type=\"imdb\">tt0000001</uniqueid>\n  <uniqueid type=\"tmdb\">123</uniqueid>\n  <fileinfo>\n    <streamdetails>\n      <video><codec>h264</codec><width>1920</width><height>1080</height></video>\n    </streamdetails>\n  </fileinfo>\n  <art><poster>D:\\AV\\ABC-001-poster.jpg</poster></art>\n</movie>\n";
    let m = JavMeta { code: "ABC-001".into(), title_orig: "題名新".into(), title_en: "New Title".into(), runtime: "125".into(), ..Default::default() };
    let out = merge_nfo(jellyfin, &render_nfo(&m));
    assert_eq!(out.matches("<title>").count(), 1, "ชื่อเรื่องไม่ซ้ำ {out}");
    assert!(out.contains("<title>New Title</title>") && !out.contains("Old Title"), "ชื่อเรื่องใช้ค่าใหม่");
    assert!(out.contains("<lockdata>false</lockdata>") && out.contains("<dateadded>2024-01-02 03:04:05</dateadded>"), "แท็กของ Jellyfin คงอยู่");
    assert!(out.contains("<streamdetails>") && out.contains("<art>"), "กลุ่มแท็กซ้อนของ Jellyfin คงอยู่ทั้งก้อน");
    assert!(out.contains("<uniqueid type=\"imdb\">tt0000001</uniqueid>"), "uniqueid ชนิดที่โปรแกรมไม่ได้เขียนคงอยู่");
    assert_eq!(out.matches("<runtime>").count(), 1, "ความยาวไม่ซ้ำ");
    assert!(parse_nfo(&out, "m").is_ok(), "ไฟล์ที่รวมแล้วยังอ่านกลับได้");
}

/// ข้อ 571.8 ไฟล์ชั่วคราวตอนดาวน์โหลดปกคงนามสกุลรูปไว้ท้ายสุด ตัวอ่านขนาดรูปอ่านได้
#[test]
fn download_part_path_keeps_image_extension() {
    use super::fetch_files::part_path;
    use std::path::Path;
    assert_eq!(part_path(Path::new("D:/x/bus.jpg")), Path::new("D:/x/bus.part.jpg"));
    assert_eq!(part_path(Path::new("D:/x/a.b.png")), Path::new("D:/x/a.b.part.png"));
    let dir = std::env::temp_dir().join(format!("ms-part-{}", std::process::id()));
    let _ = std::fs::create_dir_all(&dir);
    let p = part_path(&dir.join("c.png"));
    image::RgbImage::new(3, 2).save(&p).ok();
    assert_eq!(image::image_dimensions(&p).ok(), Some((3, 2)), "อ่านขนาดรูปจากไฟล์ชั่วคราวได้");
    let _ = std::fs::remove_dir_all(&dir);
}

/// BUGS ข้อ 583.6 เว็บส่งรูป PNG มาในลิงก์ .jpg โปรแกรมเก็บเป็น .jpg ตัวอ่านขนาดต้องดูเนื้อไฟล์ ไม่เชื่อนามสกุล
#[test]
fn image_dims_reads_png_saved_as_jpg() {
    let dir = std::env::temp_dir().join("mk_png_as_jpg");
    let _ = std::fs::create_dir_all(&dir);
    let p = dir.join("cover.jpg");
    let img = image::RgbImage::from_pixel(5, 7, image::Rgb([200, 100, 50]));
    let mut buf = std::io::Cursor::new(Vec::new());
    assert!(img.write_to(&mut buf, image::ImageFormat::Png).is_ok());
    assert!(std::fs::write(&p, buf.into_inner()).is_ok());
    // ตัวอ่านเดิมดูนามสกุลอ่านไม่ได้ (บั๊กที่เจอ) ตัวใหม่อ่านได้
    assert!(image::image_dimensions(&p).is_err());
    assert_eq!(super::covers_url::image_dims(&p).ok(), Some((5, 7)));
    let _ = std::fs::remove_dir_all(&dir);
}

/// ข้อ 584.24 ป้าย debut จากคำว่า Debut ทั้งคำหรือ デビュー · Debutante ไม่ใช่
#[test]
fn debut_tag_from_name() {
    use crate::media::javname::parse_name;
    let has = |n: &str| parse_name(n).tags.iter().any(|x| x == "debut");
    assert!(has("CAWB-022 Leading To Her Secret AV Debut- Sh.mp4"));
    assert!(has("CAWB-018 Makes Her AV Debut..mp4"));
    assert!(has("MIDV-001 新人 AVデビュー.mp4"));
    assert!(!has("SSIS-001 The Debutante Ball.mp4"), "Debutante ไม่ใช่คำว่า Debut");
    assert!(!has("SSIS-001 Story.mp4"));
}

/// ปก MGStage หน้าจริงมีคำ link_magnify กับ enlarge_image ในสคริปต์ก่อนแท็กรูป · ไล่จนเจอแท็กจริง ไม่มีแท็กใช้ og:image
/// (BUGS ข้อ 584.176 ผ่าน VPN ญี่ปุ่นได้หน้า 200GANA-2814 แต่ปกว่าง)
#[test]
fn mgstage_cover_skips_script_and_uses_og_image() {
    use super::fetch_html::parse_mgstage_detail;
    let body = "<table class=\"detail_data\"><tr><th>品番：</th><td>200GANA-2814</td></tr></table>";
    let script = "<script>$('#sample-photo a, a.link_magnify').lightBox(); $(\"img.enlarge_image\").bind(\"click\");</script>";
    let og = "<meta property=\"og:image\" content=\"https://image.mgstage.com/images/nanpatv/200gana/2814/pb_e_200gana-2814.jpg\">";
    let only_og = format!("<html><head>{og}</head>{script}<h1 class=\"tag\">x</h1>{body}</html>");
    let m = parse_mgstage_detail(&only_og, "m", "200GANA-2814").unwrap_or_default();
    assert_eq!(m.cover_url, "https://image.mgstage.com/images/nanpatv/200gana/2814/pb_e_200gana-2814.jpg");
    let with_tag = format!("<html><head>{og}</head>{script}<h1 class=\"tag\">x</h1><a class=\"link_magnify\" href=\"https://image.mgstage.com/big.jpg\"><img></a>{body}</html>");
    assert_eq!(parse_mgstage_detail(&with_tag, "m", "200GANA-2814").unwrap_or_default().cover_url, "https://image.mgstage.com/big.jpg");
}
