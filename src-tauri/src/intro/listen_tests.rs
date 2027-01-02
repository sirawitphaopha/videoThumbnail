use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::intro::find::same_song;
use crate::vencode::testkit::ffmpeg;

const RATE: usize = 11025;

/// ทำนองสุ่มที่ทำซ้ำได้ เปลี่ยนโน้ตทุกหนึ่งในสี่วินาที สามเสียงพร้อมกัน
fn tune(seed: u64, secs: usize) -> Vec<i16> {
    let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    let mut note = || {
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        110.0 * 2f64.powf((x % 48) as f64 / 12.0)
    };
    let mut chord = [0.0; 3];
    // ความยาวต้องครบวินาทีพอดี ภาพตัดในหนังวางตามจำนวนวินาทีนี้
    let sample = |n: usize| {
        if n.is_multiple_of(RATE / 4) {
            chord = [note(), note(), note()];
        }
        let t = n as f64 / RATE as f64;
        let wave = |f: &f64| (t * f * std::f64::consts::TAU).sin();
        (chord.iter().map(wave).sum::<f64>() * 6000.0) as i16
    };
    (0..secs * RATE).map(sample).collect()
}

fn wav(samples: &[i16]) -> Vec<u8> {
    let data: Vec<u8> = samples.iter().flat_map(|s| s.to_le_bytes()).collect();
    let (rate, long) = (RATE as u32, data.len() as u32);
    let mut out = b"RIFF".to_vec();
    out.extend((36 + long).to_le_bytes());
    out.extend(b"WAVEfmt \x10\0\0\0\x01\0\x01\0");
    out.extend(rate.to_le_bytes());
    out.extend((rate * 2).to_le_bytes());
    out.extend(b"\x02\0\x10\0data");
    out.extend(long.to_le_bytes());
    out.extend(data);
    out
}

/// หนังภาพนิ่งที่เปลี่ยนสีตรงต้นเพลงกับท้ายเพลง เสียงเป็นทำนองของตอน แล้วเพลง แล้วทำนองของตอน
fn episode(
    dir: &TempDir,
    name: &str,
    seed: u64,
    [before, after]: [usize; 2],
    song: &[i16],
    codec: &str,
) -> std::path::PathBuf {
    let story = tune(seed, before + after);
    let (head, tail) = story.split_at(before * RATE);
    let sound = dir.path().join(format!("{name}.wav"));
    std::fs::write(&sound, wav(&[head, song, tail].concat())).unwrap();
    let film = dir.path().join(format!("{name}.mkv"));
    // ช่วงยาวศูนย์วินาทีไม่ใส่ เพลงชิดต้นหรือท้ายไฟล์
    let parts: Vec<(&str, usize)> = [
        ("red", before),
        ("white", song.len() / RATE),
        ("blue", after),
    ]
    .into_iter()
    .filter(|(_, secs)| *secs > 0)
    .collect();
    let colors: String = parts
        .iter()
        .map(|(color, secs)| format!("-f lavfi -i color={color}:s=64x64:r=24:d={secs} "))
        .collect();
    let inputs: String = (0..parts.len()).map(|n| format!("[{n}]")).collect();
    ffmpeg(
        &format!(
            "{colors}-i @ -filter_complex {inputs}concat=n={0}:v=1[v] -map [v] -map {0}:a -c:v libx264 -preset ultrafast -c:a {codec}",
            parts.len()
        ),
        &[&sound],
        &film,
    );
    film
}

