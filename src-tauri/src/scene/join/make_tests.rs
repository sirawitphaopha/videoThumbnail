//! ต่อไฟล์จริง อ่านเลขเฟรมกลับจากภาพ (แผน encode ชั้น 2.5)
use std::path::PathBuf;

use super::super::super::cut::check::times;
use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::{WITH_B, ctx, ffmpeg, numbered, numbers, packets, probe, span};

fn shot(id: &str, film: &Path, from: f64, to: f64) -> Shot {
    Shot {
        id: id.into(),
        film: film.to_string_lossy().into(),
        here: true,
        span: span(from, to),
    }
}

fn with_sound(dir: &Path, name: &str, sound: &str) -> PathBuf {
    let silent = numbered(dir, &format!("เงียบ-{name}"), "", WITH_B);
    let out = dir.join(name);
    let silent = silent.to_string_lossy();
    ffmpeg(
        &format!(
            "-i {silent} -f lavfi -i sine=f=440:r=48000:d=3 -map 0:v -map 1:a -c:v copy -c:a {sound}"
        ),
        &out,
    );
    out
}

/// เรื่องที่สองเรียงแทร็กกลับข้าง ต่อแล้วแต่ละแทร็กยังเป็นภาษาเดิมทั้งไฟล์ · ญี่ปุ่นเป็นเสียงเงียบ ไทยเป็นเสียงโทน (AUDIT encode ข้อ 52)
#[test]
fn every_track_keeps_its_language() {
    let room = TempDir::new("scene-join-lang");
    let dir = room.path();
    let two_sounds = |name: &str, japanese_first: bool| {
        let silent = numbered(dir, &format!("ภาพ-{name}"), "", WITH_B);
        let silent = silent.to_string_lossy();
        let (maps, langs) = if japanese_first {
            ("-map 1:a -map 2:a", ["jpn", "tha"])
        } else {
            ("-map 2:a -map 1:a", ["tha", "jpn"])
        };
        let out = dir.join(name);
        ffmpeg(
            &format!(
                "-i {silent} -f lavfi -i anullsrc=r=48000:cl=mono:d=3 -f lavfi -i sine=f=440:r=48000:d=3 -map 0:v {maps} \
                 -t 3 -c:v copy -c:a flac -metadata:s:a:0 language={} -metadata:s:a:1 language={}",
                langs[0], langs[1]
            ),
            &out,
        );
        out
    };
    let (one, two) = (two_sounds("1.mkv", true), two_sounds("2.mkv", false));
    let shots = [shot("a", &one, 1.0, 2.0), shot("b", &two, 1.0, 2.0)];
    let tools = tools();
    let told = plan(&tools, &shots);
    assert!(told.ok, "{:?}", told.why);
    let out = dir.join("ออก");
    let made = make(&shots, None, (&out, "รวม"), &ctx(&tools, dir), &|_| {}).unwrap();
    // เสียงเงียบใน FLAC เหลือไม่กี่ไบต์ต่อก้อน
    let said = probe(Path::new(&made.path), "packet=stream_index,size");
    let largest = |stream: u32| {
        let own = format!("stream_index={stream}|size=");
        let sizes = said
            .lines()
            .filter_map(|line| line.trim().strip_prefix(&own)?.parse().ok());
        sizes.max().unwrap_or(0u32)
    };
    let (japanese, thai) = (largest(1), largest(2));
    assert!(japanese < 64 && thai > 200, "ญี่ปุ่น {japanese} ไทย {thai}");
    let tags = probe(Path::new(&made.path), "stream_tags=language");
    let order = tags.find("jpn").zip(tags.find("tha"));
    assert!(order.is_some_and(|(a, b)| a < b), "ป้ายภาษาหาย {tags}");
}

