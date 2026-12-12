use super::fetch_json::{parse_fanza_json, parse_r18dev_json, r18_checked};
use super::fetch_html::{
    parse_javbus_detail, parse_javdb_detail, parse_javdb_search, parse_javlibrary_detail,
    parse_javlibrary_search, parse_mgstage_detail,
};
use super::nfo::{parse_nfo, render_nfo};
use super::rename::{fit_stem, format_pattern, is_sidecar_tail, sanitize_filename, MAX_PATH_CHARS};
use super::fetch::photo_key;
use super::{Actress, JavMeta, JavMetaStore};

#[test]
fn nfo_roundtrip_preserves_fields() {
    let m = JavMeta {
        movie_id: "m1".into(),
        code: "SSIS-001".into(),
        title_orig: "夜明けの静かな部屋で".into(),
        title_en: "In the Quiet Room at Dawn".into(),
        release_date: "2024-03-12".into(),
        studio: "S1 NO.1 STYLE".into(),
        label: "S1".into(),
        series: "Dawn Collection".into(),
        director: "K. Sato".into(),
        actresses: vec![Actress {
            name: "Aoi Sakura".into(),
            romaji: "Aoi Sakura".into(),
            kanji: "葵さくら".into(),
            aliases: vec![],
        }],
        tags: vec!["เดี่ยว".into(), "ดราม่า".into()],
        cover_url: String::new(),
        source: "nfo".into(),
        updated_at: String::new(),
    };
    let xml = render_nfo(&m);
    let parsed = parse_nfo(&xml, "m1").ok().unwrap_or_default();
    assert_eq!(parsed.code, "SSIS-001");
    assert_eq!(parsed.title_orig, "夜明けの静かな部屋で");
    assert_eq!(parsed.title_en, "In the Quiet Room at Dawn");
    assert_eq!(parsed.release_date, "2024-03-12");
    assert_eq!(parsed.studio, "S1 NO.1 STYLE");
    assert_eq!(parsed.series, "Dawn Collection");
    assert_eq!(parsed.director, "K. Sato");
    assert_eq!(parsed.actresses.len(), 1);
    assert_eq!(parsed.actresses[0].romaji, "Aoi Sakura");
    assert_eq!(parsed.actresses[0].kanji, "葵さくら");
    assert_eq!(parsed.tags, vec!["เดี่ยว", "ดราม่า"]);
}

