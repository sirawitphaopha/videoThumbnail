//! เทสตรวจโครง MKV แบบ mkvalidator (AUDIT-2026-12-12 ข้อ 87 · BUGS ข้อ 482.12)
//! ประกอบไฟล์ MKV จำลองทีละไบต์ ไม่ต้องใช้ ffmpeg · CRC-32 คิดแบบเดียวกับตัวเขียนของ ffmpeg (ลองเทียบไฟล์จริงบนเครื่องคลาวด์แล้ว zlib crc32 เก็บ little-endian)
use super::mkvcheck::*;

/// ชั้นหนึ่งชั้น ID ตามด้วยขนาดแบบ 8 ไบต์ แล้วข้อมูล
fn el(id: &[u8], data: &[u8]) -> Vec<u8> {
    let mut v = id.to_vec();
    v.push(0x01);
    v.extend(&(data.len() as u64).to_be_bytes()[1..]);
    v.extend(data);
    v
}

/// ชั้นที่มี CRC-32 เป็นลูกตัวแรก · bad = เขียนค่าผิด
fn with_crc(id: &[u8], kids: &[u8], bad: bool) -> Vec<u8> {
    let c = crc32fast::hash(kids) ^ if bad { 1 } else { 0 };
    let mut d = vec![0xBF, 0x84];
    d.extend(c.to_le_bytes());
    d.extend(kids);
    el(id, &d)
}

const SEG: [u8; 4] = [0x18, 0x53, 0x80, 0x67];
const INFO: [u8; 4] = [0x15, 0x49, 0xA9, 0x66];
const CLUSTER: [u8; 4] = [0x1F, 0x43, 0xB6, 0x75];
const CUES: [u8; 4] = [0x1C, 0x53, 0xBB, 0x6B];

/// ไฟล์จำลอง Info (TimestampScale 1 ms) · Cluster สองก้อน (เวลา 0 กับ 90 วินาที) · Cues ชี้ Cluster ทั้งสอง
/// bad_info bad_cluster2 ทำ CRC ผิด · cue_off เลื่อนตำแหน่งใน Cues ไปผิดที่
fn make(bad_info: bool, bad_cluster2: bool, cue_off: u64) -> Vec<u8> {
    let info = with_crc(
        &INFO,
        &el(&[0x2A, 0xD7, 0xB1], &[0x0F, 0x42, 0x40]),
        bad_info,
    );
    let c1 = with_crc(
        &CLUSTER,
        &[el(&[0xE7], &[0]), el(&[0xA3], &[1, 2, 3, 4])].concat(),
        false,
    );
    let c2 = with_crc(
        &CLUSTER,
        &[el(&[0xE7], &[0x01, 0x5F, 0x90]), el(&[0xA3], &[5, 6, 7, 8])].concat(),
        bad_cluster2,
    );
    let (p1, p2) = (info.len() as u64, (info.len() + c1.len()) as u64);
    let cp = |t: u64, p: u64| {
        el(
            &[0xBB],
            &[
                el(&[0xB3], &t.to_be_bytes()),
                el(
                    &[0xB7],
                    &[el(&[0xF7], &[1]), el(&[0xF1], &(p + cue_off).to_be_bytes())].concat(),
                ),
            ]
            .concat(),
        )
    };
    let cues = with_crc(&CUES, &[cp(0, p1), cp(90_000, p2)].concat(), false);
    let seg = [info, c1, c2, cues].concat();
    [
        el(&[0x1A, 0x45, 0xDF, 0xA3], &el(&[0x42, 0x82], b"matroska")),
        el(&SEG, &seg),
    ]
    .concat()
}

fn run(bytes: &[u8], clusters: bool, tag: &str) -> Report {
    let p = std::env::temp_dir().join(format!("ms-mkvcheck-{tag}-{}.mkv", std::process::id()));
    // เขียนไม่ได้ต้องล้ม ไม่กลืนข้อผิดพลาดแล้วได้รายงานว่าง (BUGS ข้อ 601.8)
    std::fs::write(&p, bytes).unwrap();
    let r = check(&p, clusters, &|| false);
    let _ = std::fs::remove_file(&p);
    // ตรวจไม่ได้ต้องล้มด้วย เทสที่คาดว่ารายงานว่างจะได้ไม่ผ่านทั้งที่ไม่ได้ตรวจ (BUGS ข้อ 1534)
    r.expect("ตรวจไม่ได้").expect("ไม่ได้กดหยุด")
}