/// สามฉากจากสองไฟล์ ฉากหนึ่งใช้ซ้ำ เฟรมครบเรียงกัน ภาพห่างเท่ากันทุกเฟรม เสียงไม่ขาดที่รอยต่อ
#[test]
fn scenes_from_two_films_run_on_without_a_gap() {
    let room = TempDir::new("scene-join");
    let dir = room.path();
    ffmpeg(
        "-f lavfi -i color=red:s=32x48 -frames:v 1",
        &dir.join("ปก.jpg"),
    );
    for (name, sound) in [("flac", "flac"), ("aac", "aac")] {
        let one = with_sound(dir, &format!("1-{name}.mkv"), sound);
        let two = with_sound(dir, &format!("2-{name}.mkv"), sound);
        let shots = [
            shot("a", &one, 1.0, 1.5),
            shot("b", &two, 2.25, 3.0),
            shot("a", &one, 1.0, 1.5),
        ];
        let tools = tools();
        let out = dir.join("ออก");
        let told = plan(&tools, &shots);
        let cover = dir.join("ปก.jpg");
        let at = (out.as_path(), name);
        let made = make(&shots, Some(&cover), at, &ctx(&tools, dir), &|_| {}).unwrap();
        let file = Path::new(&made.path);
        let seen = numbers(file);
        assert_eq!(
            (made.frames, told.frames),
            (seen.len() as u64, seen.len() as u64)
        );
        // ฉากแรกเริ่มที่ 24 ฉากที่สองเริ่มที่ 48
        let first = seen.iter().position(|n| *n == 48).unwrap() as u32;
        let a: Vec<u32> = (24..24 + first).collect();
        let b: Vec<u32> = (48..72).collect();
        assert_eq!(seen, [a.clone(), b, a].concat());
        let times = times(&tools, file).unwrap();
        for pair in times.windows(2) {
            assert!(
                (pair[1] - pair[0] - 1.0 / 24.0).abs() < 0.002,
                "{name} {pair:?}"
            );
        }
        let sound = packets(file, "a:0");
        for pair in sound.windows(2) {
            let gap = pair[1].0 - pair[0].0 - pair[0].1;
            assert!(gap.abs() < 0.09, "{name} เสียงห่าง {gap} ที่ {}", pair[0].0);
        }
        let info = source_of(&tools, &made.path).unwrap();
        assert_eq!((info.videos, info.cover, info.audio.len()), (1, true, 1));
        assert_eq!(std::fs::read_dir(&out).unwrap().count(), 1);
        std::fs::remove_dir_all(&out).unwrap();
    }
}

/// ต่อไม่ได้ต้องไม่ทำอะไรเลย และหยุดกลางทางไม่เหลือไฟล์
#[test]
fn nothing_is_made_when_it_cannot_join_or_is_stopped() {
    let room = TempDir::new("scene-nojoin");
    let one = numbered(room.path(), "a.mkv", "", WITH_B);
    let two = numbered(room.path(), "b.mkv", ",scale=64:48", WITH_B);
    let out = room.path().join("ออก");
    let tools = tools();
    let cx = ctx(&tools, room.path());
    let shots = [shot("a", &one, 1.0, 2.0), shot("b", &two, 1.0, 2.0)];
    let made = make(&shots, None, (&out, "รวม"), &cx, &|_| {});
    assert!(
        matches!(&made, Err(Miss::Broken(why)) if why.contains("64 × 48")),
        "{made:?}"
    );
    let same = [shot("a", &one, 1.0, 2.0), shot("c", &one, 2.0, 3.0)];
    let cx = Ctx {
        stop: &|| true,
        ..cx
    };
    let made = make(&same, None, (&out, "รวม"), &cx, &|_| {});
    assert!(matches!(made, Err(Miss::Stopped)), "{made:?}");
    assert!(!out.exists());
}

/// ฟอนต์มาจากหนังทุกเรื่องในชุด ฟอนต์เดียวกันมาครั้งเดียว ปกยังเป็นปก (BUGS ข้อ 1532)
#[test]
fn fonts_come_from_every_film() {
    let room = TempDir::new("scene-join-fonts");
    let dir = room.path();
    let film = |name: &str, fonts: [&str; 2]| {
        let plain = with_sound(dir, &format!("เปล่า-{name}"), "flac");
        let out = dir.join(name);
        // ffmpeg เก็บที่อยู่เต็มเป็นชื่อฟอนต์ ฟอนต์เดียวกันของสองเรื่องจึงได้ชื่อคนละโฟลเดอร์แบบของจริง
        let room = dir.join(format!("ฟอนต์-{name}"));
        std::fs::create_dir(&room).unwrap();
        for font in fonts {
            std::fs::write(room.join(font), font.repeat(400)).unwrap();
        }
        let attach: String = (0..)
            .zip(fonts)
            .map(|(n, f)| {
                let f = room.join(f);
                format!(
                    " -attach {} -metadata:s:t:{n} mimetype=font/ttf",
                    f.display()
                )
            })
            .collect();
        ffmpeg(
            &format!("-i {} -map 0 -c copy{attach}", plain.display()),
            &out,
        );
        out
    };
    let (a, b) = (
        film("ก.mkv", ["one.ttf", "both.ttf"]),
        film("ข.mkv", ["both.ttf", "two.ttf"]),
    );
    let shots = [shot("a", &a, 1.0, 1.5), shot("b", &b, 1.0, 1.5)];
    let (cover, out) = (dir.join("ปก.jpg"), dir.join("ออก"));
    ffmpeg("-f lavfi -i color=red:s=32x48 -frames:v 1", &cover);
    let tools = tools();
    let made = make(
        &shots,
        Some(&cover),
        (&out, "รวม"),
        &ctx(&tools, dir),
        &|_| {},
    )
    .unwrap();
    let held = crate::app::streams::mkv_attachments(&tools, Path::new(&made.path)).unwrap();
    let names: Vec<&str> = held
        .iter()
        .map(|a| crate::app::streams::attached_name(&a.0))
        .collect();
    assert_eq!(names, ["one.ttf", "both.ttf", "two.ttf", "cover.jpg"]);
}
