//! งานที่เคยล้มหรือผิดเงียบ ๆ หลังแปลงภาพจบแล้ว แปลงจริงกับคลิปที่สร้างเอง (BUGS ข้อ 1235)
use std::path::{Path, PathBuf};

use super::problems::problems;
use super::testkit::{clip, ffmpeg, hdr10, job, made, read, run};
use crate::app::testkit::TempDir;

/// mkvmerge อ่าน WMV ไม่ได้ ไม่เอาอะไรจากต้นฉบับแล้วต้องไม่เปิดมัน
#[test]
fn a_silent_wmv_goes_into_mkv() {
    let dir = TempDir::new("venc-wmv");
    let film = dir.path().join("ก.wmv");
    let make =
        "-f lavfi -i testsrc2=s=320x180:r=24:d=1 -f lavfi -i sine=f=440:d=1 -c:v wmv2 -c:a wmav2";
    ffmpeg(make, &[], &film);
    let mut j = job(&film, dir.path(), "x264", "mkv");
    j.spec.audio.mode = "none".into();
    let (_, s) = made(&j);
    assert_eq!((s.video.codec.as_str(), s.audio.len()), ("h264", 0));
    // เอาเสียงไปด้วย เลขไฟล์ในลำดับแทร็กต้องยังถูก
    j.spec.audio.mode = "convert".into();
    j.spec.audio.spec.codec = "flac".into();
    j.spec.audio.spec.encoder = "native".into();
    assert_eq!(made(&j).1.audio.len(), 1);
}

/// ไม่ได้เลือก profile ของ DNxHR โปรแกรมใส่ให้ตามบิตกับสี และบอกไว้ก่อนเริ่ม
#[test]
fn dnxhr_starts_without_a_profile() {
    let dir = TempDir::new("venc-dnxhr");
    for (pix, bits) in [("yuv420p", 8), ("yuv420p10le", 10), ("yuv444p", 10)] {
        let film = clip(dir.path(), &format!("{pix}.mkv"), pix);
        let mut j = job(&film, dir.path(), "dnxhr", "mov");
        j.spec.video.params.clear();
        j.spec.video.rate.mode = "fixed".into();
        j.spec.audio.mode = "none".into();
        let told = problems(&j, &read(&j.src));
        assert!(told.iter().any(|p| p.field == "params.profile" && !p.block));
        let (_, s) = made(&j);
        assert_eq!(
            (s.video.codec.as_str(), s.video.bits),
            ("dnxhd", bits),
            "{pix}"
        );
    }
}

/// หนังที่เสียงมีช่วงเสีย ภาพดี
fn hurt(dir: &Path) -> PathBuf {
    let sound = dir.join("a.ac3");
    ffmpeg(
        "-f lavfi -i sine=f=440:d=2:r=48000 -c:a ac3 -b:a 192k",
        &[],
        &sound,
    );
    let mut bytes = std::fs::read(&sound).unwrap();
    // เฟรมละ 768 ไบต์ หัวเฟรมยังดี ตัวแยกเฟรมจึงไม่ทิ้ง
    for frame in bytes.chunks_mut(768).skip(20).take(4) {
        frame[8..760].fill(0xFF);
    }
    std::fs::write(&sound, bytes).unwrap();
    let film = dir.join("เสีย.mkv");
    let make = "-f lavfi -i testsrc2=s=320x180:r=24:d=2 -i @ -map 0:v -map 1:a -c:v ffv1 -c:a copy";
    ffmpeg(make, &[&sound], &film);
    film
}

/// ไฟล์ใหม่ฟังแล้วดูดี ทั้งที่ต้นฉบับถอดไม่ได้บางช่วง ต้องบอกและไม่ชวนทิ้งต้นฉบับ
#[test]
fn hurt_sound_is_told_when_converted() {
    let dir = TempDir::new("venc-hurt");
    let mut j = job(&hurt(dir.path()), dir.path(), "x264", "mkv");
    j.spec.audio.mode = "convert".into();
    j.spec.audio.spec.codec = "aac".into();
    j.spec.audio.spec.encoder = "ffmpeg".into();
    let (r, _) = made(&j);
    let told = r.notes.iter().any(|n| n.contains("ของต้นฉบับมีจุดเสีย 8 จุด"));
    assert!(told && r.damaged, "{:?}", r.notes);
    j.src = clip(dir.path(), "ดี.mkv", "yuv420p")
        .to_string_lossy()
        .into();
    let (r, _) = made(&j);
    assert!(!r.damaged && r.notes.iter().all(|n| !n.contains("จุดเสีย")));
}

