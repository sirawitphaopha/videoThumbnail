//! เทสของ site_cmd.rs เลือกค่าทีละช่องจากเว็บที่กด (BUGS ข้อ 987.5)
use super::super::Actress;
use super::site_store::SiteRec;
use super::*;

fn book() -> SiteBook {
    let rec = |m: JavMeta| SiteRec {
        meta: m,
        ..Default::default()
    };
    let who = |kanji: &str, kana: &str, dmm_id: u64| Actress {
        kanji: kanji.into(),
        kana: kana.into(),
        dmm_id,
        ..Default::default()
    };
    let fanza = JavMeta {
        title_orig: "題名".into(),
        studio: "ダスッ！".into(),
        actresses: vec![who("三舩みすず", "", 0)],
        ..Default::default()
    };
    let libre = JavMeta {
        title_orig: "別題名".into(),
        actresses: vec![who("三舩みすず", "みふねみすず", 1_071_707)],
        ..Default::default()
    };
    let lib = JavMeta {
        title_en: "Free Love".into(),
        studio: "Das !".into(),
        ..Default::default()
    };
    SiteBook {
        code: "DASD-971".into(),
        sites: [("FANZA", fanza), ("libredmm", libre), ("JavLibrary", lib)]
            .into_iter()
            .map(|(s, m)| (s.to_string(), rec(m)))
            .collect(),
        ..Default::default()
    }
}
fn picks(p: &[(&str, &str)]) -> BTreeMap<String, String> {
    p.iter()
        .map(|(f, s)| (f.to_string(), s.to_string()))
        .collect()
}

/// ชื่อเรื่องญี่ปุ่นกับอังกฤษเลือกคนละเว็บได้ ช่องที่ไม่ได้เลือกในเรื่องเดิมไม่ถูกแตะ
#[test]
fn titles_pick_apart_and_other_fields_stay() {
    let p = picks(&[("titleOrig", "libredmm"), ("titleEn", "JavLibrary")]);
    let new = picked(&book(), &p).unwrap();
    let mut cur = JavMeta {
        title_orig: "เดิม".into(),
        studio: "ค่ายที่แก้เอง".into(),
        source: "FANZA".into(),
        updated_at: "1".into(),
        ..Default::default()
    };
    overlay(&mut cur, &new, &p);
    assert_eq!(cur.title_orig, "別題名");
    assert_eq!(cur.title_en, "Free Love");
    assert_eq!(cur.studio, "ค่ายที่แก้เอง");
    assert_eq!(cur.source, "FANZA + JavLibrary + libredmm");
    assert!(cur.updated_at.is_empty(), "ตัวบันทึกใส่เวลาใหม่ให้");
}

/// เรื่องที่แก้เอง เลือกค่าจากเว็บเพิ่มแล้วยังมีคำว่า manual คั่นด้วย " + " ตัวคุ้มครองฝั่งหน้าจออ่านแบบนี้ (src/lib/metaSource.ts · BUGS ข้อ 1518)
#[test]
fn a_hand_edited_film_keeps_its_mark() {
    let p = picks(&[("titleOrig", "libredmm")]);
    let new = picked(&book(), &p).unwrap();
    let mut cur = JavMeta {
        source: "manual".into(),
        ..Default::default()
    };
    overlay(&mut cur, &new, &p);
    assert_eq!(cur.source, "manual + libredmm");
}

/// เลือกนักแสดงจากเว็บที่ไม่ให้คานะกับเลข DMM ได้ของเว็บอื่นมาเติมให้คนเดียวกัน
#[test]
fn picked_cast_is_completed_from_other_sites() {
    let new = picked(&book(), &picks(&[("actresses", "FANZA")])).unwrap();
    assert_eq!(new.actresses.len(), 1);
    assert_eq!(new.actresses[0].kana, "みふねみすず");
    assert_eq!(new.actresses[0].dmm_id, 1_071_707);
}

/// เว็บที่ไม่มีข้อมูล หรือช่องที่ไม่รู้จัก บอกเหตุผล ไม่ล้างช่องเดิม
#[test]
fn unknown_site_or_field_is_refused() {
    assert!(picked(&book(), &picks(&[("studio", "JavDB")])).is_err());
    assert!(picked(&book(), &picks(&[("movieId", "FANZA")])).is_err());
}
