use std::path::{Path, PathBuf};

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::vencode::problems::problems;
use crate::vencode::source;
use crate::vencode::testkit::{PATIENCE, ffmpeg, job, made};

/// ป้ายที่ ffprobe เห็นในไฟล์
fn seen(file: &Path) -> View {
    let path = file.to_string_lossy();
    let what = "stream_side_data";
    let args = [
        "-v",
        "error",
        "-select_streams",
        "V:0",
        "-show_entries",
        what,
        "-of",
        "json",
        &path,
    ];
    let out = run_tool_timeout(&tools(), "ffprobe", args, PATIENCE).unwrap();
    let j: Value = serde_json::from_slice(&out.stdout).unwrap();
    let side = j["streams"][0]["side_data_list"].as_array();
    View::read(side.map_or(&[], Vec::as_slice))
}

fn labelled(dir: &Path, from: &Path, view: View) -> PathBuf {
    let to = dir.join(format!("{}.mkv", view.name()));
    let mut args = vec!["-q".to_string(), "-o".into(), to.to_string_lossy().into()];
    args.extend(view.mkv_args());
    args.push(from.to_string_lossy().into());
    let made = run_tool_timeout(&tools(), "mkvmerge", &args, PATIENCE).unwrap();
    assert!(
        tool_succeeded("mkvmerge", &made.status),
        "{}",
        String::from_utf8_lossy(&made.stdout)
    );
    to
}

/// ทุกชื่อที่หน้าจอส่งมา เขียนลง MKV จริงแล้ว ffprobe อ่านกลับได้แบบเดิม · ตั้งทับไฟล์ที่มีป้ายอื่นอยู่ ป้ายเดิมต้องหาย
#[test]
fn every_label_survives_a_real_file() {
    let dir = TempDir::new("venc-view");
    let plain = dir.path().join("ต้น.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=128x64:r=24:d=0.5 -c:v libx264 -preset ultrafast",
        &[],
        &plain,
    );
    let turned = View {
        stereo: Some(Stereo::Top),
        around: Some([10.0, 5.0, 2.0]),
        other: false,
    };
    let old = labelled(dir.path(), &plain, turned);
    assert_eq!(seen(&old), turned, "มุมเริ่มต้นต้องอยู่ครบ");
    let again = dir.path().join("ใหม่");
    std::fs::create_dir(&again).unwrap();
    for (name, ..) in NAMES {
        let view = View::named(name).unwrap();
        let file = labelled(&again, &old, view);
        assert_eq!(seen(&file), view, "{name}");
        std::fs::remove_file(file).unwrap();
    }
}

/// แปลงจริง · ตั้งเอง ตามต้นฉบับ เปลี่ยน และเอาออก ลงทั้งสามกล่อง ทั้งเข้ารหัสใหม่กับคัดลอกภาพ
#[test]
fn a_converted_film_says_what_was_chosen() {
    let dir = TempDir::new("venc-view-run");
    let plain = dir.path().join("ต้น.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=128x64:r=24:d=1 -c:v libx264 -preset ultrafast",
        &[],
        &plain,
    );
    let turned = View {
        stereo: Some(Stereo::Top),
        around: Some([10.0, 5.0, 2.0]),
        other: false,
    };
    let source = labelled(dir.path(), &plain, turned);
    let flat = View {
        around: Some([0.0; 3]),
        ..turned
    };
    let side = View::named("sbs").unwrap();
    let out = TempDir::new("venc-view-out");
    for (src, set, encoder, container, want, notes) in [
        (&plain, "sbs", "x264", "mkv", side, 0),
        (&plain, "sbs", "x264", "mp4", side, 0),
        (&plain, "sbs", "x265", "mov", side, 0),
        (&plain, "360", "copy", "mp4", View::named("360").unwrap(), 0),
        (&source, "", "x264", "mkv", turned, 0),
        (&source, "", "copy", "mkv", turned, 0),
        (&source, "", "x265", "mp4", flat, 1),
        (&source, "sbs", "x264", "mov", side, 0),
        (&source, "none", "x264", "mkv", View::default(), 0),
        (&source, "none", "copy", "mp4", View::default(), 0),
    ] {
        let mut j = job(src, out.path(), encoder, container);
        j.view = set.into();
        j.spec.audio.mode = "none".into();
        let (r, info) = made(&j);
        let who = format!("{encoder} {container} ตั้ง {set}");
        assert_eq!(info.video.view, want, "{who}");
        let told = r.notes.iter().filter(|n| n.contains("360")).count();
        assert_eq!((told, r.frames), (notes, 24), "{who} {:?}", r.notes);
    }
}

/// กล่องที่จดไม่ได้ ตั้งเองแล้วเริ่มไม่ได้ ตามต้นฉบับแค่บอก · ตัดขอบแล้วเตือน
#[test]
fn a_box_without_room_says_so() {
    let dir = TempDir::new("venc-view-room");
    let plain = dir.path().join("ต้น.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=128x64:r=24:d=0.5 -c:v libx264 -preset ultrafast",
        &[],
        &plain,
    );
    let right = labelled(dir.path(), &plain, View::named("sbsr").unwrap());
    let ask = |src: &Path, set: &str, container: &str, left: u32| {
        let mut j = job(src, dir.path(), "x264", container);
        j.view = set.into();
        j.crop = Some(crate::vencode::spec::Borders {
            left,
            ..Default::default()
        });
        let info = source::read(&tools(), src).unwrap();
        let all = problems(&j, &info)
            .into_iter()
            .filter(|p| p.field == "view");
        all.map(|p| p.block).collect::<Vec<_>>()
    };
    assert_eq!(ask(&plain, "", "ts", 0), Vec::<bool>::new());
    assert_eq!(ask(&plain, "sbs", "ts", 0), [true]);
    assert_eq!(ask(&plain, "sbsr", "mp4", 0), [true]);
    assert_eq!(ask(&plain, "sbsr", "mkv", 0), Vec::<bool>::new());
    assert_eq!(ask(&right, "", "mp4", 0), [false]);
    assert_eq!(ask(&right, "none", "ts", 8), Vec::<bool>::new());
    assert_eq!(ask(&right, "", "mkv", 8), [false]);
}

#[test]
fn names_go_both_ways() {
    assert_eq!(View::default().name(), "");
    assert_eq!(View::named(""), None, "ว่างคือตามต้นฉบับ");
    assert_eq!(View::named("ลูกบาศก์"), None);
    for (name, ..) in NAMES.into_iter().skip(1) {
        assert_eq!(View::named(name).unwrap().name(), name);
    }
    let cube =
        serde_json::json!([{ "side_data_type": "Spherical Mapping", "projection": "cubemap" }]);
    assert_eq!(View::read(cube.as_array().unwrap()).name(), "other");
}

#[test]
fn mp4_cannot_say_right_eye_first() {
    for (name, fits) in [
        ("sbs", true),
        ("360tab", true),
        ("sbsr", false),
        ("tabr", false),
    ] {
        assert_eq!(View::named(name).unwrap().fits_mp4(), fits, "{name}");
    }
    let side = View::named("sbs").unwrap().mp4_boxes();
    assert_eq!(
        side,
        [&[0, 0, 0, 13], b"st3d".as_slice(), &[0, 0, 0, 0, 2]].concat()
    );
    assert!(View::default().mp4_boxes().is_empty());
}
