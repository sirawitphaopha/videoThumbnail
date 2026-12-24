use std::ffi::OsString;
use std::path::PathBuf;
use std::time::Duration;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::scene::find::source::Folder;
use crate::scene::testkit::ffmpeg;

const SRT: &str = "1\n00:00:00,500 --> 00:00:01,250\n<i>ไปทะเล</i> กันไหม\n\n2\n00:00:01,300 --> 00:00:02,000\n(เสียงคลื่น) น้ำเย็น\nจังเลย\n";
const ASS_HEAD: &str = "[Script Info]\nScriptType: v4.00+\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize\nStyle: Default,Tahoma,60\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";

struct Bench {
    dir: TempDir,
}

impl Bench {
    fn new() -> Self {
        Self {
            dir: TempDir::new("find-read"),
        }
    }

    fn at(&self, name: &str) -> PathBuf {
        self.dir.path().join(name)
    }

    /// หนังสามวินาที · late ภาพกับเสียงเริ่มช้ากว่าเวลาศูนย์
    fn bare(&self, name: &str, late: f64) -> PathBuf {
        let out = self.at(name);
        ffmpeg(
            &format!(
                "-f lavfi -i testsrc2=s=64x48:r=24:d=3 -f lavfi -i sine=d=3 -c:v libx264 -c:a aac -output_ts_offset {late} -avoid_negative_ts disabled"
            ),
            &out,
        );
        out
    }

    fn mkvmerge(&self, name: &str, args: &[&str]) -> PathBuf {
        let out = self.at(name);
        let mut all: Vec<OsString> = vec!["-o".into(), out.clone().into()];
        all.extend(args.iter().map(OsString::from));
        let made = run_tool_timeout(&tools(), "mkvmerge", &all, Duration::from_secs(60)).unwrap();
        let said = String::from_utf8_lossy(&made.stdout).to_string();
        assert!(tool_succeeded("mkvmerge", &made.status), "{said}");
        out
    }

    fn read(&self, film: &Path) -> Told {
        let print = Folder::open(self.dir.path()).unwrap().print(film).unwrap();
        let reader = Reader {
            tools: &tools(),
            work: self.dir.path(),
        };
        reader.read(film, &print).unwrap()
    }
}

/// เลขสตรีม ภาษา เวลา ข้อความ
fn seen(told: &Told) -> Vec<(u64, &str, f64, f64, &str)> {
    let round = |s: f64| (s * 1000.0).round() / 1000.0;
    let mut all = vec![];
    for line in &told.lines {
        let origin = &told.origins[line.origin];
        let (from, to) = (round(line.from), round(line.to));
        all.push((
            origin.track,
            origin.lang.as_str(),
            from,
            to,
            line.text.as_str(),
        ));
    }
    all
}

fn text(path: &Path) -> &str {
    path.to_str().unwrap()
}

#[test]
fn reads_every_text_track_and_every_file_beside() {
    let bench = Bench::new();
    let bare = bench.bare("เปล่า.mkv", 0.0);
    let (srt, ass) = (bench.at("ก.srt"), bench.at("ก.ass"));
    std::fs::write(&srt, SRT).unwrap();
    let japanese = "Dialogue: 0,0:00:01.40,0:00:02.20,Default,,0,0,0,,{\\an8}海の水は\\N冷たいね, はい\nDialogue: 0,0:00:01.40,0:00:02.20,Default,,0,0,0,,{\\p1}m 0 0 l 100 0{\\p0}\n";
    std::fs::write(&ass, format!("{ASS_HEAD}{japanese}")).unwrap();
    let film = bench.mkvmerge(
        "หนัง.mkv",
        &[text(&bare), "--language", "0:tha", text(&srt), text(&ass)],
    );
    // ไทยแบบเก่า ไม่ใช่ UTF-8
    let old: Vec<u8> = "1\n00:00:02,500 --> 00:00:02,900\nซับข้างหนัง\n"
        .chars()
        .map(|c| {
            if c.is_ascii() {
                c as u8
            } else {
                (u32::from(c) - 0x0D60) as u8
            }
        })
        .collect();
    std::fs::write(bench.at("หนัง.th.srt"), old).unwrap();
    let told = bench.read(&film);
    assert_eq!(told.kind, Kind::Lines);
    assert_eq!(
        seen(&told),
        [
            (2, "tha", 0.5, 1.25, "ไปทะเล กันไหม"),
            (2, "tha", 1.3, 2.0, "(เสียงคลื่น) น้ำเย็น\nจังเลย"),
            (3, "jpn", 1.4, 2.2, "海の水は\n冷たいね, はい"),
            (0, "tha", 2.5, 2.9, "ซับข้างหนัง"),
        ],
        "รูปที่วาดด้วย ASS ไม่ใช่คำพูด และแทร็กที่ไม่บอกภาษาดูจากตัวอักษร"
    );
    let from: Vec<_> = told.origins.iter().map(|o| o.beside.as_deref()).collect();
    assert!(from.contains(&Some(".th.srt")));
}

/// ตัวอ่านเร็วต้องได้เหมือน mkvextract ที่หน้าซับไตเติลใช้ทุกตัวอักษร
#[test]
fn the_quick_way_says_the_same_as_the_subtitle_page() {
    let bench = Bench::new();
    let (bare, srt) = (bench.bare("เปล่า.mkv", 0.0), bench.at("ก.srt"));
    std::fs::write(&srt, SRT).unwrap();
    let film = bench.mkvmerge("หนัง.mkv", &[text(&bare), text(&srt)]);
    let reader = Reader {
        tools: &tools(),
        work: bench.dir.path(),
    };
    let slow = reader.text(&film, true, 2).unwrap();
    let quick = mkv::read(
        &film,
        &[Want {
            nth: 0,
            count: Some(2),
        }],
    )
    .unwrap();
    assert_eq!(spell(&quick[0]), slow);
}

