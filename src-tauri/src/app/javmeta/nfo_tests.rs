//! เทสอ่านและเขียน .nfo ทับไฟล์เดิมโดยไม่ทำแท็กของโปรแกรมอื่นหาย · แบ่งจาก audit_tests.rs ตามเรื่อง (BUGS ข้อ 748)
use super::JavMeta;
use super::nfo::{parse_nfo, render_nfo};

/// ส่งออก .nfo ทับไฟล์เดิม แท็กที่โปรแกรมไม่ได้ดูแลคงอยู่ แท็กที่ดูแลใช้ค่าใหม่ ไม่ซ้อนสองชุด (AUDIT-2026-12-12 ข้อ 12 · BUGS ข้อ 441.3)
#[test]
fn nfo_export_keeps_foreign_tags() {
    use super::nfo::merge_nfo;
    let old = "<?xml version=\"1.0\"?>\n<movie>\n  <title>Old title</title>\n  <rating>8.5</rating>\n  <thumb aspect=\"poster\">poster.jpg</thumb>\n  <fileinfo>\n    <streamdetails><video><codec>hevc</codec></video></streamdetails>\n  </fileinfo>\n  <tag>old-tag</tag>\n  <uniqueid type=\"javdb\" default=\"true\"/>\n</movie>\n";
    let meta = JavMeta {
        code: "ABC-001".into(),
        title_en: "New title".into(),
        tags: vec!["new-tag".into()],
        ..Default::default()
    };
    let out = merge_nfo(old, &render_nfo(&meta));
    for keep in [
        "<rating>8.5</rating>",
        "<thumb aspect=\"poster\">poster.jpg</thumb>",
        "<codec>hevc</codec>",
        "<uniqueid type=\"javdb\" default=\"true\"/>",
        "<title>New title</title>",
        "<tag>new-tag</tag>",
    ] {
        assert!(out.contains(keep), "ต้องมี {keep}\n{out}");
    }
    assert!(
        !out.contains("Old title") && !out.contains("old-tag"),
        "แท็กที่ดูแลใช้ค่าใหม่\n{out}"
    );
    assert_eq!(out.matches("<fileinfo>").count(), 1);
    assert!(
        parse_nfo(&out, "m1").is_ok_and(|m| m.code == "ABC-001"),
        "ไฟล์ที่ได้อ่านกลับได้"
    );
    // ไฟล์เดิมไม่ใช่ <movie> หรือพัง ได้ไฟล์ใหม่ล้วน (สำเนา .nfo.bak กันของหาย)
    assert_eq!(
        merge_nfo(
            "<episodedetails><rating>1</rating></episodedetails>",
            &render_nfo(&meta)
        ),
        render_nfo(&meta)
    );
}

/// ไฟล์ใหม่ไม่มีค่าช่องไหน แท็กนั้นในไฟล์เดิมยังอยู่ · รหัสอ้างอิงคนละชนิดไม่ทับกัน (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1)
#[test]
fn nfo_keeps_old_value_when_new_field_empty() {
    use super::nfo::merge_nfo;
    let old = "<movie>\n  <rating>6.0</rating>\n  <plot>เรื่องย่อเดิม</plot>\n  <uniqueid type=\"javdb\">YwRb</uniqueid>\n  <uniqueid type=\"num\">OLD-1</uniqueid>\n  <genre>เก่า</genre>\n</movie>\n";
    let meta = JavMeta {
        code: "ABC-001".into(),
        title_en: "T".into(),
        rating: "8.0".into(),
        tags: vec!["ใหม่".into()],
        ..Default::default()
    };
    let out = merge_nfo(old, &render_nfo(&meta));
    assert!(
        out.contains("<plot>เรื่องย่อเดิม</plot>"),
        "ไม่มีเรื่องย่อใหม่ เรื่องย่อเดิมอยู่\n{out}"
    );
    assert!(
        out.contains("<rating>8.0</rating>") && !out.contains("<rating>6.0</rating>"),
        "มีคะแนนใหม่ ใช้คะแนนใหม่\n{out}"
    );
    assert!(
        out.contains("<uniqueid type=\"javdb\">YwRb</uniqueid>"),
        "รหัสของ JavDB อยู่\n{out}"
    );
    assert!(
        !out.contains("OLD-1") && out.contains(">ABC-001</uniqueid>"),
        "รหัสชนิดเดียวกันใช้ค่าใหม่\n{out}"
    );
    assert!(!out.contains("<genre>เก่า</genre>"), "แนวใช้ชุดใหม่\n{out}");
}

