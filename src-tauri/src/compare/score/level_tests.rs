use super::*;
use crate::vencode::source::VideoTrack;

fn side(width: u32, height: u32) -> Side {
    let track = VideoTrack {
        matrix: "bt709".into(),
        chroma: "420".into(),
        width,
        height,
        ..VideoTrack::default()
    };
    Side {
        input: vec![],
        stream: "V:0".into(),
        graph: String::new(),
        size: Size { width, height },
        sar: 1.0,
        paint: Paint::of(&track),
        named: true,
        deep: false,
        beat: 0.04,
        zero: 0.0,
    }
}

fn kept(base: &Side, film: &Side) -> Option<(bool, bool, u32, u32, u32)> {
    trim(base, film).map(|t| (t.of_base, t.tall, t.kept.width, t.kept.height, t.skip))
}

/// ขอบดำบนล่าง ซ้ายขวา และภาพที่ย่อหลังตัด
#[test]
fn trimmed_edges_are_told_from_scaling() {
    let full = side(1920, 1080);
    assert_eq!(kept(&full, &side(1920, 1080)), None);
    assert_eq!(kept(&full, &side(1280, 720)), None);
    assert_eq!(kept(&full, &side(854, 480)), None, "ปัดเป็นเลขคู่ไม่ใช่ตัดขอบ");
    assert_eq!(
        kept(&full, &side(1920, 800)),
        Some((true, true, 1920, 800, 140))
    );
    assert_eq!(
        kept(&full, &side(1920, 1072)),
        Some((true, true, 1920, 1072, 4)),
        "ตัดแค่แปดจุดก็ต้องรู้"
    );
    assert_eq!(
        kept(&full, &side(1280, 534)),
        Some((true, true, 1920, 801, 139))
    );
    assert_eq!(
        kept(&full, &side(1440, 1080)),
        Some((true, false, 1440, 1080, 240))
    );
    assert_eq!(
        kept(&full, &side(640, 480)),
        Some((true, false, 1440, 1080, 240))
    );
    assert_eq!(
        kept(&side(1920, 800), &full),
        Some((false, true, 1920, 800, 140))
    );
}

/// จุดภาพของ DVD ไม่จัตุรัส เก็บ 720 × 480 แต่ดูเป็น 640 × 480 ไม่ใช่ถูกตัดขอบ
#[test]
fn oblong_dots_are_not_trimming() {
    let dvd = Side {
        sar: 8.0 / 9.0,
        ..side(720, 480)
    };
    let square = side(640, 480);
    assert_eq!(kept(&dvd, &square), None);
    let level = Level::new(&dvd, &square, None).unwrap();
    assert_eq!(level.notes, ["ย่อต้นฉบับจาก 720 × 480 เป็น 640 × 480"]);
}

/// ขนาดเท่ากันสีเท่ากัน ไม่แตะอะไรและไม่มีข้อความ
#[test]
fn equal_sides_say_nothing() {
    let (a, b) = (side(1920, 1080), side(1920, 1080));
    let level = Level::new(&a, &b, None).unwrap();
    assert!(level.notes.is_empty());
    let steps = level.rgb(&a, Which::Base);
    assert!(
        !steps.contains("crop") && !steps.contains("lanczos"),
        "{steps}"
    );
    assert!(steps.ends_with("format=gbrp,format=rgb24"), "{steps}");
    assert_eq!(steps, level.rgb(&b, Which::Film));
}

/// ข้างไหนเกิน 8 บิต วัดที่ 16 บิตทั้งคู่ ไม่ปัดข้างที่ละเอียดกว่าลงมา
#[test]
fn the_deeper_side_sets_the_depth() {
    let (a, mut b) = (side(1920, 1080), side(1920, 1080));
    b.deep = true;
    let level = Level::new(&a, &b, None).unwrap();
    assert!(level.deep);
    assert!(level.rgb(&a, Which::Base).ends_with("rgb48le"));
}

/// ไฟล์ที่เทียบไม่ติดป้ายสี ยืมของต้นฉบับแล้วบอก · ต้นฉบับก็ไม่ติดเหมือนกันไม่ต้องบอก
#[test]
fn an_untagged_film_borrows_the_original_colours() {
    let mut a = side(1920, 1080);
    let mut b = side(1920, 1080);
    a.paint.matrix = "bt2020nc".into();
    a.paint.primaries = "bt2020".into();
    b.named = false;
    let level = Level::new(&a, &b, None).unwrap();
    assert_eq!(level.notes, ["ไฟล์ที่เทียบไม่ได้ติดป้ายสี อ่านสีแบบเดียวกับต้นฉบับ"]);
    assert!(level.rgb(&b, Which::Film).contains("matrixin=bt2020nc"));
    a.named = false;
    let level = Level::new(&a, &b, None).unwrap();
    assert!(
        level.notes[0].starts_with("ป้ายสีไม่เท่ากัน"),
        "{:?}",
        level.notes
    );
}

/// ตัดก่อนย่อ และระหว่างนั้นเก็บสีครบทุกจุด
#[test]
fn cropping_happens_before_shrinking() {
    let (a, b) = (side(1920, 1080), side(1280, 534));
    let level = Level::new(&a, &b, trim(&a, &b)).unwrap();
    let steps = level.yuv(&a, &a, Which::Base);
    let order = [
        "format=yuv444p10le",
        "crop=1920:801:0:139:exact=1",
        "zscale=w=1280:h=534",
        "format=yuv420p10le",
    ];
    let at: Vec<usize> = order.iter().map(|s| steps.find(s).unwrap()).collect();
    assert!(at.is_sorted(), "{steps}");
    assert!(!level.yuv(&a, &b, Which::Film).contains("crop"));
    assert_eq!(level.notes.len(), 2);
    assert_eq!(level.notes[1], "ย่อต้นฉบับจาก 1920 × 801 เป็น 1280 × 534");
}

/// ตัดที่เลขคู่ไม่ขยายสี ตัดที่เลขคี่ต้องขยายก่อน ไม่งั้นสีเลื่อนครึ่งจุด
#[test]
fn an_even_cut_leaves_the_colour_alone() {
    let (a, b) = (side(1920, 1080), side(1920, 800));
    let steps = |skip| {
        let cut = trim(&a, &b).map(|t| Trim { skip, ..t });
        let level = Level::new(&a, &b, cut).unwrap();
        level.yuv(&a, &a, Which::Base)
    };
    assert!(steps(140).contains("format=yuv420p10le,crop=1920:800:0:140"));
    assert!(steps(139).contains("format=yuv444p10le,crop=1920:800:0:139"));
}

/// ต้นฉบับสี่ต่อสาม อีกไฟล์ยังมีขอบดำซ้ายขวา ตัดขอบของไฟล์นั้น ไม่ตัดบนล่างของต้นฉบับ (BUGS ข้อ 1526)
#[test]
fn pillars_of_the_other_file_are_cut() {
    let disc = side(1440, 1080);
    assert_eq!(
        kept(&disc, &side(1280, 720)),
        Some((false, false, 960, 720, 160))
    );
    assert_eq!(
        kept(&side(1280, 720), &disc),
        Some((true, false, 960, 720, 160))
    );
}