#[test]
fn good_file_passes_everything() {
    let r = run(&make(false, false, 0), true, "good");
    assert_eq!(r.crc_checked, 4, "Info Cluster สองก้อน Cues");
    assert!(
        r.crc_bad.is_empty() && r.seek_bad.is_empty() && r.cue_bad == 0,
        "{r:?}"
    );
    assert_eq!(r.cue_checked, 2);
    assert_eq!(r.meta_problem(), None);
}

#[test]
fn bad_info_crc_is_a_structure_problem() {
    let r = run(&make(true, false, 0), false, "info");
    assert_eq!(r.crc_bad.iter().map(|c| c.0).collect::<Vec<_>>(), ["Info"]);
    assert_eq!(r.meta_problem().as_deref(), Some("CRC-32 ของ Info ไม่ตรง"));
}

#[test]
fn bad_cluster_crc_found_only_in_deep_mode_with_its_time() {
    let quick = run(&make(false, true, 0), false, "c-quick");
    assert!(quick.crc_bad.is_empty(), "ตรวจแบบเร็วไม่อ่าน Cluster");
    let deep = run(&make(false, true, 0), true, "c-deep");
    assert_eq!(deep.crc_bad.len(), 1);
    assert_eq!(deep.crc_bad[0].0, "Cluster");
    assert_eq!(deep.crc_bad[0].2, Some(90.0), "Timestamp 90,000 คูณ 1 ms");
    assert_eq!(
        deep.meta_problem(),
        None,
        "Cluster บอกเป็นจุดเสียแยก ไม่ใช่โครงเสีย"
    );
}

#[test]
fn cues_pointing_off_cluster_heads_are_counted() {
    let r = run(&make(false, false, 3), false, "cues");
    assert_eq!((r.cue_bad, r.cue_checked), (2, 2));
    assert_eq!(
        r.meta_problem().as_deref(),
        Some("Cues ชี้หัว Cluster ผิด 2 จาก 2 จุด")
    );
}

#[test]
fn pure_helpers() {
    assert_eq!(
        read_id(&[0x1A, 0x45, 0xDF, 0xA3], 0),
        Some((0x1A45_DFA3, 4))
    );
    assert_eq!(read_id(&[0xBF], 0), Some((0xBF, 1)));
    assert_eq!(read_id(&[0x00], 0), None);
    assert_eq!(uint(&[0x01, 0x5F, 0x90]), 90_000);
    let kids = el(&[0xE7], &[7]);
    let mut d = vec![0xBF, 0x84];
    d.extend(crc32fast::hash(&kids).to_le_bytes());
    d.extend(&kids);
    assert_eq!(crc_ok(&d), Some(true));
    d[7] ^= 1;
    assert_eq!(crc_ok(&d), Some(false));
    assert_eq!(crc_ok(&kids), None, "ไม่มี CRC-32 ข้าม");
    assert_eq!(
        children(&[el(&[0xE7], &[1]), el(&[0xA3], &[2, 3])].concat())
            .iter()
            .map(|c| (c.0, c.2))
            .collect::<Vec<_>>(),
        [(0xE7, 1), (0xA3, 2)]
    );
}

#[test]
fn seekhead_pointing_off_its_element_is_reported() {
    let info = el(&INFO, &el(&[0x2A, 0xD7, 0xB1], &[0x0F, 0x42, 0x40]));
    let seek = |pos: u64| {
        el(
            &[0x11, 0x4D, 0x9B, 0x74],
            &el(
                &[0x4D, 0xBB],
                &[
                    el(&[0x53, 0xAB], &INFO),
                    el(&[0x53, 0xAC], &pos.to_be_bytes()),
                ]
                .concat(),
            ),
        )
    };
    let len = seek(0).len() as u64;
    let file = |pos: u64| {
        [
            el(&[0x1A, 0x45, 0xDF, 0xA3], &el(&[0x42, 0x82], b"matroska")),
            el(&SEG, &[seek(pos), info.clone()].concat()),
        ]
        .concat()
    };
    assert!(
        run(&file(len), false, "seek-ok").seek_bad.is_empty(),
        "ชี้หัว Info ถูก"
    );
    let r = run(&file(len + 2), false, "seek-bad");
    assert_eq!(r.seek_bad, ["Info"]);
    assert_eq!(r.meta_problem().as_deref(), Some("SeekHead ชี้ Info ผิดที่"));
}