/// กล่องที่ไม่มีที่จดป้าย HDR ไม่ให้เริ่ม · กล่องที่ให้เริ่มต้องจบจริง
#[test]
fn hdr_starts_only_where_its_label_survives() {
    let dir = TempDir::new("venc-label");
    let film = hdr10(dir.path());
    let info = read(&film.to_string_lossy());
    for (encoder, container, starts) in [
        ("ffv1", "avi", false),
        ("cineform", "avi", false),
        ("vp9", "raw", false),
        ("ffv1", "mxf", true),
        ("cineform", "mov", true),
        ("x265", "raw", true),
    ] {
        let mut j = job(&film, dir.path(), encoder, container);
        j.spec.audio.mode = "none".into();
        if encoder == "ffv1" {
            j.spec.video.rate.mode = "lossless".into();
        } else if encoder == "cineform" {
            j.spec.video.rate.mode = "fixed".into();
        }
        let found = problems(&j, &info);
        let refused = found.iter().any(|p| p.block && p.text.contains("ไม่มีที่จดว่า"));
        assert_eq!(refused, !starts, "{encoder} {container} {found:?}");
        if starts {
            assert_eq!(
                made(&j).1.video.transfer,
                "smpte2084",
                "{encoder} {container}"
            );
        }
        j.spec.video.hdr = "sdr".into();
        let found = problems(&j, &info);
        assert!(!found.iter().any(|p| p.text.contains("ไม่มีที่จดว่า")));
    }
}

/// ตัวเข้ารหัสที่เหลือกับการ์ดจอ แปลง HDR จริง ป้ายสีต้องอยู่ ข้อมูลจอหายได้แต่ต้องบอก · การ์ดที่เครื่องนี้ไม่มีข้ามไป (AUDIT encode ข้อ 71)
#[test]
fn hdr_from_every_other_encoder_is_labelled_or_told() {
    let dir = TempDir::new("venc-hdr-rest");
    let film = hdr10(dir.path());
    let was = read(&film.to_string_lossy()).video;
    let mut tried = vec![];
    for (encoder, container) in [
        ("aom", "mkv"),
        ("rav1e", "mkv"),
        ("dnxhr", "mov"),
        ("cineform", "mov"),
        ("hevc_nvenc", "mkv"),
        ("av1_nvenc", "mkv"),
        ("hevc_amf", "mkv"),
        ("hevc_qsv", "mkv"),
    ] {
        let mut j = job(&film, dir.path(), encoder, container);
        j.name = encoder.into();
        j.spec.audio.mode = "none".into();
        if ["dnxhr", "cineform"].contains(&encoder) {
            j.spec.video.rate.mode = "fixed".into();
        }
        if encoder == "dnxhr" {
            j.spec.video.params = [("profile".to_string(), "dnxhr_hqx".to_string())].into();
        }
        let card = encoder.contains('_');
        let r = match run(&j) {
            Ok(r) => r,
            Err(_) if card => continue,
            Err(p) => panic!("{encoder} {} {:?}", p.title, p.detail),
        };
        let v = read(&r.path).video;
        assert_eq!(v.transfer, "smpte2084", "{encoder}");
        assert!(v.bits >= 10, "{encoder} {} บิต", v.bits);
        let told = |word: &str| r.notes.iter().any(|n| n.contains(word));
        assert_eq!(
            v.mastering.is_empty(),
            told("ข้อมูลจอของ HDR10 ไม่ติดไป"),
            "{encoder} {:?}",
            r.notes
        );
        assert_eq!(
            v.max_cll.is_empty(),
            told("MaxCLL ไม่ติดไป"),
            "{encoder} {:?}",
            r.notes
        );
        assert!(!was.mastering.is_empty() && !was.max_cll.is_empty());
        tried.push(encoder);
    }
    println!("ลองจริง {tried:?}");
    assert!(tried.len() >= 4, "{tried:?}");
}