/// ข้อ 565 ชื่อญี่ปุ่นอย่างเดียวส่งออกแล้วอ่านกลับ ชื่ออังกฤษยังว่าง · <altname> ไม่ทับชื่อหลัก · <Title> ตัวใหญ่ไม่ต่อท้ายซ้ำ · วันที่ทับ
#[test]
fn nfo_roundtrip_altname_and_case() {
    use super::nfo::merge_nfo;
    let m = JavMeta {
        code: "ABC-001".into(),
        title_orig: "題名".into(),
        ..Default::default()
    };
    let back = parse_nfo(&render_nfo(&m), "m").ok().unwrap_or_default();
    assert_eq!(
        (back.title_orig.as_str(), back.title_en.as_str()),
        ("題名", ""),
        "ชื่ออังกฤษไม่เปื้อนชื่อญี่ปุ่น"
    );
    let xml = "<movie><premiered>2021/02/18 10:00</premiered><actor><name>Aoi Rena</name><altname>Rena Aoi</altname><altname>葵れな</altname></actor></movie>";
    let p = parse_nfo(xml, "m").ok().unwrap_or_default();
    let a = &p.actresses[0];
    assert_eq!(
        (a.romaji.as_str(), a.kanji.as_str()),
        ("Aoi Rena", "葵れな"),
        "ชื่อหลักไม่ถูกทับ"
    );
    assert_eq!(
        a.aliases,
        vec!["Rena Aoi".to_string()],
        "ชื่ออังกฤษอีกแบบเป็นชื่ออื่น"
    );
    assert_eq!(p.release_date, "2021-02-18");
    let old = "<movie>\n  <Title>เก่า</Title>\n  <Custom>x</Custom>\n</movie>";
    let out = merge_nfo(old, &render_nfo(&m));
    assert!(
        !out.contains("<Title>"),
        "แท็กตัวใหญ่ที่โปรแกรมดูแลอยู่แล้วไม่ต่อท้ายซ้ำ"
    );
    assert!(out.contains("<Custom>x</Custom>"), "แท็กที่ไม่ได้ดูแลยังคงอยู่");
}

/// ข้อ 573.6 ส่งออก .nfo ทับไฟล์ที่ Jellyfin เขียนไว้จริง แท็กที่โปรแกรมไม่ได้ดูแลคงอยู่ แท็กที่ดูแลไม่ซ้ำ ไม่มีแท็กของเดิมสองชุด
#[test]
fn nfo_export_over_jellyfin_file() {
    use super::nfo::merge_nfo;
    let jellyfin = "<?xml version=\"1.0\" encoding=\"utf-8\" standalone=\"yes\"?>\n<movie>\n  <plot><![CDATA[เรื่องย่อเดิม]]></plot>\n  <lockdata>false</lockdata>\n  <dateadded>2024-01-02 03:04:05</dateadded>\n  <title>Old Title</title>\n  <originaltitle>題名旧</originaltitle>\n  <rating>7.5</rating>\n  <year>2021</year>\n  <runtime>120</runtime>\n  <uniqueid type=\"imdb\">tt0000001</uniqueid>\n  <uniqueid type=\"tmdb\">123</uniqueid>\n  <fileinfo>\n    <streamdetails>\n      <video><codec>h264</codec><width>1920</width><height>1080</height></video>\n    </streamdetails>\n  </fileinfo>\n  <art><poster>D:\\AV\\ABC-001-poster.jpg</poster></art>\n</movie>\n";
    let m = JavMeta {
        code: "ABC-001".into(),
        title_orig: "題名新".into(),
        title_en: "New Title".into(),
        runtime: "125".into(),
        ..Default::default()
    };
    let out = merge_nfo(jellyfin, &render_nfo(&m));
    assert_eq!(out.matches("<title>").count(), 1, "ชื่อเรื่องไม่ซ้ำ {out}");
    assert!(
        out.contains("<title>New Title</title>") && !out.contains("Old Title"),
        "ชื่อเรื่องใช้ค่าใหม่"
    );
    assert!(
        out.contains("<lockdata>false</lockdata>")
            && out.contains("<dateadded>2024-01-02 03:04:05</dateadded>"),
        "แท็กของ Jellyfin คงอยู่"
    );
    assert!(
        out.contains("<streamdetails>") && out.contains("<art>"),
        "กลุ่มแท็กซ้อนของ Jellyfin คงอยู่ทั้งก้อน"
    );
    assert!(
        out.contains("<uniqueid type=\"imdb\">tt0000001</uniqueid>"),
        "uniqueid ชนิดที่โปรแกรมไม่ได้เขียนคงอยู่"
    );
    assert_eq!(out.matches("<runtime>").count(), 1, "ความยาวไม่ซ้ำ");
    assert!(parse_nfo(&out, "m").is_ok(), "ไฟล์ที่รวมแล้วยังอ่านกลับได้");
}

/// ชื่อโรมันที่มีขีดบนสระไม่ไปอยู่ช่องคันจิ (AUDIT รอบ 1 ข้อ 113 · BUGS ข้อ 1533)
#[test]
fn a_roman_name_with_a_macron_is_roman() {
    let xml = "<movie><actor><name>Satō Rena</name><altname>佐藤れな</altname></actor></movie>";
    let film = parse_nfo(xml, "m").unwrap();
    let a = &film.actresses[0];
    assert_eq!(
        (a.romaji.as_str(), a.kanji.as_str()),
        ("Satō Rena", "佐藤れな")
    );
}
