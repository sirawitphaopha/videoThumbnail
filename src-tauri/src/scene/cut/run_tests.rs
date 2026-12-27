//! ตัดไฟล์จริงด้วยเครื่องมือจริง อ่านเลขเฟรมจากความสว่างของภาพในไฟล์ที่ได้ ไม่เชื่อสิ่งที่โค้ดบอก (แผน encode ชั้น 2.5)
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};

use super::make::make;
use super::*;
use crate::app::testkit::{TempDir, movie, tools};
use crate::scene::head::head_of;
use crate::scene::testkit::{WITH_B, X264, ctx, ffmpeg, numbered, numbers, sound_ends};
use crate::vencode::Ctx;

const PLAIN: &str = "-c:v libx264 -qp 0 -g 24 -bf 0";

struct Case {
    name: &'static str,
    file: PathBuf,
    keys: Vec<u32>,
}

/// ช่วงของฉากตามเลขเฟรม เวลามาจากไฟล์จริงแบบที่ตารางเฟรมให้ คือตัดเศษเป็นมิลลิวินาที
fn span(film: &Path, first: u32, last: u32) -> Span {
    let times = check::times(&tools(), film).unwrap();
    let start = head_of(&tools(), film, packets::PATIENCE).unwrap().start;
    let at = |frame: u32| {
        let step = times[1] - times[0];
        let end = times.last().unwrap() + step;
        let time = times.get(frame as usize).copied().unwrap_or(end);
        ((time - start) * 1000.0).floor() / 1000.0
    };
    Span {
        from: at(first),
        to: at(last + 1),
        frames: [first, last],
    }
}

fn cut(case: &Case, dir: &Path, first: u32, last: u32) -> make::Made {
    let span = span(&case.file, first, last);
    let film = case.file.to_string_lossy();
    let name = format!("{} {first}-{last}", case.name);
    make(&film, &span, (dir, &name), &ctx(&tools(), dir), &|_| {})
        .unwrap_or_else(|miss| panic!("{name} {miss:?}"))
}

fn films(dir: &Path) -> Vec<Case> {
    let ring = vec![0, 24, 48];
    let close = vec![0, 24, 40, 41, 65];
    let case = |name: &'static str, file: PathBuf, keys: &[u32]| Case {
        name,
        file,
        keys: keys.to_vec(),
    };
    let forced = " -force_key_frames expr:eq(n,40)+eq(n,41)";
    let mkv = |name: &str, more: &str| numbered(dir, name, "", more);
    let with_sound = |name: &str, more: &str, sound: &str| {
        let silent = numbered(dir, &format!("เงียบ-{name}.mkv"), "", more);
        let out = dir.join(name);
        let silent = silent.to_string_lossy().replace(' ', "");
        ffmpeg(
            &format!(
                "-i {silent} -f lavfi -i sine=f=440:r=48000:d=3 -map 0:v -map 1:a -c:v copy -c:a {sound}"
            ),
            &out,
        );
        out
    };
    let close_mkv = with_sound("close.mkv", &format!("{WITH_B}{forced}"), "flac");
    let mp4 = with_sound("close.mp4", &format!("{WITH_B}{forced}"), "aac");
    vec![
        case("x264 คีย์เฟรมชิดกันกับ FLAC", close_mkv, &close),
        case("MP4 คีย์เฟรมชิดกัน", mp4, &close),
        case(
            "x264 ไม่มีเฟรม B",
            mkv("plain.mkv", &format!("{PLAIN}{forced}")),
            &close,
        ),
        case(
            "MP4 ไม่มีเฟรม B",
            mkv("plain.mp4", &format!("{PLAIN}{forced}")),
            &close,
        ),
        case("TS", with_sound("a.ts", WITH_B, "aac"), &ring),
        case(
            "เวลาแรกไม่ใช่ศูนย์",
            mkv("late.mkv", &format!("{WITH_B} -output_ts_offset 5.5")),
            &ring,
        ),
        case(
            "x264 open-gop แบบแผ่นบลูเรย์",
            mkv(
                "ring.mkv",
                &format!("{WITH_B} -x264-params open-gop=1:min-keyint=1:scenecut=0"),
            ),
            &ring,
        ),
        case(
            "x265 open-gop",
            mkv(
                "open.mkv",
                "-c:v libx265 -x265-params keyint=24:min-keyint=24:scenecut=0:open-gop=1:bframes=4:b-adapt=0:qp=4:log-level=error",
            ),
            &ring,
        ),
        case(
            "x265 ปิดกลุ่ม ไม่มีเฟรม B",
            mkv(
                "closed.mkv",
                "-c:v libx265 -x265-params keyint=24:min-keyint=24:scenecut=0:open-gop=0:bframes=0:qp=4:log-level=error",
            ),
            &ring,
        ),
        case(
            "AV1",
            mkv("av1.mkv", "-c:v libsvtav1 -crf 10 -preset 10 -g 24"),
            &ring,
        ),
    ]
}

