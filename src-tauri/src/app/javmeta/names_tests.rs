//! เทสของ names.rs · ย้ายออกจากท้ายไฟล์โค้ดตามกฎวางไฟล์ตอนเติมรายชื่อตั้งต้นจาก Javinizer (BUGS ข้อ 469.2)
use super::*;

#[test]
fn studio_first_name_only() {
    assert_eq!(clean_studio("PRESTIGE,プレステージ"), "PRESTIGE");
    assert_eq!(clean_studio("S1 NO.1 STYLE"), "S1 NO.1 STYLE");
    assert_eq!(clean_studio(" ,kawaii"), "kawaii");
    assert_eq!(clean_studio(""), "");
}

#[test]
fn latin_check() {
    assert!(is_latin("Umi Yatsugake"));
    assert!(!is_latin("八掛うみ"));
    assert!(!is_latin(""));
    assert!(
        is_latin("Satō Shiori"),
        "ชื่อมีขีดเสียงยาวเป็นอักษรโรมัน (BUGS ข้อ 524)"
    );
}

/// ข้อ 514.6 ชื่อนักแสดงใหม่ที่ r18.dev ส่งมาติดกัน แบ่งจากชื่อไฟล์รูปของ DMM (นามสกุล_ชื่อ แบบคุนเร)
#[test]
fn joined_romaji_is_split_from_dmm_thumb() {
    use super::super::names_split::{hepburn, spaced};
    let img = |s: &str| format!("https://pics.dmm.co.jp/mono/actjpgs/{s}.jpg");
    assert_eq!(hepburn("matuoka"), "matsuoka");
    assert_eq!(hepburn("sisido"), "shishido");
    assert_eq!(hepburn("syuri"), "shuri");
    assert_eq!(hepburn("shishido"), "shishido", "เฮปเบิร์นอยู่แล้วต้องไม่เปลี่ยน");
    assert_eq!(
        spaced("Matsuokamiou", &img("matuoka_miou")).as_deref(),
        Some("Matsuoka Miou")
    );
    assert_eq!(
        spaced("Hanasakiyura", &img("hanasaki_yura")).as_deref(),
        Some("Hanasaki Yura")
    );
    assert_eq!(
        spaced("", &img("aizawa_miyu")).as_deref(),
        Some("Aizawa Miyu"),
        "ไม่มีชื่ออังกฤษเลย ใช้จากรูป"
    );
    assert_eq!(
        spaced("Riho Shishido", &img("sisido_riho")),
        None,
        "มีวรรคอยู่แล้วไม่แตะ"
    );
    assert_eq!(
        spaced("Yuamikami", &img("matuoka_miou")),
        None,
        "ตัวอักษรไม่ตรงกับรูป ไม่แตะ"
    );
    assert_eq!(
        spaced("Matsuokamiou", "https://example.com/matuoka_miou.jpg"),
        None,
        "ไม่ใช่รูปนักแสดงของ DMM"
    );
    assert_eq!(
        spaced("Matsuokamiou", &img("matuoka_miou_2")).as_deref(),
        Some("Matsuoka Miou"),
        "รูปที่สองของคนเดียวกัน"
    );
    assert_eq!(
        spaced("松岡美桜", &img("matuoka_miou")),
        None,
        "ช่องอักษรโรมันเป็นชื่อญี่ปุ่น ไม่แตะ"
    );
}

/// ข้อ 517 ชื่ออังกฤษเรียงนามสกุลก่อนแบบญี่ปุ่นทุกที่ · รู้ลำดับจากรูปของ DMM หรือจากตารางชื่อที่ยึดคันจิ
#[test]
fn romaji_is_family_name_first() {
    use super::super::names_split::{family_first, normalize};
    let img = |s: &str| format!("https://pics.dmm.co.jp/mono/actjpgs/{s}.jpg");
    assert_eq!(
        family_first("Rikka Ono", &img("ono_rikka"), None).as_deref(),
        Some("Ono Rikka"),
        "r18.dev ชื่อต้นก่อน กลับด้วยรูป"
    );
    assert_eq!(
        family_first("Rikka Ono", "", Some("Ono Rikka")).as_deref(),
        Some("Ono Rikka"),
        "ไม่มีรูป กลับด้วยตารางชื่อ"
    );
    assert_eq!(
        family_first("Ono Rikka", &img("ono_rikka"), None),
        None,
        "เรียงถูกอยู่แล้ว"
    );
    assert_eq!(
        family_first("Mio Ishikawa", "", None),
        None,
        "รู้ลำดับไม่ได้ ไม่แตะ"
    );
    assert_eq!(
        family_first("Riho Shishido", &img("sisido_riho"), None).as_deref(),
        Some("Shishido Riho"),
        "รูปเขียนคุนเร"
    );
    assert_eq!(
        normalize("Matsuokamiou", &img("matuoka_miou"), None).as_deref(),
        Some("Matsuoka Miou")
    );
    assert_eq!(
        normalize("Miou Matsuoka", &img("matuoka_miou"), None).as_deref(),
        Some("Matsuoka Miou"),
        "ชื่อที่เคยจดแบบชื่อต้นก่อน"
    );
}

