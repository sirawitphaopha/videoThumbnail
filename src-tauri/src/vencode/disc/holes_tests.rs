use super::*;
use crate::app::testkit::TempDir;

/// คลิปที่ดี ทุกก้อนมีจังหวะครบ
fn clip(packets: usize) -> Vec<u8> {
    let mut one = [7; PACKET];
    one[4] = 0x47;
    one.repeat(packets)
}

#[test]
fn damage_is_counted_by_stretches() {
    let dir = TempDir::new("disc-holes");
    let save = |name: &str, data: &[u8]| {
        let to = dir.path().join(name);
        std::fs::write(&to, data).unwrap();
        to
    };
    let good = save("ดี.m2ts", &clip(40_000));
    let see = |clips: &[PathBuf]| scan(clips, &|| false);
    assert_eq!(see(std::slice::from_ref(&good)), Holes::default());
    let mut torn = clip(40_000);
    // สองเซกเตอร์ที่ถูกเติมศูนย์ใกล้กันคือรอยเดียว อีกรอยห่างออกไปหลาย MB
    torn[1_000_000..1_002_048].fill(0);
    torn[1_100_000..1_102_048].fill(0);
    torn[6_000_000..6_050_000].fill(0);
    let torn = save("เสีย.m2ts", &torn);
    let holes = see(&[good.clone(), torn.clone()]);
    assert_eq!(holes.count, 2);
    let want = (40_000.0 * 192.0 + 1_000_000.0) / (80_000.0 * 192.0);
    assert!((holes.first - want).abs() < 1e-3, "{}", holes.first);
    let missing = dir.path().join("หาย.m2ts");
    assert_eq!(see(&[missing]).count, 1, "เปิดคลิปไม่ได้");
    assert_eq!(scan(&[torn], &|| true), Holes::default(), "หยุดแล้วเลิกทันที");
}