/// ทุกชนิดภาพ ทุกแบบช่วง เฟรมในไฟล์ต้องเป็นเฟรมที่บอกไว้ก่อนตัด เรียงติดกัน ไม่ขาดไม่เกิน
#[test]
fn every_kind_of_film_gives_exactly_the_frames_it_promised() {
    let room = TempDir::new("scene-cut");
    let spans = [
        (0, 10),  // เฟรมแรกของเรื่อง
        (24, 40), // ตรงคีย์เฟรม
        (30, 45), // กลางกลุ่ม
        (40, 50), // คีย์เฟรมตัวหน้าของคู่ที่ชิดกัน
        (41, 60),
        (42, 42), // เฟรมเดียว
        (60, 71), // เฟรมสุดท้ายของเรื่อง
    ];
    for case in films(room.path()) {
        let out = room.path().join("ออก");
        for (first, last) in spans {
            let made = cut(&case, &out, first, last);
            let [from, to] = made.slice.frames;
            let key = case.keys.iter().rfind(|k| **k <= first).copied();
            let what = format!("{} {first} ถึง {last}", case.name);
            assert_eq!(Some(from), key, "{what} จุดเริ่ม");
            assert!((last..=last + 5).contains(&to), "{what} จบที่ {to}");
            if case.name.contains("ไม่มีเฟรม B") || case.name == "AV1" {
                assert_eq!(to, last, "{what} จบตรงเฟรม");
            }
            let seen = numbers(&made.file);
            assert_eq!(seen, (from..=to).collect::<Vec<_>>(), "{what} เลขเฟรมในไฟล์");
            let plan = CutPlan::of(&span(&case.file, first, last), &Ok(made.slice));
            assert_eq!(plan.frames as usize, seen.len(), "{what} จำนวนที่บอก");
            let early = f64::from(first - from) / 24.0;
            assert!((plan.early - early).abs() < 0.002, "{what} {plan:?}");
        }
        let left: Vec<_> = std::fs::read_dir(&out).unwrap().flatten().collect();
        assert_eq!(left.len(), spans.len(), "ไฟล์ค้าง {left:?}");
        std::fs::remove_dir_all(&out).unwrap();
    }
}

/// เสียงเริ่มพร้อมภาพและจบพร้อมภาพ คลาดได้ไม่เกินหนึ่งก้อนเสียง
#[test]
fn sound_starts_and_ends_with_the_picture() {
    let room = TempDir::new("scene-sound");
    for case in films(room.path()) {
        if !matches!(case.name, "x264 คีย์เฟรมชิดกันกับ FLAC" | "TS")
        {
            continue;
        }
        let made = cut(&case, room.path(), 30, 50);
        let (start, end) = sound_ends(&made.file);
        let long = made.slice.seconds();
        assert!((0.0..0.09).contains(&start), "{} เริ่ม {start}", case.name);
        assert!(
            (end - long).abs() < 0.09,
            "{} จบ {end} ภาพยาว {long}",
            case.name
        );
    }
}

