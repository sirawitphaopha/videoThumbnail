//! แปลงจริงด้วย exe จริงทุกตัว เทียบกับที่ ffmpeg ที่แนบทำ (BUGS ข้อ 1154)
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use super::super::source::SourceInfo;
use super::super::spec::EncodeJob;
use super::super::testkit::{PATIENCE, clip, ffmpeg, full, hdr10, job, listing, made, run};
use super::super::timing::{self, Rational};
use super::testkit::{ALL, enlist, real, uneven, with};
use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::run_tool_timeout;

/// ตัวจริงที่ลงรายชื่อแล้ว รุ่นตรงกับไฟล์
pub(crate) fn listed(i: usize) -> Option<EncoderExe> {
    let (codec, path, name, adds) = ALL[i];
    let path = real(path)?;
    // ถามรุ่นครั้งเดียวทั้งชุดเทส
    static VERSIONS: [OnceLock<String>; ALL.len()] = [const { OnceLock::new() }; ALL.len()];
    let version = VERSIONS[i].get_or_init(|| {
        let who = testkit::around(&|| false, |cx| probe::version(&path, cx));
        who.unwrap().2
    });
    let mut exe = enlist(codec, &path, name, adds);
    KNOWN.lock_or_recover().retain(|e| e.id != exe.id);
    exe.version.clone_from(version);
    KNOWN.lock_or_recover().push(exe.clone());
    Some(exe)
}

/// เวลาแสดงของทุกเฟรมในไฟล์
fn times(path: &str) -> Vec<f64> {
    let args = timing::shown_args(Path::new(path), "%+999999");
    let out = run_tool_timeout(&tools(), "ffprobe", &args, PATIENCE).unwrap();
    let text = String::from_utf8_lossy(&out.stdout).to_string();
    let mut all: Vec<f64> = text
        .lines()
        .filter_map(|l| l.trim_end_matches(',').parse().ok())
        .collect();
    all.sort_by(f64::total_cmp);
    all
}

fn same_times(a: &[f64], b: &[f64], slack: f64) -> bool {
    a.len() == b.len() && a.iter().zip(b).all(|(a, b)| (a - b).abs() <= slack)
}

/// สิ่งที่ผู้ดูรู้สึกได้ ต้องไม่ขึ้นกับว่าใช้ตัวไหน
fn looks(s: &SourceInfo) -> [String; 9] {
    let v = &s.video;
    [
        &v.codec,
        &v.pix_fmt,
        &v.primaries,
        &v.transfer,
        &v.matrix,
        &v.range,
        &v.sar,
        &v.mastering,
        &v.max_cll,
    ]
    .map(Clone::clone)
}

/// 🔴 ป้ายสี ข้อมูลจอ HDR10 จำนวนเฟรม และเวลาของทุกเฟรม ต้องเหมือนที่ตัวที่แนบทำ ทุกตัว ทั้ง MKV และ MP4
#[test]
fn every_encoder_gives_what_the_bundled_one_gives() {
    let dir = TempDir::new("venc-exe-same");
    let src = hdr10(dir.path());
    for i in 0..ALL.len() {
        let Some(exe) = listed(i) else { continue };
        for container in ["mkv", "mp4"] {
            let plain = job(&src, dir.path(), &exe.codec, container);
            let (bundled, want) = made(&plain);
            let (own, got) = made(&with(&plain, &exe));
            let case = format!("{} {container}", exe.name);
            assert_eq!(own.encoder, exe.title(), "{case}");
            assert_eq!((own.frames, bundled.frames), (24, 24), "{case}");
            let mut want = looks(&want);
            if exe.codec == "aom" || exe.codec == "rav1e" {
                // ตัวที่แนบของสองตัวนี้ไม่ได้ใส่ข้อมูลจอ ตัวต้นฉบับใส่ให้ครบ
                let film = made(&job(&src, dir.path(), "x265", "mkv")).1;
                want[7..].clone_from_slice(&looks(&film)[7..]);
            }
            assert_eq!(looks(&got), want, "{case}");
            assert_eq!(got.video.rate, Rational { num: 24, den: 1 }, "{case}");
            let (a, b) = (times(&own.path), times(&bundled.path));
            assert!(same_times(&a, &b, 1e-6), "{case}\n{a:?}\n{b:?}");
        }
    }
}

