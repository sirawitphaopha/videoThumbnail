use std::ffi::OsString;
use std::path::PathBuf;
use std::time::Duration;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::scene::testkit::ffmpeg;

const LINES: [(f64, f64, &str); 4] = [
    (0.5, 1.25, "ไปทะเล กันไหม"),
    (1.3, 2.0, "Don't look back"),
    (2.0, 2.9, "ประโยคที่สาม\nสองบรรทัด"),
    (2.95, 3.0, "ท้ายเรื่อง"),
];

fn srt(lines: &[(f64, f64, &str)]) -> String {
    let clock = |s: f64| format!("00:00:{s:06.3}").replace('.', ",");
    let line = |(n, (a, b, text)): (usize, &(f64, f64, &str))| {
        format!("{}\n{} --> {}\n{text}\n\n", n + 1, clock(*a), clock(*b))
    };
    lines.iter().enumerate().map(line).collect()
}

fn mkvmerge(args: &[OsString]) {
    let made = run_tool_timeout(&tools(), "mkvmerge", args, Duration::from_secs(60)).unwrap();
    let said = String::from_utf8_lossy(&made.stdout).to_string();
    assert!(tool_succeeded("mkvmerge", &made.status), "{said}");
}

/// หนังสามวินาทีมีภาพกับเสียง ก้อนละราวครึ่งวินาที แล้วรวมซับด้วย mkvmerge
fn film(dir: &TempDir, name: &str, options: &[&str], subs: &[(&str, &str)]) -> PathBuf {
    let bare = dir.path().join("เปล่า.mkv");
    if !bare.exists() {
        ffmpeg(
            "-f lavfi -i testsrc2=s=320x180:r=24:d=3 -f lavfi -i sine=d=3 -c:v libx264 -g 12 -c:a aac",
            &bare,
        );
    }
    let out = dir.path().join(name);
    let mut args: Vec<OsString> = vec!["-o".into(), out.clone().into()];
    args.extend(["--cluster-length".into(), "500ms".into()]);
    args.extend(options.iter().map(OsString::from));
    args.push(bare.into());
    for (n, (ext, text)) in subs.iter().enumerate() {
        let file = dir.path().join(format!("{name}.{n}.{ext}"));
        std::fs::write(&file, text).unwrap();
        args.extend(["--sub-charset".into(), "0:UTF-8".into(), file.into()]);
    }
    mkvmerge(&args);
    out
}

fn want(nth: usize, count: Option<usize>) -> Want {
    Want { nth, count }
}

fn plain(said: &[Said]) -> Vec<(f64, f64, String)> {
    let round = |s: f64| (s * 1000.0).round() / 1000.0;
    let text = |s: &Said| String::from_utf8(s.text.clone()).unwrap().replace('\r', "");
    said.iter()
        .map(|s| (round(s.from), round(s.to), text(s)))
        .collect()
}

fn wrote() -> Vec<(f64, f64, String)> {
    LINES
        .iter()
        .map(|(a, b, t)| (*a, *b, t.to_string()))
        .collect()
}

/// อ่านด้วยสารบัญได้ไหม ไม่ได้คือ None
fn jumped(film: &Path, wants: &[Want]) -> Option<Vec<usize>> {
    let mut mkv = Mkv::open(film, wants).unwrap();
    let found = mkv.jump(wants).unwrap();
    found.map(|all| all.iter().map(Vec::len).collect())
}

#[test]
fn reads_every_line_from_the_index_and_from_the_whole_file() {
    let dir = TempDir::new("find-mkv");
    let film = film(&dir, "ครบ.mkv", &[], &[("srt", &srt(&LINES))]);
    assert_eq!(
        jumped(&film, &[want(0, Some(4))]),
        Some(vec![4]),
        "ป้ายบอกครบ"
    );
    assert_eq!(
        jumped(&film, &[want(0, None)]),
        Some(vec![4]),
        "ไม่มีป้าย ดูจากก้อนตัวอย่าง"
    );
    assert_eq!(jumped(&film, &[want(0, Some(5))]), None, "สารบัญไม่ครบตามป้าย");
    for count in [Some(4), None, Some(5)] {
        assert_eq!(plain(&read(&film, &[want(0, count)]).unwrap()[0]), wrote());
    }
}

#[test]
fn a_file_without_an_index_is_walked() {
    let dir = TempDir::new("find-mkv-bare");
    let film = film(
        &dir,
        "ไม่มีสารบัญ.mkv",
        &["--no-cues"],
        &[("srt", &srt(&LINES))],
    );
    assert_eq!(jumped(&film, &[want(0, Some(4))]), None);
    assert_eq!(
        plain(&read(&film, &[want(0, Some(4))]).unwrap()[0]),
        wrote()
    );
}

/// สารบัญที่จดซับแค่บางประโยค เชื่อแล้วประโยคหายโดยไม่มีใครรู้
#[test]
fn an_index_that_skips_lines_is_not_trusted() {
    let dir = TempDir::new("find-mkv-part");
    let close = [(1.1, 1.15, "หนึ่ง"), (1.2, 1.25, "สอง"), (2.6, 2.7, "สาม")];
    let film = film(&dir, "ขาด.mkv", &[], &[("srt", &srt(&close))]);
    let mut mkv = Mkv::open(&film, &[want(0, None)]).unwrap();
    let mut spots = mkv.spots[0].clone().unwrap();
    assert_eq!(
        spots[0].cluster, spots[1].cluster,
        "สองประโยคแรกอยู่ก้อนเดียวกัน"
    );
    assert!(mkv.sampled(0, &spots).unwrap());
    spots.remove(1);
    assert!(!mkv.sampled(0, &spots).unwrap());
}