/// เฟรมห่างไม่เท่ากัน เวลาของทุกเฟรมในไฟล์ต้องเท่าในหนัง
#[test]
fn uneven_frames_keep_their_own_times() {
    let room = TempDir::new("scene-vfr");
    let file = numbered(
        room.path(),
        "vfr.mkv",
        ",setpts=(N+floor(N/6))/24/TB",
        WITH_B,
    );
    let case = Case {
        name: "เฟรมเรตแปรผัน",
        file,
        keys: vec![0, 24, 48],
    };
    let source = check::times(&tools(), &case.file).unwrap();
    for (first, last) in [(30, 50), (50, 71), (0, 5)] {
        let made = cut(&case, room.path(), first, last);
        let [from, to] = made.slice.frames.map(|n| n as usize);
        assert_eq!(
            numbers(&made.file),
            (from as u32..=to as u32).collect::<Vec<_>>()
        );
        let times = check::times(&tools(), &made.file).unwrap();
        for (got, was) in times.iter().zip(&source[from..=to]) {
            assert!(
                (got - (was - source[from])).abs() < 0.002,
                "{first} {got} {was}"
            );
        }
    }
}

/// ตัวตรวจต้องไม่ปล่อยไฟล์ที่เฟรมขาด เกิน หรือเป็นเฟรมอื่น
#[test]
fn a_wrong_file_is_never_let_out() {
    let room = TempDir::new("scene-wrong");
    let film = numbered(room.path(), "a.mkv", "", PLAIN);
    let slice = slice_of(&tools(), &film, &span(&film, 24, 40)).unwrap();
    let part = |name: &str, from: u32, count: u32| {
        let out = room.path().join(name);
        let film = film.to_string_lossy();
        let more = format!("select=gte(n\\,{from}),setpts=N/24/TB");
        ffmpeg(
            &format!("-i {film} -vf {more} -frames:v {count} {PLAIN}"),
            &out,
        );
        out
    };
    let judge = |file: &Path| check::check(&tools(), &film, &slice, file);
    assert_eq!(judge(&part("ถูก.mkv", 24, 17)), Ok(()));
    for (name, from, count, why) in [
        ("ขาด.mkv", 24, 16, "มี 16 เฟรม ต้องมี 17"),
        ("เกิน.mkv", 24, 18, "มี 18 เฟรม"),
        ("เลื่อน.mkv", 23, 17, "เฟรมแรก"),
    ] {
        let Err(Miss::Broken(said)) = judge(&part(name, from, count)) else {
            panic!("ปล่อย {name}");
        };
        assert!(said.contains(why), "{name} {said}");
    }
}

/// หยุดกลางทางกับหนังหาย ไม่เหลือทั้งไฟล์และโฟลเดอร์
#[test]
fn stopping_or_losing_the_film_leaves_nothing_behind() {
    let room = TempDir::new("scene-stop");
    let film = numbered(room.path(), "a.mkv", "", WITH_B);
    let span = span(&film, 24, 40);
    let dir = room.path().join("ออก");
    let tools = tools();
    for patience in [0, 1, 3] {
        let count = AtomicUsize::new(0);
        let stop = || count.fetch_add(1, Ordering::SeqCst) >= patience;
        let cx = Ctx {
            stop: &stop,
            ..ctx(&tools, room.path())
        };
        let made = make(&film.to_string_lossy(), &span, (&dir, "ฉาก"), &cx, &|_| {});
        assert!(matches!(made, Err(Miss::Stopped)), "{patience} {made:?}");
        assert!(!dir.exists(), "{patience}");
    }
    let lost = room.path().join("หายไปแล้ว.mkv");
    let cx = ctx(&tools, room.path());
    let made = make(&lost.to_string_lossy(), &span, (&dir, "ฉาก"), &cx, &|_| {});
    let Err(Miss::Broken(why)) = made else {
        panic!("{made:?}");
    };
    assert!(why.contains("อ่านไฟล์หนังต่อไม่ได้"), "{why}");
    assert!(!dir.exists());
}