/// เพลงเดียวกันบีบคนละแบบ อยู่คนละเวลา หาเจอและปลายตรงเฟรมที่ภาพตัด
#[test]
fn a_real_song_is_found_in_two_files_and_lands_on_the_cut() {
    let dir = TempDir::new("intro-hear");
    let song = tune(77, 90);
    let one = episode(&dir, "1", 1, [40, 170], &song, "aac -b:a 96k");
    let two = episode(&dir, "2", 2, [73, 170], &song, "libopus -b:a 48k");
    let [a, b] = [&one, &two].map(|f| hear(&tools(), f, Side::Head).unwrap());
    let same = same_song(&a.print, &b.print).expect("หาเพลงไม่เจอ");
    for (heard, range, film, want) in [(&a, same.a, &one, 40.0), (&b, same.b, &two, 73.0)] {
        let rough = heard.secs(range, same.edge);
        // ปลายที่หาได้ต้องใกล้พอให้ตัวหาภาพตัดเก็บได้ แล้วตกตรงเฟรม
        for (got, cut) in rough.into_iter().zip([want, want + 90.0]) {
            assert!((got - cut).abs() < SNAP, "{got} ห่างจาก {cut} เกินไป");
            let near = snap(&tools(), film, got);
            assert!((near - cut).abs() < 0.03, "ภาพตัดที่ {cut} ได้ {near}");
        }
        assert_eq!(
            snap(&tools(), film, want + 20.0),
            want + 20.0,
            "ไม่มีภาพตัดใกล้ ๆ อยู่ที่เดิม"
        );
    }
    // ท้ายเรื่องไม่มีเพลงร่วมกัน
    let [a, b] = [&one, &two].map(|f| hear(&tools(), f, Side::Tail).unwrap());
    assert!(a.at > 100.0 && !a.print.is_empty());
    assert_eq!(
        same_song(&a.print, &b.print).map(|s| a.secs(s.a, s.edge)),
        None
    );
}

/// เสียงเริ่มช้ากว่าภาพหนึ่งวินาที ช่วงเพลงนับตามเวลาของหนัง ไม่ใช่นับจากเสียงตัวแรก (AUDIT encode ข้อ 101)
#[test]
fn a_late_sound_does_not_shift_the_song() {
    let dir = TempDir::new("intro-late");
    let song = tune(77, 90);
    let one = episode(&dir, "1", 1, [40, 170], &song, "aac -b:a 96k");
    let two = episode(&dir, "2", 2, [73, 170], &song, "aac -b:a 96k");
    let heard = |film: &std::path::Path| {
        let [a, b] = [film, &two].map(|f| hear(&tools(), f, Side::Head).unwrap());
        let same = same_song(&a.print, &b.print).expect("หาเพลงไม่เจอ");
        let start = head_of(&tools(), film, PATIENCE).unwrap().start;
        a.secs(same.a, same.edge).map(|at| at - start)
    };
    let on_time = heard(&one);
    for name in ["late.mkv", "late.ts"] {
        let late = dir.path().join(name);
        ffmpeg(
            "-i @ -itsoffset 1 -i @ -map 0:v -map 1:a -c copy",
            &[&one, &one],
            &late,
        );
        for (got, was) in heard(&late).into_iter().zip(on_time) {
            assert!((got - was - 1.0).abs() < 0.2, "{name} {was} กลายเป็น {got}");
        }
    }
}

/// เพลงเปิดที่ขึ้นตั้งแต่วินาทีศูนย์ เพลงปิดที่ยาวจนจบไฟล์ ตอนที่เอามาเทียบก็ต้องไม่คลาดตาม
#[test]
fn a_song_at_the_very_edge_of_a_file_is_not_shifted() {
    let dir = TempDir::new("intro-edge");
    let song = tune(78, 90);
    let film = |name: &str, seed, around| episode(&dir, name, seed, around, &song, "aac -b:a 96k");
    let ends = |side: Side, films: [&std::path::PathBuf; 2]| {
        let [a, b] = films.map(|f| hear(&tools(), f, side).unwrap());
        let same = same_song(&a.print, &b.print).expect("หาเพลงไม่เจอ");
        [a.secs(same.a, same.edge), b.secs(same.b, same.edge)]
    };
    let near = |got: f64, want: f64| assert!((got - want).abs() < SNAP, "{want} ได้ {got}");

    let [first, other] = ends(
        Side::Head,
        [&film("ต้น", 3, [0, 170]), &film("กลาง", 4, [73, 170])],
    );
    near(first[0], 0.0);
    near(other[0], 73.0);
    let [last, other] = ends(
        Side::Tail,
        [&film("ท้าย", 5, [170, 0]), &film("ก่อนท้าย", 6, [170, 20])],
    );
    near(last[1], 260.0);
    near(other[1], 260.0);
}

