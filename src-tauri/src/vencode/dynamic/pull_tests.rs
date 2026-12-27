use super::*;

#[test]
fn list_lines_give_time_and_size_and_headers_do_not() {
    assert_eq!(tick_of("#tb 0: 1/16000"), Some(1.0 / 16000.0));
    assert_eq!(tick_of("#codec_id 0: hevc"), None);
    let line = "0,       1001,       1042,       42,     5381, 0x80751b9a, F=0x0";
    let (at, size) = listed(line, 0.001).unwrap();
    assert!((at - 1.042).abs() < 1e-9 && size == 5381, "{at} {size}");
    for odd in [
        "",
        "#extradata 0:     2629, 0x6d247cd4",
        "#sar 0: 1/1",
        "0, 1, NOPTS, 42, 10, 0x0",
    ] {
        assert_eq!(listed(odd, 0.001), None, "{odd}");
    }
}

fn frame(i: usize, has: bool) -> Frame {
    Frame {
        at: i as f64,
        rpu: has.then_some(Span {
            at: i as u64,
            size: 1,
        }),
        plus: None,
    }
}

#[test]
fn a_missing_frame_borrows_from_the_one_before_it() {
    let mut all: Vec<Frame> = [false, false, true, true, false, true]
        .into_iter()
        .enumerate()
        .map(|(i, has)| frame(i, has))
        .collect();
    assert_eq!(fill(&mut all, |f| &mut f.rpu), 3);
    let from: Vec<u64> = all.iter().map(|f| f.rpu.unwrap().at).collect();
    assert_eq!(from, [2, 2, 2, 3, 3, 5]);
    let mut none = vec![frame(0, false), frame(1, false)];
    assert_eq!(fill(&mut none, |f| &mut f.rpu), 2);
    assert!(none.iter().all(|f| f.rpu.is_none()));
}

/// สองแบบใช้เกณฑ์กับคำเดียวกัน เติมให้แล้วต้องบอกทั้งคู่ (AUDIT encode ข้อ 91)
#[test]
fn a_filled_hole_is_always_told() {
    for name in ["Dolby Vision", "HDR10+"] {
        assert_eq!(holes(name, 0, 240), Ok(None));
        let told = holes(name, 2, 240).unwrap().unwrap();
        assert!(
            told.contains(name) && told.contains("ขาดไป 2 เฟรม"),
            "{told}"
        );
        assert!(holes(name, 10, 48).unwrap_err().contains("10 จาก 48"));
        assert!(holes(name, 0, 0).is_err());
    }
}
