//! ซับที่ฝังลงภาพกับเครื่องยนต์จริง ตรงเฟรม ตรงที่ และเปิดได้ทุกชื่อไฟล์ (BUGS ข้อ 1074)
use std::path::{Path, PathBuf};

use super::picture::{Borders, Burn};
use super::picture_kit::*;
use super::testkit::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::run_tool_timeout;

/// เฟรมที่จุดนี้สว่าง ช่วงต่อเนื่องแรก ตั้งแต่เฟรมไหนถึงก่อนเฟรมไหน
fn lit(file: &Path, (x, y): (u32, u32)) -> Option<(usize, usize)> {
    let out = crate::app::tools::run_tool_timeout(
        &tools(),
        "ffmpeg",
        [
            "-v",
            "error",
            "-i",
            &file.to_string_lossy(),
            "-map",
            "0:V:0",
            "-vf",
            &format!("crop=2:2:{x}:{y},scale=1:1,format=gray"),
            "-fps_mode",
            "passthrough",
            "-f",
            "rawvideo",
            "-",
        ],
        std::time::Duration::from_secs(60),
    )
    .unwrap();
    let on: Vec<bool> = out.stdout.iter().map(|v| *v > 180).collect();
    let from = on.iter().position(|v| *v)?;
    let long = on[from..].iter().take_while(|v| **v).count();
    Some((from, from + long))
}

/// ซับที่ฝังขึ้นตรงเฟรม ทั้งเรื่อง ตัดช่วงเริ่มก่อนซับ และตัดช่วงเริ่มกลางซับ
#[test]
fn burned_text_lands_on_the_right_frames() {
    let dir = TempDir::new("venc-burn");
    let src = gray_with_subs(dir.path(), "a.mkv");
    let info = read(&src.to_string_lossy());
    let ass = info.subs[0].stream;
    let burn = |stream, cut: Option<[f64; 2]>| {
        let mut j = exact(&src, dir.path(), "{}");
        j.burn = Some(Burn::Track { stream });
        j.cut = cut;
        lit(Path::new(&made(&j).0.path), (30, 40))
    };
    assert_eq!(burn(ass, None), Some((24, 60)));
    assert_eq!(burn(ass, Some([0.5, 3.0])), Some((12, 48)));
    assert_eq!(
        burn(ass, Some([1.5, 3.0])),
        Some((0, 24)),
        "ซับที่ขึ้นค้างอยู่ก่อนช่วงต้องไม่หาย"
    );
    let mut j = exact(&src, dir.path(), "{}");
    j.burn = Some(Burn::Track {
        stream: info.subs[1].stream,
    });
    let at = lit(Path::new(&made(&j).0.path), (160, 166));
    assert_eq!(at, Some((24, 60)), "SRT อยู่กลางล่าง");
}

/// ภาพที่เริ่มช้ากว่าเสียง ซับนับเวลาของไฟล์ ไม่ใช่ของภาพ
#[test]
fn burned_text_respects_a_late_picture() {
    let dir = TempDir::new("venc-late");
    let early = gray_with_subs(dir.path(), "a.mkv");
    let src = dir.path().join("late.mkv");
    ffmpeg(
        "-itsoffset 0.5 -i @ -i @ -f lavfi -i sine=f=440:d=4 -map 0:v -map 1:s:0 -map 2:a -c copy -c:a flac",
        &[&early, &early],
        &src,
    );
    let info = read(&src.to_string_lossy());
    assert!(
        (info.video.first - 0.5).abs() < 0.01,
        "{}",
        info.video.first
    );
    let mut j = exact(&src, dir.path(), "{}");
    j.burn = Some(Burn::Track {
        stream: info.subs[0].stream,
    });
    assert_eq!(lit(Path::new(&made(&j).0.path), (30, 40)), Some((12, 48)));
}

/// ไฟล์ซับนอกชื่อแปลก ตัดขอบแล้วของที่วางตำแหน่งไว้อยู่ตรงจุดเดิมของภาพ ขนาดเท่าเดิม
#[test]
fn outside_subtitles_open_with_any_name_and_follow_the_crop() {
    let dir = TempDir::new("venc-นอก");
    let src = gray_with_subs(dir.path(), "a.mkv");
    let place = dir.path().join("ซับ 'ไทย' [日本語], (วงเล็บ); 100%");
    std::fs::create_dir_all(&place).unwrap();
    let sub = place.join("ตอน 1's [a],b;c.ass");
    std::fs::write(&sub, ass_box(0.0, 9.0)).unwrap();
    let mut j = exact(&src, dir.path(), "{}");
    j.burn = Some(Burn::File {
        path: sub.to_string_lossy().into(),
    });
    let whole = PathBuf::from(made(&j).0.path);
    let corners = |f: &Path, dx: u32, dy: u32| {
        [(21, 31), (77, 67), (14, 40), (84, 40), (40, 24), (40, 74)]
            .map(|(x, y)| lit(f, (x - dx, y - dy)).is_some())
    };
    let inside = [true, true, false, false, false, false];
    assert_eq!(corners(&whole, 0, 0), inside);
    j.crop = Some(Borders {
        top: 20,
        bottom: 30,
        left: 10,
        right: 40,
    });
    let cut = PathBuf::from(made(&j).0.path);
    assert_eq!(corners(&cut, 10, 20), inside, "ป้ายเลื่อนจากที่เดิมหลังตัดขอบ");
}