/// ซับที่ขึ้นค้าง บท ฟอนต์ ปก ไปครบ และไม่มีแทร็กภาพเกิน
#[test]
fn everything_else_in_the_film_comes_along() {
    let room = TempDir::new("scene-dress");
    let dir = room.path();
    let picture = numbered(dir, "ภาพ.mkv", "", WITH_B);
    std::fs::write(
        dir.join("a.srt"),
        "1\n00:00:00,200 --> 00:00:01,500\nค้าง\n\n2\n00:00:01,600 --> 00:00:02,900\nยาว\n\n3\n00:00:02,950 --> 00:00:02,990\nหลัง\n",
    )
    .unwrap();
    std::fs::write(dir.join("บท.txt"), ";FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=1500\ntitle=หนึ่ง\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=1500\nEND=3000\ntitle=สอง\n").unwrap();
    std::fs::write(dir.join("ฟอนต์.ttf"), "ฟอนต์").unwrap();
    ffmpeg(
        "-f lavfi -i color=red:s=32x48 -frames:v 1",
        &dir.join("cover.jpg"),
    );
    let at = |name: &str| dir.join(name).to_string_lossy().to_string();
    let film = dir.join("ครบ.mkv");
    ffmpeg(
        &format!(
            "-i {} -i {} -i {} -map 0:v -map 1:s -map_chapters 2 -c:v copy -c:s srt -metadata title=เรื่องเต็ม -metadata:s:v:0 BPS=99 -attach {} -metadata:s:t:0 mimetype=font/ttf -attach {} -metadata:s:t:1 mimetype=image/jpeg -metadata:s:t:1 filename=cover.jpg",
            picture.to_string_lossy(),
            at("a.srt"),
            at("บท.txt"),
            at("ฟอนต์.ttf"),
            at("cover.jpg")
        ),
        &film,
    );
    let case = Case {
        name: "ครบ",
        file: film,
        keys: vec![0, 24, 48],
    };
    // เฟรม 24 ถึง 59 คือวินาทีที่ 1.0 ถึง 2.5
    let made = cut(&case, dir, 24, 59);
    let info = source::read(&tools(), &made.file).unwrap();
    assert_eq!(
        (info.videos, info.subs.len(), info.fonts, info.cover),
        (1, 1, 1, true)
    );
    let parts = film::parts_of(&tools(), &made.file).unwrap();
    let chapters: Vec<_> = parts
        .chapters
        .iter()
        .map(|c| (c.from, c.title.as_str()))
        .collect();
    assert_eq!(chapters, [(0.0, "หนึ่ง"), (0.5, "สอง")]);
    let subs = crate::scene::testkit::packets(&made.file, "s:0");
    let long = made.slice.seconds();
    let near = |a: f64, b: f64| (a - b).abs() < 0.003;
    assert_eq!(subs.len(), 2, "{subs:?}");
    assert!(near(subs[0].0, 0.0) && near(subs[0].1, 0.5), "{subs:?}");
    assert!(
        near(subs[1].0, 0.6) && near(subs[1].0 + subs[1].1, long),
        "{subs:?}"
    );
    let tags = crate::scene::testkit::probe(&made.file, "format_tags=title:stream_tags=BPS");
    assert!(!tags.contains("เรื่องเต็ม") && !tags.contains("99"), "{tags}");
}

/// ซับของ MP4 เก็บใน MKV ตรง ๆ ไม่ได้ เป็น SRT แล้วต้องขึ้นเวลาเดิม
#[test]
fn subtitles_of_an_mp4_become_srt() {
    let room = TempDir::new("scene-mp4-sub");
    let case = Case {
        name: "MP4",
        file: movie(room.path(), "a.mp4"),
        keys: vec![0],
    };
    let made = cut(&case, room.path(), 0, 30);
    let info = source::read(&tools(), &made.file).unwrap();
    assert_eq!(info.subs[0].codec, "subrip");
    let subs = crate::scene::testkit::packets(&made.file, "s:0");
    let near = |a: f64, b: f64| (a - b).abs() < 0.003;
    let end = made.slice.seconds();
    assert!(
        near(subs[0].0, 0.2) && near(subs[0].0 + subs[0].1, end),
        "{subs:?}"
    );
}

