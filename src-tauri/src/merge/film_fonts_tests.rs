use super::*;
use crate::app::testkit::{TempDir, tools};

const HEAD: &str = "[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Courier New,40,0,0

[Events]
Format: Layer, Start, End, Style, Text
";

/// หนังที่มีซับ ASS สองแทร็ก · แทร็กแรกเรียก Courier New ในสไตล์ กับ Georgia กลางบรรทัด · แทร็กสองเรียกฟอนต์ที่ไม่มีในเครื่องไหน
fn film(dir: &TempDir, fonts: &[&str]) -> PathBuf {
    let sub = |name: &str, head: &str, line: &str| {
        let p = dir.path().join(name);
        let line = format!("Dialogue: 0,0:00:01.00,0:00:02.00,Default,{line}\n");
        std::fs::write(&p, format!("{head}{line}")).unwrap();
        p
    };
    let one = sub("one.ass", HEAD, r"{\fnGeorgia}สวัสดี");
    let two = sub("two.ass", &HEAD.replace("Courier New", "ฟอนต์สมมติ"), "ลา");
    let out = dir.path().join(format!("film{}.mkv", fonts.len()));
    let mut args: Vec<OsString> = vec!["-o".into(), out.clone().into(), one.into(), two.into()];
    for f in fonts {
        args.extend(["--attach-file".into(), OsString::from(f)]);
    }
    let made = run_tool_timeout(&tools(), "mkvmerge", &args, Duration::from_secs(60)).unwrap();
    assert!(tool_succeeded("mkvmerge", &made.status), "{made:?}");
    out
}

/// แทร็ก ชื่อฟอนต์ หาไฟล์เจอไหม
fn look(dir: &TempDir, film: &Path, only: &[u64], depth: Depth) -> Vec<(u64, String, bool)> {
    film_fonts(&tools(), dir.path(), film, only, depth, &|| false)
        .unwrap()
        .into_iter()
        .flat_map(|t| {
            let tid = t.tid;
            t.fonts
                .into_iter()
                .map(move |f| (tid, f.name, f.file.is_some()))
        })
        .collect()
}

fn row(tid: u64, name: &str, found: bool) -> (u64, String, bool) {
    (tid, name.to_string(), found)
}

/// ซับที่อยู่ในหนังแล้วก็ต้องได้ฟอนต์ครบ เดิมดูเฉพาะซับที่เพิ่งใส่ (BUGS ข้อ 1509)
#[test]
fn subs_already_in_the_film_get_their_fonts() {
    let dir = TempDir::new("film-fonts");
    let bare = film(&dir, &[]);
    let head = look(&dir, &bare, &[], Depth::Header);
    assert_eq!(
        head,
        [row(0, "Courier New", true), row(1, "ฟอนต์สมมติ", false)]
    );
    let whole = look(&dir, &bare, &[], Depth::Whole);
    assert!(
        whole.contains(&row(0, "Georgia", true)),
        "ฟอนต์กลางบรรทัด {whole:?}"
    );
    assert_eq!(
        look(&dir, &bare, &[1], Depth::Header),
        [row(1, "ฟอนต์สมมติ", false)]
    );
}

/// ฟอนต์ที่แนบมาแล้วไม่ฝังซ้ำ
#[test]
fn fonts_already_attached_are_not_missing() {
    let dir = TempDir::new("film-fonts-held");
    let full = film(&dir, &[r"C:\Windows\Fonts\cour.ttf"]);
    let left = look(&dir, &full, &[], Depth::Whole);
    assert!(
        left.iter().all(|(_, name, _)| name != "Courier New"),
        "{left:?}"
    );
    assert!(left.contains(&row(0, "Georgia", true)), "{left:?}");
}

/// สั่งหยุดแล้วต้องหยุด และเปิดเรื่องใหม่แล้วตัวเก่าหยุด (BUGS ข้อ 1526)
#[test]
fn the_hunt_stops_when_told() {
    let dir = TempDir::new("film-fonts-stop");
    let bare = film(&dir, &[]);
    let ask = |depth, stop: bool| {
        film_fonts(&tools(), dir.path(), &bare, &[], depth, &|| stop).map(|t| t.len())
    };
    assert!(ask(Depth::Whole, true).is_err());
    assert_eq!(ask(Depth::Whole, false), Ok(2));
    let hunt = Hunt::default();
    let (one, two) = (
        Arc::new(AtomicBool::new(false)),
        Arc::new(AtomicBool::new(false)),
    );
    let stopped = || (one.load(Ordering::SeqCst), two.load(Ordering::SeqCst));
    hunt.start(Some(one.clone()));
    assert_eq!(stopped(), (false, false));
    hunt.start(Some(two.clone()));
    assert_eq!(stopped(), (true, false));
    hunt.start(None);
    assert_eq!(stopped(), (true, true));
}
