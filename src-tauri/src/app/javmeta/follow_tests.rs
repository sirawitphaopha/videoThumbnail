//! เทสว่าข้อมูลหนังผู้ใหญ่กับทะเบียนปกตามเลขใหม่ไป (BUGS ข้อ 1518)
use super::*;
use crate::app::testkit::TempDir;

fn row(id: &str, code: &str, title: &str) -> JavMeta {
    JavMeta {
        movie_id: id.into(),
        code: code.into(),
        title_orig: title.into(),
        source: "manual".into(),
        ..Default::default()
    }
}

fn film(id: &str, name: &str) -> Movie {
    Movie {
        id: id.into(),
        name: name.into(),
        ext: "mkv".into(),
        path: format!("D:\\{name}.mkv"),
        ..Default::default()
    }
}

fn ids(list: &[[&str; 2]]) -> NewIds {
    list.iter()
        .map(|[a, b]| ((*a).into(), (*b).into()))
        .collect()
}

#[test]
fn hand_edited_rows_follow_and_reach_the_disk() {
    let dir = TempDir::new("jav-follow");
    let file = dir.path().join("jav_meta.json");
    let store = JavMetaStore::load(file.clone());
    for r in [
        row("1", "ABC-001", "แก้เอง"),
        row("2", "ABC-002", "อยู่แล้ว"),
        row("3", "ABC-003", "ไม่เกี่ยว"),
    ] {
        store.upsert(r).unwrap();
    }
    // 1 ไป 9 · 2 ไป 3 ซึ่งมีข้อมูลอยู่แล้ว ไม่ทับ · 5 ไม่เคยมีข้อมูล
    let moved = ids(&[["1", "9"], ["2", "3"], ["5", "6"]]);
    assert_eq!(store.carry(&moved), Ok(1));
    let again = JavMetaStore::load(file);
    let got = again.get("9").expect("ตามเลขใหม่");
    assert_eq!(
        (
            got.movie_id.as_str(),
            got.title_orig.as_str(),
            got.source.as_str()
        ),
        ("9", "แก้เอง", "manual")
    );
    assert!(again.get("1").is_none(), "ไม่ค้างสองแถว");
    assert_eq!(again.get("3").unwrap().title_orig, "ไม่เกี่ยว");
    assert_eq!(again.get("2").unwrap().title_orig, "อยู่แล้ว");
    assert_eq!(store.carry(&moved), Ok(0), "บอกซ้ำไม่มีอะไรเปลี่ยน");
}

#[test]
fn a_failed_write_leaves_memory_as_it_was() {
    let dir = TempDir::new("jav-follow-bad");
    let file = dir.path().join("jav_meta.json");
    let store = JavMetaStore::load(file.clone());
    store.upsert(row("1", "ABC-001", "แก้เอง")).unwrap();
    // ชื่อไฟล์ชั่วคราวถูกโฟลเดอร์จองไว้ เขียนไม่ได้
    std::fs::create_dir(file.with_extension("json.tmp")).unwrap();
    assert!(store.carry(&ids(&[["1", "9"]])).is_err());
    assert!(store.get("1").is_some() && store.get("9").is_none());
}

#[test]
fn cover_records_follow_every_disc_of_a_code() {
    let rec = CoverRec {
        movie_id: "1".into(),
        movie_ids: vec!["1".into(), "2".into(), "9".into()],
        ..Default::default()
    };
    let mut all: BTreeMap<String, CoverRec> = [("ABC-001".to_string(), rec)].into();
    assert!(carry_covers(&mut all, &ids(&[["1", "9"]])));
    let r = &all["ABC-001"];
    assert_eq!(
        (r.movie_id.as_str(), r.movie_ids.join(" ")),
        ("9", "9 2".to_string())
    );
    assert!(
        !carry_covers(&mut all, &ids(&[["1", "9"]])),
        "ไม่เปลี่ยนไม่ต้องเขียนไฟล์"
    );
}

/// ข้อมูลที่ค้างจากรุ่นก่อน จับกับหนังที่ยังว่างด้วยรหัสในชื่อไฟล์ · หนึ่งต่อหนึ่งเท่านั้น
#[test]
fn stranded_rows_find_their_film_by_code() {
    let map: BTreeMap<String, JavMeta> = [
        row("old1", "ABC-001", ""),
        row("old2", "ABC-002", ""),
        row("old3a", "ABC-003", ""),
        row("old3b", "ABC-003", ""),
        row("parked", "ABC-004", ""),
        row("7", "ABC-005", ""),
    ]
    .into_iter()
    .map(|m| (m.movie_id.clone(), m))
    .collect();
    let movies = [
        film("1", "ABC-001"),
        film("2a", "ABC-002-cd1"),
        film("2b", "ABC-002-cd2"),
        film("3", "ABC-003"),
        film("4", "ABC-004"),
        film("7", "ABC-005"),
        film("8", "หนังทั่วไป (2020)"),
    ];
    let gone = [film("parked", "ABC-004")];
    assert_eq!(orphans(&map, &movies, &gone), ids(&[["old1", "1"]]));
}
