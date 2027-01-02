//! เทสรุ่นของชุดภาษา Tesseract (BUGS ข้อ 1528) · ไม่ออกเน็ต
use super::*;

fn bundled(code: &str) -> PathBuf {
    bundled_data(
        &PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("tools")
            .join("ocr"),
    )
    .join(format!("{code}.traineddata"))
}

fn pick(code: &str, e: Edition) -> Packed {
    packs(code).into_iter().find(|p| p.edition == e).unwrap()
}

/// ทุกแถวอ่านได้ ภาษาเดียวกันแต่ละรุ่นขนาดไม่ซ้ำ ไม่งั้นบอกรุ่นของไฟล์ในเครื่องผิด
#[test]
fn every_row_reads_and_sizes_tell_editions_apart() {
    let mut rows = 0;
    for (code, _) in LANGS {
        let p = packs(code);
        rows += p.len();
        let mut sizes: Vec<u64> = p.iter().map(|x| x.size).collect();
        sizes.sort_unstable();
        sizes.dedup();
        assert_eq!(sizes.len(), p.len(), "{code}");
        assert!(
            p.iter().all(|x| x.sha.len() == 40 && x.size > 1000),
            "{code}"
        );
    }
    assert_eq!(rows, TABLE.lines().count());
    assert!(rows > 350);
}

/// รุ่นที่เลือกไปถึงที่อยู่จริง เดิมได้รุ่นมาตรฐานทุกครั้ง
#[test]
fn the_picked_edition_reaches_the_address() {
    for (e, home) in [
        (Edition::Best, "/tessdata_best/"),
        (Edition::Standard, "/tessdata/"),
        (Edition::Fast, "/tessdata_fast/"),
    ] {
        let url = pick("kor", e).url("kor");
        assert!(
            url.contains(home) && url.ends_with("/kor.traineddata"),
            "{url}"
        );
        assert!(!url.contains("/main/"), "ต้องล็อกที่ commit เดียว {url}");
    }
}

/// ชุดที่แนบมาเป็น best และรหัสตรงกับต้นทาง · ไฟล์ที่เพี้ยนไปหนึ่งไบต์ไม่ผ่าน
#[test]
fn bundled_files_are_best_and_a_changed_byte_is_caught() {
    for code in ["eng", "tha", "jpn", "jpn_vert"] {
        assert_eq!(
            edition_of(&bundled(code), code),
            Some(Edition::Best),
            "{code}"
        );
    }
    let best = pick("tha", Edition::Best);
    assert!(best.matches(&bundled("tha")).unwrap());
    assert!(!pick("tha", Edition::Fast).matches(&bundled("tha")).unwrap());
    let t = crate::app::testkit::TempDir::new("tess-edition");
    let bad = t.path().join("tha.traineddata");
    let mut bytes = std::fs::read(bundled("tha")).unwrap();
    bytes[5_000_000] ^= 1;
    std::fs::write(&bad, bytes).unwrap();
    assert!(!best.matches(&bad).unwrap());
}
