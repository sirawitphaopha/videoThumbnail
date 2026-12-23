use std::path::Path;
use std::time::Duration;

use crate::app::testkit::{TempDir, tools};
use crate::app::tools::run_tool_timeout;
use crate::vencode::testkit::*;

/// เงียบสองวินาทีแรกแล้วมีเสียงจนจบ รู้ได้ว่าเสียงเลื่อนไปเท่าไหร่
const FILM: &str = "-f lavfi -i testsrc2=s=192x108:r=24:d=6 -f lavfi -i aevalsrc=gte(t\\,2)*0.5*sin(2*PI*440*t):d=6:s=48000 -c:v libx264 -g 48 -bf 2";

fn said(tool: &str, args: &str, file: &Path) -> String {
    let args = args.split(' ').map(|a| {
        if a == "@" {
            file.as_os_str().to_owned()
        } else {
            a.into()
        }
    });
    let out = run_tool_timeout(&tools(), tool, args, Duration::from_secs(60)).unwrap();
    format!(
        "{}{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    )
}

/// วินาทีที่เสียงเริ่มดัง
fn tone_at(file: &Path) -> f64 {
    let log = said(
        "ffmpeg",
        "-hide_banner -i @ -map 0:a:0 -af silencedetect=n=-30dB:d=0.05 -f null -",
        file,
    );
    let (_, after) = log.split_once("silence_end: ").unwrap_or(("", "-1 "));
    after.split(' ').next().unwrap().trim().parse().unwrap()
}

/// วินาทีที่เสียงจบ
fn sound_ends(file: &Path) -> f64 {
    let list = said(
        "ffprobe",
        "-v error -select_streams a:0 -show_entries packet=pts_time,duration_time -of csv=p=0 @",
        file,
    );
    let last = list.lines().rfind(|l| l.contains(',')).unwrap_or("0,0");
    last.split(',')
        .filter_map(|x| x.trim().parse::<f64>().ok())
        .sum()
}

/// ตัดช่วงแล้วเสียงอยู่ครบตั้งแต่ต้นจนท้ายช่วงและตรงกับภาพ เคยหายหนึ่งวินาทีสุดท้าย ช่วงสั้นหายทั้งหมด (BUGS ข้อ 1137)
#[test]
fn the_sound_of_a_cut_is_all_there() {
    let dir = TempDir::new("venc-cut-sound");
    for (name, codec) in [
        ("ก.mkv", "aac"),
        ("ข.ts", "aac"),
        ("ค.mp4", "aac"),
        ("ง.mkv", "flac"),
        ("จ.m2ts", "ac3"),
    ] {
        let src = dir.path().join(name);
        ffmpeg(&format!("{FILM} -c:a {codec}"), &[], &src);
        for (from, to) in [(1.5, 3.2), (0.3, 2.7), (1.9, 2.4)] {
            for (mode, container) in [("copy", "mkv"), ("convert", "mkv"), ("copy", "mp4")] {
                if container == "mp4" && codec == "flac" {
                    continue;
                }
                let mut j = job(&src, dir.path(), "x264", container);
                j.name = format!("{codec} {from} {mode}");
                j.cut = Some([from, to]);
                j.spec.audio.mode = mode.into();
                if mode == "convert" {
                    j.spec.audio.spec = aac(128);
                }
                let (r, _) = made(&j);
                let (new, what) = (
                    Path::new(&r.path),
                    format!("{name} {from} ถึง {to} {mode} {container}"),
                );
                let (tone, end) = (tone_at(new), sound_ends(new));
                assert!((tone - (2.0 - from)).abs() < 0.07, "{what} เสียงดังที่ {tone}");
                assert!((end - (to - from)).abs() < 0.07, "{what} เสียงจบที่ {end}");
            }
        }
    }
}
