use super::*;

fn sides(top: u32, right: u32, bottom: u32, left: u32) -> Borders {
    Borders {
        top,
        bottom,
        left,
        right,
    }
}

const NONE: Placed = Placed {
    gone: Borders {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
    },
    scale: [1.0, 1.0],
    pad: Borders {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
    },
};

/// หนัง 2.39 ในภาพ 3840 × 2160 มีขอบดำบนล่าง 276
#[test]
fn bars_follow_the_picture() {
    let old = [276, 0, 276, 0];
    assert_eq!(moved(old, 0, &NONE), old);
    let cut = |gone| Placed { gone, ..NONE };
    assert_eq!(moved(old, 0, &cut(sides(276, 0, 276, 0))), [0; 4], "ตัดหมด");
    assert_eq!(
        moved(old, 0, &cut(sides(200, 0, 100, 0))),
        [76, 0, 176, 0],
        "ตัดไม่หมด"
    );
    assert_eq!(
        moved(old, 0, &cut(sides(300, 8, 300, 8))),
        [0; 4],
        "ตัดเกินขอบ"
    );
    let half = Placed {
        scale: [0.5, 0.5],
        ..NONE
    };
    assert_eq!(
        moved(old, 0, &half),
        [138, 0, 138, 0],
        "ย่อครึ่งหนึ่ง ขอบเหลือครึ่ง"
    );
    let all = Placed {
        gone: sides(76, 0, 76, 0),
        scale: [0.5, 0.25],
        pad: sides(10, 20, 30, 40),
    };
    assert_eq!(moved(old, 0, &all), [60, 20, 80, 40]);
}

/// คลิปมือถือแนวตั้งติดป้ายหมุน ffmpeg หมุนภาพให้แล้ว ขอบต้องหมุนตาม
#[test]
fn bars_turn_with_the_phone() {
    let old = [1, 2, 3, 4];
    assert_eq!(
        moved(old, -90, &NONE),
        [4, 1, 2, 3],
        "หมุนตามเข็ม ซ้ายขึ้นไปเป็นบน"
    );
    assert_eq!(moved(old, 90, &NONE), [2, 3, 4, 1]);
    assert_eq!(moved(old, 180, &NONE), [3, 4, 1, 2]);
    assert_eq!(moved(old, 0, &NONE), old);
}