/// ข้อ 517 เทสใหญ่ ลองตัวจัดชื่อกับนักแสดงทุกคนในตาราง Javinizer ที่มีรูปของ DMM แบบ นามสกุล_ชื่อ (พี่กันถาม "เธอเทสเเค่ 7 คนเองเหรอ ลองมากกว่านี้ได้ไหม")
/// ① ชื่อติดกันตัวเล็ก (แบบที่ r18.dev ส่ง) ต้องแบ่งเป็นสองคำ ② ชื่อต้นก่อนต้องกลับเป็นนามสกุลก่อน
/// ตัวสะกดต้องไม่เปลี่ยนเลยสักคน (เดิมแปลง Anastasia เป็น Anastashia) · จุดแบ่งคำยึดรูปของ DMM
/// ตารางของ Javinizer แบ่งคำผิดเองบางคน (Sakura Zakawaka ที่ถูกคือ Sakurazaka Waka) จุดแบ่งต่างจากตารางยอมได้ไม่เกิน 1%
#[test]
fn every_seed_actress_with_dmm_thumb_is_split_and_ordered() {
    use super::super::names_seed::split_csv;
    use super::super::names_split::{family_first, from_thumb_raw, loose, spaced};
    let csv = include_str!("../../../data/javinizer-actresses.csv");
    let letters = |s: &str| {
        s.chars()
            .filter(char::is_ascii_alphabetic)
            .collect::<String>()
            .to_ascii_lowercase()
    };
    let (mut tried, mut matchable, mut split_ok, mut order_ok, mut cut_diff, mut spelling) =
        (0, 0, 0, 0, vec![], vec![]);
    let mut order_miss: Vec<String> = vec![];
    for line in csv.lines().skip(1) {
        let f = split_csv(line.trim_end_matches('\r'));
        if f.len() < 5 || f[1].is_empty() || f[2].is_empty() || !f[4].contains("actjpgs") {
            continue;
        }
        let (last, first, thumb) = (&f[1], &f[2], &f[4]);
        if !last.is_ascii() || !first.is_ascii() || last.contains(' ') || first.contains(' ') {
            continue;
        }
        tried += 1;
        // คนที่ตัวอักษรในตารางกับรูปตรงกัน เมื่อไม่สนเสียงยาวกับระบบตัวสะกด · คนที่เหลือใช้ชื่อในวงการคนละชื่อกับรูป (Sena Ai กับ hoshina_ai) ตัวจัดต้องไม่แตะ
        let Some((rf, rg)) = from_thumb_raw(thumb) else {
            continue;
        };
        let is_match = loose(&format!("{last}{first}")) == format!("{}{}", loose(&rf), loose(&rg));
        if is_match {
            matchable += 1;
        }
        if is_match && family_first(&format!("{first} {last}"), thumb, None).is_none() {
            order_miss.push(format!("{first} {last} รูป {rf}_{rg}"));
        }
        let want = format!("{last} {first}");
        let joined = format!("{last}{first}").to_ascii_lowercase();
        for (kind, got) in [
            ("แบ่ง", spaced(&joined, thumb)),
            ("กลับ", family_first(&format!("{first} {last}"), thumb, None)),
        ] {
            let Some(s) = got else { continue };
            if letters(&s) != letters(&want) {
                spelling.push(format!("{kind} {joined} ได้ {s} ควร {want}"));
            } else if !s.eq_ignore_ascii_case(&want) {
                cut_diff.push(format!("{kind} ได้ {s} ตาราง {want}"));
            } else if kind == "แบ่ง" {
                split_ok += 1
            } else {
                order_ok += 1
            }
        }
    }
    eprintln!(
        "ลอง {tried} คน · ตัวอักษรตรงกับรูป {matchable} · แบ่งถูก {split_ok} · กลับลำดับถูก {order_ok} · จุดแบ่งต่างจากตาราง {} · ตัวสะกดเปลี่ยน {} · ตัวอย่าง {:?}",
        cut_diff.len(),
        spelling.len(),
        &cut_diff[..cut_diff.len().min(6)]
    );
    assert!(tried > 9_500, "ตารางมีคนที่มีรูปของ DMM ราว 9,931 คน ได้ {tried}");
    assert!(
        spelling.is_empty(),
        "ตัวสะกดต้องไม่เปลี่ยน {} คน {:?}",
        spelling.len(),
        &spelling[..spelling.len().min(20)]
    );
    assert!(
        cut_diff.len() * 100 <= tried,
        "จุดแบ่งต่างจากตารางเกิน 1% ได้ {} จาก {tried}",
        cut_diff.len()
    );
    // ทุกคนที่ตัวอักษรตรงกับรูป ต้องแบ่งได้ (ถูกตามตาราง หรือจุดแบ่งต่างจากตารางที่แบ่งผิดเอง) · กลับลำดับก็เช่นกัน
    let cut_split = cut_diff.iter().filter(|s| s.starts_with("แบ่ง")).count();
    let cut_order = cut_diff.len() - cut_split;
    assert!(
        matchable > 8_000,
        "คนที่ตัวอักษรตรงกับรูปราว 8,569 คน (ส่วนหนึ่งของ tried) ได้ {matchable}"
    );
    // นับขั้นต่ำ บางคนเสียงยาวคร่อมรอยต่อนามสกุลกับชื่อ ตัวนับนับว่าไม่ตรงแต่ตัวจัดแบ่งได้ ส่วนที่เกินมาต้องตรงตาราง (นับใน split_ok) ตัวสะกดไม่เปลี่ยน (เช็กข้างบน)
    assert!(
        split_ok + cut_split >= matchable,
        "แบ่งชื่อติดกันต้องได้ครบทุกคนที่ตัวอักษรตรงกับรูป ได้ {} จาก {matchable}",
        split_ok + cut_split
    );
    // กลับลำดับไม่ได้เฉพาะคนที่ตารางแบ่งคำต่างจากรูป (Wako Anto กับรูป an_towako) ใช้งานจริงชื่อพวกนี้ผ่านตัวแบ่งคำจากรูปก่อน (normalize) จึงได้ลำดับถูก
    assert!(
        order_ok + cut_order + order_miss.len() >= matchable,
        "กลับลำดับต้องได้ครบทุกคนที่ตัวอักษรตรงกับรูป ได้ {} จาก {matchable}",
        order_ok + cut_order
    );
    assert!(
        order_miss.len() <= cut_split,
        "กลับลำดับไม่ได้ {} คน มากกว่าคนที่ตารางแบ่งคำต่างจากรูป {cut_split} {:?}",
        order_miss.len(),
        &order_miss[..order_miss.len().min(12)]
    );
}

