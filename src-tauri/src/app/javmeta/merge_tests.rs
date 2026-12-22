//! เทสการรวมข้อมูลหลายเว็บ เลือกเว็บต่อช่องข้อมูล (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3 · merge.rs)
use super::*;

fn site(src: &str) -> JavMeta {
    JavMeta {
        source: src.into(),
        code: "SSIS-001".into(),
        ..Default::default()
    }
}
fn act(n: &str) -> Actress {
    Actress {
        name: n.into(),
        romaji: n.into(),
        ..Default::default()
    }
}
fn prio(p: &[(&str, &str)]) -> BTreeMap<String, String> {
    p.iter()
        .map(|(a, b)| (a.to_string(), b.to_string()))
        .collect()
}

#[test]
fn empty_fields_filled_from_later_sites_in_fetch_order() {
    let r18 = JavMeta {
        title_en: "Dawn".into(),
        cover_url: "r18.jpg".into(),
        ..site("r18.dev")
    };
    let jdb = JavMeta {
        title_en: "JDB title".into(),
        actresses: vec![act("Aoi")],
        tags: vec!["Drama".into()],
        runtime: "120".into(),
        ..site("JavDB")
    };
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
    let r18 = JavMeta {
        title_en: "Dawn".into(),
        actresses: vec![act("Aoi Sakura")],
        ..site("r18.dev")
    };
    let mut jl_a = act("Aoi Sakura");
    jl_a.aliases = vec!["Sakura Aoi".into()];
    let jl = JavMeta {
        title_en: "JL title".into(),
        actresses: vec![jl_a, act("Second")],
        ..site("JavLibrary")
    };
    let m = merge(
        &[r18.clone(), jl.clone()],
        &prio(&[("actresses", "JavLibrary")]),
    )
    .unwrap_or_default();
    assert_eq!(
        m.actresses.len(),
        2,
        "นักแสดงตั้งเป็น JavLibrary ใช้รายชื่อของ JavLibrary"
    );
    assert_eq!(m.title_en, "Dawn", "ชื่อเรื่องไม่ได้ตั้ง ยังเป็นเว็บแรก");
    let only_r18 = merge(
        &[
            r18.clone(),
            JavMeta {
                actresses: vec![],
                ..jl
            },
        ],
        &prio(&[("actresses", "JavLibrary")]),
    )
    .unwrap_or_default();
    assert_eq!(only_r18.actresses.len(), 1, "เว็บที่ตั้งไม่มีค่า ใช้เว็บแรกที่มีค่า");
}

#[test]
fn aliases_and_photo_join_the_same_person() {
    let mut a = act("Aoi Sakura");
    a.kanji = "葵さくら".into();
    let mut b = Actress {
        name: "葵さくら".into(),
        kanji: "葵さくら".into(),
        thumb: "https://x/aoi.jpg".into(),
        ..Default::default()
    };
    b.aliases = vec!["Sakura".into()];
    let m = merge(
        &[
            JavMeta {
                actresses: vec![a],
                ..site("JavDB")
            },
            JavMeta {
                actresses: vec![b],
                ..site("r18.dev")
            },
        ],
        &BTreeMap::new(),
    )
    .unwrap_or_default();
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(
        m.actresses[0].thumb, "https://x/aoi.jpg",
        "รูปจากเว็บอื่นเติมให้คนเดียวกัน"
    );
    assert_eq!(m.actresses[0].aliases, vec!["Sakura".to_string()]);
}

