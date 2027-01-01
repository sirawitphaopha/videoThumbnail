//! เทสนำเข้า .nfo ว่าเติมเฉพาะช่องที่ว่าง ไม่ทับของในคลัง (BUGS ข้อ 1518)
use super::super::{Actress, CoverSrc};
use super::*;
use crate::app::testkit::TempDir;

const NFO: &str = r"<movie><num>ABC-001</num><originaltitle>ชื่อในไฟล์</originaltitle><studio>ค่ายในไฟล์</studio>
<plot>เรื่องย่อในไฟล์</plot><genre>แท็กในไฟล์</genre><actor><name>คนในไฟล์</name></actor></movie>";

struct Lab {
    dir: TempDir,
    store: JavMetaStore,
}

fn lab() -> Lab {
    let dir = TempDir::new("nfo-import");
    let store = JavMetaStore::load(dir.path().join("jav_meta.json"));
    Lab { dir, store }
}

impl Lab {
    /// หนังหนึ่งเรื่องกับ .nfo ข้างกัน
    fn film(&self, name: &str, xml: Option<&str>) -> NfoAsk {
        if let Some(x) = xml {
            fs::write(self.dir.path().join(format!("{name}.nfo")), x).expect("เขียน .nfo");
        }
        NfoAsk {
            movie_id: name.into(),
            path: self
                .dir
                .path()
                .join(format!("{name}.mkv"))
                .to_string_lossy()
                .to_string(),
        }
    }
}

/// เรื่องที่แก้เองไว้ครบ เว้นเรื่องย่อ
fn mine(id: &str) -> JavMeta {
    JavMeta {
        movie_id: id.into(),
        code: "ABC-001".into(),
        title_orig: "ชื่อที่แก้เอง".into(),
        studio: "ค่ายที่แก้เอง".into(),
        studio_en: "My Studio".into(),
        tags: vec!["แท็กที่แก้เอง".into()],
        actresses: vec![Actress {
            name: "คนที่แก้เอง".into(),
            kana: "かな".into(),
            dmm_id: 7,
            fixed: true,
            ..Default::default()
        }],
        covers: vec![CoverSrc {
            site: "FANZA".into(),
            url: "https://example.test/a.jpg".into(),
        }],
        source: "manual".into(),
        ..Default::default()
    }
}

#[test]
fn filled_slots_stay_and_only_blanks_come_from_the_file() {
    let l = lab();
    let before = l.store.upsert(mine("a")).expect("บันทึกเรื่องเดิม");
    let out = import_all(&l.store, &[l.film("a", Some(NFO))]).expect("นำเข้า");
    assert_eq!((out.filled, out.fresh, out.same), (1, 0, 0));
    let after = l.store.get("a").expect("ยังอยู่");
    assert_eq!(after.plot, "เรื่องย่อในไฟล์", "ช่องที่ว่างได้ของในไฟล์");
    // นอกจากเรื่องย่อกับเวลา ทุกช่องเหมือนเดิม รวมปก คานะ เลข DMM และป้ายว่าแก้เอง
    let same = JavMeta {
        plot: before.plot.clone(),
        updated_at: before.updated_at.clone(),
        ..after
    };
    assert_eq!(same, before);
}

#[test]
fn a_complete_film_is_not_written_again() {
    let l = lab();
    let full = JavMeta {
        plot: "มีแล้ว".into(),
        ..mine("a")
    };
    let before = l.store.upsert(full).expect("บันทึกเรื่องเดิม");
    let out = import_all(&l.store, &[l.film("a", Some(NFO))]).expect("นำเข้า");
    assert_eq!((out.same, out.metas.len()), (1, 0));
    assert_eq!(l.store.get("a"), Some(before), "เวลาแก้ไขก็ไม่ขยับ");
}

#[test]
fn a_new_film_takes_the_whole_file() {
    let l = lab();
    let asks = [l.film("a", Some(NFO)), l.film("b", None)];
    let out = import_all(&l.store, &asks).expect("นำเข้า");
    assert_eq!((out.fresh, out.metas.len(), out.bad.len()), (1, 1, 0));
    let got = l.store.get("a").expect("ขึ้นคลัง");
    assert_eq!(
        (got.title_orig.as_str(), got.source.as_str()),
        ("ชื่อในไฟล์", "nfo")
    );
    assert!(l.store.get("b").is_none(), "ไม่มี .nfo ไม่สร้างเรื่องเปล่า");
}

#[test]
fn a_file_of_another_code_is_reported_and_skipped() {
    let l = lab();
    let before = l.store.upsert(mine("a")).expect("บันทึกเรื่องเดิม");
    let other = NFO.replace("ABC-001", "XYZ-999");
    let asks = [
        l.film("a", Some(&other)),
        l.film("เสีย", Some("")),
        l.film("c", Some(NFO)),
    ];
    let out = import_all(&l.store, &asks).expect("นำเข้า");
    assert_eq!(
        (out.bad.len(), out.fresh),
        (2, 1),
        "เรื่องอื่นทำต่อ {:?}",
        out.bad
    );
    assert!(out.bad[0].contains("XYZ-999"), "{:?}", out.bad);
    assert_eq!(l.store.get("a"), Some(before));
}

#[test]
fn codes_match_without_dash_or_case() {
    assert!(same_code("abc001", "ABC-001"));
    assert!(!same_code("ABC-001", "ABC-0010"));
}

/// เรื่องที่ยังไม่เคยมีข้อมูล .nfo เป็นของรหัสอื่น ไม่รับทั้งก้อน (BUGS ข้อ 1526)
#[test]
fn a_new_film_refuses_the_file_of_another_code() {
    let t = lab();
    let wrong = NFO.replace("ABC-001", "XYZ-999");
    let out = import_all(&t.store, &[t.film("ABC-001", Some(&wrong))]).unwrap();
    assert_eq!((out.fresh, out.bad.len()), (0, 1));
    assert!(out.bad[0].contains("XYZ-999") && out.bad[0].contains("ABC-001"));
    assert!(t.store.get("ABC-001").is_none());
}

/// แก้เองระหว่างที่งานนำเข้ากำลังอ่านไฟล์ ที่แก้ต้องอยู่ (BUGS ข้อ 1526)
#[test]
fn an_edit_made_while_reading_survives() {
    let t = lab();
    let ask = t.film("ABC-001", Some(NFO));
    let new = read(&ask.movie_id, &ask.path);
    let mut edited = mine("ABC-001");
    (edited.title_en, edited.studio) = ("แก้เองเมื่อกี้".into(), String::new());
    t.store.upsert(edited).unwrap();
    let mut out = NfoAll::default();
    let saved = t
        .store
        .edit_many(|all| {
            merge(&mut out, vec![(&ask, new)], all);
            std::mem::take(&mut out.metas)
        })
        .unwrap();
    assert_eq!(saved[0].title_en, "แก้เองเมื่อกี้");
    assert_eq!(saved[0].studio, "ค่ายในไฟล์");
}