/// ข้อ 522 ตัวเทียบเสียง oh ยุบเฉพาะตอนไม่มีสระตาม
#[test]
fn loose_oh_only_without_vowel_after() {
    use super::super::names_split::loose;
    assert_eq!(loose("Satoh"), loose("Sato"));
    assert_eq!(loose("Satou"), loose("Sato"));
    assert_eq!(loose("Koharu"), "koharu", "Koharu ห้ามเป็น Koaru");
    assert_eq!(loose("Ohashi"), "ohashi", "oh ตามด้วยสระไม่ยุบ");
    assert_eq!(loose("Simizu"), loose("Shimizu"));
}

/// ข้อ 523 เสียงกัก っ ในชื่อแบบคุนเร พยางค์หลังพยัญชนะซ้ำต้องแปลงด้วย
#[test]
fn hepburn_handles_geminate_consonants() {
    use super::super::names_split::hepburn;
    assert_eq!(hepburn("issiki"), "isshiki", "っし");
    assert_eq!(hepburn("matti"), "matchi", "っち เป็น tchi");
    assert_eq!(hepburn("hattu"), "hattsu", "っつ");
    assert_eq!(hepburn("assyu"), "asshu", "っしゅ");
    assert_eq!(hepburn("mattya"), "matcha", "っちゃ");
    assert_eq!(
        hepburn("hattori"),
        "hattori",
        "พยัญชนะซ้ำที่ไม่ใช่พยางค์คุนเรไม่เปลี่ยน"
    );
    assert_eq!(hepburn("shuri"), "shuri", "shu ไม่กลายเป็น sfu");
    assert_eq!(hepburn("rikka"), "rikka");
}

