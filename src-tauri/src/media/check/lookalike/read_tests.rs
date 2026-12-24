use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::media::check::lookalike::looks::same_film;
use crate::vencode::testkit::ffmpeg;

const LONG: usize = 300;
/// หนังปลอม ฉากละสามวินาที แต่ละฉากเป็นลายคนละแบบจากเลขสุ่มเดียวกัน
fn film(dir: &TempDir, name: &str, seed: usize, more: &str) -> std::path::PathBuf {
    let out = dir.path().join(format!("{name}.mkv"));
    let scene = format!("floor(T/3)+{seed}*1000");
    let blob = |n: usize| {
        let place = |k: usize| format!("mod(sin(({scene})*{}.7)*43758.5\\,1)", n * 7 + k);
        format!(
            "130*exp(-(pow(X/W-abs({}),2)+pow(Y/H-abs({}),2))*18)",
            place(1),
            place(2)
        )
        .replace(',', "\\,")
        .replace("\\\\,", "\\,")
    };
    let light = format!("30+{}+{}+{}", blob(1), blob(2), blob(3));
    let picture = format!("nullsrc=s=192x108:r=4:d={LONG},geq=lum='{light}':cb=128:cr=128");
    ffmpeg(
        &format!("-f lavfi -i {picture} {more} -c:v libx264 -preset ultrafast"),
        &[],
        &out,
    );
    out
}

/// คนละขนาด คนละขอบดำ คนละความสว่าง คนละระยะคีย์เฟรม ยังเป็นเรื่องเดียวกัน
#[test]
fn a_smaller_copy_with_bars_is_still_the_same_film() {
    let dir = TempDir::new("lookalike-read");
    let one = film(&dir, "เต็ม", 1, "-g 40 -crf 18");
    let two = film(
        &dir,
        "เล็ก",
        1,
        "-vf scale=128:72,eq=brightness=0.06,pad=128:96:0:12 -g 12 -crf 32",
    );
    let three = film(&dir, "อื่น", 2, "-g 40 -crf 18");
    let long = LONG as f64;
    let [a, b, c] = [&one, &two, &three].map(|f| read(&tools(), f, long).unwrap());
    assert!(a.len() > 20 && b.len() > 20, "{} {}", a.len(), b.len());
    let same = same_film(&a, &b, [long, long]).expect("ต้องจับคู่ได้");
    assert!((same.at[0] - same.at[1]).abs() < 1.6, "{same:?}");
    assert_eq!(same_film(&a, &c, [long, long]), None);
}

/// ไฟล์ที่มีคีย์เฟรมเดียวต้องถอดทุกเฟรมแทน
#[test]
fn a_file_with_one_key_frame_is_read_in_full() {
    let dir = TempDir::new("lookalike-one");
    let path = film(
        &dir,
        "คีย์เดียว",
        1,
        "-g 9999 -keyint_min 9999 -sc_threshold 0",
    );
    assert!(read(&tools(), &path, LONG as f64).unwrap().len() > 60);
    let torn = dir.path().join("เสีย.mkv");
    std::fs::write(&torn, b"not a film").unwrap();
    assert!(read(&tools(), &torn, 100.0).is_err());
}

#[test]
fn short_films_are_read_almost_whole() {
    assert_eq!(window(7200.0), [180.0, 240.0]);
    let [from, long] = window(100.0);
    assert!(from + long <= 100.0 && long >= 80.0);
}
