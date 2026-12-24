//! เทสหนังสามมิติที่มีป้ายสองที่ (BUGS ข้อ 1170) · หนังตัวอย่างสร้างด้วย ffmpeg กับ mkvmerge ที่แนบมา
use std::path::PathBuf;

use proptest::prelude::*;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::run_tool;

fn say(name: &str, args: &[&str]) -> bool {
    run_tool(&tools(), name, args).unwrap().status.success()
}

/// มีป้ายทั้งสองที่เมื่อ boxed ไม่งั้นเป็นหนังธรรมดา (mkvmerge เห็นป้ายในเนื้อแล้วจดลงหัวแทร็กให้เอง) · มีรูปปกแนบมาด้วยเหมือนหนังจริง
fn film(dir: &TempDir, boxed: bool) -> PathBuf {
    let at = |name: &str| dir.path().join(name);
    let text = |p: &PathBuf| p.to_string_lossy().to_string();
    let (raw, cover, out) = (at("raw.mkv"), at("cover.jpg"), at("สาม มิติ.mkv"));
    let make = "-y -v error -f lavfi -i testsrc2=s=128x64:r=24:d=1 -c:v libx264 -preset ultrafast";
    let mut args: Vec<&str> = make.split(' ').collect();
    if boxed {
        args.extend(["-x264-params", "frame-packing=3"]);
    }
    let raw = text(&raw);
    args.push(&raw);
    assert!(say("ffmpeg", &args));
    let cover = text(&cover);
    let red = "-y -v error -f lavfi -i color=red:s=64x64 -frames:v 1";
    assert!(say(
        "ffmpeg",
        &red.split(' ').chain([cover.as_str()]).collect::<Vec<_>>()
    ));
    let kept = text(&out);
    let mut args = vec!["-q", "-o", &kept];
    if boxed {
        args.extend(["--stereo-mode", "0:1"]);
    }
    args.extend([
        "--attachment-mime-type",
        "image/jpeg",
        "--attachment-name",
        "cover.jpg",
        "--attach-file",
        &cover,
        &raw,
    ]);
    assert!(say("mkvmerge", &args));
    out
}

/// ถอดได้ครบทั้งไฟล์และดึงภาพเดียวได้ ผ่านทางเข้ากลางเหมือนทุกหน้าในโปรแกรม
#[test]
fn a_film_labelled_twice_can_be_read() {
    let dir = TempDir::new("twice-read");
    let film = film(&dir, true);
    let film = film.to_string_lossy();
    assert!(say(
        "ffmpeg",
        &[
            "-v", "error", "-i", &film, "-map", "0:V:0", "-f", "null", "-"
        ]
    ));
    let shot = dir.path().join("ภาพ.png");
    let shot = shot.to_string_lossy();
    assert!(say(
        "ffmpeg",
        &[
            "-v",
            "error",
            "-ss",
            "0.5",
            "-i",
            &film,
            "-frames:v",
            "1",
            "-y",
            &shot
        ]
    ));
}

/// เอาแต่เสียงจากหนังแบบนี้ก็ต้องได้ ตัวข้ามป้ายที่ติดกับแทร็กที่ไม่มีใครใช้ทำให้ ffmpeg ดับ
#[test]
fn its_sound_alone_can_be_read_too() {
    let dir = TempDir::new("twice-sound");
    let film = film(&dir, true).to_string_lossy().to_string();
    let at = |name: &str| dir.path().join(name).to_string_lossy().to_string();
    let (sound, out) = (at("เสียง.mka"), at("มี เสียง.mkv"));
    let tone = "-y -v error -f lavfi -i sine=d=1 -c:a ac3";
    let tone: Vec<&str> = tone.split(' ').chain([sound.as_str()]).collect();
    assert!(say("ffmpeg", &tone));
    assert!(say("mkvmerge", &["-q", "-o", &out, &film, &sound]));
    let reads = |rest: &str| {
        let head = ["-v", "error", "-i", out.as_str()];
        let args: Vec<&str> = head.into_iter().chain(rest.split(' ')).collect();
        assert!(say("ffmpeg", &args), "{rest}");
    };
    for rest in [
        "-map 0:a -f null -",
        "-map 0:1 -f null -",
        "-vn -f null -",
        "-map 0 -vn -f null -",
        "-filter_complex [0:a]volume=2[x] -map [x] -f null -",
        "-map 0:v:0 -f null -",
        "-map 0 -f null -",
        "-f null -",
        "-filter_complex [0:v]scale=64:32[x] -map [x] -f null -",
    ] {
        reads(rest);
    }
}

/// 🔔 วันที่ข้อนี้แดง แปลว่า ffmpeg ที่แนบมาแก้แล้ว เอาไฟล์นี้กับที่เรียกใน tools.rs ออกได้
#[test]
fn ffmpeg_itself_still_needs_the_help() {
    let dir = TempDir::new("twice-raw");
    let film = film(&dir, true);
    let direct = std::process::Command::new(tools().join("ffmpeg.exe"))
        .args(["-v", "error", "-i"])
        .arg(&film)
        .args(["-map", "0:V:0", "-f", "null", "-"])
        .output()
        .unwrap();
    assert!(!direct.status.success());
}

/// หนังทั่วไป ไฟล์ชนิดอื่น และงานคัดลอกภาพ ได้คำสั่งเดิมทุกตัว
#[test]
fn other_commands_are_left_alone() {
    let dir = TempDir::new("twice-plain");
    let (plain, twice) = (film(&dir, false), TempDir::new("twice-copy"));
    let both = film(&twice, true);
    let args = |words: &[&OsStr]| words.iter().map(OsString::from).collect::<Vec<_>>();
    let i = OsStr::new("-i");
    let alone = args(&[i, plain.as_os_str(), "a.png".as_ref()]);
    assert_eq!(tamed(alone.clone()), alone);
    let gone = args(&[i, "ไม่มีจริง.mkv".as_ref(), i, "a.mp4".as_ref(), i]);
    assert_eq!(tamed(gone.clone()), gone);
    let copy = args(&[
        i,
        both.as_os_str(),
        "-c".as_ref(),
        "copy".as_ref(),
        "b.mkv".as_ref(),
    ]);
    assert_eq!(tamed(copy.clone()), copy);
    // เสียงคัดลอกแต่ภาพถอด ยังต้องช่วย
    let sound = args(&[
        "-ss".as_ref(),
        "1".as_ref(),
        i,
        both.as_os_str(),
        "-c:a".as_ref(),
        "copy".as_ref(),
    ]);
    let made = tamed(sound);
    assert_eq!(made[2], "-bsf:V");
    assert_eq!(
        (made[4].as_os_str(), made[5].as_os_str()),
        (i, both.as_os_str())
    );
}

proptest! {
    /// ไฟล์เสียแบบไหนก็ไม่ล้ม
    #[test]
    fn broken_heads_never_crash(bytes in proptest::collection::vec(any::<u8>(), 0..400)) {
        let _ = labelled(&bytes);
        let segment = [&[0x18, 0x53, 0x80, 0x67, 0xFF][..], &bytes].concat();
        let _ = labelled(&segment);
    }
}
