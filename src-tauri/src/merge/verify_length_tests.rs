use super::*;
use crate::app::testkit::{TempDir, tools};

/// หนังภาพ 6 วินาที เสียงยาวตามที่สั่ง
fn film(dir: &TempDir, name: &str, sound: &str) -> PathBuf {
    let out = dir.path().join(name);
    let mut args: Vec<OsString> = [
        "-v",
        "error",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=s=320x180:r=24:d=6",
        "-f",
        "lavfi",
        "-i",
    ]
    .map(Into::into)
    .into();
    args.push(format!("sine=f=440:d={sound}").into());
    args.extend(["-c:v", "libx264", "-c:a", "flac"].map(Into::into));
    args.push(out.clone().into());
    let made = run_tool_timeout(&tools(), "ffmpeg", &args, Duration::from_secs(60)).unwrap();
    assert!(tool_succeeded("ffmpeg", &made.status), "{made:?}");
    out
}

fn check(src: &Path, made: &Path, edit: impl Fn(&mut Track)) -> Vec<String> {
    let mut tracks = probe_source(&tools(), src, true).unwrap();
    tracks.iter_mut().for_each(edit);
    let kept: Vec<&Track> = tracks.iter().collect();
    cut_short(
        &tools(),
        made,
        &kept,
        &ffprobe_json(&tools(), made).unwrap(),
        ffprobe_json(&tools(), src)
            .ok()
            .as_ref()
            .and_then(duration_of),
    )
}

/// เสียงขาดกลางเรื่องทั้งที่ทั้งไฟล์ยังยาวเท่าเดิม ต้องบอกว่าแทร็กไหน (BUGS ข้อ 1509)
#[test]
fn a_track_that_ends_early_is_named() {
    let dir = TempDir::new("verify-length");
    let (whole, short) = (film(&dir, "ครบ.mkv", "6"), film(&dir, "ขาด.mkv", "2"));
    let why = check(&whole, &short, |_| {});
    assert_eq!(why.len(), 1, "{why:?}");
    assert!(why[0].starts_with("แทร็กที่ 2 "), "{why:?}");
    assert!(check(&whole, &whole, |_| {}).is_empty());
}

/// หัวไฟล์จดความยาวผิด แต่เสียงจริงเท่ากัน ห้ามทิ้งไฟล์ใหม่ที่ดี · เลื่อนให้มาเร็วขึ้นก็ไม่ใช่ขาด
#[test]
fn a_wrong_header_or_a_delay_is_not_a_short_track() {
    let dir = TempDir::new("verify-length-ok");
    let film = film(&dir, "หนัง.mkv", "6");
    assert!(check(&film, &film, |t| t.duration = Some(900.0)).is_empty());
    let early = dir.path().join("เลื่อน.mkv");
    let args: Vec<OsString> = vec![
        "-o".into(),
        early.clone().into(),
        "--sync".into(),
        "1:-3000".into(),
        film.clone().into(),
    ];
    let made = run_tool_timeout(&tools(), "mkvmerge", &args, Duration::from_secs(60)).unwrap();
    assert!(tool_succeeded("mkvmerge", &made.status), "{made:?}");
    let moved = |t: &mut Track| {
        if t.kind == "audio" {
            t.delay = -3000;
        }
    };
    assert_eq!(check(&film, &early, moved), Vec::<String>::new());
}

