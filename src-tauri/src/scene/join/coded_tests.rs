//! รวมแบบเข้ารหัสใหม่ผ่านเครื่องยนต์ encode จริง (แผน encode ชั้น 2.5)
use super::*;
use crate::app::finish::Trouble;
use crate::app::testkit::{TempDir, movie, tools};
use crate::scene::testkit::{WITH_B, ctx, ffmpeg, numbered, numbers, packets};

fn part(film: &Path, from: f64, to: f64) -> Part {
    Part {
        src: text(film),
        from,
        to,
    }
}

fn job(first: &Path, out: &Path, container: &str) -> EncodeJob {
    let mut job = EncodeJob {
        src: text(first),
        out_dir: text(out),
        name: "รวม".into(),
        ..EncodeJob::default()
    };
    job.spec.container = container.into();
    job.spec.video.encoder = "x264".into();
    job.spec.video.rate.crf = 6.0;
    job.spec.video.params = [("preset".to_string(), "ultrafast".to_string())].into();
    job
}

/// ความดังของเสียงแทร็กแรกช่วงสั้น ๆ
fn loud(file: &Path, at: f64) -> f64 {
    let out = file.with_extension("raw");
    let input = text(file);
    ffmpeg(
        &format!("-ss {at} -i {input} -t 0.03 -map 0:a:0 -ac 1 -f f32le"),
        &out,
    );
    let raw = std::fs::read(&out).unwrap();
    std::fs::remove_file(&out).unwrap();
    let (samples, _) = raw.as_chunks::<4>();
    let all: Vec<f64> = samples
        .iter()
        .map(|b| f64::from(f32::from_le_bytes(*b)))
        .collect();
    (all.iter().map(|v| v * v).sum::<f64>() / all.len() as f64).sqrt()
}

/// สามเรื่องคนละขนาด คนละชนิดเสียง ตัวกลางไม่มีเสียง · เฟรมตรงทุกตัว ขนาดตามฉากแรก เสียงยาวเท่าภาพ
#[test]
fn films_of_different_kinds_become_one_file() {
    let room = TempDir::new("scene-coded");
    let dir = room.path();
    let first = numbered(dir, "เงียบ.mkv", "", WITH_B);
    let one = dir.join("a.mkv");
    ffmpeg(
        &format!(
            "-i {} -f lavfi -i sine=f=440:r=48000:d=3 -map 0:v -map 1:a -c:v copy -c:a flac",
            text(&first)
        ),
        &one,
    );
    let mute = numbered(dir, "b.mkv", ",scale=128:64", WITH_B);
    let last = dir.join("c.mkv");
    ffmpeg(
        &format!(
            "-i {} -f lavfi -i sine=f=880:r=44100:d=3 -map 0:v -map 1:a -c:v copy -c:a aac",
            text(&first)
        ),
        &last,
    );
    let tools = tools();
    for (container, fade) in [("mkv", 0.0), ("mp4", 0.25)] {
        let join = JoinJob {
            parts: vec![
                part(&one, 1.25, 2.0),
                part(&mute, 0.5, 1.0),
                part(&last, 2.0, 3.0),
            ],
            joins: vec![
                Seam {
                    fade,
                    curve: "tri".into()
                };
                2
            ],
            cover: None,
        };
        let out = dir.join("ออก");
        let steps = std::cell::RefCell::new(vec![]);
        let emit = |step: Step| steps.borrow_mut().push(step.pct);
        let cx = Ctx {
            emit: &emit,
            ..ctx(&tools, dir)
        };
        let made = encode(&job(&one, &out, container), &join, &cx).unwrap();
        let file = Path::new(&made.path);
        let want: Vec<u32> = (30..48).chain(12..24).chain(48..72).collect();
        assert_eq!(numbers(file), want, "{container}");
        assert_eq!(made.frames as usize, want.len());
        let info = source_of(&tools, &made.path).unwrap();
        assert_eq!((info.video.width, info.video.height), (96, 64));
        let sound = packets(file, "a:0");
        let end = sound.last().map(|(at, long)| at + long).unwrap();
        assert!((end - 54.0 / 24.0).abs() < 0.05, "{container} เสียงจบ {end}");
        // รอยต่ออยู่ที่ 0.75 กับ 1.25 · ตัวกลางเงียบ
        let usual = loud(file, 0.3);
        assert!(usual > 0.05, "{usual}");
        assert!(loud(file, 1.0) < 0.001, "{container} ตัวกลางไม่เงียบ");
        let near = loud(file, 0.71);
        assert!(
            if fade > 0.0 {
                near < usual * 0.35
            } else {
                near > usual * 0.8
            },
            "{container} ก่อนรอยต่อ {near} ปกติ {usual}"
        );
        let after = loud(file, 1.27);
        assert!(
            if fade > 0.0 {
                after < usual * 0.5
            } else {
                after > usual * 0.5
            },
            "{container} หลังรอยต่อ {after}"
        );
        let steps = steps.into_inner();
        assert!(
            steps.windows(2).all(|p| p[1] >= p[0]),
            "แถบถอยหลัง {steps:?}"
        );
        assert!(
            steps.last().is_some_and(|p| (*p - 100.0).abs() < 1e-9),
            "{steps:?}"
        );
        assert_eq!(std::fs::read_dir(&out).unwrap().count(), 1, "ไฟล์ค้าง");
        std::fs::remove_dir_all(&out).unwrap();
    }
}

