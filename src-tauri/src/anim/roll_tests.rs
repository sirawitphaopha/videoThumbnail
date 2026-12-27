//! ม้วนพักกับไฟล์หนังจริงหลายแบบ ภาพตรงเฟรม สีตรง และหนังที่อ่านไม่ครบต้องไม่ผ่าน (BUGS ข้อ 1113)
use std::path::Path;

use super::Miss;
use super::spec::{AnimSpec, FpsMode, Kind};
use super::testkit::*;
use crate::vencode::picture::{Burn, ColorAdjust};

fn same(from: u32, to: u32) -> AnimSpec {
    let mut s = spec(Kind::Gif, f64::from(from) / 24.0, f64::from(to) / 24.0);
    s.fps.mode = FpsMode::Same;
    s
}

fn numbers_of(room: &Room, film: &Path, spec: &AnimSpec) -> Vec<u32> {
    let roll = room.roll(film, spec).unwrap();
    let all = seen(&roll.file);
    assert_eq!(all.len() as u64, roll.frames);
    all
}

/// เฟรมแรกกับเฟรมสุดท้ายตรงช่วงที่เลือก กลางกลุ่มคีย์เฟรมก็ตรง · ครึ่งหนึ่งคือเฟรมเว้นเฟรม ไม่กระโดดสลับสองกับสาม
#[test]
fn the_range_is_exact_in_every_container() {
    let room = Room::new();
    let mkv = film(room.path(), "a.mkv");
    let mut films = vec![mkv.clone()];
    for (name, how) in [
        ("a.mp4", "copy"),
        ("a.ts", "copy"),
        ("a.avi", "mpeg4 -q:v 2 -g 24"),
        ("a.mpg", "mpeg2video -q:v 2 -g 24 -bf 2"),
    ] {
        let out = room.path().join(name);
        ffmpeg(&format!("-i @ -c:v {how} @"), &[&mkv, &out]);
        films.push(out);
    }
    for film in &films {
        for (from, to) in [(0, 10), (7, 31), (25, 26), (50, 72)] {
            let want: Vec<u32> = (from..to).collect();
            assert_eq!(numbers_of(&room, film, &same(from, to)), want, "{film:?}");
        }
        let mut half = same(7, 31);
        half.fps.mode = FpsMode::Half;
        let want: Vec<u32> = (7..31).step_by(2).collect();
        assert_eq!(numbers_of(&room, film, &half), want, "{film:?}");
    }
}

/// เสียงมาก่อนภาพครึ่งวินาที เวลาที่หน้าจอส่งนับจากต้นไฟล์ ไม่ใช่จากภาพแรก
#[test]
fn a_late_picture_stays_exact() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    for name in ["ช้า.mkv", "ช้า.ts", "ช้า.mp4"] {
        let late = room.path().join(name);
        ffmpeg(
            "-itsoffset 0.5 -i @ -f lavfi -i sine=d=4 -map 0:v -map 1:a -c:v copy -c:a aac @",
            &[&film, &late],
        );
        let src = info(&late);
        let first = src.video.first - src.start;
        assert!(first > 0.4, "{name} {first}");
        for (from, to) in [(0, 5), (30, 50)] {
            let mut s = same(from, to);
            s.from += first;
            s.to += first;
            let want: Vec<u32> = (from..to).collect();
            assert_eq!(numbers_of(&room, &late, &s), want, "{name}");
        }
    }
}

/// ภาพในม้วนขนาดเท่าที่ไฟล์จะเป็นตั้งแต่แรก ขั้นทำไฟล์จึงไม่ย่อซ้ำจนเบลอ
#[test]
fn the_roll_is_already_the_final_size() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    for (kind, width) in [
        (Kind::Gif, 161),
        (Kind::Gif, 317),
        (Kind::Webp, 163),
        (Kind::Avif, 320),
    ] {
        let mut s = spec(kind, 0.0, 0.2);
        s.width = width;
        let roll = room.roll(&film, &s).unwrap();
        let made = info(&roll.file);
        assert_eq!(
            (made.video.width, made.video.height),
            (roll.size.w, roll.size.h),
            "{kind:?} {width}"
        );
    }
}