#[test]
fn several_tracks_keep_their_own_lines() {
    let dir = TempDir::new("find-mkv-many");
    let ass = "[Script Info]\nScriptType: v4.00+\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize\nStyle: Default,Tahoma,60\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,{\\an8}海、\\N冷たい\n";
    let film = film(
        &dir,
        "หลายแทร็ก.mkv",
        &[],
        &[("srt", &srt(&LINES)), ("ass", ass)],
    );
    let all = read(&film, &[want(1, Some(1)), want(0, Some(4))]).unwrap();
    assert_eq!(
        plain(&all[0]),
        [(1.0, 2.0, "{\\an8}海、\\N冷たい".to_string())]
    );
    assert_eq!(plain(&all[1]), wrote());
    assert!(read(&film, &[want(2, None)]).is_err(), "ไม่มีแทร็กที่สาม");
}

#[test]
fn packed_lines_are_unpacked() {
    let dir = TempDir::new("find-mkv-zlib");
    let bare = film(&dir, "ปกติ.mkv", &[], &[("srt", &srt(&LINES))]);
    let out = dir.path().join("บีบ.mkv");
    // แทร็ก 2 คือซับ
    mkvmerge(&[
        "-o".into(),
        out.clone().into(),
        "--compression".into(),
        "2:zlib".into(),
        bare.into(),
    ]);
    assert_eq!(plain(&read(&out, &[want(0, Some(4))]).unwrap()[0]), wrote());
}

/// ไบต์ต้นที่ซ้ำกันทุกประโยคถูกตัดออก ต้องต่อคืนก่อนแกะช่องของ ASS
#[test]
fn a_stripped_head_is_put_back() {
    let part = |id: &[u8], body: &[u8]| [id, &[0x80 | body.len() as u8], body].concat();
    let how = [
        part(&[0x42, 0x54], &[3]),
        part(&[0x42, 0x55], b"0,0,Default,"),
    ]
    .concat();
    let coding = part(&[0x62, 0x40], &part(&[0x50, 0x34], &how));
    let entry = [
        part(&[0xD7], &[3]),
        part(&[0x83], &[0x11]),
        part(&[0x86], b"S_TEXT/ASS"),
        part(&[0x6D, 0x80], &coding),
    ];
    let tracks = part(&[0xAE], &entry.concat());
    let track = Track::pick(&tracks, &[want(0, None)]).unwrap().remove(0);
    assert_eq!(track.number, 3);
    let text = track
        .unpack(b",0,0,0,,\xe0\xb9\x84\xe0\xb8\x9b, go".to_vec())
        .unwrap();
    assert_eq!(String::from_utf8(text).unwrap(), "ไป, go");
}

/// ก้อนเล็กที่แตกออกมาใหญ่มาก ต้องเป็นข้อผิดพลาด ไม่ตัดท้ายเงียบ ๆ
#[test]
fn a_line_that_unpacks_to_megabytes_is_refused() {
    use std::io::Write;
    let track = Track::pick(
        &[
            0xAE, 0x99, 0xD7, 0x81, 1, 0x83, 0x81, 0x11, 0x86, 0x8B, b'S', b'_', b'T', b'E', b'X',
            b'T', b'/', b'U', b'T', b'F', b'8', 0x6D, 0x80, 0x83, 0x62, 0x40, 0x80,
        ],
        &[want(0, None)],
    );
    let track = track.unwrap().remove(0);
    let pack = |size: usize| {
        let mut to = flate2::write::ZlibEncoder::new(vec![], flate2::Compression::fast());
        to.write_all(&vec![b'a'; size]).unwrap();
        to.finish().unwrap()
    };
    assert_eq!(track.unpack(pack(4 << 20)).unwrap().len(), 4 << 20);
    assert!(track.unpack(pack((4 << 20) + 1)).is_err());
}

/// ffmpeg เขียนคนละแบบกับ mkvmerge และไม่มีป้ายจำนวนประโยค
#[test]
fn files_from_ffmpeg_work_too() {
    let dir = TempDir::new("find-mkv-ff");
    let film = crate::app::testkit::movie(dir.path(), "จาก ffmpeg.mkv");
    let said = plain(&read(&film, &[want(0, None)]).unwrap()[0]);
    assert_eq!(said, [(0.2, 1.5, "สวัสดี".to_string())]);
}

#[test]
fn broken_files_are_errors_not_panics() {
    let dir = TempDir::new("find-mkv-broken");
    let film = film(&dir, "ดี.mkv", &[], &[("srt", &srt(&LINES))]);
    let whole = std::fs::read(&film).unwrap();
    let broken = dir.path().join("เสีย.mkv");
    for cut in [0, 1, 40, 300, whole.len() / 2] {
        std::fs::write(&broken, &whole[..cut]).unwrap();
        assert!(read(&broken, &[want(0, None)]).is_err(), "เหลือ {cut} ไบต์");
    }
}

proptest::proptest! {
    /// ไบต์มั่วหลังหัวไฟล์ที่ถูก ต้องได้ผลหรือข้อผิดพลาด ไม่ล้มและไม่ค้าง
    #[test]
    fn random_bytes_never_panic(junk in proptest::collection::vec(proptest::prelude::any::<u8>(), 0..400)) {
        let dir = TempDir::new("find-mkv-junk");
        let file = dir.path().join("มั่ว.mkv");
        let head = [0x1A, 0x45, 0xDF, 0xA3, 0x80, 0x18, 0x53, 0x80, 0x67, 0xFF];
        std::fs::write(&file, [&head[..], &junk].concat()).unwrap();
        let _ = read(&file, &[want(0, None)]);
        let _ = kids(&junk).count();
        let _ = Track::pick(&junk, &[want(0, None)]);
    }
}
