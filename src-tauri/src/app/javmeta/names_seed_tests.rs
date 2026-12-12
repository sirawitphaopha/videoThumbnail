//! เทสรายชื่อนักแสดงตั้งต้นจาก Javinizer (AUDIT-2026-12-12 ข้อ 75 · BUGS ข้อ 469.2 · names_seed.rs)
use super::*;

#[test]
fn csv_fields_with_quotes_and_commas() {
    assert_eq!(split_csv(r#""Aoi Rena","Aoi","Rena","あおいれな","https://x/a.jpg","""#), vec!["Aoi Rena", "Aoi", "Rena", "あおいれな", "https://x/a.jpg", ""]);
    assert_eq!(split_csv(r#""a, b","say ""hi""",c"#), vec!["a, b", "say \"hi\"", "c"]);
}

#[test]
fn ambiguous_japanese_name_is_not_used() {
    let csv = "\u{feff}\"FullName\",\"LastName\",\"FirstName\",\"JapaneseName\",\"ThumbUrl\",\"Alias\"\n\
        \"Aoi Rena\",\"\",\"\",\"あおいれな\",\"https://x/aoi.jpg\",\"\"\n\
        \"Mio\",\"\",\"\",\"みお\",\"https://x/mio1.jpg\",\"\"\n\
        \"Mio Kimijima\",\"\",\"\",\"みお\",\"https://x/mio2.jpg\",\"\"\n\
        \"Aoi Rena\",\"\",\"\",\"あおいれな\",\"https://x/aoi2.jpg\",\"\"\n";
    let s = build(csv);
    assert_eq!(s.kanji("あおいれな").map(|a| a.romaji.as_str()), Some("Aoi Rena"), "แถวซ้ำที่ชื่อตรงกันใช้ได้");
    assert!(s.kanji("みお").is_none(), "ชื่อญี่ปุ่นเดียวกันแต่อักษรโรมันต่างกัน ไม่เติม กันเติมผิดคน");
    assert_eq!(s.romaji("aoi rena").map(|a| a.kanji.as_str()), Some("あおいれな"), "หาด้วยอักษรโรมันไม่สนตัวพิมพ์");
}

#[test]
fn bundled_table_loads_and_finds_known_names() {
    let s = build(CSV);
    assert!(s.len() > 9000, "ตารางที่ฝังมามีหลายพันคน ได้ {}", s.len());
    let a = s.kanji("浜崎真緒").cloned().unwrap_or(SeedActress { romaji: String::new(), kanji: String::new(), thumb: String::new() });
    assert_eq!(a.romaji, "Hamasaki Mao");
    assert!(a.thumb.starts_with("https://pics.dmm.co.jp/"), "{a:?}");
    assert_eq!(s.romaji("HASHIMOTO ARINA").map(|x| x.kanji.as_str()), Some("橋本ありな"));
}