/// หัว EBML ยาวเกิน 256 ไบต์ ไฟล์ดีต้องไม่ขึ้นว่าหัวไฟล์เสีย (BUGS ข้อ 601.8 · เดิมอ่านหัว 256 ไบต์ตายตัว)
#[test]
fn long_ebml_header_is_read_at_its_real_end() {
    let head = el(
        &[0x1A, 0x45, 0xDF, 0xA3],
        &[el(&[0x42, 0x82], b"matroska"), el(&[0xEC], &[0u8; 400])].concat(),
    );
    assert!(head.len() > 256);
    let info = with_crc(&INFO, &el(&[0x2A, 0xD7, 0xB1], &[0x0F, 0x42, 0x40]), false);
    let bytes = [head, el(&SEG, &info)].concat();
    let p = std::env::temp_dir().join(format!("ms-longhead-{}.mkv", std::process::id()));
    std::fs::write(&p, &bytes).unwrap();
    let r = check(&p, true, &|| false);
    let s = super::structure(&p);
    let _ = std::fs::remove_file(&p);
    assert_eq!(r.map(|x| x.map(|x| x.crc_checked)), Ok(Some(1)));
    assert!(matches!(s, Ok(super::Structure::Complete)), "{s:?}");
}

/// Cluster ใหญ่กว่าส่วนหัวที่อ่านเข้าแรม (64 KB) คิด CRC ทีละก้อนแล้วผลเท่าเดิม ทั้งตรงและไม่ตรง (BUGS ข้อ 601.8 · เดิมอ่านทั้งชั้นเข้าแรม)
#[test]
fn big_cluster_crc_streams_in_chunks() {
    let kids = [
        el(&[0xE7], &[0x01, 0x5F, 0x90]),
        el(&[0xA3], &vec![7u8; 3 << 20]),
    ]
    .concat();
    for bad in [false, true] {
        let c = with_crc(&CLUSTER, &kids, bad);
        let bytes = [
            el(&[0x1A, 0x45, 0xDF, 0xA3], &el(&[0x42, 0x82], b"matroska")),
            el(&SEG, &c),
        ]
        .concat();
        let r = run(&bytes, true, if bad { "big-bad" } else { "big-ok" });
        assert_eq!(r.crc_checked, 1);
        assert_eq!(
            r.crc_bad.iter().map(|c| c.2).collect::<Vec<_>>(),
            if bad { vec![Some(90.0)] } else { vec![] },
            "bad={bad}"
        );
    }
}

/// ตำแหน่งใน SeekHead กับ Cues ใกล้ u64::MAX บวกแล้วล้น นับว่าชี้ผิด ไม่ล้มโปรแกรม (BUGS ข้อ 601.8)
#[test]
fn offsets_near_u64_max_count_as_wrong_not_panic() {
    let info = el(&INFO, &el(&[0x2A, 0xD7, 0xB1], &[0x0F, 0x42, 0x40]));
    let seek = el(
        &[0x11, 0x4D, 0x9B, 0x74],
        &el(
            &[0x4D, 0xBB],
            &[
                el(&[0x53, 0xAB], &INFO),
                el(&[0x53, 0xAC], &(u64::MAX - 3).to_be_bytes()),
            ]
            .concat(),
        ),
    );
    let cp = el(
        &[0xBB],
        &[
            el(&[0xB3], &[0]),
            el(
                &[0xB7],
                &[
                    el(&[0xF7], &[1]),
                    el(&[0xF1], &(u64::MAX - 1).to_be_bytes()),
                ]
                .concat(),
            ),
        ]
        .concat(),
    );
    let cues = el(&CUES, &cp);
    let bytes = [
        el(&[0x1A, 0x45, 0xDF, 0xA3], &el(&[0x42, 0x82], b"matroska")),
        el(&SEG, &[seek, info, cues].concat()),
    ]
    .concat();
    let r = run(&bytes, false, "huge");
    assert_eq!(r.seek_bad, ["Info"]);
    assert_eq!((r.cue_bad, r.cue_checked), (1, 1));
}