#[test]
fn keeps_fetching_while_core_fields_are_missing_or_chosen_site_untried() {
    let full = JavMeta {
        actresses: vec![act("A")],
        cover_url: "c".into(),
        tags: vec!["t".into()],
        release_date: "2024-01-01".into(),
        studio: "S".into(),
        ..site("r18.dev")
    };
    // ส่งรายการเว็บที่ยังเหลือในคิว (BUGS ข้อ 532) แทนรายการที่ถามแล้ว
    let tried: Vec<&str> = vec!["MGStage", "JavDB"];
    assert!(
        !need_more(std::slice::from_ref(&full), &BTreeMap::new(), true, &tried),
        "ช่องหลักครบ ไม่ต้องดึงต่อ"
    );
    let no_cast = JavMeta {
        actresses: vec![],
        ..full.clone()
    };
    assert!(
        need_more(
            std::slice::from_ref(&no_cast),
            &BTreeMap::new(),
            true,
            &tried
        ),
        "ไม่มีนักแสดง ดึงเว็บถัดไป"
    );
    assert!(
        !need_more(&[no_cast], &BTreeMap::new(), false, &tried),
        "ปิดเติมช่องว่าง เว็บแรกที่ได้จบเลยแบบเดิม"
    );
    assert!(
        need_more(
            std::slice::from_ref(&full),
            &prio(&[("plot", "MGStage")]),
            false,
            &tried
        ),
        "ตั้งเรื่องย่อเป็น MGStage ยังไม่ได้ลอง ดึงต่อ"
    );
    let tried2: Vec<&str> = vec!["JavDB"];
    assert!(
        !need_more(
            std::slice::from_ref(&full),
            &prio(&[("plot", "MGStage")]),
            false,
            &tried2
        ),
        "ลองแล้วแม้ไม่ได้ ไม่ดึงซ้ำ (ไม่อยู่ในคิวที่เหลือ)"
    );
    // ข้อ 532 ตั้งเว็บที่ไม่อยู่ในคิวของรหัสนี้ ไม่ไล่ถามทุกเว็บ · ค่ายลูก D2Pass จับคู่คิว 1Pondo
    assert!(
        !need_more(
            std::slice::from_ref(&full),
            &prio(&[("plot", "MGStage")]),
            false,
            &["JavDB", "JavBus"]
        ),
        "MGStage ไม่อยู่ในคิว"
    );
    assert!(
        need_more(
            std::slice::from_ref(&full),
            &prio(&[("plot", "10musume")]),
            false,
            &["1Pondo"]
        ),
        "10musume ดึงผ่านคิว 1Pondo"
    );
    assert!(
        !need_more(
            &[JavMeta {
                plot: "p".into(),
                ..site("MGStage")
            }],
            &prio(&[("plot", "MGStage")]),
            false,
            &["MGStage"]
        ),
        "ได้ค่าจากเว็บที่ตั้งแล้ว"
    );
    assert!(
        need_more(&[], &BTreeMap::new(), false, &[]),
        "ยังไม่ได้สักเว็บ ดึงต่อ"
    );
}

#[test]
fn unknown_fields_and_sites_dropped_from_setting() {
    let p = clean_priority(&prio(&[
        ("actresses", "JavLibrary"),
        ("bogus", "JavDB"),
        ("title", "evil.com"),
    ]));
    assert_eq!(p.len(), 1);
    assert_eq!(p.get("actresses").map(String::as_str), Some("JavLibrary"));
}

#[test]
fn cover_sources_keep_every_site_and_merge_same_url() {
    // ปกของทุกเว็บเก็บไว้ให้เลือก ลิงก์เดียวกันรวมชื่อเว็บ (BUGS ข้อ 476.1)
    let a = JavMeta {
        source: "r18.dev".into(),
        cover_url: "https://pics/x.jpg".into(),
        ..Default::default()
    };
    let b = JavMeta {
        source: "JavDB".into(),
        cover_url: "https://jdb/x.jpg".into(),
        ..Default::default()
    };
    let c = JavMeta {
        source: "JavBus".into(),
        cover_url: "https://pics/x.jpg".into(),
        ..Default::default()
    };
    let d = JavMeta {
        source: "JavLibrary".into(),
        cover_url: "".into(),
        ..Default::default()
    };
    let got = cover_sources(&[a.clone(), b.clone(), c.clone(), d]);
    assert_eq!(
        got.iter()
            .map(|s| (s.site.as_str(), s.url.as_str()))
            .collect::<Vec<_>>(),
        vec![
            ("r18.dev + JavBus", "https://pics/x.jpg"),
            ("JavDB", "https://jdb/x.jpg")
        ]
    );
    // ผลรวมเก็บรายการนี้ไว้ ปกหลักยังเป็นของเว็บแรกเหมือนเดิม
    let m = merge(&[a, b, c], &BTreeMap::new()).unwrap_or_default();
    assert_eq!(m.cover_url, "https://pics/x.jpg");
    assert_eq!(m.covers.len(), 2);
}

/// ข้อ 532 ชื่อเรื่องญี่ปุ่นกับอังกฤษเลือกแยกกัน
#[test]
fn titles_merge_per_language() {
    let ja = JavMeta {
        title_orig: "日本語".into(),
        ..site("libredmm")
    };
    let en = JavMeta {
        title_en: "English".into(),
        ..site("r18.dev")
    };
    let m = merge(&[ja.clone(), en.clone()], &BTreeMap::new()).expect("รวมได้");
    assert_eq!(
        (m.title_orig.as_str(), m.title_en.as_str()),
        ("日本語", "English"),
        "เว็บแรกมีแต่ญี่ปุ่น ชื่ออังกฤษจากเว็บถัดไปต้องเติม"
    );
    let m = merge(&[ja.clone(), en.clone()], &prio(&[("title", "r18.dev")])).expect("รวมได้");
    assert_eq!(
        (m.title_orig.as_str(), m.title_en.as_str()),
        ("日本語", "English"),
        "ตั้งเชื่อเว็บภาษาเดียว อีกภาษาไม่ถูกล้าง"
    );
}

