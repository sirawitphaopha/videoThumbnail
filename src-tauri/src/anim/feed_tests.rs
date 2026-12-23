use super::super::spec::Kind;
use super::super::testkit::{Room, film, spec};
use super::*;
use crate::app::testkit::tools;

#[test]
fn legs_cover_every_frame_the_right_way() {
    let walk = |play, frames| -> Vec<u64> {
        let all = legs(play, frames).into_iter();
        all.flat_map(|(part, ahead)| {
            let mut part: Vec<u64> = part.collect();
            if !ahead {
                part.reverse();
            }
            part
        })
        .collect()
    };
    assert_eq!(walk(Play::Forward, 4), [0, 1, 2, 3]);
    assert_eq!(walk(Play::Back, 4), [3, 2, 1, 0]);
    assert_eq!(walk(Play::Bounce, 4), [0, 1, 2, 3, 2, 1]);
    for frames in 1..6 {
        for play in [Play::Forward, Play::Back, Play::Bounce] {
            assert_eq!(
                walk(play, frames).len() as u64,
                play.frames(frames),
                "{play:?} {frames}"
            );
        }
    }
}

/// ภาพจากม้วนตรงเฟรมทุกทิศ รวมการอ่านย้อนทีละท่อนที่ต่อกันหลายท่อน
#[test]
fn reads_the_roll_in_any_order() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let mut s = spec(Kind::Gif, 0.0, 3.0);
    s.fps.mode = super::super::spec::FpsMode::Same;
    let roll = room.roll(&film, &s).unwrap();
    let lens = Lens {
        size: Size { w: 8, h: 2 },
        pix: "rgb24",
        matrix: None,
    };
    let number = |frame: &[u8]| -> u64 {
        let dots = frame.as_chunks::<3>().0.iter().take(8).enumerate();
        dots.filter(|(_, dot)| dot[1] > 127)
            .map(|(i, _)| 1 << i)
            .sum()
    };
    let reader = Reader {
        tools: &tools(),
        roll: &roll,
        lens: &lens,
    };
    for part in [0..5, 7..20, 60..72, 71..72, 30..30] {
        let mut seen = vec![];
        reader
            .read(part.clone(), &mut |frame| {
                seen.push(number(frame));
                Ok(())
            })
            .unwrap();
        assert_eq!(seen, part.collect::<Vec<_>>());
    }
    // ท่อนละเจ็ดเฟรม ท่อนสุดท้ายเหลือสองเฟรม
    for (play, want) in [
        (Play::Back, (0..72).rev().collect::<Vec<_>>()),
        (Play::Bounce, (0..72).chain((1..71).rev()).collect()),
    ] {
        let mut seen = vec![];
        let end = reader.walk(play, 7, &mut |frame| {
            seen.push(number(frame));
            Ok(())
        });
        assert_eq!((end, seen), (Ok(()), want));
    }
}

/// ขอเกินที่มีในม้วน ต้องบอกว่าอ่านไม่ครบ ไม่ส่งภาพซ้ำหรือจบเงียบ ๆ
#[test]
fn a_short_roll_is_an_error() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let roll = room.roll(&film, &spec(Kind::Gif, 0.0, 1.0)).unwrap();
    let lens = Lens {
        size: Size { w: 8, h: 2 },
        pix: "rgb24",
        matrix: None,
    };
    let reader = Reader {
        tools: &tools(),
        roll: &roll,
        lens: &lens,
    };
    let mut got = 0;
    let end = reader.read(0..roll.frames + 5, &mut |_| {
        got += 1;
        Ok(())
    });
    assert!(matches!(end, Err(Cut::Roll(why)) if why.contains("ไม่ครบ")));
    assert_eq!(got, roll.frames);
}
