use super::*;
use crate::app::testkit::TempDir;
use crate::compare::small::WIDE;
use crate::compare::testkit::{film, with_tool};
use crate::scene::testkit::ffmpeg;

/// ลายเลื่อนไป shift จุด สว่างราว light
fn frame(n: usize, light: u8, shift: usize) -> Small {
    let dot = |i: usize| {
        if (i % WIDE + shift) % 16 < 8 {
            light
        } else {
            light / 2
        }
    };
    Small {
        at: n as f64 / 24.0,
        light: (0..WIDE * 54).map(dot).collect(),
    }
}

fn numbers(found: &[Candidate]) -> Vec<usize> {
    found
        .iter()
        .map(|c| (c.at * 24.0).round() as usize)
        .collect()
}

/// ต้นช่วงกับท้ายช่วงไม่รู้ว่าข้างนอกเป็นอะไร ไม่เอา · สองเฟรมรอบจุดตัดฉากไม่เอา
#[test]
fn frames_beside_a_cut_are_left_out() {
    let run: Vec<Small> = (0..20)
        .map(|n| {
            if n < 10 {
                frame(n, 100, 0)
            } else {
                frame(n, 220, 5)
            }
        })
        .collect();
    let found = numbers(&candidates(&run));
    assert_eq!(found, [2, 3, 4, 5, 6, 7, 12, 13, 14, 15, 16, 17]);
}

/// เจอในโปรแกรมจริง ฉากเร็วตัดไปฉากนิ่งแล้วได้เฟรมสุดท้ายก่อนจุดตัด
#[test]
fn a_cut_between_a_fast_and_a_still_scene_is_seen() {
    let fast = |n: usize| frame(n, 200, n * 3);
    let still = |n: usize| frame(n, 60, 0);
    let into_still: Vec<Small> = (0..20)
        .map(|n| if n < 10 { fast(n) } else { still(n) })
        .collect();
    let into_fast: Vec<Small> = (0..20)
        .map(|n| if n < 10 { still(n) } else { fast(n) })
        .collect();
    for run in [into_still, into_fast] {
        let found = numbers(&candidates(&run));
        assert_eq!(found, [2, 3, 4, 5, 6, 7, 12, 13, 14, 15, 16, 17]);
    }
}

/// อนิเมะค้างภาพละสามเฟรมแล้วขยับทีเดียว ไม่ใช่ตัดฉากทุกสามเฟรม · ที่ปลายช่วงเห็นข้างเดียวและข้างนั้นนิ่ง แยกจากตัดฉากไม่ได้ ไม่เอา
#[test]
fn held_drawings_are_not_cuts() {
    let run: Vec<Small> = (0..20).map(|n| frame(n, 200, n / 3 * 7)).collect();
    assert_eq!(numbers(&candidates(&run)), (5..=15).collect::<Vec<_>>());
}

/// กล้องเลื่อนเร็วทุกเฟรมต่างกันมากเท่า ๆ กัน ไม่ใช่ตัดฉาก
#[test]
fn fast_motion_is_not_a_cut() {
    let run: Vec<Small> = (0..12).map(|n| frame(n, 200, n * 3)).collect();
    let found = candidates(&run);
    assert_eq!(found.len(), 8);
    assert!(found.iter().all(|c| c.motion > CUT), "{found:?}");
}

#[test]
fn black_and_one_colour_are_left_out() {
    let of = |light: u8| -> Vec<Small> { (0..12).map(|n| frame(n, light, 0)).collect() };
    assert!(candidates(&of(0)).is_empty());
    assert!(candidates(&of(BLACK)).is_empty());
    assert_eq!(candidates(&of(60)).len(), 8);
    let white: Vec<Small> = (0..12)
        .map(|n| Small {
            at: f64::from(n),
            light: vec![255; WIDE * 54],
        })
        .collect();
    assert!(candidates(&white).is_empty());
    assert!(candidates(&[]).is_empty());
}

const WANT: Want = Want {
    dark: 4,
    bright: 3,
    fast: 3,
    likes: &[],
};

/// หกสิบจุดในเรื่องยาว 6000 วินาที สว่างไล่จากมืด ตัวที่หารห้าลงตัวเคลื่อนไหวเร็ว
fn spots() -> Vec<Candidate> {
    (0..60)
        .map(|n| Candidate {
            at: 50.0 + 100.0 * f64::from(n),
            light: 20.0 + 3.0 * f64::from(n),
            motion: if n % 5 == 0 {
                30.0 + f64::from(n)
            } else {
                f64::from(n % 5)
            },
        })
        .collect()
}