/// ความยาวที่ไฟล์ใหม่ต้องมี คิดจากของที่เก็บไว้จริง (BUGS ข้อ 1526)
#[test]
fn expected_length_follows_what_is_kept() {
    let dir = TempDir::new("verify-should");
    let film = film(&dir, "หนัง.mkv", "8");
    let tracks = |edit: &dyn Fn(&mut Track)| {
        let mut all = probe_source(&tools(), &film, true).unwrap();
        all.iter_mut().filter(|t| t.kind == "audio").for_each(edit);
        all
    };
    let near =
        |got: Option<f64>, want: f64| assert!((got.unwrap() - want).abs() < 0.1, "{got:?} {want}");
    near(should_last(&tracks(&|_| {}), Some(8.0)), 8.0);
    near(should_last(&tracks(&|t| t.keep = false), Some(8.0)), 6.0);
    near(should_last(&tracks(&|t| t.delay = -1000), Some(8.0)), 7.0);
    // ไม่รู้ความยาวรายแทร็ก และมีของถูกเอาออก บอกไม่ได้
    let blind = tracks(&|t| (t.keep, t.duration) = (true, None));
    assert_eq!(
        should_last(&blind, Some(8.0)),
        Some(8.0),
        "ไม่ได้เปลี่ยนอะไร ใช้ทั้งไฟล์ได้"
    );
    let blind = tracks(&|t| (t.delay, t.duration) = (-1000, None));
    assert_eq!(should_last(&blind, Some(8.0)), None);
}

/// ไฟล์อัดจากทีวีเวลาเริ่มที่ 1000 วินาที ไฟล์ใหม่เริ่มที่ศูนย์ ครบแล้วต้องผ่าน ขาดจริงต้องยังบอก (BUGS ข้อ 1526)
#[test]
fn a_film_that_starts_late_is_measured_from_its_start() {
    let dir = TempDir::new("verify-length-late");
    let late = |name: &str, film: &Path| {
        let out = dir.path().join(name);
        let args: Vec<OsString> = [
            &["-v", "error", "-y", "-i"].map(OsString::from)[..],
            &[film.into()],
            &["-map", "0", "-c:v", "copy", "-c:a", "mp2"].map(OsString::from)[..],
            &["-output_ts_offset", "1000"].map(OsString::from)[..],
            &[out.clone().into()],
        ]
        .concat();
        let made = run_tool_timeout(&tools(), "ffmpeg", &args, Duration::from_secs(60)).unwrap();
        assert!(tool_succeeded("ffmpeg", &made.status), "{made:?}");
        out
    };
    let (whole, short) = (film(&dir, "ครบ.mkv", "6"), film(&dir, "ขาด.mkv", "2"));
    // หัวไฟล์ที่เวลากระโดดบอกความยาวเกินจริง จึงต้องดูเวลาจบจริง
    let doubtful = |t: &mut Track| t.duration = Some(900.0);
    for name in ["ทีวี.ts", "เริ่มช้า.mkv"] {
        let source = late(name, &whole);
        assert!(
            start_time(&tools(), &source).is_some_and(|s| s > 900.0),
            "{name}"
        );
        let remade = dir.path().join(format!("{name} ใหม่.mkv"));
        let args: Vec<OsString> = vec!["-o".into(), remade.clone().into(), source.clone().into()];
        let made = run_tool_timeout(&tools(), "mkvmerge", &args, Duration::from_secs(60)).unwrap();
        assert!(tool_succeeded("mkvmerge", &made.status), "{made:?}");
        assert_eq!(
            check(&source, &remade, doubtful),
            Vec::<String>::new(),
            "{name}"
        );
        let why = check(&source, &short, |_| {});
        assert_eq!(why.len(), 1, "{name} {why:?}");
    }
}

/// ต้นทางที่ไม่ได้จดความยาวรายแทร็ก เสียงที่ขาดก็ต้องเห็น เดิมข้ามเงียบ (BUGS ข้อ 1534)
#[test]
fn a_source_without_track_lengths_is_still_checked() {
    let dir = TempDir::new("verify-length-blind");
    let (whole, short) = (film(&dir, "ครบ.mkv", "6"), film(&dir, "ขาด.mkv", "2"));
    let blind = |t: &mut Track| t.duration = None;
    let why = check(&whole, &short, blind);
    assert_eq!(why.len(), 1, "{why:?}");
    assert!(why[0].starts_with("แทร็กที่ 2 "), "{why:?}");
    // เสียงที่สั้นมาตั้งแต่ต้นทางไม่ใช่ขาด
    assert!(check(&short, &short, blind).is_empty());
}