/// ฟอนต์ที่แนบมาในหนังต้องถูกใช้ · ตั้งชื่อฟอนต์ใหม่ที่ไม่มีเครื่องไหนลงไว้ ใช้ได้แปลว่าหยิบจากในหนังจริง
#[test]
fn fonts_attached_to_the_movie_are_used() {
    let dir = TempDir::new("venc-font");
    let windows = std::env::var("WINDIR").unwrap();
    let mut font = std::fs::read(Path::new(&windows).join("Fonts/consola.ttf")).unwrap();
    let wide = |s: &str| {
        s.encode_utf16()
            .flat_map(u16::to_be_bytes)
            .collect::<Vec<u8>>()
    };
    let (was, now) = (wide("Consolas"), wide("Qonsolas"));
    let at: Vec<usize> = (0..font.len() - was.len())
        .filter(|i| font[*i..].starts_with(&was))
        .collect();
    assert!(!at.is_empty());
    for i in at {
        font[i..i + now.len()].copy_from_slice(&now);
    }
    let file = dir.path().join("qonsolas.ttf");
    std::fs::write(&file, font).unwrap();
    let bare = ffv1(
        dir.path(),
        "bare.mkv",
        "color=0x303030:s=320x180:r=24:d=0.5",
    );
    let shown = |name: &str, family: &str, attach: bool| {
        let ass = dir.path().join("f.ass");
        let page = format!(
            "[Script Info]\nScriptType: v4.00+\nPlayResX: 320\nPlayResY: 180\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, BorderStyle, Outline, Alignment\nStyle: Default,{family},40,&H00FFFFFF,1,0,5\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:00.00,0:00:09.00,Default,Wimgil\n"
        );
        std::fs::write(&ass, page).unwrap();
        let src = dir.path().join(format!("{name}.mkv"));
        let mut inputs: Vec<&Path> = vec![&bare, &ass];
        let mut args = "-i @ -i @ -map 0 -map 1 -c copy".to_string();
        if attach {
            args += " -attach @ -metadata:s:t mimetype=application/x-truetype-font -metadata:s:t filename=q.ttf";
            inputs.push(&file);
        }
        ffmpeg(&args, &inputs, &src);
        let mut j = exact(&src, dir.path(), "{}");
        j.burn = Some(Burn::Track {
            stream: read(&j.src).subs[0].stream,
        });
        frame_of(Path::new(&made(&j).0.path), 3, dir.path())
    };
    let real = shown("real", "Consolas", false);
    let own = shown("own", "Qonsolas", true);
    let lost = shown("lost", "Qonsolas", false);
    assert_eq!(apart(&real, &own), 0, "ฟอนต์ในหนังไม่ถูกใช้");
    assert!(
        apart(&real, &lost) > 100,
        "ไม่มีฟอนต์แล้วหน้าตาต้องต่าง ไม่งั้นข้อบนไม่ได้พิสูจน์อะไร"
    );
}