#[test]
fn says_no_before_the_long_work_starts() {
    let room = TempDir::new("scene-refuse");
    let film = numbered(room.path(), "a.mkv", "", WITH_B);
    let out = room.path().join("ออก");
    let tools = tools();
    let cx = ctx(&tools, room.path());
    let join = |parts: Vec<Part>| JoinJob {
        joins: vec![
            Seam {
                fade: 0.0,
                curve: "tri".into()
            };
            parts.len() - 1
        ],
        parts,
        cover: None,
    };
    let two = join(vec![part(&film, 0.0, 1.0), part(&film, 1.0, 2.0)]);
    // WebM เก็บได้แค่ Opus กับ Vorbis คัดลอกเสียงที่ต่อใหม่ไม่ได้
    let mut webm = job(&film, &out, "webm");
    webm.spec.video.encoder = "vp9".into();
    let why = encode(&webm, &two, &cx).unwrap_err();
    assert!(why.detail.iter().any(|d| d.contains("เสียง")), "{why:?}");
    let lost = join(vec![
        part(&film, 0.0, 1.0),
        part(Path::new("D:\\ไม่มี.mkv"), 1.0, 2.0),
    ]);
    let why = encode(&job(&film, &out, "mkv"), &lost, &cx).unwrap_err();
    assert_eq!(why.kind, Trouble::Missing);
    let stop = Ctx {
        stop: &|| true,
        ..cx
    };
    let why = encode(&job(&film, &out, "mkv"), &two, &stop).unwrap_err();
    assert_eq!(why.kind, Trouble::Cancelled);
    assert!(!out.exists() || std::fs::read_dir(&out).unwrap().count() == 0);
}

#[test]
fn the_size_is_the_sum_of_every_scene() {
    let room = TempDir::new("scene-guess");
    let film = numbered(room.path(), "a.mkv", "", WITH_B);
    let tools = tools();
    let cx = ctx(&tools, room.path());
    let guess = |count: usize| {
        let join = JoinJob {
            parts: vec![part(&film, 1.0, 2.0); count],
            joins: vec![],
            cover: None,
        };
        estimate(&job(&film, room.path(), "mkv"), &join, &cx)
            .unwrap()
            .bytes
    };
    assert_eq!(guess(3), guess(1) * 3);
}

/// ซับที่ไม่ได้ไปด้วยต้องบอก ไม่หายเงียบ ๆ
#[test]
fn subtitles_left_behind_are_told() {
    let room = TempDir::new("scene-nosub");
    let film = movie(room.path(), "a.mkv");
    let tools = tools();
    let join = JoinJob {
        parts: vec![part(&film, 0.0, 0.4), part(&film, 1.0, 1.4)],
        joins: vec![Seam {
            fade: 0.0,
            curve: "tri".into(),
        }],
        cover: None,
    };
    let cx = ctx(&tools, room.path());
    let mut asked = job(&film, &room.path().join("ออก"), "mkv");
    let told = |asked: &EncodeJob| {
        let made = encode(asked, &join, &cx).unwrap();
        assert_eq!(made.frames, 20);
        made.notes.iter().any(|note| note.contains("ไม่มีซับ"))
    };
    assert!(told(&asked));
    asked.spec.subs = false;
    assert!(!told(&asked));
}

