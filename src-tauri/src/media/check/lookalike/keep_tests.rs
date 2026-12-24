use super::*;
use crate::app::testkit::TempDir;

#[test]
fn prints_come_back_as_they_were() {
    let dir = TempDir::new("lookalike-keep");
    let files = Files(dir.path().join("lookalike"));
    assert!(files.prints().is_empty());
    let looks = vec![
        Look {
            at: 180.25,
            hash: u128::MAX - 5,
        },
        Look { at: 184.0, hash: 0 },
    ];
    let good = Print::of("ก".into(), Ok(looks.clone()));
    let bad = Print::of("ข".into(), Err("ไฟล์เสีย".into()));
    let all = Prints::from([("a".into(), good), ("b".into(), bad)]);
    files.save_prints(&all).unwrap();
    let back = files.prints();
    assert_eq!(back, all);
    assert_eq!(back["a"].looks(), looks);
    assert_eq!(
        (back["b"].looks().len(), back["b"].why.as_str()),
        (0, "ไฟล์เสีย")
    );
    // ลายเสียแล้วอ่านหนังใหม่ได้ ไม่ต้องบอกว่าพัง
    std::fs::write(files.prints_at(), b"{").unwrap();
    assert!(files.prints().is_empty());
}

#[test]
fn what_people_said_is_never_written_over_a_broken_file() {
    let dir = TempDir::new("lookalike-apart");
    let files = Files(dir.path().to_path_buf());
    assert_eq!(files.apart(), Ok(Apart::new()));
    let said = Apart::from([pair_key("9", "2")]);
    files.save_apart(&said).unwrap();
    assert_eq!(files.apart(), Ok(said));
    assert_eq!(pair_key("2", "9"), pair_key("9", "2"));
    std::fs::write(files.apart_at(), b"{").unwrap();
    assert!(files.apart().is_err());
}