/// 🔴 23.976 ต้องไม่กลายเป็น 23.810 และ MP4 ต้องห่างเท่ากันทุกเฟรม
#[test]
fn the_film_rate_survives_the_pipe() {
    let dir = TempDir::new("venc-exe-rate");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    for i in [0, 3, 4] {
        let Some(exe) = listed(i) else { continue };
        for container in ["mkv", "mp4"] {
            let (r, got) = made(&with(&job(&src, dir.path(), &exe.codec, container), &exe));
            let case = format!("{} {container}", exe.name);
            let film = Rational {
                num: 24_000,
                den: 1001,
            };
            assert_eq!((r.frames, got.video.rate), (48, film), "{case}");
            assert!((got.video.avg_fps - film.fps()).abs() < 0.001, "{case}");
            if container == "mp4" {
                let at = times(&r.path);
                let step = 1.0 / film.fps();
                let even: Vec<f64> = (0..48).map(|n| f64::from(n) * step).collect();
                assert!(same_times(&at, &even, 2e-6), "{case} {at:?}");
            }
        }
    }
}

/// ไฟล์อัดทีวีที่เฟรมขาดเป็นช่วง ครึ่งแรกหายเฟรมเว้นเฟรม ที่เหลือยังลงช่องเดิม
fn gappy(dir: &Path) -> PathBuf {
    let out = dir.join("gaps.mp4");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=30:d=2 -vf select='if(lt(t,1),not(mod(n,2)),1)' -fps_mode passthrough -enc_time_base 1/90000 -c:v libx264 -preset ultrafast",
        &[],
        &out,
    );
    out
}

/// 🔴 เฟรมเรตแปรผัน ท่อไม่มีเวลาของเฟรม ไม่จดแยกแล้วทั้งเรื่องเดินเท่ากันหมด ภาพเร็วช้าไม่ตรงเสียง
#[test]
fn uneven_frames_keep_their_own_times() {
    let dir = TempDir::new("venc-exe-vfr");
    for (src, frames) in [(gappy(dir.path()), 45), (uneven(dir.path(), "vfr.mp4"), 60)] {
        let want = times(&src.to_string_lossy());
        assert_eq!(want.len(), frames);
        for i in [1, 2, 5, 6, 7] {
            let Some(exe) = listed(i) else { continue };
            for (container, slack) in [("mkv", 0.00051), ("mp4", 0.00001)] {
                let (r, _) = made(&with(&job(&src, dir.path(), &exe.codec, container), &exe));
                let got = times(&r.path);
                assert!(
                    same_times(&got, &want, slack),
                    "{} {container}\n{got:?}\n{want:?}",
                    exe.name
                );
            }
        }
    }
}

/// 🔴 ภาพเริ่มช้ากว่าเสียงครึ่งวินาที ไม่คืนเวลาเริ่มแล้วภาพมาก่อนเสียงทั้งเรื่อง · เสียง ซับ บท ปก ฟอนต์ มาครบด้วยขั้นรวมเดิม
#[test]
fn a_late_picture_stays_late() {
    let dir = TempDir::new("venc-exe-late");
    let src = full(dir.path(), "หนัง 漢字.mkv", 0.5);
    for i in [2, 4, 6] {
        let Some(exe) = listed(i) else { continue };
        for container in ["mkv", "mp4"] {
            let (r, got) = made(&with(&job(&src, dir.path(), &exe.codec, container), &exe));
            let first = times(&r.path)[0];
            let sound = got.audio[0].start;
            assert!(
                (first - sound - 0.5).abs() < 0.03,
                "{} {container} ภาพ {first} เสียง {sound}",
                exe.name
            );
            assert_eq!((got.audio.len(), got.subs.len()), (2, 2));
            assert_eq!(got.chapters, 2);
        }
    }
}