/// ความคืบหน้าของตรวจโครงเดินไปข้างหน้าจนถึง 100 (BUGS ข้อ 601.9.2 ② · เดิมไม่ส่งความคืบหน้า แถบค้างที่ 90%)
#[test]
fn check_reports_progress_to_100() {
    let p = std::env::temp_dir().join(format!("ms-mkvprog-{}.mkv", std::process::id()));
    std::fs::write(&p, make(false, false, 0)).unwrap();
    let got = std::sync::Mutex::new(Vec::new());
    let r = check_with(
        &p,
        true,
        &|x| {
            got.lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner)
                .push(x)
        },
        &|| false,
    );
    let _ = std::fs::remove_file(&p);
    assert!(r.is_ok());
    let got = got
        .into_inner()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    assert!(
        got.iter().any(|x| *x > 1.0 && *x < 100.0),
        "ระหว่างทางต้องมีค่าที่ไม่ใช่ศูนย์กับร้อย {got:?}"
    );
    assert!(
        got.len() >= 3 && got.windows(2).all(|w| w[1] >= w[0]) && got.last() == Some(&100.0),
        "{got:?}"
    );
}

/// ชื่อชั้นที่ขึ้นในข้อความบอกผู้ใช้ ครบทุกชั้นที่ตรวจ (BUGS ข้อ 840.6)
#[test]
fn every_checked_element_has_its_name() {
    let names = [
        (ID_SEEKHEAD, "SeekHead"),
        (ID_INFO, "Info"),
        (0x1654_AE6B, "Tracks"),
        (ID_CUES, "Cues"),
        (ID_CLUSTER, "Cluster"),
        (0x1254_C367, "Tags"),
        (0x1043_A770, "Chapters"),
        (0x1941_A469, "Attachments"),
        (0xEC, "ชั้นที่ไม่รู้จัก"),
    ];
    for (id, want) in names {
        assert_eq!(name_of(id), want);
    }
}

/// ขึ้นต้นเกือบเหมือน CRC-32 แต่ไม่ใช่ ต้องไม่นับเป็น CRC · ชั้นที่มีแต่ CRC-32 ไม่มีลูกอื่น นับและตรงได้
#[test]
fn only_a_real_crc_element_counts() {
    let empty = [&[0xBF, 0x84][..], &crc32fast::hash(&[]).to_le_bytes()].concat();
    assert_eq!(crc_ok(&empty), Some(true));
    assert_eq!(crc_ok(&empty[..5]), None, "สั้นกว่าหัว CRC-32");
    let other = [
        vec![0xBF, 0x83, 1, 2, 3, 9, 9],
        vec![0xEC, 0x84, 1, 2, 3, 4, 9],
        vec![0xBF, 0x84, 1, 2, 3],
    ];
    for (i, data) in other.iter().enumerate() {
        assert_eq!(crc_ok(data), None, "แบบที่ {i}");
        let bytes = [
            el(&[0x1A, 0x45, 0xDF, 0xA3], &el(&[0x42, 0x82], b"matroska")),
            el(&SEG, &el(&CLUSTER, data)),
        ]
        .concat();
        assert_eq!(
            run(&bytes, true, &format!("nocrc-{i}")).crc_checked,
            0,
            "Cluster แบบที่ {i}"
        );
    }
    let bytes = [
        el(&[0x1A, 0x45, 0xDF, 0xA3], &el(&[0x42, 0x82], b"matroska")),
        el(&SEG, &el(&CLUSTER, &empty)),
    ]
    .concat();
    let r = run(&bytes, true, "crc-only");
    assert_eq!((r.crc_checked, r.crc_bad.len()), (1, 0));
}

/// ชั้นที่ไม่ระบุขนาด (ไฟล์ที่อัดสด) หยุดอ่านต่อ ไม่เดาว่าขนาดคือ 127 ไบต์แล้วตรวจ CRC ของข้อมูลมั่ว
#[test]
fn unknown_size_stops_reading() {
    let mut junk = vec![0xBF, 0x84, 1, 2, 3, 4];
    junk.resize(200, 0);
    assert!(children(&[&[0xE7, 0xFF][..], &junk].concat()).is_empty());
    let seg = [&INFO[..], &[0xFF], &junk].concat();
    let bytes = [
        el(&[0x1A, 0x45, 0xDF, 0xA3], &el(&[0x42, 0x82], b"matroska")),
        el(&SEG, &seg),
    ]
    .concat();
    let r = run(&bytes, true, "unknown");
    assert_eq!((r.crc_checked, r.crc_bad.len()), (0, 0));
}