#[test]
fn store_upsert_reload_and_remove() {
    let dir = std::env::temp_dir().join(format!("medikammer-javmeta-test-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let path = dir.join("jav_meta.json");
    let store = JavMetaStore::load(path.clone());
    let saved = store.upsert(JavMeta {
        movie_id: "id-1".into(),
        code: "abw-312".into(),
        studio: "Prestige".into(),
        ..Default::default()
    });
    assert!(saved.is_ok());
    let reloaded = JavMetaStore::load(path);
    let got = reloaded.get("id-1");
    assert_eq!(got.as_ref().map(|x| x.code.as_str()), Some("ABW-312"));
    assert_eq!(got.as_ref().map(|x| x.studio.as_str()), Some("Prestige"));
    assert_eq!(reloaded.remove("id-1"), Ok(true));
    assert_eq!(reloaded.get("id-1"), None);
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn parse_r18dev_and_fanza_fixtures() {
    let r18 = r#"{
        "dvd_id": "SSIS-001",
        "title_ja": "夜明けの静かな部屋で",
        "title_en": "In the Quiet Room at Dawn",
        "release_date": "2024-03-12",
        "maker": { "name_romaji": "S1 NO.1 STYLE" },
        "actresses": [{ "name_romaji": "Aoi Sakura", "name_kanji": "葵さくら" }],
        "categories": [{ "name_en": "Drama" }],
        "jacket_full_url": "https://example.com/ssis001pl.jpg"
    }"#;
    let m = parse_r18dev_json(r18, "m1", "SSIS-001").ok().unwrap_or_default();
    assert_eq!(m.code, "SSIS-001");
    assert_eq!(m.studio, "S1 NO.1 STYLE");
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(m.actresses[0].romaji, "Aoi Sakura");
    assert_eq!(m.cover_url, "https://example.com/ssis001pl.jpg");

    let fanza = r#"{
        "result": {
            "items": [{
                "content_id": "midv00408",
                "title": "週末の温泉旅行",
                "date": "2024-07-02 10:00:00",
                "imageURL": { "large": "https://example.com/midv408pl.jpg" },
                "iteminfo": {
                    "maker": [{ "name": "MOODYZ" }],
                    "actress": [{ "name": "葵さくら", "ruby": "Aoi Sakura" }],
                    "genre": [{ "name": "温泉" }]
                }
            }]
        }
    }"#;
    let m2 = parse_fanza_json(fanza, "m2", "MIDV-408").ok().unwrap_or_default();
    assert_eq!(m2.code, "MIDV-408");
    assert_eq!(m2.studio, "MOODYZ");
    assert_eq!(m2.release_date, "2024-07-02");
    assert_eq!(m2.actresses.len(), 1);
    assert_eq!(m2.actresses[0].kanji, "葵さくら");
}

#[test]
fn format_pattern_and_sanitize() {
    let m = JavMeta {
        code: "SSIS-001".into(),
        title_en: "Dawn: Quiet / Room?".into(),
        release_date: "2024-03-12".into(),
        studio: "S1 NO.1 STYLE".into(),
        actresses: vec![Actress { name: "Aoi Sakura".into(), romaji: "Aoi Sakura".into(), kanji: "葵さくら".into(), aliases: vec![] }],
        ..Default::default()
    };
    let name = format_pattern("{code} [{actress}] {title}", &m, "romaji");
    assert_eq!(name, "SSIS-001 [Aoi Sakura] Dawn Quiet Room");
    assert_eq!(sanitize_filename("a:b*c?d<>|... "), "a b c d");
}

#[test]
fn parse_javdb_and_mgstage_fixtures() {
    let search = r#"
        <div class="movie-list">
            <div class="item">
                <a href="/v/YwRbJp" class="box">
                    <div class="video-title"><strong>HEZ-945</strong> タイトル</div>
                </a>
            </div>
        </div>
    "#;
    assert_eq!(parse_javdb_search(search, "HEZ-945").as_deref(), Some("/v/YwRbJp"));
    assert_eq!(parse_javdb_search(search, "hez945").as_deref(), Some("/v/YwRbJp"));

    let detail = r#"
        <div class="video-detail">
            <h2><strong class="current-title">夫が単身赴任中 &amp; テスト</strong></h2>
            <img class="video-cover" src="https://c0.jdbstatic.com/covers/yw/YwRbJp.jpg" />
            <nav class="panel movie-panel-info">
                <div class="panel-block"><strong>ID:</strong><span class="value"><a href="/video_codes/HEZ">HEZ</a>-945</span></div>
                <div class="panel-block"><strong>Released Date:</strong><span class="value">2026-12-11</span></div>
                <div class="panel-block"><strong>Director:</strong><span class="value"><a href="/d/1">MYZ</a></span></div>
                <div class="panel-block"><strong>Maker:</strong><span class="value"><a href="/m/1">ホットエンターテイメント</a></span></div>
                <div class="panel-block"><strong>Tags:</strong><span class="value"><a href="/t/1">Married Woman</a>, <a href="/t/2">Solowork</a></span></div>
                <div class="panel-block"><strong>Actor(s):</strong><span class="value"><a class="actor-female" href="/a/1">鳴海小雪</a>, <a href="/a/2">男優A</a></span></div>
            </nav>
        </div>
    "#;
    let jm = parse_javdb_detail(detail, "m3", "HEZ-945").ok().unwrap_or_default();
    assert_eq!(jm.code, "HEZ-945");
    assert_eq!(jm.title_orig, "夫が単身赴任中 & テスト");
    assert_eq!(jm.release_date, "2026-12-11");
    assert_eq!(jm.director, "MYZ");
    assert_eq!(jm.studio, "ホットエンターテイメント");
    assert_eq!(jm.tags, vec!["Married Woman", "Solowork"]);
    assert_eq!(jm.actresses.len(), 1);
    assert_eq!(jm.actresses[0].kanji, "鳴海小雪");
    assert_eq!(jm.cover_url, "https://c0.jdbstatic.com/covers/yw/YwRbJp.jpg");
    assert_eq!(jm.source, "JavDB");

    let mgs = r#"
        <h1 class="tag">プレステージ作品</h1>
        <a class="link_magnify" href="https://image.mgstage.com/images/prestige/abw/312/pb_e_abw-312.jpg"></a>
        <table class="detail_data">
            <tr><th>出演：</th><td><a href="/a">八掛うみ</a></td></tr>
            <tr><th>メーカー：</th><td><a href="/m">プレステージ</a></td></tr>
            <tr><th>レーベル：</th><td><a href="/l">ABSOLUTELY WONDERFUL</a></td></tr>
            <tr><th>配信開始日：</th><td>2024/01/15</td></tr>
            <tr><th>ジャンル：</th><td><a href="/g1">単体作品</a><a href="/g2">美少女</a></td></tr>
        </table>
    "#;
    let mm = parse_mgstage_detail(mgs, "m4", "ABW-312").ok().unwrap_or_default();
    assert_eq!(mm.code, "ABW-312");
    assert_eq!(mm.title_orig, "プレステージ作品");
    assert_eq!(mm.studio, "プレステージ");
    assert_eq!(mm.label, "ABSOLUTELY WONDERFUL");
    assert_eq!(mm.release_date, "2024-01-15");
    assert_eq!(mm.actresses.len(), 1);
    assert_eq!(mm.actresses[0].kanji, "八掛うみ");
    assert_eq!(mm.tags, vec!["単体作品", "美少女"]);
    assert_eq!(mm.source, "MGStage");

    let jb = r#"
        <h3>SSIS-001 夜明けの部屋</h3>
        <a class="bigImage" href="/pics/cover/ssis001.jpg"></a>
        <div class="col-md-3 info">
            <p><span class="header">識別碼:</span> SSIS-001</p>
            <p><span class="header">發行日期:</span> 2024-03-12</p>
            <p><span class="header">製作商:</span> <a href="/studio/1">S1 NO.1 STYLE</a></p>
            <span class="genre"><label><a href="/g/1">単体作品</a></label></span>
            <div class="star-name"><a href="/star/1">葵つかさ</a></div>
        </div>
    "#;
    let jbm = parse_javbus_detail(jb, "m5", "SSIS-001").ok().unwrap_or_default();
    assert_eq!(jbm.code, "SSIS-001");
    assert_eq!(jbm.title_orig, "夜明けの部屋");
    assert_eq!(jbm.studio, "S1 NO.1 STYLE");
    assert_eq!(jbm.cover_url, "https://www.javbus.com/pics/cover/ssis001.jpg");
    assert_eq!(jbm.actresses[0].kanji, "葵つかさ");
    assert_eq!(jbm.source, "JavBus");

    let jls = r#"<div class="videos"><div class="video"><a href="./?v=javli12345"><div class="id">SSIS-001</div></a></div></div>"#;
    assert_eq!(parse_javlibrary_search(jls, "SSIS-001").as_deref(), Some("/?v=javli12345"));

    let jl = r##"
        <div id="video_title"><h3 class="post-title text"><a href="#">SSIS-001 Quiet Room</a></h3></div>
        <img id="video_jacket_img" src="//pics.dmm.co.jp/mono/movie/adult/ssis001/ssis001pl.jpg" />
        <div id="video_id"><table><tr><td class="text">SSIS-001</td></tr></table></div>
        <div id="video_date"><table><tr><td class="text">2024-03-12</td></tr></table></div>
        <div id="video_maker"><table><tr><td class="text"><span class="maker"><a href="#">S1 NO.1 STYLE</a></span></td></tr></table></div>
        <div id="video_genres"><table><tr><td class="text"><span class="genre"><a href="#">Drama</a></span></td></tr></table></div>
        <div id="video_cast"><table><tr><td class="text"><span class="star"><a href="#">Aoi Tsukasa</a></span></td></tr></table></div>
    "##;
    let jlm = parse_javlibrary_detail(jl, "m6", "SSIS-001").ok().unwrap_or_default();
    assert_eq!(jlm.code, "SSIS-001");
    assert_eq!(jlm.title_orig, "Quiet Room");
    assert_eq!(jlm.studio, "S1 NO.1 STYLE");
    assert_eq!(jlm.cover_url, "https://pics.dmm.co.jp/mono/movie/adult/ssis001/ssis001pl.jpg");
    assert_eq!(jlm.actresses[0].romaji, "Aoi Tsukasa");
    assert!(jlm.actresses[0].aliases.is_empty());
    assert_eq!(jlm.source, "JavLibrary");
}

/// BUGS ข้อ 395 JavLibrary เขียนชื่ออื่นต่อท้ายชื่อนักแสดง (พี่กันส่งภาพ NHDTC-272 Kurimiya Futaba)
#[test]
fn javlibrary_cast_reads_aliases() {
    let jl = r##"
        <div id="video_title"><h3 class="post-title text"><a href="#">NHDTC-272 Train</a></h3></div>
        <div id="video_cast"><table><tr><td class="text">
          <span id="cast1" class="cast"><span class="star"><a href="vl_star.php?s=a" rel="tag">Mizuki Mei</a></span> <span id="f1" class="icn_favstar"></span></span>
          <span id="cast2" class="cast"><span class="star"><a href="vl_star.php?s=b" rel="tag">Kurimiya Futaba</a></span> <span id="alias1" class="alias">Mochino Yogi</span> <span id="alias2" class="alias">(Shitara Yuuhi)</span> <span id="f2" class="icn_favstar"></span></span>
        </td></tr></table></div>
    "##;
    let m = parse_javlibrary_detail(jl, "m7", "NHDTC-272").ok().unwrap_or_default();
    assert_eq!(m.actresses.len(), 2);
    assert_eq!(m.actresses[0].name, "Mizuki Mei");
    assert!(m.actresses[0].aliases.is_empty());
    assert_eq!(m.actresses[1].romaji, "Kurimiya Futaba");
    assert_eq!(m.actresses[1].aliases, vec!["Mochino Yogi".to_string(), "Shitara Yuuhi".to_string()]);
}

/// BUGS ข้อ 365.3 ซับที่มีภาษาในชื่อต้องนับเป็นไฟล์ข้างเคียง (เดิมรับแค่ .srt ตรง ๆ .th.srt หลุดคู่ตอนเปลี่ยนชื่อ)
#[test]
fn sidecar_tail_accepts_language_tagged_subs() {
    for ok in [".srt", ".th.srt", ".Text1.th.srt", ".forced.en.ass", ".nfo", "-poster.jpg", "-landscape.png", ".ja.sup", ".th.vtt"] {
        assert!(is_sidecar_tail(ok), "{ok} ต้องนับเป็นไฟล์ข้างเคียง");
    }
    for bad in [".mkv", ".jpg", " part 2.srt", ".a.b.c.d.srt", ".this-label-is-too-long.srt", ".txt", ""] {
        assert!(!is_sidecar_tail(bad), "{bad} ต้องไม่นับ");
    }
}

/// BUGS ข้อ 365.2 ชื่อนักแสดงคันจิคนละคนต้องได้ชื่อไฟล์รูปต่างกัน (เดิม 試験一号 กับ 試験二号 ได้ ____ เหมือนกัน)
#[test]
fn actress_photo_key_keeps_names_apart() {
    let a = photo_key("試験一号");
    let b = photo_key("試験二号");
    assert_ne!(a, b);
    assert!(a.starts_with("試験一号_"), "{a}");
    assert_eq!(photo_key("試験一号"), a, "ชื่อเดิมต้องได้ชื่อไฟล์เดิมทุกครั้ง");
    assert!(!photo_key("a/b:c*?").contains(['/', ':', '*', '?']));
    assert!(photo_key("   ").starts_with("actress_"));
}

/// r18.dev ส่งเรื่องอื่นมาต้องไม่รับ · ปก JavDB อยู่ใน div column-video-cover ก็ต้องหาเจอ (BUGS ข้อ 370.7)
#[test]
fn r18_wrong_movie_rejected_and_javdb_cover_in_column() {
    let wrong = r#"{ "content_id": "cawb00004", "dvd_id": "", "title_en": "Other", "jacket_full_url": "https://pics.dmm.co.jp/digital/video/cawb00004/cawb00004pl.jpg" }"#;
    assert!(r18_checked(wrong, "m", "CAWB-040").is_err(), "ขอ CAWB-040 ได้ cawb00004 ต้องไม่รับ");
    let right = r#"{ "content_id": "cawb00040", "dvd_id": "", "title_en": "Right", "jacket_full_url": "https://pics.dmm.co.jp/digital/video/cawb00040/cawb00040pl.jpg" }"#;
    let m = r18_checked(right, "m", "CAWB-040").ok().unwrap_or_default();
    assert_eq!((m.code.as_str(), m.title_en.as_str()), ("CAWB-040", "Right"));
    let by_dvd = r#"{ "content_id": "", "dvd_id": "SSIS-001", "title_en": "X" }"#;
    assert!(r18_checked(by_dvd, "m", "SSIS-001").is_ok());

    let detail = r#"
        <div class="video-detail">
            <h2><strong class="current-title">テスト</strong></h2>
            <div class="column column-video-cover">
                <a data-fancybox="gallery" href="https://c0.jdbstatic.com/covers/ab/AbCd.jpg">
                    <img src="https://c0.jdbstatic.com/covers/ab/AbCd.jpg" class="video-cover">
                </a>
            </div>
            <nav class="panel movie-panel-info">
                <div class="panel-block"><strong>ID:</strong><span class="value"><a href="/video_codes/ABF">ABF</a>-387</span></div>
            </nav>
        </div>
    "#;
    let jm = parse_javdb_detail(detail, "m", "ABF-387").ok().unwrap_or_default();
    assert_eq!(jm.cover_url, "https://c0.jdbstatic.com/covers/ab/AbCd.jpg", "เดิมได้ลิงก์ว่างเพราะหยุดที่ div");
}

/// ที่อยู่ไฟล์ทั้งเส้นไม่เกินขีดของ Windows ตัดชื่อเรื่องให้สั้นลง (BUGS ข้อ 374.1)
#[test]
fn rename_fits_windows_path_length() {
    let dir = std::path::Path::new("D:\\หนัง\\คลังหนังผู้ใหญ่");
    let (short, cut) = fit_stem(dir, "SSIS-001 [Aoi] Title", 7);
    assert_eq!((short.as_str(), cut), ("SSIS-001 [Aoi] Title", false));
    let long = "SSIS-001 ".to_string() + &"夜明けの静かな部屋で".repeat(30);
    let (s, cut) = fit_stem(dir, &long, 7);
    assert!(cut);
    assert!(dir.to_string_lossy().chars().count() + 1 + s.chars().count() + 7 <= MAX_PATH_CHARS);
    assert!(s.starts_with("SSIS-001"));
}

/// AUDIT-2026-12-12 ข้อ 2 · BUGS ข้อ 436.2 อ่านทั้งหน้าบันทึกได้เฉพาะเมื่อรหัสบนหน้าเว็บตรงกับรหัสที่ขอ
#[test]
fn web_grab_rejects_other_movie() {
    use super::webview::code_mismatch;
    assert!(code_mismatch("SSIS-001", "SSIS-001").is_none());
    assert!(code_mismatch("ssis00001", "SSIS-001").is_none());
    assert!(code_mismatch("", "SSIS-001").is_none(), "หน้าที่ไม่บอกรหัสปล่อยผ่าน");
    assert!(code_mismatch("SSIS-001", "").is_none(), "ไม่รู้รหัสที่ขอปล่อยผ่าน");
    let e = code_mismatch("ABF-387", "NHDTC-272").unwrap_or_default();
    assert!(e.contains("ABF-387") && e.contains("NHDTC-272"), "{e}");
}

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