/// ไฟล์ .ts ต้องถอยไปอ่านไกล ถอยเกินสิบวินาทีแล้วเวลาต้องไม่เลื่อน · ครึ่งวินาทีต่อเฟรม คีย์เฟรมห่างกันสิบสองวินาที
#[test]
fn a_stream_read_from_far_back_keeps_its_times() {
    let room = TempDir::new("scene-far");
    let case = Case {
        name: "TS เฟรมห่าง",
        file: numbered(room.path(), "slow.ts", ",setpts=N/2/TB", WITH_B),
        keys: vec![0, 24, 48],
    };
    for (first, last) in [(50, 60), (30, 40), (48, 71)] {
        let made = cut(&case, room.path(), first, last);
        let [from, to] = made.slice.frames;
        assert_eq!(
            Some(from),
            case.keys.iter().rfind(|k| **k <= first).copied()
        );
        assert_eq!(numbers(&made.file), (from..=to).collect::<Vec<_>>());
    }
}

/// ไฟล์สองเฟรมที่มีเสียง ffprobe เอาเวลาของเสียงมาเป็นเวลาเริ่ม ตัวตรวจต้องดูเวลาที่เขียนในไฟล์ ไม่งั้นไฟล์ที่ถูกไม่ถูกปล่อย
#[test]
fn a_file_of_two_frames_is_judged_by_its_own_times() {
    let room = TempDir::new("scene-two");
    // ชนิดนี้บอกว่ามีเฟรม B แต่ไม่มีจริง จบที่เฟรมไหนก็ได้
    let silent = numbered(room.path(), "เงียบ.mkv", "", X264);
    let film = room.path().join("a.mkv");
    let silent = silent.to_string_lossy();
    ffmpeg(
        &format!(
            "-i {silent} -f lavfi -i sine=f=440:r=48000:d=3 -map 0:v -map 1:a -c:v copy -c:a flac"
        ),
        &film,
    );
    let case = Case {
        name: "สองเฟรม",
        file: film,
        keys: vec![0, 24, 48],
    };
    // ก้อนเสียงแรกหลังเฟรม 48 ช้ากว่าภาพห้ามิลลิวินาที
    let made = cut(&case, room.path(), 48, 49);
    assert_eq!(numbers(&made.file), [48, 49]);
}

/// ตัดหนัง Dolby Vision โดยไม่เข้ารหัสใหม่ ข้อมูลรายเฟรมต้องเป็นของเฟรมนั้น และหัวไฟล์ยังบอกว่ามี ทั้ง MKV กับ MP4 (AUDIT encode ข้อ 103)
#[test]
fn dolby_vision_survives_a_cut() {
    use crate::vencode::dynamic::testkit::{self as light, Sample};
    let dir = TempDir::new("scene-cut-dv");
    let mkv = light::film(dir.path(), "dv", Sample::default());
    let mp4 = dir.path().join("dv.mp4");
    let from = mkv.to_string_lossy().replace(' ', "");
    ffmpeg(&format!("-i {from} -c copy -strict unofficial"), &mp4);
    for file in [mkv, mp4] {
        assert_eq!(light::header(&file).0, "8.1", "ต้นฉบับ {}", file.display());
        let case = Case {
            name: "dv",
            file,
            keys: vec![0, 24],
        };
        let made = cut(&case, dir.path(), 24, 47);
        let got = light::seen(&made.file);
        let who = made.file.display();
        assert_eq!(got.dv, light::rising(light::DV_FROM + 24, 24), "{who}");
        assert_eq!(got.plus, light::rising(light::PLUS_FROM + 24, 24), "{who}");
        assert_eq!(light::header(&made.file).0, "8.1", "{who}");
    }
}