/// ข้อ 523 ตัวอักษรนอกภาษาอังกฤษต้องไม่ทำให้โปรแกรมหยุดทำงาน (も ッ มีไบต์ซ้ำกันข้างใน) · ขีดเสียงยาวยุบเป็นสระธรรมดา
#[test]
fn non_ascii_names_never_panic_and_macrons_fold() {
    use super::super::names_split::{family_first, hepburn, loose, normalize, spaced};
    let img = "https://pics.dmm.co.jp/mono/actjpgs/sato_siori.jpg";
    for s in [
        "もも ちゃん",
        "もも",
        "ッッ",
        "松岡美桜",
        "Satō Shiori",
        "ももちゃん Momo",
    ] {
        let _ = hepburn(s);
        let _ = loose(s);
        let _ = spaced(s, img);
        let _ = normalize(s, img, Some("Sato Shiori"));
        let _ = family_first(s, img, None);
    }
    assert_eq!(family_first("もも ちゃん", img, None), None, "ชื่อญี่ปุ่นไม่แตะ");
    assert_eq!(
        family_first("ももちゃん Momo", img, None),
        None,
        "ชื่อปนญี่ปุ่นไม่แตะ"
    );
    assert_eq!(hepburn("もも"), "もも", "ตัวอักษรญี่ปุ่นคืนตามเดิม");
    assert_eq!(loose("Satō"), loose("Sato"));
    assert_eq!(loose("Ōtsuki"), loose("Otsuki"));
    assert_eq!(
        family_first("Shiori Satō", img, None).as_deref(),
        Some("Sato Shiori"),
        "ยุบขีดแล้วกลับลำดับได้"
    );
    assert_eq!(spaced("Satōshiori", img).as_deref(), Some("Sato Shiori"));
}

/// ข้อ 524 จัดชื่อทั้งรายการ · ชื่ออังกฤษล้วนใช้ตารางเรียงนามสกุลก่อน ไม่เติมคันจิกับรูป (ข้อ 1528) · ชื่อมีขีดไม่ถูกนับเป็นคันจิ · ช่องว่างหัวท้ายไม่ทำให้จดซ้ำ · บันทึกเฉพาะคู่ที่เปลี่ยน
#[test]
fn fix_actresses_handles_english_only_macrons_and_spaces() {
    use super::super::Actress;
    use super::fix_actresses;
    use std::collections::BTreeMap;
    let act = |name: &str, romaji: &str, kanji: &str, thumb: &str| Actress {
        name: name.into(),
        romaji: romaji.into(),
        kanji: kanji.into(),
        thumb: thumb.into(),
        ..Default::default()
    };
    // ① JavLibrary อังกฤษล้วนแบบชื่อต้นก่อน ตารางตั้งต้นมี 小野六花 Ono Rikka
    let mut l = vec![act("Rikka Ono", "Rikka Ono", "", "")];
    let added = fix_actresses(&mut l, &BTreeMap::new());
    assert_eq!(
        (l[0].romaji.as_str(), l[0].kanji.as_str()),
        ("Ono Rikka", ""),
        "{:?}",
        l[0]
    );
    assert!(l[0].thumb.is_empty(), "ชื่อโรมันตรงกันไม่ได้แปลว่าคนเดียวกัน");
    assert!(added.is_empty());
    // ①.๕ เว็บให้คันจิมา ตารางเติมชื่อโรมันกับรูปให้เหมือนเดิม
    let mut l = vec![act("小野六花", "", "小野六花", "")];
    fix_actresses(&mut l, &BTreeMap::new());
    assert_eq!(l[0].romaji, "Ono Rikka");
    assert!(l[0].thumb.starts_with("http"), "เติมรูปจากตารางตั้งต้น");
    // ② ชื่อมีขีดเสียงยาว ไม่ถูกนับเป็นคันจิ ไม่โดนล้าง ขีดตัดทิ้ง
    let mut l = vec![act("Satō Shiori", "Satō Shiori", "", "")];
    let added = fix_actresses(&mut l, &BTreeMap::new());
    assert_eq!(l[0].romaji, "Sato Shiori");
    assert!(l[0].kanji.is_empty(), "ไม่มีคันจิในตาราง ไม่เดา");
    assert!(added.is_empty());
    // ③ ช่องว่างหัวท้าย ชื่อเดิมในตารางตรงอยู่แล้ว ไม่จดซ้ำ
    let table = BTreeMap::from([("松岡美桜".to_string(), "Matsuoka Miou".to_string())]);
    let mut l = vec![act("松岡美桜", " Matsuoka Miou ", "松岡美桜", "")];
    assert!(
        fix_actresses(&mut l, &table).is_empty(),
        "ตรงกับตารางแล้ว ไม่ต้องบันทึก"
    );
    assert_eq!(l[0].romaji, "Matsuoka Mio");
    // ④ ตารางเคยจดแบบติดกัน มีรูปของ DMM จัดใหม่แล้วจดทับ คืนเฉพาะคู่นั้น
    let table = BTreeMap::from([
        ("松岡美桜".to_string(), "Matsuokamiou".to_string()),
        ("他人".to_string(), "Tanin Desu".to_string()),
    ]);
    let mut l = vec![act(
        "松岡美桜",
        "",
        "松岡美桜",
        "https://pics.dmm.co.jp/mono/actjpgs/matuoka_miou.jpg",
    )];
    let added = fix_actresses(&mut l, &table);
    assert_eq!(l[0].romaji, "Matsuoka Mio");
    assert_eq!(added.len(), 1, "คืนเฉพาะคู่ที่เปลี่ยน ไม่คืนทั้งตาราง {added:?}");
}