// ชื่อติดกันจาก r18.dev แบ่งด้วยชื่อเรื่องอังกฤษของ JavLibrary ตอนรวมหลายเว็บ (BUGS ข้อ 584.118 · CAWB-025)
#[test]
fn merge_splits_glued_name_from_other_site_title() {
    let mut r18 = JavMeta {
        source: "r18.dev".into(),
        ..Default::default()
    };
    r18.actresses = vec![Actress {
        name: "Asaminami".into(),
        romaji: "Asaminami".into(),
        ..Default::default()
    }];
    let lib = JavMeta {
        source: "JavLibrary".into(),
        title_en:
            "CAWB-025 New Part-timer ... At Her First Part-time Job Welcome Party. Asami Nami"
                .into(),
        actresses: vec![Actress {
            name: "Asaumi Nami".into(),
            romaji: "Asaumi Nami".into(),
            ..Default::default()
        }],
        ..Default::default()
    };
    let Some(m) = merge(&[r18, lib], &BTreeMap::new()) else {
        panic!("รวมไม่ได้")
    };
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(m.actresses[0].romaji, "Asami Nami");
}

/// แท็กรวมทุกเว็บ เว็บที่เลือกไว้ก่อน ซ้ำไม่ขึ้นสองครั้ง ตัวพิมพ์ต่างนับว่าซ้ำ (BUGS ข้อ 584.180)
#[test]
fn tags_union_across_sites() {
    let a = JavMeta {
        code: "X-1".into(),
        source: "r18.dev".into(),
        tags: vec!["Anal".into(), "Creampie".into()],
        ..Default::default()
    };
    let b = JavMeta {
        code: "X-1".into(),
        source: "MGStage".into(),
        tags: vec!["anal".into(), "DP".into(), "巨乳".into()],
        ..Default::default()
    };
    let mut prio = BTreeMap::new();
    let m = merge(&[a.clone(), b.clone()], &prio).unwrap_or_default();
    assert_eq!(m.tags, vec!["Anal", "Creampie", "DP", "巨乳"]);
    prio.insert("tags".to_string(), "MGStage".to_string());
    let m = merge(&[a, b], &prio).unwrap_or_default();
    assert_eq!(m.tags, vec!["anal", "DP", "巨乳", "Creampie"]);
}

/// ข้อมูลที่ไม่มีชื่อแหล่ง ปกหลักยังเข้ารายการปก (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn cover_sources_keep_cover_without_source() {
    let a = JavMeta {
        cover_url: "https://pics/x.jpg".into(),
        ..Default::default()
    };
    let c = cover_sources(&[a]);
    assert_eq!(c.len(), 1);
    assert_eq!(c[0].url, "https://pics/x.jpg");
}

/// ชื่อสลับลำดับระหว่างเว็บจับคู่กันได้ เติมรูปให้ · คันจิต่างกันไม่จับคู่ (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn merge_actresses_swapped_names_and_kanji_guard() {
    let old = vec![Actress {
        name: "Rikka Ono".into(),
        romaji: "Rikka Ono".into(),
        ..Default::default()
    }];
    let web = vec![Actress {
        name: "Ono Rikka".into(),
        romaji: "Ono Rikka".into(),
        kanji: "小野六花".into(),
        thumb: "https://t/1.jpg".into(),
        ..Default::default()
    }];
    let m = merge_actresses(old, &web);
    assert_eq!(m[0].thumb, "https://t/1.jpg");
    assert_eq!(m[0].kanji, "小野六花");
    let old = vec![Actress {
        romaji: "Aoi Rena".into(),
        kanji: "葵玲奈".into(),
        ..Default::default()
    }];
    let web = vec![Actress {
        romaji: "Aoi Rena".into(),
        kanji: "青井怜奈".into(),
        thumb: "https://t/2.jpg".into(),
        ..Default::default()
    }];
    assert_eq!(merge_actresses(old, &web)[0].thumb, "", "คันจิต่างกันคือคนละคน");
}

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