/// เวลาของจุดเสียคิดจาก TimestampScale ที่ไฟล์เขียนไว้ ไม่ใช่ 1 ms ตายตัว
#[test]
fn bad_cluster_time_uses_the_files_own_scale() {
    let info = el(&INFO, &el(&[0x2A, 0xD7, 0xB1], &500_000u32.to_be_bytes()));
    let c = with_crc(
        &CLUSTER,
        &[el(&[0xE7], &[0x01, 0x5F, 0x90]), el(&[0xA3], &[1, 2])].concat(),
        true,
    );
    let bytes = [
        el(&[0x1A, 0x45, 0xDF, 0xA3], &el(&[0x42, 0x82], b"matroska")),
        el(&SEG, &[info, c].concat()),
    ]
    .concat();
    assert_eq!(run(&bytes, true, "scale").crc_bad[0].2, Some(45.0));
}

/// SeekHead ชี้เลยท้ายไฟล์ (ไฟล์ขาดท้าย) ไม่นับว่าชี้ผิด ตัวตรวจโครงบอกขาดท้ายแล้ว
#[test]
fn seek_past_end_is_not_counted_again() {
    let seek = el(
        &[0x11, 0x4D, 0x9B, 0x74],
        &el(
            &[0x4D, 0xBB],
            &[
                el(&[0x53, 0xAB], &CUES),
                el(&[0x53, 0xAC], &9_000u64.to_be_bytes()),
            ]
            .concat(),
        ),
    );
    let bytes = [
        el(&[0x1A, 0x45, 0xDF, 0xA3], &el(&[0x42, 0x82], b"matroska")),
        el(&SEG, &seek),
    ]
    .concat();
    assert!(run(&bytes, false, "past-end").seek_bad.is_empty());
}

/// ตรงกลางไฟล์เป็นศูนย์ ขนาดเท่าที่หัวไฟล์บอก เดิมขึ้นว่าโครงครบ (BUGS ข้อ 1526)
#[test]
fn zeros_in_the_middle_are_not_a_whole_file() {
    let t = crate::app::testkit::TempDir::new("mkv-zeros");
    let p = t.path().join("a.mkv");
    let good = make(false, false, 0);
    std::fs::write(&p, &good).unwrap();
    assert_eq!(check(&p, false, &|| false).unwrap().unwrap().stuck_at, None);
    assert_eq!(super::structure(&p).unwrap(), super::Structure::Complete);
    let second = good.windows(4).rposition(|w| w == CLUSTER).unwrap();
    let mut torn = good.clone();
    torn[second..second + 20].fill(0);
    std::fs::write(&p, &torn).unwrap();
    let super::Structure::Broken(why) = super::structure(&p).unwrap() else {
        panic!("ต้องบอกว่าโครงขาด")
    };
    assert!(why.contains("โครงขาดที่ราว"), "{why}");
}

/// อ่านดิสก์ไม่ได้ต่างจากโครงเสีย · ไฟล์ที่เปิดไว้เขียนอย่างเดียวอ่านแล้วผิดพลาดแบบไดรฟ์หลุด (BUGS ข้อ 1526)
#[test]
fn a_lost_drive_is_not_a_broken_film() {
    let t = crate::app::testkit::TempDir::new("mkv-lost");
    let p = t.path().join("a.mkv");
    std::fs::write(&p, make(false, false, 0)).unwrap();
    let mut shut = std::fs::OpenOptions::new().write(true).open(&p).unwrap();
    let why = super::mkvcheck::id_at(&mut shut, 0).unwrap_err();
    assert!(why.starts_with(super::IO_FAIL), "{why}");
    // ตำแหน่งเลยท้ายไฟล์เป็นเรื่องของไฟล์ ไม่ใช่ของไดรฟ์
    assert_eq!(
        super::mkvcheck::id_at(&mut std::fs::File::open(&p).unwrap(), 1 << 40),
        Ok(None)
    );
}

/// กดหยุดระหว่างเดินโครงต้องหยุด และแถบต้องเดิน (BUGS ข้อ 1526)
#[test]
fn walking_the_structure_can_be_stopped() {
    let t = crate::app::testkit::TempDir::new("mkv-stop");
    let p = t.path().join("a.mkv");
    std::fs::write(&p, make(false, false, 0)).unwrap();
    let moved = std::cell::Cell::new(0);
    let on = |_: f64| moved.set(moved.get() + 1);
    assert!(
        super::structure_with(&p, true, &on, &|| false)
            .unwrap()
            .is_some()
    );
    assert!(moved.get() > 2);
    assert!(
        super::structure_with(&p, true, &on, &|| true)
            .unwrap()
            .is_none()
    );
}