/// ข้อ 564 สระชนรอยต่อนามสกุลกับชื่อยังแบ่งคำได้ · ชื่อไฟล์รูปตัวใหญ่มี ?v= ก็อ่านได้ · สองคำเหมือนกันไม่กลับ
#[test]
fn split_vowel_seam_and_thumb_case() {
    use super::super::names_split::{family_first, from_thumb_raw, spaced};
    assert_eq!(
        spaced(
            "Shinoumi",
            "https://pics.dmm.co.jp/mono/actjpgs/sino_umi.jpg"
        ),
        Some("Shino Umi".into())
    );
    assert_eq!(
        spaced(
            "Matsuumi",
            "https://pics.dmm.co.jp/mono/actjpgs/matu_umi.jpg"
        ),
        Some("Matsu Umi".into())
    );
    assert_eq!(
        from_thumb_raw("https://pics.dmm.co.jp/mono/actjpgs/Matuoka_Miou.JPG?v=2"),
        Some(("matuoka".into(), "miou".into()))
    );
    assert_eq!(
        from_thumb_raw("https://pics.dmm.co.jp/mono/actjpgs/a_bb_.jpg"),
        None
    );
    assert_eq!(family_first("Rin Rin", "", None), None);
}

/// ข้อ 520 ชื่อเฮปเบิร์นเป็นคุนเร · แปลงกลับเป็นเฮปเบิร์นต้องได้ชื่อเดิม · ตัวอักษรนอกภาษาอังกฤษคืนค่าว่าง
#[test]
fn kunrei_pairs_with_hepburn() {
    use super::super::names_split::{hepburn, kunrei};
    for (h, k) in [
        ("Sato Shiori", "Sato Siori"),
        ("Matsuoka Chika", "Matuoka Tika"),
        ("Fujii Junna", "Huzii Zyunna"),
        ("Hatchi Shou", "Hatti Syou"),
        ("Satō Shiori", "Sato Siori"),
        ("Aoi Rena", "Aoi Rena"),
    ] {
        assert_eq!(kunrei(h), k, "{h}");
        let back: Vec<String> = k.split_whitespace().map(hepburn).collect();
        let want: Vec<String> = super::super::names_split::fold_macrons(h)
            .split_whitespace()
            .map(str::to_ascii_lowercase)
            .collect();
        assert_eq!(back, want, "แปลงกลับ {k}");
    }
    assert_eq!(kunrei("葵つかさ"), "");
    assert_eq!(kunrei(""), "");
}