/// รวมฉากจากหนัง Dolby Vision ความสว่างรายฉากของแต่ละเฟรมตามไปครบ หัวไฟล์ยังบอกว่าเป็น Dolby Vision
#[test]
fn scene_light_follows_the_joined_scenes() {
    use crate::vencode::dynamic::testkit as light;
    let room = TempDir::new("scene-light");
    let film = light::film(room.path(), "ต้น", light::Sample::default());
    let tools = tools();
    let join = JoinJob {
        parts: vec![part(&film, 1.0, 1.5), part(&film, 0.25, 0.75)],
        joins: vec![Seam {
            fade: 0.0,
            curve: "tri".into(),
        }],
        cover: None,
    };
    let out = room.path().join("ออก");
    let mut job = job(&film, &out, "mkv");
    job.spec.video.encoder = "x265".into();
    job.spec.video.bits = 10;
    let made = encode(&job, &join, &ctx(&tools, room.path())).unwrap();
    let file = Path::new(&made.path);
    let want = |from: u64| -> Vec<Option<u64>> {
        let scene = |first: u64| (first..first + 12).map(move |i| Some(from + i));
        scene(24).chain(scene(6)).collect()
    };
    let got = light::seen(file);
    assert_eq!(got.dv, want(light::DV_FROM));
    assert_eq!(got.plus, want(light::PLUS_FROM));
    assert_eq!(light::header(file).0, "8.1");
}

/// เสียงของฉากเสียแล้วถูกแปลงใหม่จนฟังดูสะอาด ต้องบอกว่าฉากไหนเสีย และไม่ชวนทิ้งต้นฉบับ (AUDIT encode ข้อ 109)
#[test]
fn hurt_sound_in_a_joined_scene_is_told() {
    let room = TempDir::new("scene-coded-hurt");
    let dir = room.path();
    let silent = numbered(dir, "เงียบ.mkv", "", WITH_B);
    let one = dir.join("a.mkv");
    ffmpeg(
        &format!(
            "-i {} -f lavfi -i sine=f=440:r=48000:d=3 -map 0:v -map 1:a -c:v copy -c:a flac",
            text(&silent)
        ),
        &one,
    );
    let bad = dir.join("b.mkv");
    // bsf ของ ffmpeg เขี่ยไบต์ในก้อนเสียงบางก้อน กล่องไฟล์กับภาพยังดี
    ffmpeg(
        &format!(
            "-i {} -map 0 -c copy -bsf:a noise=amount=200:drop=0",
            text(&one)
        ),
        &bad,
    );
    let join = JoinJob {
        parts: vec![part(&one, 0.0, 1.0), part(&bad, 0.5, 2.5)],
        joins: vec![Seam {
            fade: 0.0,
            curve: "tri".into(),
        }],
        cover: None,
    };
    let tools = tools();
    let made = encode(
        &job(&one, &dir.join("ออก"), "mkv"),
        &join,
        &ctx(&tools, dir),
    )
    .unwrap();
    let told: Vec<_> = made
        .notes
        .iter()
        .filter(|n| n.starts_with("เสียงของฉากที่"))
        .collect();
    assert_eq!(told.len(), 1, "{:?}", made.notes);
    assert!(told[0].starts_with("เสียงของฉากที่ 2 มีจุดเสีย"), "{told:?}");
    assert!(made.damaged);
}

/// ที่ว่างต้องพอทั้งตอนต่อและตอนลงกล่อง (BUGS ข้อ 1526)
#[test]
fn room_covers_both_heavy_moments() {
    const GB: u64 = 1 << 30;
    let need = room_to_join(4 * GB, GB);
    let pasting = 4 * GB + 2 * GB;
    let boxing = 3 * (4 * GB + GB) - (4 * GB + GB);
    assert!(need >= pasting && need >= boxing, "{need}");
    assert!(need < boxing + GB, "ไม่เผื่อจนงานที่ทำได้ถูกปฏิเสธ");
}

/// รูปหน้าปกถูกลบไปก่อนถึงคิว ต้องบอกว่าไฟล์รวมไม่มีปก (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 83)
#[test]
fn a_lost_cover_is_told() {
    let room = TempDir::new("scene-nocover");
    let film = movie(room.path(), "a.mkv");
    let tools = tools();
    let join = |cover: Option<String>| JoinJob {
        parts: vec![part(&film, 0.0, 0.4), part(&film, 1.0, 1.4)],
        joins: vec![Seam {
            fade: 0.0,
            curve: "tri".into(),
        }],
        cover,
    };
    let told = |cover| {
        let asked = job(&film, &room.path().join("ออก"), "mkv");
        let made = encode(&asked, &join(cover), &ctx(&tools, room.path())).unwrap();
        made.notes.iter().any(|note| note.contains("ไม่มีปก"))
    };
    assert!(told(Some(text(&room.path().join("หาย.jpg")))));
    assert!(!told(None));
}