/// เร่งกับชะลอ เลือกเฟรมที่แสดงอยู่ตอนนั้นจริง · เกินเฟรมเรตของหนังได้เฟรมซ้ำเท่ากันทุกเฟรม
#[test]
fn speed_picks_the_frame_on_screen() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let at = |speed: f64, mode, value| {
        let mut s = same(0, 48);
        s.speed = speed;
        s.fps.mode = mode;
        s.fps.value = value;
        numbers_of(&room, &film, &s)
    };
    let steps = |n: u32| (0..48).step_by(n as usize).collect::<Vec<u32>>();
    assert_eq!(at(2.0, FpsMode::Half, 0.0), steps(4));
    assert_eq!(at(0.5, FpsMode::Half, 0.0), steps(1));
    assert_eq!(at(1.0, FpsMode::Own, 8.0), steps(3));
    let slow = at(0.25, FpsMode::Half, 0.0);
    assert_eq!(slow, (0..48).flat_map(|n| [n, n]).collect::<Vec<_>>());
    let ten = at(1.0, FpsMode::Own, 10.0);
    let shown: Vec<u32> = (0..20).map(|m| m * 24 / 10).collect();
    assert_eq!(ten, shown);
}

/// เฟรมเรตไม่คงที่ ใช้เวลาจริงของเฟรม · ครึ่งหลังเฟรมหนึ่งค้างนานขึ้นครึ่งเท่า
#[test]
fn uneven_films_follow_real_time() {
    let room = Room::new();
    let out = room.path().join("vfr.mkv");
    let source = numbers("320x180", "24", 2.0);
    ffmpeg(
        &format!(
            "-f lavfi -i {source},settb=1/1000,setpts=if(lt(N\\,24)\\,N\\,24+(N-24)*1.5)/24/TB -fps_mode passthrough -enc_time_base 1:1000 {X264} @"
        ),
        &[&out],
    );
    assert!(info(&out).video.vfr);
    let mut s = spec(Kind::Gif, 0.0, 2.25);
    s.fps.mode = FpsMode::Own;
    s.fps.value = 12.0;
    let first = (0..24).step_by(2);
    let later = (0..15).map(|slot| 24 + slot * 4 / 3);
    assert_eq!(
        numbers_of(&room, &out, &s),
        first.chain(later).collect::<Vec<_>>()
    );
}

/// ฉากจบด้วยภาพค้างหนึ่งวินาที ภาพเดียวต้องได้ครบทุกเฟรมของช่วงที่ค้าง ไม่บอกว่าหนังเสีย (AUDIT encode ข้อ 99)
#[test]
fn a_held_last_frame_fills_the_rest_of_the_range() {
    let room = Room::new();
    let source = numbers("320x180", "24", 2.0);
    for name in ["ค้าง.mkv", "ค้าง.mp4"] {
        let out = room.path().join(name);
        // เฟรมสุดท้ายขึ้นที่ 2.4375 เสียงยาวต่อถึง 3.4375
        ffmpeg(
            &format!(
                "-f lavfi -i {source},settb=1/1000,setpts=if(lt(N\\,24)\\,N\\,24+(N-24)*1.5)/24/TB -f lavfi -i sine=d=3.4375 -fps_mode passthrough -enc_time_base:v 1:1000 {X264} -c:a aac @"
            ),
            &[&out],
        );
        assert!(info(&out).video.vfr);
        let mut s = spec(Kind::Gif, 2.0, 3.4);
        s.fps.mode = FpsMode::Own;
        s.fps.value = 12.0;
        let shown = (0..17).map(|slot| (40 + slot * 4 / 3).min(47));
        assert_eq!(
            numbers_of(&room, &out, &s),
            shown.collect::<Vec<_>>(),
            "{name}"
        );
    }
}

/// สีแดงของหนัง HD ต้องไม่เพี้ยนไปทาง BT.601 และไฟล์ช่วงเต็มต้องไม่ซีด
#[test]
fn colors_stay_put() {
    let room = Room::new();
    for (name, tag, range) in [
        ("tv.mkv", "bt709", "tv"),
        ("pc.mkv", "bt709", "pc"),
        ("sd.mkv", "smpte170m", "tv"),
    ] {
        let film = room.path().join(name);
        let matrix = if tag == "bt709" { "bt709" } else { "bt601" };
        ffmpeg(
            &format!(
                "-f lavfi -i color=0xC83C28:s=640x360:r=24:d=1 -vf scale=out_color_matrix={matrix}:out_range={range},format=yuv444p,setparams=colorspace={tag}:range={range} -c:v libx264 -qp 0 @"
            ),
            &[&film],
        );
        let roll = room.roll(&film, &spec(Kind::Gif, 0.0, 0.5)).unwrap();
        let got = color(&roll.file);
        for (got, want) in got.into_iter().zip([200.0, 60.0, 40.0]) {
            assert!((got - want).abs() < 4.0, "{name} {got:?}");
        }
    }
}

