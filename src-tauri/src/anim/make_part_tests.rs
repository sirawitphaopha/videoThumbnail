use super::*;

const SIZE: Size = Size { w: 640, h: 360 };

fn found(frames: u64, seconds: f64) -> Found {
    Found {
        frames,
        seconds,
        size: SIZE,
    }
}

/// 🔴 กับดักของเครื่องมือที่ไม่บอกอะไรเลย ต้องถูกจับที่ไฟล์ที่ได้
#[test]
fn quiet_mistakes_are_caught() {
    let check = |found: Found, fed, fps| verify(Kind::Gif, &found, SIZE, fed, fps);
    assert_eq!(check(found(120, 10.0), 120, 12.0), Ok(vec![]));
    // ส่ง 60 เฟรมต่อวินาทีให้ gifski หนึ่งวินาทียืดเป็น 1.2
    assert!(check(found(60, 1.2), 60, 60.0).is_err());
    // ไม่บอกความกว้าง ภาพ 1920 ถูกย่อเหลือ 960
    let small = Found {
        size: Size { w: 320, h: 180 },
        ..found(120, 10.0)
    };
    assert!(check(small, 120, 12.0).is_err_and(|w| w.contains("320 × 180")));
    assert!(check(found(121, 10.0), 120, 12.0).is_err());
    assert!(check(found(60, 5.0), 120, 12.0).is_err());
}

/// เฟรมที่เหมือนกันถูกรวม ความยาวเท่าเดิมถือว่าถูก แต่ต้องบอก
#[test]
fn merged_frames_are_told() {
    let check = |found: Found, fed| verify(Kind::Webp, &found, SIZE, fed, 12.0).unwrap();
    let notes = check(found(100, 10.0), 120);
    assert!(notes[0].contains("100 จาก 120"), "{notes:?}");
    let still = check(found(1, 0.0), 120);
    assert!(still[0].contains("ภาพนิ่ง"), "{still:?}");
    assert_eq!(check(found(1, 0.0), 1), Vec::<String>::new());
    assert!(verify(Kind::Avif, &found(1, 0.0), SIZE, 120, 12.0).is_err());
    assert!(verify(Kind::Avif, &found(119, 10.0), SIZE, 120, 12.0).is_err());
}

#[test]
fn says_what_was_given_up() {
    let from = Dial {
        level: 90,
        width: 1920,
    };
    let told =
        |level, width, scale| reduced(Maker::Gifski, from, Dial { level, width }, 2_048_000, scale);
    assert_eq!(told(90, 1920, 1.0), None);
    assert_eq!(
        told(62, 1920, 1.0).unwrap(),
        "ลดคุณภาพจาก 90 เหลือ 62 ให้ไฟล์ไม่เกิน 2,000 KB"
    );
    assert_eq!(
        told(40, 640, 2.0).unwrap(),
        "ลดคุณภาพจาก 90 เหลือ 40 และลดความกว้างจาก 1,920 เหลือ 640 จุด ให้ไฟล์ไม่เกิน 4,000 KB"
    );
    let colors = Dial {
        level: 64,
        width: 1920,
    };
    let told = reduced(Maker::Palette, from, colors, 1024, 1.0).unwrap();
    assert!(told.starts_with("ลดจำนวนสี"), "{told}");
}

/// ความคืบหน้าไม่ถอยหลัง ไม่ว่าจะลองกี่รอบ
#[test]
fn progress_never_goes_back() {
    let mut last = -1.0;
    for turn in 0..8 {
        let share = share_of(turn, true);
        for v in [0.0, 0.3, 1.0] {
            let now = share(v);
            assert!(now >= last && now <= 1.0, "{turn} {v} {now}");
            last = now;
        }
    }
    let share = share_of(0, false);
    assert_eq!((share(0.0), share(1.0)), (0.0, 1.0));
}