/// ซับดีวีดีทั้งในหนังและไฟล์คู่ .idx .sub ข้างนอก
#[test]
fn dvd_subtitles_burn_from_inside_and_outside() {
    let dir = TempDir::new("venc-vob");
    let sup = dir.path().join("a.sup");
    pgs(&sup, (720, 480), [100, 300, 200, 80], 1.0, 2.5);
    let src = dir.path().join("dvd.mkv");
    ffmpeg(
        "-f lavfi -i color=0x303030:s=720x480:r=24:d=4,setsar=32/27 -fix_sub_duration -seek_timestamp 1 -i @ -map 0 -map 1 -c:v ffv1 -g 24 -c:s dvdsub",
        &[&sup],
        &src,
    );
    let info = read(&src.to_string_lossy());
    let sub = &info.subs[0];
    assert_eq!(
        (sub.codec.as_str(), sub.canvas),
        ("dvd_subtitle", Some((720, 480)))
    );
    let idx = dir.path().join("ซับ 'ดีวีดี', [a].idx");
    let to = format!("{}:{}", sub.stream, idx.display());
    let r = run_tool_timeout(
        &tools(),
        "mkvextract",
        [src.to_string_lossy().as_ref(), "tracks", &to],
        PATIENCE,
    )
    .unwrap();
    assert!(
        r.status.success() && idx.is_file(),
        "{}",
        String::from_utf8_lossy(&r.stdout)
    );
    let beside = idx.with_extension("sub").to_string_lossy().to_string();
    for burn in [
        Burn::Track { stream: sub.stream },
        Burn::File { path: beside },
    ] {
        let mut j = exact(&src, dir.path(), "{}");
        j.burn = Some(burn);
        let file = PathBuf::from(made(&j).0.path);
        let (from, to) = lit(&file, (200, 340)).unwrap();
        // นาฬิกาของซับดีวีดีหยาบราวหนึ่งในร้อยวินาที · ffmpeg ที่ใช้สร้างคลิปไม่เขียนเวลาซ่อนลงในตัวซับ มีแต่ใน MKV
        let hidden = to.abs_diff(60) <= 1 || matches!(j.burn, Some(Burn::File { .. }));
        assert!(from.abs_diff(24) <= 1 && hidden, "{:?} {from} {to}", j.burn);
        assert_eq!(
            (lit(&file, (90, 340)), lit(&file, (200, 290))),
            (None, None),
            "ผิดที่"
        );
    }
}

/// ซับภาพขึ้นตรงเฟรม ไม่มีเฟรมเกินหลังจบเรื่อง และภาพ 4K ใช้ซับผืน 1080 ได้ตรงที่
#[test]
fn burned_pictures_land_on_the_right_frames_and_places() {
    let dir = TempDir::new("venc-pgs");
    let sup = dir.path().join("ซับ [a], 'b'.sup");
    // ผืน 640 × 360 บนภาพ 320 × 180 ตำแหน่งบนภาพเหลือครึ่งเดียว
    pgs(&sup, (640, 360), [100, 200, 160, 80], 1.0, 2.5);
    let bare = ffv1(dir.path(), "bare.mkv", "color=0x303030:s=320x180:r=24:d=4");
    let src = dir.path().join("a.mkv");
    ffmpeg(
        "-i @ -seek_timestamp 1 -i @ -map 0 -map 1 -c copy",
        &[&bare, &sup],
        &src,
    );
    let info = read(&src.to_string_lossy());
    assert_eq!(info.subs[0].canvas, Some((640, 360)));
    let inside = (70, 110);
    let run = |burn: Burn, cut: Option<[f64; 2]>, crop: Option<Borders>| {
        let mut j = exact(&src, dir.path(), "{}");
        (j.burn, j.cut, j.crop) = (Some(burn), cut, crop);
        j.spec.subs = false;
        let r = made(&j).0;
        (PathBuf::from(&r.path), r.frames)
    };
    let track = || Burn::Track {
        stream: info.subs[0].stream,
    };
    let (file, frames) = run(track(), None, None);
    assert_eq!(frames, 96, "เฟรมเกินหลังจบเรื่อง");
    assert_eq!(lit(&file, inside), Some((24, 60)));
    assert_eq!(
        (
            lit(&file, (46, 110)),
            lit(&file, (134, 110)),
            lit(&file, (70, 94))
        ),
        (None, None, None),
        "ผิดที่หรือผิดขนาด"
    );
    let (file, frames) = run(track(), Some([1.5, 3.5]), None);
    assert_eq!(
        (frames, lit(&file, inside)),
        (48, Some((0, 24))),
        "ตัดช่วงเริ่มกลางซับ"
    );
    let (file, frames) = run(
        Burn::File {
            path: sup.to_string_lossy().into(),
        },
        None,
        None,
    );
    assert_eq!((frames, lit(&file, inside)), (96, Some((24, 60))), "ไฟล์นอก");
    // ตัดขอบล่างที่ซับอยู่ออก ซับต้องย่อเข้ามาอยู่ในภาพครบ
    let crop = Borders {
        top: 0,
        bottom: 60,
        left: 0,
        right: 0,
    };
    let (file, _) = run(track(), None, Some(crop));
    let z = 120.0 / 180.0;
    let at = |x: f64, y: f64| (((320.0 - 320.0 * z) / 2.0 + x * z) as u32, (y * z) as u32);
    assert_eq!(lit(&file, at(70.0, 110.0)), Some((24, 60)));
    assert_eq!(
        lit(&file, at(120.0, 134.0)),
        Some((24, 60)),
        "มุมล่างของซับหาย"
    );
}
