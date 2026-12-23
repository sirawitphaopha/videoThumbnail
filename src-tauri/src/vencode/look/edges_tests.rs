use super::*;

/// แผ่นความสว่าง ขอบเป็น black ข้างในเป็น inner
fn plane((w, h): (usize, usize), [t, b, l, r]: [usize; 4], black: u8, inner: u8) -> Vec<u8> {
    let mut data = vec![black; w * h];
    for y in t..h - b {
        data[y * w + l..(y + 1) * w - r].fill(inner);
    }
    data
}

fn seen(data: &[u8], size: (usize, usize)) -> Sides {
    sides(&Lines::of(data, size, 8, 16.0).unwrap())
}

const SIZE: (usize, usize) = (200, 120);

#[test]
fn borders_are_found_to_the_pixel() {
    let data = plane(SIZE, [13, 7, 6, 11], 16, 120);
    assert_eq!(seen(&data, SIZE), [Some(13), Some(7), Some(6), Some(11)]);
    let none = plane(SIZE, [0; 4], 16, 120);
    assert_eq!(seen(&none, SIZE), [Some(0); 4]);
    assert_eq!(
        seen(&plane(SIZE, [0; 4], 16, 18), SIZE),
        [None; 4],
        "จอดำใช้ไม่ได้"
    );
    assert!(Lines::of(&data[1..], SIZE, 8, 16.0).is_none(), "ภาพมาไม่ครบ");
}

/// การบีบภาพทำให้แถวขอบดำที่ติดภาพสว่างขึ้นเล็กน้อย ยังเป็นขอบ · แต่แถวที่เป็นภาพครึ่งหนึ่งคือภาพ
#[test]
fn a_smear_next_to_the_picture_is_still_border() {
    let mut data = plane(SIZE, [13, 7, 0, 0], 16, 180);
    data[12 * 200..13 * 200].fill(30);
    assert_eq!(seen(&data, SIZE)[0], Some(13));
    data[12 * 200..13 * 200].fill(100);
    assert_eq!(seen(&data, SIZE)[0], Some(12));
}

/// ภาพ 10 บิตกับช่วงเต็ม
#[test]
fn deeper_pictures_read_the_same() {
    let eight = plane(SIZE, [13, 7, 6, 11], 16, 120);
    let ten: Vec<u8> = eight
        .iter()
        .flat_map(|v| (u16::from(*v) * 4).to_le_bytes())
        .collect();
    let l = Lines::of(&ten, SIZE, 10, 16.0).unwrap();
    assert_eq!(sides(&l), [Some(13), Some(7), Some(6), Some(11)]);
}

fn all(list: &[[u32; 4]]) -> Vec<Sides> {
    list.iter().map(|s| s.map(Some)).collect()
}

fn found(list: &[Sides]) -> FoundCrop {
    conclude(list, "420", (1920, 1080)).unwrap()
}

/// ฉากมืดที่ขอบภาพมองไม่เห็นได้ขอบกว้างเกินจริง ห้ามทำให้ตัดเกิน และไม่นับว่าขัดกัน
#[test]
fn dark_scenes_never_widen_the_crop() {
    let mut list = all(&[[138, 134, 6, 10]; 10]);
    list.extend(all(&[
        [212, 134, 300, 10],
        [160, 171, 6, 44],
        [390, 260, 71, 90],
    ]));
    list.push([None; 4]);
    let c = found(&list);
    assert_eq!((c.top, c.bottom, c.left, c.right), (138, 134, 6, 10));
    assert!(c.sure);
    assert_eq!(c.samples, 13, "ช่วงมืดล้วนไม่นับ");
    // หนังไม่มีขอบ มีช่วงสว่างช่วงเดียวก็พอให้ไม่ตัด
    let mut dark = all(&[[200, 180, 100, 90], [140, 260, 30, 210], [90, 95, 66, 12]]);
    dark.extend(all(&[[0; 4]]));
    let c = found(&dark);
    assert_eq!(
        (c.top, c.bottom, c.left, c.right, c.sure),
        (0, 0, 0, 0, true)
    );
}

/// หนังที่สลับสัดส่วนกลางเรื่อง เอาขอบแคบสุดแล้วบอกว่าไม่แน่ใจ
#[test]
fn changing_ratios_are_admitted() {
    let mut list = all(&[[138, 138, 0, 0]; 14]);
    list.extend(all(&[[20, 20, 0, 0]; 6]));
    let c = found(&list);
    assert_eq!((c.top, c.bottom, c.sure), (20, 20, false));
}

/// สีที่เก็บครึ่งความละเอียดปัดลงเป็นเลขคู่ เหลือเส้นดำดีกว่ากินภาพ · 4:4:4 ใช้เลขจริง
#[test]
fn odd_borders_round_towards_the_border() {
    let list = all(&[[21, 7, 5, 9]; 5]);
    let of = |chroma| {
        let c = conclude(&list, chroma, (720, 480)).unwrap();
        [c.top, c.bottom, c.left, c.right]
    };
    assert_eq!(of("420"), [20, 6, 4, 8]);
    assert_eq!(of("422"), [21, 7, 4, 8]);
    assert_eq!(of("444"), [21, 7, 5, 9]);
}

#[test]
fn nothing_to_judge_gives_nothing() {
    assert_eq!(conclude(&[[None; 4]; 5], "420", (1920, 1080)), None);
    assert_eq!(conclude(&[], "420", (1920, 1080)), None);
    // ดวงไฟกลางจอมืดทั้งเรื่องไม่ใช่ขอบดำ
    assert_eq!(
        conclude(&all(&[[430, 430, 800, 800]; 8]), "420", (1920, 1080)),
        None
    );
}