#[test]
fn takes_what_was_asked_and_keeps_them_apart() {
    let likes = [250.0, 260.0, 5000.0];
    let picks = choose(
        &spots(),
        &Want {
            likes: &likes,
            ..WANT
        },
        0.0,
        6000.0,
    );
    let of = |why: Why| -> Vec<f64> {
        picks
            .iter()
            .filter(|p| p.why == why)
            .map(|p| p.at)
            .collect()
    };
    assert_eq!(of(Why::Like), likes, "หัวใจได้ครบแม้ชิดกัน");
    let counts = [Why::Dark, Why::Bright, Why::Fast, Why::Even].map(|w| of(w).len());
    assert_eq!(counts, [4, 3, 3, 0]);
    assert!(picks.windows(2).all(|w| w[0].at <= w[1].at), "เรียงตามเวลา");
    let own: Vec<&Pick> = picks.iter().filter(|p| p.why != Why::Like).collect();
    for p in &own {
        let others = picks.iter().filter(|o| o.at != p.at);
        assert!(
            others.clone().all(|o| (o.at - p.at).abs() >= 120.0),
            "{p:?}"
        );
    }
    // เรื่องนี้ยิ่งท้ายยิ่งสว่าง
    let last_dark = of(Why::Dark).into_iter().fold(0.0, f64::max);
    let first_bright = of(Why::Bright).into_iter().fold(f64::MAX, f64::min);
    assert!(last_dark < 1000.0 && first_bright > 4000.0);
}

/// สว่างเท่ากันทั้งเรื่องและนิ่งทั้งเรื่อง ไม่มีเฟรมไหนมืดหรือเร็วจริง ต้องไม่ติดป้ายหลอก
#[test]
fn nothing_special_becomes_even() {
    let plain: Vec<Candidate> = spots()
        .into_iter()
        .map(|c| Candidate {
            light: 90.0,
            motion: 1.0,
            ..c
        })
        .collect();
    for found in [plain, vec![]] {
        let picks = choose(&found, &WANT, 0.0, 6000.0);
        assert_eq!(picks.len(), 10);
        assert!(picks.iter().all(|p| p.why == Why::Even));
        assert!(
            picks.windows(2).all(|w| w[1].at - w[0].at >= 120.0),
            "{picks:?}"
        );
        assert!(
            picks[0].at < 1500.0 && picks[9].at > 4500.0,
            "กระจายทั่วเรื่อง {picks:?}"
        );
    }
}

#[test]
fn bad_likes_are_ignored() {
    let likes = [f64::NAN, 40.0, f64::INFINITY];
    let picks = choose(
        &spots(),
        &Want {
            likes: &likes,
            ..WANT
        },
        0.0,
        6000.0,
    );
    assert_eq!(picks.iter().filter(|p| p.why == Why::Like).count(), 1);
}

/// หนังจริงยาวเกินที่ถอดทั้งเรื่อง ห้าฉากสลับกัน มืด สว่าง เร็ว นิ่ง ดำสนิท ฉากละสิบวินาที
#[test]
fn a_long_film_is_sampled_not_read_whole() {
    let dir = TempDir::new("cmp-pick");
    let path = dir.path().join("long.mkv");
    let light = "geq=lum='if(eq(mod(floor(T/10),5),4),16,if(eq(mod(floor(T/10),5),0),52,if(eq(mod(floor(T/10),5),1),225,110))\
        *(0.75+0.25*sin(X/6+if(eq(mod(floor(T/10),5),2),N*1.3,N*0.01))))':cb=128:cr=128";
    ffmpeg(
        &format!(
            "-f lavfi -i nullsrc=s=192x108:r=24:d=200,{light} -c:v libx264 -preset ultrafast -crf 20 -g 48"
        ),
        &path,
    );
    let film = film(&path);
    let picks = with_tool(|tool| pick(tool, &film, &WANT)).unwrap();
    let scene = |at: f64| (at / 10.0) as u32 % 5;
    assert_eq!(picks.len(), 10, "{picks:?}");
    for p in &picks {
        let want = match p.why {
            Why::Dark => 0,
            Why::Bright => 1,
            Why::Fast => 2,
            other => panic!("{other:?} {picks:?}"),
        };
        assert_eq!(scene(p.at), want, "{p:?} {picks:?}");
        let into = p.at % 10.0;
        assert!((0.08..9.9).contains(&into), "ติดจุดตัดฉาก {p:?}");
        // เวลาที่ตอบเป็นเวลาของเฟรมจริง
        let frame = p.at * 24.0;
        assert!((frame - frame.round()).abs() < 0.03, "{p:?}");
    }
}