/// ตัดช่วงแล้วได้เฟรมเดียวกับที่ตัวที่แนบตัด
#[test]
fn a_cut_starts_on_the_same_frame() {
    let dir = TempDir::new("venc-exe-cut");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    let Some(exe) = listed(0) else { return };
    let mut plain = job(&src, dir.path(), "x264", "mkv");
    plain.spec.video.rate.mode = "lossless".into();
    plain.cut = Some([0.5, 1.5]);
    let (bundled, _) = made(&plain);
    let (own, _) = made(&with(&plain, &exe));
    let hashes = |p: &str| super::super::testkit::frame_hashes(Path::new(p));
    assert_eq!(hashes(&own.path), hashes(&bundled.path));
    assert_eq!(own.frames, 24);
}

/// ทำหลายรอบครบเฟรม ได้บิตเรตใกล้ที่ขอ และไม่เหลือไฟล์สถิติ
#[test]
fn several_passes_work_with_every_encoder() {
    let dir = TempDir::new("venc-exe-pass");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    let out = dir.path().join("ผล");
    for (i, passes) in [(0, 3), (3, 3), (4, 2), (5, 2), (6, 2)] {
        let Some(exe) = listed(i) else { continue };
        let mut j = with(&job(&src, &out, &exe.codec, "mkv"), &exe);
        let rate = &mut j.spec.video.rate;
        (rate.mode, rate.kbps, rate.passes) = ("bitrate".into(), 400, passes);
        let (r, _) = made(&j);
        assert_eq!(r.frames, 48, "{}", exe.name);
        let piped = r.commands.iter().filter(|c| c.contains(" | ")).count();
        assert_eq!(piped, usize::from(passes), "{:?}", r.commands);
        std::fs::remove_file(&r.path).unwrap();
        assert_eq!(listing(&out), Vec::<String>::new(), "{}", exe.name);
    }
}

/// ตั้งขนาดไฟล์ใช้ตัวต้นฉบับได้ รวมการลดบิตเรตแล้วทำรอบสุดท้ายใหม่
#[test]
fn a_size_limit_is_respected() {
    let dir = TempDir::new("venc-exe-size");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    let Some(exe) = listed(3) else { return };
    let mut j = with(&job(&src, dir.path(), "x265", "mp4"), &exe);
    (j.spec.video.rate.mode, j.spec.video.rate.size_mb) = ("size".into(), 0.4);
    let (r, _) = made(&j);
    assert!(r.size <= 400_000, "{} ไบต์", r.size);
    assert_eq!(r.frames, 48);
}

/// ค่าที่มีเฉพาะตัวต้นฉบับมีผลจริง · qpfile บังคับเฟรม 10 เป็นเฟรมหลัก และเฟรมหลักตรงต้นบทใช้ทางเดียวกัน
#[test]
fn values_ffmpeg_cannot_pass_take_effect() {
    let dir = TempDir::new("venc-exe-qpfile");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    let film = full(dir.path(), "บท.mkv", 0.0);
    let file = dir.path().join("จุด.txt");
    std::fs::write(&file, "10 I\n").unwrap();
    let keys = |path: &str| -> Vec<f64> {
        let args = [
            "-v",
            "error",
            "-select_streams",
            "V:0",
            "-skip_frame",
            "nokey",
            "-show_entries",
            "frame=pts_time",
            "-of",
            "csv=p=0",
            path,
        ];
        let out = run_tool_timeout(&tools(), "ffprobe", args, PATIENCE).unwrap();
        let text = String::from_utf8_lossy(&out.stdout).to_string();
        let numbers = text
            .lines()
            .filter_map(|l| l.split(',').next()?.parse().ok());
        numbers.collect()
    };
    for i in [0, 3] {
        let Some(exe) = listed(i) else { continue };
        let mut j = with(&job(&src, dir.path(), &exe.codec, "mkv"), &exe);
        let set = ("qpfile".into(), file.to_string_lossy().to_string());
        j.spec.video.params.extend([set]);
        let at = keys(&made(&j).0.path);
        assert!(at.iter().any(|t| (t - 0.417).abs() < 0.002), "{at:?}");
    }
    for i in [1, 2, 4] {
        let Some(exe) = listed(i) else { continue };
        let mut j = with(&job(&film, dir.path(), &exe.codec, "mkv"), &exe);
        j.spec.video.keys_at_chapters = true;
        let at = keys(&made(&j).0.path);
        // บทสองเริ่มที่ 1.0 เฟรมแรกที่ไม่ก่อนนั้นอยู่ที่ 1.001
        assert!(
            at.iter().any(|t| (t - 1.001).abs() < 0.002),
            "{} {at:?}",
            exe.name
        );
    }
}

