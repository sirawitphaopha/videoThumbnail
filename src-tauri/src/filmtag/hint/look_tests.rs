use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::ffmpeg;

/// หนังที่ความสว่างบอกเวลา วินาทีละสี่ระดับ คีย์เฟรมทุกเจ็ดวินาที
fn clip(dir: &Path, name: &str, size: &str, more: &str) -> std::path::PathBuf {
    let film = dir.join(name);
    let more = format!(
        "-f lavfi -i nullsrc=s={size}:r=5:d=52,geq=lum=16+floor(N/5)*4:cb=128:cr=128 -c:v libx264 -preset ultrafast -qp 0 -g 35 -keyint_min 35 -sc_threshold 0 {more}"
    );
    ffmpeg(more.trim(), &film);
    film
}

/// ความสว่างตรงกลางของแต่ละภาพ แปลงกลับเป็นวินาทีของหนัง
fn seconds(film: &Path, every: u32, first: usize) -> Vec<i64> {
    let source = pictures(&tools(), film, every, first);
    let mut blocks = Blocks::start(source, |_| SIDE * SIDE * 3).unwrap();
    let mut out = vec![];
    while let Some(picture) = blocks.next(&|| false).unwrap() {
        let light = f64::from(picture[(SIDE * SIDE / 2 + SIDE / 2) * 3]);
        out.push((light * 219.0 / 255.0 / 4.0).round() as i64);
    }
    out
}

#[test]
fn every_picture_is_the_frame_in_the_middle_of_its_span() {
    let dir = TempDir::new("hint-look");
    for (name, more) in [("ก.mp4", ""), ("ข.ts", "-output_ts_offset 100")] {
        let film = clip(dir.path(), name, "320x180", more);
        let near = |got: Vec<i64>, want: &[i64]| {
            // เศษท้ายเรื่องที่ไม่เต็มช่วงมีหรือไม่มีภาพก็ได้
            assert!(
                got.len() == want.len() || got.len() == want.len() + 1,
                "{name} {got:?}"
            );
            assert!(
                got.iter().zip(want).all(|(a, b)| (a - b).abs() <= 1),
                "{name} {got:?}"
            );
        };
        near(
            seconds(&film, 5, 0),
            &[2, 7, 12, 17, 22, 27, 32, 37, 42, 47],
        );
        // ทำต่อจากกลางเรื่อง เวลาไม่เลื่อน
        near(seconds(&film, 5, 7), &[37, 42, 47]);
        near(seconds(&film, 10, 3), &[34, 44]);
        near(seconds(&film, 5, 1), &[7, 12, 17, 22, 27, 32, 37, 42, 47]);
    }
}

#[test]
fn the_picture_fits_the_square_with_white_around() {
    let dir = TempDir::new("hint-look");
    let film = clip(dir.path(), "สูง.mp4", "90x180", "");
    let mut blocks = Blocks::start(pictures(&tools(), &film, 10, 0), |_| SIDE * SIDE * 3).unwrap();
    let picture = blocks.next(&|| false).unwrap().unwrap();
    assert_eq!(picture.len(), SIDE * SIDE * 3);
    let at = |x: usize, y: usize| picture[(y * SIDE + x) * 3];
    assert_eq!((at(2, 224), at(445, 224)), (255, 255));
    assert!(at(224, 2) < 40 && at(224, 445) < 40);
}

#[test]
fn a_file_that_is_not_a_film_says_why() {
    let dir = TempDir::new("hint-look");
    let film = dir.path().join("เสีย.mkv");
    std::fs::write(&film, "ไม่ใช่หนัง").unwrap();
    let mut blocks = Blocks::start(pictures(&tools(), &film, 5, 0), |_| 10).unwrap();
    assert!(matches!(blocks.next(&|| false), Err(Miss::Broken(why)) if !why.is_empty()));
}

#[test]
fn stopping_is_quick() {
    let dir = TempDir::new("hint-look");
    let film = clip(dir.path(), "ก.mp4", "320x180", "");
    let mut blocks = Blocks::start(pictures(&tools(), &film, 5, 0), |_| SIDE * SIDE * 3).unwrap();
    assert_eq!(blocks.next(&|| true), Err(Miss::Stopped));
    let since = std::time::Instant::now();
    drop(blocks);
    assert!(since.elapsed() < Duration::from_secs(3));
}

#[test]
fn colours_are_split_and_scaled_the_clip_way() {
    let out = planes(&[0, 128, 255, 255, 0, 0]);
    let want = [-1.7923, 1.9303, 0.1689, -1.7521, 2.1459, -1.4802];
    assert!(
        out.iter().zip(want).all(|(a, b)| (a - b).abs() < 1e-3),
        "{out:?}"
    );
}

#[test]
fn tags_are_found_by_name() {
    let list = format!("1girl\n\n{}\n", NAMES.join("\n"));
    assert_eq!(places(&list).unwrap(), std::array::from_fn(|n| n + 1));
    assert!(places("1girl\nnude").unwrap_err().contains("missionary"));
}

/// หนังธรรมดาป้อนภาพแบบเดียวกับตอนจูนค่าโหวต หนัง HDR แปลงแสงก่อน
#[test]
fn only_hdr_light_is_changed() {
    let dir = TempDir::new("hint-look");
    let plain = clip(dir.path(), "ธรรมดา.mp4", "320x180", "");
    let hdr = clip(
        dir.path(),
        "แสง.mkv",
        "320x180",
        "-vf setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc",
    );
    let filter = |film: &Path| {
        let command = pictures(&tools(), film, 5, 0);
        let args: Vec<_> = command
            .get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();
        args.into_iter().find(|a| a.starts_with("fps=")).unwrap()
    };
    assert!(!filter(&plain).contains("matrix") && !filter(&plain).contains("tonemap"));
    assert!(filter(&hdr).contains("tonemap"));
    let mut blocks = Blocks::start(pictures(&tools(), &hdr, 5, 0), |_| SIDE * SIDE * 3).unwrap();
    assert_eq!(
        blocks.next(&|| false).unwrap().map(|p| p.len()),
        Some(SIDE * SIDE * 3)
    );
}
