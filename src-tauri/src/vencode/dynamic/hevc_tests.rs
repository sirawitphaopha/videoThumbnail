use super::*;

/// NAL ปลอม ชนิดกับเนื้อ
fn nal(kind: u8, body: &[u8]) -> Vec<u8> {
    [&[kind << 1, 1], body].concat()
}

fn refs(all: &[Vec<u8>]) -> Vec<&[u8]> {
    all.iter().map(Vec::as_slice).collect()
}

const PLUS: [u8; 9] = [0xb5, 0, 0x3c, 0, 1, 4, 1, 0x40, 9];
const RPU_BODY: [u8; 8] = [0x19, 8, 9, 0, 0, 1, 7, 0x80];

fn kinds(data: &[u8]) -> Vec<u8> {
    split_sized(data, 4)
        .unwrap()
        .iter()
        .map(|n| kind(n))
        .collect()
}

#[test]
fn units_are_found_between_start_codes_of_both_lengths() {
    let data = [
        &[0, 0, 0, 1, 0x40, 1, 5][..],
        &[0, 0, 1, 0x42, 1, 6, 7],
        &[0, 0, 0, 1, 0x26, 1, 8],
    ]
    .concat();
    let found = split_marked(&data);
    assert_eq!(found, [&[0x40, 1, 5][..], &[0x42, 1, 6, 7], &[0x26, 1, 8]]);
    assert!(split_marked(&[1, 2, 3]).is_empty());
    assert!(split_marked(&[]).is_empty());
}

#[test]
fn a_size_that_runs_past_the_end_is_refused() {
    assert!(split_sized(&[0, 0, 0, 9, 1, 2], 4).is_none());
    assert!(split_sized(&[0, 0], 4).is_none());
    assert_eq!(
        split_sized(&[2, 1, 2, 1, 3], 1).unwrap(),
        [&[1, 2][..], &[3]]
    );
}

/// อ่านกลับได้ไบต์เดิม รวมค่าที่มีศูนย์ติดกันซึ่งต้องใส่ไบต์กันซ้ำ
#[test]
fn what_is_put_in_reads_back_byte_for_byte() {
    let meta = Meta {
        rpu: Some(RPU_BODY.to_vec()),
        plus: Some(PLUS.to_vec()),
    };
    let frame = [nal(35, &[0x50]), nal(1, &[0x80, 1]), nal(1, &[0x10, 2])];
    let out = rebuilt(&refs(&frame), &meta, 4);
    assert_eq!(kinds(&out), [35, 39, 1, 1, 62]);
    assert_eq!(read(&split_sized(&out, 4).unwrap()), meta);
    let marked: Vec<u8> = split_sized(&out, 4)
        .unwrap()
        .iter()
        .flat_map(|n| [&[0, 0, 0, 1], *n].concat())
        .collect();
    assert_eq!(
        read(&split_marked(&marked)),
        meta,
        "แบบมีรหัสเริ่มต้องได้ก้อนเดียวกัน"
    );
}

/// ของเดิมถูกแทน ไม่เหลือสองชุด · ข้อความอื่นใน SEI เดียวกันต้องอยู่
#[test]
fn old_data_is_replaced_and_neighbours_survive() {
    let mixed = sei(&[(137, vec![1, 2, 3]), (4, PLUS.to_vec())]);
    let alone = sei(&[(4, PLUS.to_vec())]);
    let other = sei(&[(4, vec![0xb5, 0, 0x31, 1])]);
    let frame = [
        mixed,
        alone,
        other.clone(),
        nal(1, &[0x80]),
        nal(63, &[9]),
        nal(62, &[0x19, 1]),
    ];
    let mut new = PLUS.to_vec();
    new.push(77);
    let meta = Meta {
        rpu: Some(RPU_BODY.to_vec()),
        plus: Some(new),
    };
    let out = rebuilt(&refs(&frame), &meta, 4);
    let units = split_sized(&out, 4).unwrap();
    assert_eq!(kinds(&out), [39, 39, 39, 1, 62], "ชั้นเสริมกับข้อมูลเดิมต้องหาย");
    assert_eq!(messages(units[0]), [(137, vec![1, 2, 3])]);
    assert_eq!(units[1], other, "ข้อความ T.35 ที่ไม่ใช่ HDR10+ ไม่ถูกแตะ");
    assert_eq!(read(&units), meta);
}

#[test]
fn without_new_data_the_frame_is_untouched() {
    let frame = [
        sei(&[(4, PLUS.to_vec())]),
        nal(1, &[0x80]),
        nal(62, &RPU_BODY),
    ];
    let out = rebuilt(&refs(&frame), &Meta::default(), 4);
    assert_eq!(split_sized(&out, 4).unwrap(), refs(&frame));
}

/// จบสตรีมต้องอยู่ท้ายสุด ข้อมูลที่มาหลังมันถูกทิ้ง
#[test]
fn the_end_marker_stays_last() {
    let meta = Meta {
        rpu: Some(RPU_BODY.to_vec()),
        plus: None,
    };
    let out = rebuilt(
        &refs(&[nal(1, &[0x80]), nal(36, &[]), nal(37, &[])]),
        &meta,
        4,
    );
    assert_eq!(kinds(&out), [1, 62, 36, 37]);
}

/// ก้อนยาวเกิน 255 ไบต์จดความยาวหลายไบต์
#[test]
fn long_messages_keep_their_length() {
    for size in [254, 255, 256, 510, 700] {
        let mut text = PLUS.to_vec();
        text.resize(size, 3);
        let nal = sei(&[(4, text.clone())]);
        assert_eq!(messages(&nal), [(4, text)], "{size}");
    }
}

/// ข้อความที่บอกความยาวเกินจริงไม่ทำให้ล้ม
#[test]
fn broken_messages_are_ignored() {
    assert!(messages(&nal(39, &[4, 200, 1, 2, 0x80])).is_empty());
    assert!(messages(&nal(39, &[0xff, 0xff])).is_empty());
    assert!(messages(&[0x4e]).is_empty());
    assert_eq!(read(&[&[]]), Meta::default());
}