/// ค่าที่ mod เพิ่มเองส่งถึงตัวมันจริง ภาพที่ได้ต่างจากไม่ใส่
#[test]
fn values_a_mod_adds_change_the_picture() {
    let dir = TempDir::new("venc-exe-mod");
    let src = clip(dir.path(), "a.mkv", "yuv420p10le");
    let Some(exe) = listed(3) else { return };
    let mut j = with(&job(&src, dir.path(), "x265", "mkv"), &exe);
    let set = |j: &mut EncodeJob, name: &str, value: &str| {
        j.spec.video.params.insert(name.into(), value.into());
    };
    set(&mut j, "aq-mode", "3");
    // ultrafast ปิดไว้ที่ 0 ค่าของ mod จะไม่มีอะไรให้คูณ
    set(&mut j, "aq-strength", "1");
    let before = made(&j).0.size;
    set(&mut j, "aq-bias-strength", "3");
    let r = made(&j).0;
    assert!(
        r.commands
            .iter()
            .any(|c| c.contains("--aq-bias-strength 3")),
        "{:?}",
        r.commands
    );
    assert_ne!(r.size, before);
}

/// ภาพจุดไม่เป็นสี่เหลี่ยมจัตุรัสกับสีเต็ม รูปร่างกับสีต้องอยู่ครบ
#[test]
fn shape_and_full_color_survive() {
    let dir = TempDir::new("venc-exe-shape");
    let dvd = dir.path().join("dvd.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=720x480:r=30000/1001:d=0.5 -vf setsar=32/27 -c:v ffv1",
        &[],
        &dvd,
    );
    for i in [1, 2, 4, 6, 7] {
        let Some(exe) = listed(i) else { continue };
        for container in ["mkv", "mp4"] {
            let (_, got) = made(&with(&job(&dvd, dir.path(), &exe.codec, container), &exe));
            assert_eq!(got.video.sar, "32:27", "{} {container}", exe.name);
        }
    }
    let rich = clip(dir.path(), "444.mkv", "yuv444p10le");
    for i in [0, 3, 6, 7] {
        let Some(exe) = listed(i) else { continue };
        let (_, got) = made(&with(&job(&rich, dir.path(), &exe.codec, "mkv"), &exe));
        assert_eq!(got.video.pix_fmt, "yuv444p10le", "{}", exe.name);
    }
}

/// กล่องอื่นที่ x264 ลงได้ และวิดีโอล้วน
#[test]
fn every_box_the_encoder_fits_in_works() {
    let dir = TempDir::new("venc-exe-box");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    for (i, boxes) in [
        (0, &["mov", "ts", "m2ts", "avi", "mxf", "raw"][..]),
        (3, &["mov", "ts", "m2ts", "raw"][..]),
        (4, &["webm", "raw"][..]),
    ] {
        let Some(exe) = listed(i) else { continue };
        for container in boxes {
            let mut j = with(&job(&src, dir.path(), &exe.codec, container), &exe);
            // เสียงของคลิปเป็น FLAC บางกล่องใส่ไม่ได้
            j.spec.audio.mode = "none".into();
            let r = run(&j)
                .unwrap_or_else(|p| panic!("{} {container} {} {:?}", exe.name, p.title, p.detail));
            assert_eq!(r.frames, 48, "{} {container}", exe.name);
        }
    }
}
