use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::disc::find::find;
use crate::vencode::disc::testkit::bluray;

/// เข้ารหัสแบบแผ่นขายจริง สิบหกไบต์แรกของทุก 6144 ไบต์อ่านได้ ที่เหลือเป็นขยะ
#[test]
fn a_scrambled_bluray_is_told_apart() {
    let dir = TempDir::new("disc-guard");
    let place = find(&bluray(&dir)).unwrap();
    assert!(!locked(&place));
    // โฟลเดอร์ AACS ที่ค้างมากับแผ่นที่ถอดแล้ว ไม่ได้แปลว่าเข้ารหัส
    std::fs::create_dir(place.root.join("AACS")).unwrap();
    assert!(!locked(&place));
    let film = biggest(&place).unwrap();
    let mut data = std::fs::read(&film).unwrap();
    for unit in data.chunks_mut(6144) {
        for (i, b) in unit.iter_mut().enumerate().skip(16) {
            *b = b.wrapping_mul(167).wrapping_add((i % 251) as u8 ^ 0x5a);
        }
    }
    std::fs::write(&film, data).unwrap();
    assert!(locked(&place));
}

#[test]
fn a_scrambled_dvd_is_told_apart() {
    let dir = TempDir::new("disc-css");
    let folder = dir.path().join("VIDEO_TS");
    std::fs::create_dir(&folder).unwrap();
    let place = Place {
        kind: DiscKind::Dvd,
        root: dir.path().into(),
    };
    assert!(!locked(&place), "ไม่มีไฟล์หนังให้ดู");
    let mut pack = vec![0; SECTOR];
    pack[..4].copy_from_slice(&[0, 0, 1, 0xba]);
    pack[20] = 0x80;
    let film = folder.join("VTS_01_1.VOB");
    let mut data = pack.repeat(300);
    std::fs::write(&film, &data).unwrap();
    assert!(!locked(&place));
    for sector in data.chunks_mut(SECTOR).skip(100) {
        sector[20] = 0xb0;
    }
    std::fs::write(&film, &data).unwrap();
    assert!(locked(&place));
}

/// ก้อนเติมที่ว่าง ก้อนหัวระบบ และก้อนนำทาง ไม่ใช่เนื้อที่ถูกสลับ (AUDIT encode ข้อ 37)
#[test]
fn padding_in_a_plain_dvd_is_not_a_lock() {
    let dir = TempDir::new("disc-padding");
    std::fs::create_dir(dir.path().join("VIDEO_TS")).unwrap();
    let place = Place {
        kind: DiscKind::Dvd,
        root: dir.path().into(),
    };
    let pack = |id: u8, flags: u8| {
        let mut pack = vec![0xff; SECTOR];
        pack[..4].copy_from_slice(&[0, 0, 1, 0xba]);
        pack[14..21].copy_from_slice(&[0, 0, 1, id, 7, 0xec, flags]);
        pack
    };
    let mut film: Vec<Vec<u8>> = [(0xe0, 0x80), (0xbe, 0xff), (0xbb, 0xff), (0xbf, 0xff)]
        .iter()
        .map(|(id, flags)| pack(*id, *flags))
        .collect();
    let file = dir.path().join("VIDEO_TS").join("VTS_01_1.VOB");
    std::fs::write(&file, film.concat().repeat(80)).unwrap();
    assert!(!locked(&place));
    // ก้อนภาพที่ถูกสลับจริงยังต้องเจอ
    film[0] = pack(0xe0, 0xb0);
    std::fs::write(&file, film.concat().repeat(80)).unwrap();
    assert!(locked(&place));
}
