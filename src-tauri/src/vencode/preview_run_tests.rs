//! ภาพก่อนกับหลังต้องตรงกับไฟล์จริงทุกจุดภาพ และไฟล์รูปไม่สะสม (BUGS ข้อ 1074)
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use super::picture::{Borders, Burn};
use super::picture_kit::*;
use super::testkit::*;
use crate::app::testkit::TempDir;

#[test]
fn the_after_picture_is_the_encoded_frame() {
    let dir = TempDir::new("venc-same");
    let d = dir.path();
    let film = ffv1(
        d,
        "film.mkv",
        &format!("{FILM},noise=alls=10:allf=t+u:all_seed=4,format=yuv420p"),
    );
    let deep = ffv1(
        d,
        "deep.mkv",
        &format!("{FILM},noise=alls=10:allf=t+u:all_seed=4,format=yuv422p10le"),
    );
    let tele = telecined(d, &film, "top", "tff");
    let tv = ffv1(
        d,
        "tv.mkv",
        &format!("{TV},format=yuv420p,tinterlace=interleave_top,setfield=tff"),
    );
    let late = d.join("ช้า.mkv");
    ffmpeg(
        "-itsoffset 0.5 -i @ -f lavfi -i sine=f=440:d=4 -map 0 -map 1 -c:v copy -c:a flac",
        &[&film],
        &late,
    );
    let lut = d.join("a.cube");
    std::fs::write(
        &lut,
        "LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0.2 1\n0 1 1\n1 1 1\n",
    )
    .unwrap();
    let lut = serde_json::to_string(&lut.to_string_lossy()).unwrap();
    let cases: Vec<(&str, &Path, String)> = vec![
        ("ปิดหมด", &film, "{}".into()),
        ("ลดนอยส์แรงสุด", &film, r#"{ "noise": { "kind": "hqdn3d", "level": 5 } }"#.into()),
        ("ลดนอยส์ 10 บิต", &deep, r#"{ "noise": { "kind": "hqdn3d", "level": 3 }, "chroma": 2 }"#.into()),
        ("แก้สลับเส้น", &tv, r#"{ "scan": "deint" }"#.into()),
        ("แก้สลับเส้นสองเท่า", &tv, r#"{ "scan": "deint", "double": true, "deint": "yadif" }"#.into()),
        ("แก้เฉพาะที่เป็น", &tv, r#"{ "scan": "deint", "onlyMarked": true }"#.into()),
        ("คืนฟิล์ม", &tele, r#"{ "scan": "ivtc" }"#.into()),
        ("คืนฟิล์มแล้วลดนอยส์", &tele, r#"{ "scan": "ivtcAnime", "noise": { "kind": "hqdn3d", "level": 4 } }"#.into()),
        ("สีครบ", &film, format!(r#"{{ "deband": 2, "deblock": 2, "sharpen": {{ "kind": "cas" }}, "color": {{ "brightness": 5, "temperature": 20, "mids": [5, 0, 0] }}, "lut": {lut} }}"#)),
        ("หมุนกับเติมขอบ", &deep, r#"{ "rotate": 90, "flip": "v", "pad": { "top": 10, "bottom": 2, "left": 0, "right": 4 } }"#.into()),
        ("เข้าออกจอดำ", &film, r#"{ "fadeIn": 0.6, "fadeOut": 0.6 }"#.into()),
        ("วูบวาบ", &film, r#"{ "deflicker": true }"#.into()),
        ("เฟรมเรตคงที่", &film, r#"{ "fps": { "mode": "cfr", "value": "25" } }"#.into()),
        ("แทรกเฟรม", &film, r#"{ "fps": { "mode": "smooth", "value": "48000/1001" } }"#.into()),
        ("รหัสเวลา", &film, r#"{ "text": { "value": "ทดสอบ 日本", "timecode": true, "size": 8 } }"#.into()),
        ("ภาพเริ่มช้า", &late, r#"{ "fadeIn": 1, "text": { "timecode": true, "size": 8 } }"#.into()),
    ];
    let bad = try_all(&cases, |(name, src, filters)| {
        let out = TempDir::new("venc-out");
        let mut j = exact(src, out.path(), filters);
        preview_equals_file(name, &j, &[0.0, 1.27, 1.96])?;
        // ตัดช่วงกับตัดขอบ แล้วย่อ
        let fps = read(&j.src).video.fps;
        j.cut = Some([(0.5 * fps).round() / fps, (1.8 * fps).round() / fps]);
        j.crop = Some(Borders {
            top: 12,
            bottom: 8,
            left: 4,
            right: 0,
        });
        j.spec.picture.short = 120;
        preview_equals_file(&format!("{name} ตัดช่วง"), &j, &[0.1, 1.1, 9.0])
    });
    assert!(bad.is_empty(), "{}", bad.join("\n"));
}

/// เฟรมเรตแปรผันกับหนัง HDR ที่คงสีเดิมและแปลงเป็นภาพธรรมดา
#[test]
fn uneven_and_hdr_sources_preview_truthfully() {
    let dir = TempDir::new("venc-hard");
    let d = dir.path();
    let uneven = d.join("vfr.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=2 -f lavfi -i testsrc2=s=320x180:r=60:d=2 -filter_complex [0:v]settb=1/1000[a];[1:v]settb=1/1000[b];[a][b]concat=n=2:v=1 -fps_mode passthrough -c:v ffv1 -g 12",
        &[],
        &uneven,
    );
    assert!(read(&uneven.to_string_lossy()).video.vfr, "คลิปลองต้องแปรผัน");
    let hdr = hdr10(d);
    let booth = Booth::new();
    // เลขเฟรมของต้นฉบับแปรผันเป็นค่าประมาณ จึงหาเฟรมจากเวลา 24 เฟรมต่อวินาทีสองวินาทีแรก
    let j = exact(&uneven, d, r#"{ "color": { "gray": true } }"#);
    let (r, _) = made(&j);
    for (at, n) in [(1.26, 30), (2.51, 48 + 30)] {
        let shot = booth.shoot(&j, at);
        assert_eq!(
            apart(&pixels(&shot.after), &frame_of(Path::new(&r.path), n, d)),
            0,
            "{at}"
        );
    }
    for (encoder, mode) in [("ffv1", "keep"), ("ffv1", "sdr")] {
        let mut j = exact(
            &hdr,
            d,
            r#"{ "sharpen": { "kind": "unsharp" }, "text": { "value": "HDR", "size": 20 } }"#,
        );
        j.spec.video.encoder = encoder.into();
        j.spec.video.hdr = mode.into();
        let bad = preview_equals_file(mode, &j, &[0.3, 0.8]);
        assert!(bad.is_ok(), "{bad:?}");
    }
}

/// ขอรูปซ้ำไม่ถอดรูปก่อนปรับใหม่ รูปเก่าถูกเก็บกวาด และสั่งเลิกแล้วไม่เหลืออะไร
#[test]
fn pictures_do_not_pile_up() {
    let dir = TempDir::new("venc-pile");
    let film = ffv1(dir.path(), "film.mkv", FILM);
    let booth = Booth::new();
    let j = exact(&film, dir.path(), "{}");
    let first = booth.shoot(&j, 1.0);
    let again = booth.shoot(&exact(&film, dir.path(), r#"{ "rotate": 180 }"#), 1.0);
    assert_eq!(first.before, again.before, "เฟรมเดิมใช้รูปเดิม");
    assert!(
        first.after != again.after && Path::new(&first.after).is_file(),
        "หน้าจอยังแสดงคู่เก่าอยู่"
    );
    for i in 0..10 {
        booth.shoot(&j, f64::from(i) * 0.3);
    }
    let kept = listing(&booth.dir.path().join("รูป"));
    assert!(kept.len() <= 12, "{kept:?}");
    let stopped = AtomicBool::new(false);
    let stop = || stopped.swap(true, Ordering::SeqCst);
    assert_eq!(
        booth.try_shoot(&j, 3.9, &stop).unwrap_err().kind,
        crate::app::finish::Trouble::Cancelled
    );
    assert_eq!(
        listing(&booth.dir.path().join("รูป")),
        kept,
        "ถูกสั่งเลิกแล้วเหลือรูปค้าง"
    );
    assert_eq!(listing(booth.dir.path()), ["รูป"], "โฟลเดอร์ชั่วคราวต้องหายหมด");
}

/// ฝังซับแล้วดูภาพตัวอย่าง ตรงกับไฟล์จริง ทั้งซับตัวหนังสือและซับภาพ
#[test]
fn previews_show_the_burned_subtitles() {
    let dir = TempDir::new("venc-look");
    let text = gray_with_subs(dir.path(), "text.mkv");
    let sup = dir.path().join("a.sup");
    pgs(&sup, (320, 180), [40, 100, 100, 40], 1.0, 2.5);
    let bare = ffv1(dir.path(), "bare.mkv", FILM);
    let image = dir.path().join("image.mkv");
    ffmpeg(
        "-i @ -seek_timestamp 1 -i @ -map 0 -map 1 -c copy",
        &[&bare, &sup],
        &image,
    );
    for (name, src) in [("ตัวหนังสือ", &text), ("ภาพ", &image)] {
        let mut j = exact(src, dir.path(), "{}");
        j.burn = Some(Burn::Track {
            stream: read(&j.src).subs[0].stream,
        });
        let bad = preview_equals_file(name, &j, &[0.5, 1.02, 2.3, 3.0]);
        assert!(bad.is_ok(), "{bad:?}");
        let booth = Booth::new();
        let shot = booth.shoot(&j, 2.0);
        assert!(
            apart(&pixels(&shot.before), &pixels(&shot.after)) > 100,
            "{name} ไม่เห็นซับในภาพหลัง"
        );
    }
}

/// จับเวลากับไฟล์จริง อ่านอย่างเดียว · VENC_LOOK=ที่อยู่ไฟล์ แล้วรันด้วย --ignored --nocapture
#[test]
#[ignore = "ต้องบอกไฟล์จริงเอง"]
fn real_file_on_demand() {
    let file = std::env::var("VENC_LOOK").expect("บอกไฟล์ใน VENC_LOOK");
    let out = TempDir::new("venc-out");
    let booth = Booth::new();
    let half = read(&file).duration / 2.0;
    for filters in [
        "{}",
        r#"{ "color": { "temperature": 20 } }"#,
        r#"{ "noise": { "kind": "hqdn3d", "level": 3 } }"#,
        r#"{ "noise": { "kind": "nlmeans", "level": 3 } }"#,
        r#"{ "scan": "ivtc" }"#,
    ] {
        let j = exact(Path::new(&file), out.path(), filters);
        for at in [half, half, half + 7.3] {
            let start = std::time::Instant::now();
            let shot = booth.shoot(&j, at);
            println!(
                "{filters} ที่ {at:.1} เฟรม {} ใช้ {} มิลลิวินาที",
                shot.frame,
                start.elapsed().as_millis()
            );
        }
    }
}