/// ข้อ 522 ตัวเทียบหลวมฝั่ง Rust ผ่านชุดตัวอย่างกลาง strict ชุดเดียวกับตัวยุบเสียงฝั่งหน้าจอ (src/lib/phoneticCases.json)
#[test]
fn loose_follows_shared_phonetic_cases() {
    use super::super::names_split::loose;
    let raw = include_str!("../../../../src/lib/phoneticCases.json");
    let v: serde_json::Value = serde_json::from_str(raw).unwrap_or_default();
    let cases = v
        .get("strict")
        .and_then(serde_json::Value::as_array)
        .cloned()
        .unwrap_or_default();
    assert!(
        cases.len() >= 10,
        "ชุดตัวอย่าง strict ต้องมีอย่างน้อย 10 คู่ ได้ {}",
        cases.len()
    );
    for c in cases {
        let a = c
            .get(0)
            .and_then(serde_json::Value::as_str)
            .unwrap_or_default();
        let b = c
            .get(1)
            .and_then(serde_json::Value::as_str)
            .unwrap_or_default();
        let same = c
            .get(2)
            .and_then(serde_json::Value::as_bool)
            .unwrap_or_default();
        assert_eq!(
            loose(a) == loose(b),
            same,
            "{a} กับ {b} ได้ {} กับ {}",
            loose(a),
            loose(b)
        );
    }
}

// แบ่งชื่อติดกันที่ไม่มีรูปของ DMM (BUGS ข้อ 584.115 584.117 · CAWB-025 浅海なみ r18.dev ส่ง Asaminami)
#[test]
fn split_by_seed_parts_only_when_unambiguous() {
    use super::super::names_split::by_parts;
    let fam: std::collections::HashSet<String> = ["asami", "aoi", "asa"]
        .iter()
        .map(ToString::to_string)
        .collect();
    let giv: std::collections::HashSet<String> =
        ["nami", "shino"].iter().map(ToString::to_string).collect();
    assert_eq!(
        by_parts("Aoishino", &fam, &giv).as_deref(),
        Some("Aoi Shino")
    );
    assert_eq!(
        by_parts("Asaminami", &fam, &giv).as_deref(),
        Some("Asami Nami")
    );
    // แบ่งได้สองแบบ ไม่เดา
    let giv2: std::collections::HashSet<String> =
        ["nami", "minami"].iter().map(ToString::to_string).collect();
    assert_eq!(by_parts("Asaminami", &fam, &giv2), None);
    assert_eq!(by_parts("Asamixyz", &fam, &giv), None);
    assert_eq!(by_parts("Asami Nami", &fam, &giv), None);
}

#[test]
fn split_from_title_text_evidence() {
    use super::super::names_split::spaced_from_text;
    assert_eq!(
        spaced_from_text(
            "Asaminami",
            "New Part-timer Is Guaranteed To Be ... Part-Time At Her New Job. Nami Asami"
        )
        .as_deref(),
        Some("Asami Nami")
    );
    assert_eq!(
        spaced_from_text(
            "Asaminami",
            "... At Her First Part-time Job Welcome Party. Asami Nami."
        )
        .as_deref(),
        Some("Asami Nami")
    );
    assert_eq!(
        spaced_from_text("Asaminami", "A Story Without The Name"),
        None
    );
    assert_eq!(
        spaced_from_text("Asaminami", "Asami Nami and Asa Minami together"),
        None
    );
}

#[test]
fn split_from_title_fixes_actress_list() {
    use super::super::Actress;
    use super::super::names::split_from_title;
    let mut l = vec![Actress {
        name: "Asaminami".into(),
        romaji: "Asaminami".into(),
        ..Default::default()
    }];
    split_from_title(&mut l, "Welcome Party. Asami Nami");
    assert_eq!(
        (l[0].name.as_str(), l[0].romaji.as_str()),
        ("Asami Nami", "Asami Nami")
    );
}