#[test]
fn a_silent_or_short_film_is_not_an_error() {
    let dir = TempDir::new("intro-mute");
    let film = dir.path().join("เงียบ.mkv");
    ffmpeg(
        "-f lavfi -i color=red:s=64x64:r=24:d=2 -c:v libx264",
        &[],
        &film,
    );
    assert_eq!(hear(&tools(), &film, Side::Head), Ok(Heard::default()));
}

#[test]
fn chapter_names_win_and_lookalikes_do_not() {
    let chapters = |all: &[(f64, &str)]| -> Vec<Chapter> {
        let one = |(start, title): &(f64, &str)| Chapter {
            start: *start,
            title: (*title).into(),
        };
        all.iter().map(one).collect()
    };
    let usual = chapters(&[
        (0.0, "Avant"),
        (62.0, "OP1"),
        (152.0, "Part A"),
        (1290.0, "Ending"),
        (1380.0, "Preview"),
    ]);
    assert_eq!(
        from_chapters(&usual, 1420.0),
        [Some([62.0, 152.0]), Some([1290.0, 1380.0])]
    );
    // บทสุดท้ายยาวถึงท้ายเรื่อง
    let last = chapters(&[(0.0, "オープニング"), (90.0, "本編"), (1330.0, "ED 2")]);
    assert_eq!(
        from_chapters(&last, 1420.0),
        [Some([0.0, 90.0]), Some([1330.0, 1420.0])]
    );
    let not = chapters(&[
        (0.0, "Episode 1"),
        (90.0, "Operation"),
        (300.0, "Edward"),
        (900.0, "Opening"),
    ]);
    assert_eq!(
        from_chapters(&not, 1420.0),
        [None, None],
        "ยาวเกินเพลง หรือแค่ขึ้นต้นเหมือน"
    );
    // หนังฝรั่งตั้งชื่อฉากเปิดเรื่องว่า Intro ข้ามแล้วพลาดเนื้อเรื่อง (AUDIT encode ข้อ 55)
    let film = chapters(&[(0.0, "Intro"), (100.0, "The Heist"), (6000.0, "Credits")]);
    assert_eq!(from_chapters(&film, 6100.0), [None, None]);
    let long = chapters(&[(0.0, "Opening"), (240.0, "Part A")]);
    assert_eq!(from_chapters(&long, 1420.0), [None, None], "ยาวกว่าเพลง");
}

/// ภาพเริ่มช้ากว่าเสียงครึ่งวินาที ภาพตัดใกล้ต้นไฟล์ต้องได้เวลาในไฟล์จริง (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 92)
#[test]
fn a_late_picture_does_not_shift_the_cut() {
    let dir = TempDir::new("intro-late-picture");
    for name in ["late.ts", "late.mkv"] {
        let film = dir.path().join(name);
        ffmpeg(
            "-f lavfi -i sine=d=6 -itsoffset 0.5 -f lavfi -i color=red:s=64x64:r=24:d=5,drawbox=c=white:t=fill:enable='gte(n\\,12)' -map 1:v -map 0:a -c:v libx264 -preset ultrafast -c:a aac",
            &[],
            &film,
        );
        // ภาพเริ่มที่ 0.5 ตัดที่เฟรม 12 คือครึ่งวินาทีต่อมา
        let cut = head_of(&tools(), &film, PATIENCE).unwrap().start + 1.0;
        let near = snap(&tools(), &film, cut + 0.2);
        assert!((near - cut).abs() < 0.05, "{name} ภาพตัดที่ {cut} ได้ {near}");
    }
}
