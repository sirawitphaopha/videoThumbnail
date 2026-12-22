//! เทสการจับคู่นักแสดงคนเดียวกันข้ามเว็บ กับลำดับของ libredmm (BUGS ข้อ 985.1 986.3) · แยกจาก merge_tests.rs ที่จะยาวเกิน 450 บรรทัด
use super::tests::{act, site};
use super::*;

/// เว็บหนึ่งเขียนชื่อเก่าในวงเล็บ อีกเว็บไม่เขียน ต้องเป็นคนเดียวกัน เติมคานะกับเลข DMM ให้ (BUGS ข้อ 985.1)
#[test]
fn old_name_in_parens_matches_across_sites() {
    let r18 = JavMeta {
        actresses: vec![Actress {
            name: "Mitani Akari".into(),
            romaji: "Mitani Akari".into(),
            kanji: "美谷朱音（美谷朱里）".into(),
            ..Default::default()
        }],
        ..site("r18.dev")
    };
    let libre = JavMeta {
        actresses: vec![Actress {
            kanji: "美谷朱音".into(),
            kana: "みたにあかね".into(),
            dmm_id: 1_044_864,
            thumb: "https://t/3.jpg".into(),
            ..Default::default()
        }],
        ..site("libredmm")
    };
    let m = merge(&[r18, libre], &BTreeMap::new()).unwrap_or_default();
    assert_eq!(m.actresses.len(), 1);
    let a = &m.actresses[0];
    assert_eq!(a.kanji, "美谷朱音");
    assert_eq!(a.kana, "みたにあかね");
    assert_eq!(a.dmm_id, 1_044_864);
    assert_eq!(a.thumb, "https://t/3.jpg");
    assert_eq!(a.aliases, ["美谷朱里"]);
}

/// เลข DMM ตรงกันคือคนเดียวกันแม้ชื่อโรมันคนละแบบ
#[test]
fn same_dmm_id_is_same_person() {
    let old = vec![Actress {
        romaji: "Mai Hanakari".into(),
        dmm_id: 1_068_670,
        ..Default::default()
    }];
    let web = vec![Actress {
        kanji: "花狩まい".into(),
        kana: "かがりまい".into(),
        dmm_id: 1_068_670,
        ..Default::default()
    }];
    let m = merge_actresses(old, &web);
    assert_eq!(m[0].kanji, "花狩まい");
    assert_eq!(m[0].kana, "かがりまい");
}

/// เรื่องที่ FANZA ไม่มี นักแสดงกับชื่อเรื่องญี่ปุ่นมาจาก libredmm ที่ถามก่อน ชื่ออังกฤษยังมาจาก r18.dev (BUGS ข้อ 986.3)
#[test]
fn libredmm_before_r18_keeps_kanji_kana_and_english_title() {
    let libre = JavMeta {
        title_orig: "再会、美しく狂う".into(),
        actresses: vec![Actress {
            name: "九条みちる".into(),
            kanji: "九条みちる".into(),
            kana: "くじょうみちる".into(),
            dmm_id: 1_067_710,
            ..Default::default()
        }],
        ..site("libredmm")
    };
    let r18 = JavMeta {
        title_en: "Reunion".into(),
        actresses: vec![act("Michiru Kujo")],
        ..site("r18.dev")
    };
    let mut lib = act("Kujou Michiru");
    lib.aliases = vec!["Kujou Mio".into()];
    let jl = JavMeta {
        title_orig: "Reunion Michiru Kujo".into(),
        actresses: vec![lib],
        ..site("JavLibrary")
    };
    let m = merge(&[libre, r18, jl], &BTreeMap::new()).unwrap_or_default();
    assert_eq!(m.title_orig, "再会、美しく狂う");
    assert_eq!(m.title_en, "Reunion");
    assert_eq!(m.actresses.len(), 1);
    let a = &m.actresses[0];
    assert_eq!(
        (a.kanji.as_str(), a.kana.as_str()),
        ("九条みちる", "くじょうみちる")
    );
    assert_eq!(
        a.romaji, "Michiru Kujo",
        "ได้ชื่อโรมันของ r18.dev ไว้เป็นคำใบ้จุดแบ่งนามสกุล"
    );
    assert_eq!(a.aliases, ["Kujou Mio"], "ชื่ออื่นของ JavLibrary เติมให้ได้");
}

/// ชื่อโรมันที่อ่านไม่ตรงคานะเป็นคนละคน ไม่เติมข้ามกัน (BUGS ข้อ 986.3)
#[test]
fn romaji_that_does_not_read_as_kana_is_other_person() {
    let old = vec![Actress {
        kanji: "松本いちか".into(),
        kana: "まつもといちか".into(),
        ..Default::default()
    }];
    let web = vec![act("Yuria Hafu")];
    assert_eq!(merge_actresses(old, &web)[0].romaji, "");
}

/// วันวางขายของ libredmm คนละแบบกับ FANZA ใช้ของ r18.dev ก่อน ไม่มีเว็บอื่นค่อยใช้ (BUGS ข้อ 986.3)
#[test]
fn libredmm_release_date_is_last_resort() {
    let dated = |src: &str, d: &str| JavMeta {
        release_date: d.into(),
        ..site(src)
    };
    let libre = dated("libredmm", "2021-12-31");
    let both = [libre.clone(), dated("r18.dev", "2022-01-04")];
    let m = merge(&both, &BTreeMap::new()).unwrap_or_default();
    assert_eq!(m.release_date, "2022-01-04");
    let alone = merge(&[libre], &BTreeMap::new()).unwrap_or_default();
    assert_eq!(alone.release_date, "2021-12-31");
    let prio = BTreeMap::from([("release".to_string(), "libredmm".to_string())]);
    let picked = merge(&both, &prio).unwrap_or_default();
    assert_eq!(picked.release_date, "2021-12-31", "ตั้งเว็บเองต้องได้ตามที่ตั้ง");
}