// ข้อเสนอ Gemini ตรวจ names_split (BUGS ข้อ 584.132)
#[test]
fn split_keeps_single_word_names_and_reads_possessive_and_macron() {
    use super::super::names_split::{by_parts, spaced_from_text};
    let fam: std::collections::HashSet<String> =
        ["mi", "asami"].iter().map(ToString::to_string).collect();
    let giv: std::collections::HashSet<String> =
        ["minami", "nami"].iter().map(ToString::to_string).collect();
    // Minami มีในตารางชื่อต้นทั้งคำ ไม่หั่นเป็น Mi Nami
    assert_eq!(by_parts("Minami", &fam, &giv), None);
    assert_eq!(
        spaced_from_text("Asaminami", "Asami Nami's First Time.").as_deref(),
        Some("Asami Nami")
    );
    assert_eq!(
        spaced_from_text("Asaminami", "Asami Nami\u{2019}s First Time.").as_deref(),
        Some("Asami Nami")
    );
    assert_eq!(
        spaced_from_text("Satoshiori", "Satō Shiori Special").as_deref(),
        Some("Sato Shiori")
    );
}

/// ชื่อที่จดไว้ดีแล้วไม่โดนชื่อติดกันหรือชื่อกลับลำดับจากเว็บจดทับ (Gemini เสนอ BUGS ข้อ 584.208)
#[test]
fn known_good_name_is_not_overwritten() {
    let table = BTreeMap::from([("浅見奈美".to_string(), "Asami Nami".to_string())]);
    // Namiasami ชื่อติดกันแบบชื่อต้นก่อน ไม่มีรูปของ DMM เดิมได้ Nami Asami แล้วจดทับตาราง (Gemini รอบสอง BUGS ข้อ 584.239)
    for incoming in ["Asaminami", "Nami Asami", "Namiasami"] {
        let mut list = vec![Actress {
            kanji: "浅見奈美".into(),
            romaji: incoming.into(),
            name: incoming.into(),
            ..Default::default()
        }];
        let added = fix_actresses(&mut list, &table);
        assert_eq!(list[0].romaji, "Asami Nami", "เว็บส่ง {incoming}");
        assert!(
            !added.contains_key("浅見奈美"),
            "ไม่จดทับตาราง เว็บส่ง {incoming} ได้ {added:?}"
        );
    }
}

/// ชื่อเรื่องภาษาอังกฤษว่าง ไม่แตะชื่อ (Gemini เสนอ BUGS ข้อ 584.208)
#[test]
fn split_from_empty_title_does_nothing() {
    let mut list = vec![Actress {
        romaji: "Asaminami".into(),
        ..Default::default()
    }];
    split_from_title(&mut list, "  ");
    assert_eq!(list[0].romaji, "Asaminami");
}

/// ชื่อติดกันแบบชื่อต้นก่อนที่ตารางนามสกุลกับชื่อต้นไม่รู้จัก ทางสำรองแบ่งตามชื่อที่จดไว้ ต้องได้ลำดับเดียวกับที่จดไว้ ไม่จดทับ
/// (Gemini รอบสอง BUGS ข้อ 584.239 · เดิมได้ Quix Zork แล้วจดทับ Zork Quix)
#[test]
fn spaced_fallback_keeps_known_order() {
    let table = BTreeMap::from([("試験名".to_string(), "Zork Quix".to_string())]);
    let mut list = vec![Actress {
        kanji: "試験名".into(),
        romaji: "Quixzork".into(),
        name: "Quixzork".into(),
        ..Default::default()
    }];
    let added = fix_actresses(&mut list, &table);
    assert_eq!(list[0].romaji, "Zork Quix");
    assert!(!added.contains_key("試験名"), "ไม่จดทับตาราง ได้ {added:?}");
}

/// เสียงยาวตัดทิ้งทั้งชื่อที่ขึ้นจอ ชื่อโรมัน คุนเร และคู่ชื่อที่จด ชื่อที่จดไว้ตรงแล้วไม่จดซ้ำ (BUGS ข้อ 1424.3)
#[test]
fn long_vowels_are_dropped_everywhere() {
    let mut l = vec![Actress {
        name: "Ooshiro Yuu".into(),
        romaji: "Ooshiro Yuu".into(),
        kanji: "試験大城ゆう".into(),
        ..Default::default()
    }];
    let added = fix_actresses(&mut l, &BTreeMap::new());
    assert_eq!(l[0].romaji, "Oshiro Yu");
    assert_eq!(l[0].name, "Oshiro Yu");
    assert_eq!(l[0].kunrei, "Osiro Yu");
    assert_eq!(
        added.get("試験大城ゆう").map(String::as_str),
        Some("Oshiro Yu")
    );
    l[0].romaji = "Ooshiro Yuu".into();
    assert!(fix_actresses(&mut l, &added).is_empty());
}
