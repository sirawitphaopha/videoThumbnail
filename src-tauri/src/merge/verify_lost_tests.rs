//! ตัวตรวจต้องเห็นบทที่หาย ซับที่ขาด และดีเลย์ที่ไม่ติด และต้องไม่ฟ้องไฟล์ที่ครบ (BUGS ข้อ 1534)
use super::*;
use crate::app::testkit::{TempDir, tools};

fn run(tool: &str, args: &[OsString]) {
    let r = run_tool_timeout(&tools(), tool, args, Duration::from_secs(60)).unwrap();
    assert!(tool_succeeded(tool, &r.status), "{tool} {r:?}");
}

fn words(s: &str) -> Vec<OsString> {
    s.split(' ').map(OsString::from).collect()
}

fn srt(lines: usize) -> String {
    let line = |i: usize| {
        format!(
            "{}\n00:00:{i:02},000 --> 00:00:{i:02},900\nบรรทัด {i}\n\n",
            i + 1
        )
    };
    (0..lines).map(line).collect()
}

/// หนัง 30 วินาที สามบท ซับ 20 บรรทัด
fn film(dir: &TempDir) -> PathBuf {
    let (sub, chap) = (dir.path().join("ซับ.srt"), dir.path().join("บท.txt"));
    std::fs::write(&sub, srt(20)).unwrap();
    let chapter = |i: u32| {
        format!(
            "[CHAPTER]\nTIMEBASE=1/1\nSTART={}\nEND={}\ntitle=บท {i}\n",
            i * 10,
            i * 10 + 10
        )
    };
    std::fs::write(
        &chap,
        format!(";FFMETADATA1\n{}{}{}", chapter(0), chapter(1), chapter(2)),
    )
    .unwrap();
    let plain = dir.path().join("ภาพ.mkv");
    let mut args = words(
        "-v error -y -f lavfi -i testsrc2=s=320x180:r=24:d=30 -f lavfi -i sine=f=440:d=30 -i",
    );
    args.push(chap.into());
    args.extend(words(
        "-map 0 -map 1 -map_metadata 2 -map_chapters 2 -c:v libx264 -c:a flac",
    ));
    args.push(plain.clone().into());
    run("ffmpeg", &args);
    let out = dir.path().join("หนัง.mkv");
    run(
        "mkvmerge",
        &["-o".into(), out.clone().into(), plain.into(), sub.into()],
    );
    out
}

fn asked(movie: &Path, edit: impl Fn(&mut Track)) -> MergeReq {
    let mut tracks = probe_source(&tools(), movie, true).unwrap();
    tracks.iter_mut().for_each(edit);
    MergeReq {
        movie: movie.to_string_lossy().to_string(),
        tracks,
        covers: CoverPlan::default(),
        output: Output::Mkv,
        original: Original::Keep,
        check_source: false,
        check_output: true,
        fonts: vec![],
        chapters: None,
    }
}

fn said(file: &Path, req: &MergeReq) -> Vec<String> {
    lost(&tools(), file, req, &req.tracks)
}

fn remux(dir: &TempDir, name: &str, options: &str, movie: &Path) -> PathBuf {
    let out = dir.path().join(name);
    let mut args: Vec<OsString> = vec!["-o".into(), out.clone().into()];
    args.extend(words(options).into_iter().filter(|w| !w.is_empty()));
    args.push(movie.into());
    run("mkvmerge", &args);
    out
}

#[test]
fn a_complete_file_has_nothing_to_say() {
    let dir = TempDir::new("lost-none");
    let movie = film(&dir);
    let whole = remux(&dir, "ครบ.mkv", "", &movie);
    assert_eq!(said(&whole, &asked(&movie, |_| {})), Vec::<String>::new());
    let late = remux(&dir, "เลื่อน.mkv", "--sync 1:5000", &movie);
    let req = asked(&movie, |t| {
        t.delay = if t.kind == "audio" { 5000 } else { 0 }
    });
    assert_eq!(said(&late, &req), Vec::<String>::new());
    // จำนวนบรรทัดที่จดไว้ค้างจากไฟล์ก่อนตัด ไม่ใช่เหตุให้ลบไฟล์ใหม่
    let stale = asked(&movie, |t| t.frames = Some(9000));
    assert_eq!(said(&whole, &stale), Vec::<String>::new());
}

#[test]
fn missing_chapters_are_counted() {
    let dir = TempDir::new("lost-chapters");
    let movie = film(&dir);
    let bare = remux(&dir, "ไม่มีบท.mkv", "--no-chapters", &movie);
    let mut req = asked(&movie, |_| {});
    assert_eq!(said(&bare, &req), ["บทของหนังมี 0 บท ต้องมี 3 บท"]);
    // สั่งเอาบทออกเอง ไม่ใช่หาย
    req.chapters = Some(vec![]);
    assert_eq!(said(&bare, &req), Vec::<String>::new());
}

#[test]
fn a_subtitle_cut_in_half_is_named() {
    let dir = TempDir::new("lost-subs");
    let movie = film(&dir);
    let half = dir.path().join("ครึ่ง.srt");
    std::fs::write(&half, srt(10)).unwrap();
    let out = dir.path().join("ขาด.mkv");
    run(
        "mkvmerge",
        &[
            "-o".into(),
            out.clone().into(),
            "-S".into(),
            movie.clone().into(),
            half.into(),
        ],
    );
    let why = said(&out, &asked(&movie, |_| {}));
    assert_eq!(why, ["แทร็กที่ 3 ซับมี 10 บรรทัด ต้นทางมี 20 บรรทัด"]);
}

#[test]
fn a_delay_that_did_not_take_is_named() {
    let dir = TempDir::new("lost-delay");
    let movie = film(&dir);
    let same = remux(&dir, "ไม่เลื่อน.mkv", "", &movie);
    let req = asked(&movie, |t| {
        t.delay = if t.kind == "audio" { 5000 } else { 0 }
    });
    let why = said(&same, &req);
    assert_eq!(why.len(), 1, "{why:?}");
    assert!(
        why[0].starts_with("แทร็กที่ 2 เสียง") && why[0].contains("5.00"),
        "{why:?}"
    );
}
