use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::ffmpeg;

#[test]
fn the_wav_head_is_what_ffmpeg_writes() {
    let dir = TempDir::new("hint-hear");
    let made = dir.path().join("made.wav");
    ffmpeg(
        "-f lavfi -i sine=f=440:r=16000:d=1 -c:a pcm_s16le -ac 1 -fflags +bitexact -flags +bitexact",
        &made,
    );
    let made = std::fs::read(made).unwrap();
    assert_eq!(&made[..44], wav_head(made.len() - 44));
}

/// เสียงที่ดังเฉพาะวินาทีที่ 40 ถึง 41 ตรงเวลาไม่ว่าเริ่มฟังตรงไหน
#[test]
fn chunks_keep_their_time_from_any_start() {
    let dir = TempDir::new("hint-hear");
    for (name, more) in [
        ("ก.mkv", "-c:a flac"),
        ("ข.ts", "-c:a mp2 -b:a 192k -output_ts_offset 50"),
    ] {
        let film = dir.path().join(name);
        ffmpeg(
            &format!("-f lavfi -i aevalsrc='between(t,40,41)*sin(2764*t)':s=48000:d=70 {more}"),
            &film,
        );
        for first in [0usize, 1, 2] {
            let from = start_of(first) as f64 / RATE as f64;
            let mut sound = listen(&tools(), &film, from, For::Words, move |n| {
                bytes_of(first + n)
            })
            .unwrap();
            let mut n = first;
            let mut loud = vec![];
            while let Some(chunk) = sound.next(&|| false).unwrap() {
                let (values, _) = chunk.as_chunks::<2>();
                let hot = values
                    .iter()
                    .position(|v| i16::from_le_bytes(*v).unsigned_abs() > 8000);
                loud.extend(hot.map(|i| (start_of(n) + i) as f64 / RATE as f64));
                n += 1;
            }
            assert_eq!(n, 5, "{name} ครบห้าท่อน");
            assert_eq!(loud.len(), 1, "{name} {loud:?}");
            assert!(
                (loud[0] - 40.0).abs() < 0.08,
                "{name} จาก {first} ได้ {}",
                loud[0]
            );
        }
    }
}

#[test]
fn a_silent_film_says_so() {
    let dir = TempDir::new("hint-hear");
    let film = dir.path().join("เงียบ.mp4");
    ffmpeg("-f lavfi -i testsrc2=s=64x48:r=5:d=2 -c:v libx264", &film);
    let quiet = listen(&tools(), &film, 0.0, For::Words, bytes_of).err();
    assert_eq!(quiet, Some(Miss::Broken("ไฟล์นี้ไม่มีเสียงให้ฟัง".into())));
}

#[test]
fn a_model_is_named_from_the_working_folder() {
    let (work, model) = (
        Path::new("C:\\ก\\ai\\work\\k\\wav"),
        Path::new("C:\\ก\\ai\\models\\m.bin"),
    );
    assert_eq!(beside(work, model), Path::new("..\\..\\..\\models\\m.bin"));
    assert_eq!(beside(work, Path::new("D:\\m.bin")), Path::new("D:\\m.bin"));
}

#[test]
fn an_engine_that_is_not_there_says_so_and_leaves_nothing() {
    let dir = TempDir::new("hint-hear");
    let film = dir.path().join("ก.mkv");
    ffmpeg("-f lavfi -i sine=f=440:d=20 -c:a flac", &film);
    let scratch = dir.path().join("wav");
    let ears = Ears {
        tools: &tools(),
        film: &film,
        engine: &dir.path().join("whisper-cli.exe"),
        model: &dir.path().join("m.bin"),
        scratch: &scratch,
        over: &|| false,
    };
    let mut work = Pieces::open(&dir.path().join("a.jsonl"), "x").unwrap();
    let why = ears.run(&mut work, &|_| {});
    assert!(matches!(why, Err(Miss::Broken(why)) if why.contains("whisper-cli")));
    assert!(!scratch.exists());
}

#[test]
fn chunks_are_cut_like_the_first_trial() {
    // ความยาวจริงของไฟล์ที่ ffmpeg ตัดไว้ตอนลองโมเดล
    assert_eq!(
        [0, 1, 100, 325].map(|n| bytes_of(n) / 2),
        [240_640, 239_616, 239_616, 240_640]
    );
    let far = |n: usize| start_of(n) as f64 / RATE as f64 - n as f64 * CHUNK;
    assert!((0..2000).all(|n| (0.0..0.064).contains(&far(n))));
}

/// สองช่องที่ดังเต็มรวมกันแล้วไม่แตก เสียงเบาดังขึ้นจนใกล้กัน
#[test]
fn loud_and_soft_come_out_even_without_clipping() {
    let dir = TempDir::new("hint-hear");
    let loudest = |level: &str| {
        let film = dir.path().join(format!("{level}.mkv"));
        let wave = format!("{level}*sin(2764*t)");
        ffmpeg(
            &format!("-f lavfi -i aevalsrc='{wave}|{wave}':s=48000:d=12 -c:a flac"),
            &film,
        );
        let mut sound = listen(&tools(), &film, 0.0, For::Words, bytes_of).unwrap();
        let chunk = sound.next(&|| false).unwrap().unwrap();
        let (values, _) = chunk.as_chunks::<2>();
        let values = values.iter().map(|v| i16::from_le_bytes(*v).unsigned_abs());
        values.max().unwrap()
    };
    let (loud, soft) = (loudest("0.9"), loudest("0.1"));
    assert!((25_000..32_000).contains(&loud), "{loud}");
    assert!((25_000..32_000).contains(&soft), "{soft}");
}
