use super::super::spec::Play;
use super::super::testkit::{Room, film, spec};
use super::*;
use crate::app::testkit::tools;

fn line(machine: &Machine) -> String {
    let words = machine.args.iter().map(|a| a.to_string_lossy());
    format!("{} {}", machine.tool, words.collect::<Vec<_>>().join(" "))
}

/// คำสั่งทุกตัวของค่าชุดนี้ จากม้วนจริงหนึ่งม้วน
fn lines(roll: &Roll, change: impl FnOnce(&mut AnimSpec), kind: Kind) -> Vec<String> {
    let mut s = spec(kind, 0.0, 1.0);
    s.effort = 1;
    change(&mut s);
    let maker = Maker::of(&s, &tools());
    let dial = Dial {
        level: maker.levels(&s).0,
        width: roll.size.w,
    };
    let machines = maker.machines(&s, roll, dial, Path::new("D:\\ออก.x"));
    machines.iter().map(line).collect()
}

#[test]
fn commands_say_everything_that_matters() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let roll = room.roll(&film, &spec(Kind::Gif, 0.0, 1.0)).unwrap();
    let gif = |change: fn(&mut AnimSpec)| lines(&roll, change, Kind::Gif);
    let has = |line: &str, all: &[&str]| {
        for want in all {
            assert!(line.contains(want), "ไม่มี {want} ใน {line}");
        }
    };
    // 🔴 ความกว้าง เฟรมเรต ตารางสี ขาดตัวไหนไฟล์ผิดโดยไม่บอก
    let usual = &gif(|_| {})[0];
    has(
        usual,
        &[
            "gifski ",
            "--fps 12.000000",
            "--width 160",
            "--height 90",
            "--quality 60",
            "--repeat 0",
            "--y4m-color-override bt709",
        ],
    );
    has(
        &gif(|s| (s.motion, s.lossy) = (30, 100))[0],
        &["--motion-quality 30", "--lossy-quality 60"],
    );
    // จำนวนรอบที่ตั้งคือเล่นทั้งหมด ที่จดในไฟล์คือเล่นซ้ำอีก
    has(&gif(|s| s.rounds = 1)[0], &["--repeat -1"]);
    has(&gif(|s| s.rounds = 3)[0], &["--repeat 2"]);
    has(&gif(|s| s.effort = 0)[0], &["--fast"]);
    has(&gif(|s| s.effort = 2)[0], &["--extra"]);
    let own = gif(|s| s.colors = 16);
    assert_eq!(own.len(), 2);
    has(&own[0], &["palettegen=max_colors=17"]);
    has(&own[1], &["dither=sierra2_4a", "-loop 0"]);
    has(&gif(|s| s.dither = "bayer".into())[0], &["max_colors=256"]);
    has(&gif(|s| s.dither = "bayer".into())[1], &["dither=bayer"]);
    let webp = |change: fn(&mut AnimSpec)| lines(&roll, change, Kind::Webp).remove(0);
    has(
        &webp(|s| s.rounds = 1),
        &["-quality 60", "-compression_level 1", "-loop 1", "-r 12 "],
    );
    has(
        &webp(|s| s.lossless = true),
        &["-lossless 1", "-pix_fmt bgra"],
    );
    let avif = |change: fn(&mut AnimSpec)| lines(&roll, change, Kind::Avif).remove(0);
    has(
        &avif(|s| s.effort = 7),
        &["-preset 6 ", "-pix_fmt yuv420p "],
    );
    has(
        &avif(|s| s.bits = 10),
        &["-pix_fmt yuv420p10le", "-preset 12"],
    );
}

/// ไม่มี gifski ก็ยังทำ GIF ได้
#[test]
fn without_gifski_ffmpeg_does_it() {
    let nowhere = Path::new("D:\\ไม่มีเครื่องมือ");
    let s = spec(Kind::Gif, 0.0, 1.0);
    assert_eq!(Maker::of(&s, nowhere), Maker::Palette);
    assert_eq!(Maker::of(&s, &tools()), Maker::Gifski);
}

/// crf 0 ของ ffmpeg แปลว่าไม่ได้ตั้ง คุณภาพ 100 จึงต้องไม่ใช่ 0
#[test]
fn best_quality_is_never_unset() {
    assert_eq!([100, 65, 1, 0].map(crf), [1, 23, 63, 63]);
}

#[test]
fn levels_never_start_below_their_floor() {
    let mut s = spec(Kind::Webp, 0.0, 1.0);
    s.quality = 10;
    assert_eq!(Maker::Webp.levels(&s), (10, 10));
    s.quality = 80;
    assert_eq!(Maker::Webp.levels(&s), (80, 30));
    s.lossless = true;
    assert_eq!(Maker::Webp.levels(&s), (80, 80));
    assert_eq!(s.play, Play::Forward);
}
