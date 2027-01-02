use super::*;

/// XPSNR รวมสามแผ่นสีจากความต่าง ไม่ใช่เฉลี่ยเลขเดซิเบล และเหมือนกันทุกจุดได้ 100
#[test]
fn planes_are_joined_by_error() {
    let mut heard = Heard::of(1920);
    let lines = [
        "frame:0    pts:90000   pts_time:1",
        "lavfi.xpsnr.xpsnr.y=40.000000",
        "lavfi.xpsnr.xpsnr.u=40.000000",
        "lavfi.xpsnr.xpsnr.v=40.000000",
        "frame:1    pts:93780   pts_time:1.042",
        "lavfi.xpsnr.xpsnr.y=inf",
        "lavfi.xpsnr.xpsnr.u=inf",
        "lavfi.xpsnr.xpsnr.v=inf",
        "frame:2    pts:97470   pts_time:1.083",
        "lavfi.xpsnr.xpsnr.y=50.000000",
        "lavfi.xpsnr.xpsnr.u=20.000000",
        "lavfi.xpsnr.xpsnr.v=50.000000",
    ];
    let at: Vec<f64> = lines.iter().filter_map(|l| heard.line(l)).collect();
    let near = |a: f64, b: f64| (a - b).abs() < 1e-9;
    assert!(
        near(at[0], 0.0) && near(at[1], 0.042) && near(at[2], 0.083),
        "{at:?}"
    );
    let values: Vec<f64> = heard.spots.iter().map(|s| s.value).collect();
    assert!((values[0] - 40.0).abs() < 1e-9);
    assert_eq!(values[1], 100.0);
    assert!(
        (values[2] - 27.76).abs() < 0.05,
        "แผ่นที่พังดึงลงมาก {}",
        values[2]
    );
    assert!(near(heard.spots[1].at, 0.042));
}

/// ขอบที่เติมให้ภาพกว้างลงตัวไม่มีความต่าง ทำให้ค่าเฉลี่ยดูดีเกินจริง ต้องคูณกลับ
#[test]
fn an_added_edge_is_taken_back_out() {
    let of = |wide: u32| {
        let mut heard = Heard::of(wide);
        heard.line("frame:0    pts:90000   pts_time:1");
        for plane in ["y", "u", "v"] {
            heard.line(&format!("lavfi.xpsnr.xpsnr.{plane}=40.000000"));
        }
        heard.spots[0].value
    };
    assert!((of(640) - 40.0).abs() < 1e-9);
    // เติมจาก 32 เป็น 64 ความต่างถูกเฉลี่ยลงครึ่งหนึ่ง
    assert!((of(32) - 36.99).abs() < 0.01, "{}", of(32));
}

/// เฟรมแรกไม่นับ เฟรมที่ข้ามไม่มีแถว เวลาตรงกับลำดับเฟรมจริง
#[test]
fn vmaf_rows_find_their_time() {
    let times: Vec<f64> = (0..8).map(f64::from).collect();
    let table = "Frame,integer_adm2,integer_motion2,vmaf,\n0,0.9,0.0,60.0,\n3,0.9,2.0,91.5,\n6,0.9,2.0,88.0,\n9,0.9,2.0,1.0,\n";
    let spots = vmaf_table(table, &times).unwrap();
    let found: Vec<(f64, f64)> = spots.iter().map(|s| (s.at, s.value)).collect();
    assert_eq!(found, [(3.0, 91.5), (6.0, 88.0)]);
    assert!(vmaf_table("Frame,other\n0,1\n", &times).is_err());
}

/// วัดเป็นชุด เฟรมแรกของแต่ละชุดไม่นับ เพราะเทียบการเคลื่อนไหวกับชุดก่อนหน้า
#[test]
fn the_first_frame_of_a_run_is_left_out() {
    let spot = |at: f64| Spot { at, value: 40.0 };
    let heard = Heard {
        spots: [0.0, 0.04, 0.08, 1.0, 1.04, 2.0, 2.04].map(spot).to_vec(),
        ..Heard::of(1920)
    };
    let left: Vec<f64> = heard.after_a_neighbour(0.04).iter().map(|s| s.at).collect();
    assert_eq!(left, [0.0, 0.04, 0.08, 1.04, 2.04]);
}

/// คนละแบบจำลองเทียบเลขกันไม่ได้ ต้องบอกเฉพาะตอนที่ใช้ของจอ 4K จริง (AUDIT encode ข้อ 94)
#[test]
fn the_large_screen_model_is_told() {
    assert!(model_note(ScoreKind::Vmaf, 3840).is_some_and(|n| n.contains("4K")));
    assert_eq!(model_note(ScoreKind::Vmaf, 1920), None);
    assert_eq!(model_note(ScoreKind::Xpsnr, 3840), None);
}

/// นับแบบเดียวกับ pairs.rs เฟรมที่หายกลางเรื่องเท่านั้น (BUGS ข้อ 1532)
#[test]
fn lost_frames_are_counted_between_the_first_and_last_match() {
    let base: Vec<f64> = (0..12).map(f64::from).collect();
    assert_eq!(missing(&base, &base, 0.5), 0.0);
    assert_eq!(missing(&base, &base[3..9], 0.5), 0.0);
    // เฟรม 3 4 7 หาย จากเฟรม 1 ถึง 8
    assert_eq!(missing(&base, &[1.0, 2.0, 5.1, 6.0, 8.0], 0.5), 3.0 / 8.0);
    assert_eq!(missing(&base, &[], 0.5), 0.0);
}
