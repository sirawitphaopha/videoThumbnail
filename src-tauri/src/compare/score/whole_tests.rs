use super::super::side::Take;
use super::*;

fn ready(seconds: f64, width: u32, height: u32) -> Ready {
    let size = super::super::super::Size { width, height };
    let side = Side {
        input: vec![],
        stream: "V:0".into(),
        graph: String::new(),
        size,
        sar: 1.0,
        paint: super::super::Paint::screen(),
        named: true,
        deep: false,
        beat: 1.0 / 24.0,
        zero: 0.0,
    };
    let level = Level::new(&side, &side, None).unwrap();
    Ready {
        base: side.clone(),
        film: side,
        level,
        from: 0.0,
        film_from: 0.0,
        seconds,
    }
}

/// คลิปสั้นวัดครบทุกเฟรม หนังสองชั่วโมงวัดราวสองพันสี่ร้อยเฟรม 4K วัดน้อยลงตามจำนวนจุดภาพ
#[test]
fn long_films_are_sampled() {
    let kind = ScoreKind::Ssimulacra2;
    assert_eq!(every(kind, &ready(60.0, 1920, 1080)), 1);
    let film = ready(7200.0, 1920, 1080);
    assert_eq!(every(kind, &film), 72);
    assert_eq!(every(kind, &ready(7200.0, 3840, 2160)), 288);
    assert_eq!(
        every(kind, &ready(7200.0, 720, 480)),
        72,
        "ภาพเล็กไม่ได้ทำให้ถอดเร็วขึ้นมาก"
    );
    assert_eq!(every(ScoreKind::Vmaf, &film), 5);
    assert_eq!(every(ScoreKind::Xpsnr, &film), 9);
    assert_eq!(Take::one_in(5).run, 1);
}

/// ฉากสี่วินาทีของห้องลองค่า 1080p วัด 32 เฟรม 4K วัดหนึ่งในสี่ของนั้น ฉากสั้นหรือภาพเล็กวัดเท่าที่มี
#[test]
fn a_scene_keeps_to_its_budget() {
    let size = |width, height| super::super::super::Size { width, height };
    assert_eq!(one_in(96.0, size(1920, 1080), 32.0), 3);
    assert_eq!(one_in(96.0, size(3840, 2160), 32.0), 12);
    assert_eq!(one_in(96.0, size(320, 180), 32.0), 3);
    assert_eq!(one_in(24.0, size(1920, 1080), 32.0), 1);
}

/// หนังทดสอบ ภาพยาว video วินาที เสียงยาว sound วินาที
fn film(dir: &std::path::Path, name: &str, video: u32, sound: u32) -> std::path::PathBuf {
    let to = dir.join(name);
    crate::vencode::testkit::ffmpeg(
        &format!(
            "-f lavfi -i testsrc=s=160x90:r=24:d={video} -f lavfi -i sine=d={sound} -c:v libx264 -preset ultrafast -g 24 -c:a aac"
        ),
        &[],
        &to,
    );
    to
}

/// ไฟล์ขาดกลางเรื่อง วัดได้แค่ครึ่ง ต้องบอกและไม่นับเป็นของทั้งเรื่อง · เสียงยาวกว่าภาพไม่ใช่ไฟล์ขาด (AUDIT encode ข้อ 44)
#[test]
fn half_a_film_is_not_scored_as_the_whole() {
    let dir = crate::app::testkit::TempDir::new("score-half");
    let base = film(dir.path(), "ต้น.mkv", 20, 20);
    let long_sound = film(dir.path(), "เสียงยาว.mkv", 20, 40);
    let torn = dir.path().join("ขาด.mkv");
    let whole = std::fs::read(&base).unwrap();
    std::fs::write(&torn, &whole[..whole.len() / 2]).unwrap();
    let work = crate::app::testkit::TempDir::new("score-half-work");
    let tools = crate::app::testkit::tools();
    let cx = Ctx {
        tools: &tools,
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop: &|| false,
        emit: &|_| {},
    };
    let open = |path: &std::path::Path| {
        Film::new(crate::vencode::source::read(&tools, path).unwrap().into())
    };
    let run = |a: &std::path::Path, b: &std::path::Path| {
        let (base, film) = (open(a), open(b));
        let whole = Whole {
            base: &base,
            film: &film,
            offset: Some(0.0),
            origins: &Origins::default(),
            made: None,
        };
        score(ScoreKind::Xpsnr, &whole, &cx, "ลอง").unwrap()
    };
    let half = run(&base, &torn);
    assert!(half.partial, "{:?}", half.score);
    let told = half.score.notes.join(" ");
    assert!(
        told.contains("วัดได้ถึง") && half.score.mean.is_some(),
        "{told}"
    );
    let fine = run(&base, &base);
    assert!(!fine.partial, "{:?}", fine.score.notes);
    let sound = run(&long_sound, &long_sound);
    assert!(!sound.partial, "{:?}", sound.score.notes);
}

/// เลื่อนเฟรมเองแล้ววัด คะแนนเป็นของคนละเฟรม ต้องบอกและไม่จดเป็นของไฟล์ (BUGS ข้อ 1526)
#[test]
fn a_shifted_measure_is_not_the_score_of_the_file() {
    let dir = crate::app::testkit::TempDir::new("score-shifted");
    let src = film(dir.path(), "ต้น.mkv", 2, 2);
    let made = film(dir.path(), "แปลง.mkv", 2, 2);
    let trial = crate::vencode::lab::TrialFile {
        path: made.clone(),
        src: src.to_string_lossy().into(),
        from: 0.0,
        label: "crf 18".into(),
    };
    let origins = Origins::default().with_trials(vec![trial]);
    let [base, film] = [&src, &made].map(|path| crate::compare::testkit::film(path));
    let run = |offset: f64| {
        let whole = Whole {
            base: &base,
            film: &film,
            offset: Some(offset),
            origins: &origins,
            made: None,
        };
        let run = super::super::testkit::with_cx(|cx| score(ScoreKind::Xpsnr, &whole, cx, "ลอง"));
        run.unwrap()
    };
    let (own, shifted) = (run(0.0), run(3.0 / 24.0));
    assert!(!own.moved, "{:?}", own.score.notes);
    let told = shifted.score.notes.join(" ");
    assert!(shifted.moved && told.contains("ไป 3 เฟรม"), "{told}");
    assert!(shifted.score.mean < own.score.mean);
}

/// ไฟล์ที่รวมจากหลายฉากไม่มีระยะเดียวให้เทียบทั้งไฟล์ ต้องบอกเหตุ ไม่ใช่ให้คะแนนของคนละฉาก (AUDIT encode ข้อ 47)
#[test]
fn a_file_of_many_scenes_is_not_scored() {
    let dir = crate::app::testkit::TempDir::new("score-joined");
    let path = film(dir.path(), "รวม.mkv", 2, 2);
    let film = crate::compare::testkit::film(&path);
    let made = Encoded {
        joined: true,
        ..Encoded::default()
    };
    let whole = Whole {
        base: &film,
        film: &film,
        offset: None,
        origins: &Origins::default(),
        made: Some(&made),
    };
    let run = super::super::testkit::with_cx(|cx| score(ScoreKind::Xpsnr, &whole, cx, "ลอง"));
    let score = run.unwrap().score;
    assert_eq!(score.mean, None);
    assert!(score.why.contains("หลายฉาก"), "{}", score.why);
}