/// เวลาในคำตอบนับจากต้นไฟล์แบบเดียวกับฉาก ไฟล์ที่ไม่ได้เริ่มที่ศูนย์คลาดได้เป็นวินาที
#[test]
fn times_count_from_the_start_of_the_file() {
    let bench = Bench::new();
    std::fs::write(bench.at("ก.srt"), SRT).unwrap();
    let late = bench.at("เริ่มช้า.mkv");
    let bare = bench.bare("เปล่า.mkv", 0.0);
    ffmpeg(
        &format!(
            "-i {} -i {} -map 0 -map 1 -c copy -output_ts_offset 5 -avoid_negative_ts disabled",
            text(&bare),
            text(&bench.at("ก.srt"))
        ),
        &late,
    );
    let head = ffprobe_json(&tools(), &late).unwrap();
    let start: f64 = head["format"]["start_time"]
        .as_str()
        .unwrap()
        .parse()
        .unwrap();
    assert!(start > 4.0, "ไฟล์เทสต้องเริ่มช้าจริง {start}");
    let told = bench.read(&late);
    assert_eq!(
        (told.lines[0].from * 10.0).round(),
        5.0,
        "{:?}",
        told.lines[0]
    );
}

#[test]
fn mp4_text_is_read_too() {
    let bench = Bench::new();
    let film = crate::app::testkit::movie(bench.dir.path(), "หนัง.mp4");
    let told = bench.read(&film);
    assert_eq!(seen(&told), [(2, "tha", 0.2, 1.5, "สวัสดี")]);
}

#[test]
fn says_why_there_is_nothing_to_search() {
    let bench = Bench::new();
    let bare = bench.bare("ว่าง.mkv", 0.0);
    assert_eq!(bench.read(&bare).kind, Kind::None);
    std::fs::write(bench.at("ว่าง.sup"), b"PG").unwrap();
    assert_eq!(bench.read(&bare).kind, Kind::Image);
    let broken = bench.at("เสีย.mkv");
    std::fs::write(&broken, b"not a movie").unwrap();
    let told = bench.read(&broken);
    assert_eq!(told.kind, Kind::Failed);
    assert!(
        !told.why.is_empty() && !told.why.contains('\n'),
        "{}",
        told.why
    );
    std::fs::write(bench.at("เสีย.srt"), SRT).unwrap();
    let told = bench.read(&broken);
    assert_eq!(
        (told.kind, told.lines.len()),
        (Kind::Lines, 2),
        "ซับข้างหนังยังดี"
    );
}

#[test]
fn a_huge_file_beside_the_film_is_not_opened() {
    let bench = Bench::new();
    let film = bench.at("เสีย.mkv");
    std::fs::write(&film, b"not a movie").unwrap();
    std::fs::write(bench.at("เสีย.sub"), b"").unwrap();
    let mut print = Folder::open(bench.dir.path())
        .unwrap()
        .print(&film)
        .unwrap();
    print.beside[0].stamp.size = MOST + 1;
    let reader = Reader {
        tools: &tools(),
        work: bench.dir.path(),
    };
    let told = reader.read(&film, &print).unwrap();
    assert_eq!(told.kind, Kind::Failed);
    assert!(told.why.contains("ใหญ่ผิดปกติ"), "{}", told.why);
}

/// ป้ายที่ขยับทีละเฟรมกับข้อความซ้อนหลายชั้นเป็นประโยคเดียว ประโยคที่พูดซ้ำทีหลังยังแยกกัน
#[test]
fn a_sign_drawn_frame_by_frame_is_one_line() {
    let cue = |start: f64, end: f64, text: &str| Cue {
        n: 0,
        start,
        end,
        text: text.into(),
    };
    let sign = (0..48).map(|n| {
        cue(
            1.0 + f64::from(n) / 24.0,
            1.0 + f64::from(n + 1) / 24.0,
            "ร้านกาแฟ",
        )
    });
    let mut all: Vec<Cue> = sign.collect();
    all.insert(3, cue(1.1, 2.0, "ไปทะเล"));
    all.push(cue(9.0, 10.0, "ร้านกาแฟ"));
    let whole: Vec<_> = joined(all)
        .into_iter()
        .map(|c| (c.start, c.end, c.text))
        .collect();
    assert_eq!(
        whole,
        [
            (1.0, 3.0, "ร้านกาแฟ".to_string()),
            (1.1, 2.0, "ไปทะเล".to_string()),
            (9.0, 10.0, "ร้านกาแฟ".to_string()),
        ]
    );
}

#[test]
fn a_busy_machine_is_not_a_broken_file() {
    let busy = Text {
        origin: Origin {
            track: 2,
            beside: None,
            lang: "tha".into(),
        },
        cues: Err("mkvextract ไม่ตอบภายใน 600 วินาที".into()),
    };
    assert!(told(vec![busy], false).is_err());
}

#[test]
fn a_drawing_is_told_from_a_tag_that_ends_it() {
    assert!(is_drawing("{\\an7\\p1}m 0 0 l 1 1"));
    assert!(!is_drawing("{\\p0}ไปทะเล"));
    assert!(!is_drawing("{\\pos(10,20)}ไปทะเล"));
}