/// หนัง HDR เป็นภาพธรรมดาสูตรเดียวกับหน้าเฟรม
#[test]
fn hdr_matches_the_frame_page() {
    let room = Room::new();
    let film = room.path().join("hdr.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=1 -vf format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv -c:v libx265 -preset ultrafast -x265-params log-level=error:lossless=1 @",
        &[&film],
    );
    let mut s = same(0, 1);
    s.width = 320;
    let roll = room.roll(&film, &s).unwrap();
    let page = room.path().join("หน้าเฟรม.png");
    let color = crate::grab::hdr::color_of(&crate::app::testkit::tools(), &film);
    let pre = crate::grab::hdr::sdr_pre(&color);
    ffmpeg(
        &format!("-i @ -vf {pre}format=rgb24 -frames:v 1 -update 1 @"),
        &[&film, &page],
    );
    let ours = room.path().join("ม้วน.png");
    ffmpeg("-i @ -frames:v 1 -update 1 @", &[&roll.file, &ours]);
    let open = |p: &Path| image::open(p).unwrap().to_rgb8();
    let (a, b) = (open(&page), open(&ours));
    assert_eq!(a.dimensions(), b.dimensions());
    let far: f64 = a
        .as_raw()
        .iter()
        .zip(b.as_raw())
        .map(|(a, b)| f64::from(a.abs_diff(*b)))
        .sum();
    let mean = far / a.as_raw().len() as f64;
    // สีเก็บครึ่งความละเอียดในหนัง ขยายกลับคนละวิธีจึงต่างเล็กน้อยตามขอบ
    assert!(mean < 3.0, "ต่างเฉลี่ย {mean}");
}

/// ตัวกรองกับซับจากชั้น 1.3 มีผลจริงในม้วน ซับขึ้นตรงเวลาของหนังแม้เริ่มกลางเรื่อง
#[test]
fn filters_and_subs_reach_the_roll() {
    let room = Room::new();
    let film = room.path().join("red.mkv");
    ffmpeg(
        "-f lavfi -i color=0xC83C28:s=320x180:r=24:d=4 -c:v libx264 -qp 0 @",
        &[&film],
    );
    let mut s = spec(Kind::Gif, 2.0, 3.0);
    s.picture.filters.color = ColorAdjust {
        gray: true,
        ..ColorAdjust::default()
    };
    let [r, g, b] = color(&room.roll(&film, &s).unwrap().file);
    assert!((r - g).abs() < 3.0 && (g - b).abs() < 3.0, "{r} {g} {b}");
    let ass = room.path().join("กล่อง.ass");
    let head = "[Script Info]\nScriptType: v4.00+\nPlayResX: 320\nPlayResY: 180\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, BorderStyle, Outline, Alignment\nStyle: Default,Tahoma,20,&H00FFFFFF,1,0,7\n[Events]\nFormat: Layer, Start, End, Style, Text\n";
    let line =
        "Dialogue: 0,0:00:02.50,0:00:04.00,Default,{\\pos(0,0)\\p1}m 0 0 l 320 0 320 180 0 180\n";
    std::fs::write(&ass, format!("{head}{line}")).unwrap();
    let mut s = same(48, 72);
    s.burn = Some(Burn::File {
        path: ass.to_string_lossy().into(),
    });
    let roll = room.roll(&film, &s).unwrap();
    // กล่องขาวเต็มจอขึ้นครึ่งหลังของช่วง
    let light = ffmpeg(
        "-i @ -vf scale=1:1:flags=area,format=gray -f rawvideo -",
        &[&roll.file],
    );
    let white = light.iter().position(|l| *l > 200);
    assert_eq!((light.len(), white), (24, Some(12)), "{light:?}");
}

/// ช่วงที่เลยท้ายหนัง ต้องบอกว่าได้กี่เฟรม ไม่เติมเฟรมซ้ำให้ครบ
#[test]
fn past_the_end_is_an_error() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let long = room.path().join("เสียงยาว.mkv");
    ffmpeg(
        "-i @ -f lavfi -i sine=d=8 -map 0:v -map 1:a -c:v copy -c:a flac @",
        &[&film, &long],
    );
    let Err(Miss::Broken(why)) = room.roll(&long, &same(48, 120)) else {
        panic!("ต้องไม่สำเร็จ")
    };
    assert!(why.contains("24 จาก 72"), "{why}");
    assert!(room.is_clean(), "{:?}", room.listing());
}
