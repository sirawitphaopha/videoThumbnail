use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::testkit::{clip, ffmpeg, job, listing, made};

/// คาดขนาดของงานนี้ แล้วต้องไม่เหลือไฟล์ที่ลอง
fn guess(j: &EncodeJob) -> Estimate {
    let work = TempDir::new("venc-est-work");
    let cx = Ctx {
        tools: &tools(),
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop: &|| false,
        emit: &|_| {},
    };
    let e = estimate(j, &cx).unwrap_or_else(|p| panic!("{p:?}"));
    assert_eq!(listing(work.path()), Vec::<String>::new());
    e
}

#[test]
fn tried_spots_stay_inside_the_movie() {
    assert_eq!(windows(3.0, 12.0), [[3.0, 15.0]], "เรื่องสั้นลองทั้งเรื่อง");
    let w = windows(0.0, 6000.0);
    assert_eq!(w.len(), 8);
    assert_eq!((w[0], w[7]), ([373.75, 376.25], [5623.75, 5626.25]));
    assert!(
        windows(0.0, 20.5)
            .iter()
            .all(|s| s[0] >= 0.0 && s[1] <= 20.5)
    );
}

/// ช่วงที่บอกครอบของจริง แม้เรื่องมีช่วงยากกระจุกอยู่ · ไบต์ของหนังเทสหนึ่งนาทีที่ crf 28 ทีละ 2.5 วินาที
/// ลองสี่ช่วงแบบเดิมคาดได้ครึ่งเดียวของจริง และของจริงหลุดช่วงที่บอก (BUGS ข้อ 1162)
#[test]
fn a_hard_stretch_stays_inside_the_range() {
    let real = [
        92.0, 74.0, 72.0, 72.0, 2349.0, 2166.0, 2273.0, 2600.0, 52.0, 43.0, 47.0, 72.0, 655.0,
        374.0, 359.0, 330.0, 525.0, 17.0, 20.0, 17.0, 63.0, 59.0, 401.0, 127.0,
    ];
    let truth = real.iter().sum::<f64>() / 60.0;
    let rates: Vec<f64> = windows(0.0, 60.0)
        .iter()
        .map(|spot| real[(spot[0] / 2.5).round() as usize] / 2.5)
        .collect();
    let mean = rates.iter().sum::<f64>() / rates.len() as f64;
    assert!(
        (mean - truth).abs() < margin(&rates, mean),
        "{mean} {truth}"
    );
    assert_eq!(margin(&[5.0; 8], 5.0), 0.0, "ทุกช่วงเท่ากัน ไม่ต้องเผื่อ");
    assert_eq!(margin(&[100.0], 100.0), 2.0);
}

/// ลองกับไฟล์จริง คาดไว้ต้องใกล้ของที่ได้ และไม่เหลือไฟล์ลอง
#[test]
fn the_estimate_is_close_to_the_real_file() {
    let dir = TempDir::new("venc-est");
    let src = clip(dir.path(), "ต้น.mkv", "yuv420p");
    for (encoder, mode) in [("x264", "crf"), ("ffv1", "lossless")] {
        let mut j = job(&src, dir.path(), encoder, "mkv");
        j.spec.video.rate.mode = mode.into();
        let e = guess(&j);
        let (r, _) = made(&j);
        let ratio = e.bytes as f64 / r.size as f64;
        assert!(
            (0.8..1.25).contains(&ratio),
            "{encoder} คาด {} ได้ {}",
            e.bytes,
            r.size
        );
        assert!(
            e.low <= e.bytes && e.bytes <= e.high && e.fps > 1.0 && e.seconds > 0.0,
            "{e:?}"
        );
    }
}

/// ช่วงที่ลองเริ่มด้วยเฟรมหลักเสมอ นับตรง ๆ แล้วภาพที่แทบไม่ขยับคาดใหญ่เกินจริงหลายเท่า
#[test]
fn the_opening_key_frame_does_not_count_as_every_frame() {
    let calm = Tried {
        bytes: 100_000.0 + 59.0 * 1000.0,
        first: 100_000.0,
        frames: 60.0,
        took: 1.0,
        secs: 2.5,
    };
    // เฟรมธรรมดา 1000 ไบต์ กับเฟรมหลัก 100,000 ไบต์ทุก 250 เฟรม
    assert!((calm.rate() - 1400.0 * 24.0).abs() < 1.0, "{}", calm.rate());
    let unknown = Tried { first: 0.0, ..calm };
    assert!((unknown.rate() - 159_000.0 / 2.5).abs() < 1.0);
    // ทุกเฟรมเป็นเฟรมหลัก ต้องได้เท่าเดิม
    let all_keys = Tried {
        bytes: 60_000.0,
        first: 1000.0,
        ..unknown
    };
    let off = all_keys.rate() / (60_000.0 / 2.5);
    assert!((1.0..1.01).contains(&off), "{off}");
}

/// หนังจริงหนึ่งนาทีที่ขยับน้อย คาดไว้ต้องใกล้ของที่ได้
#[test]
fn a_calm_film_is_guessed_close() {
    let dir = TempDir::new("venc-est-calm");
    let src = dir.path().join("นิ่ง.mkv");
    ffmpeg(
        "-f lavfi -i testsrc=s=640x360:r=24:d=60 -pix_fmt yuv420p -c:v libx264 -preset ultrafast -crf 10",
        &[],
        &src,
    );
    let j = job(&src, dir.path(), "x264", "mkv");
    let e = guess(&j);
    let (r, _) = made(&j);
    let ratio = e.bytes as f64 / r.size as f64;
    assert!(
        (0.8..1.25).contains(&ratio),
        "คาด {} ได้ {}",
        e.bytes,
        r.size
    );
}

/// ตั้งบิตเรตไว้แล้ว ขนาดคือบิตเรตคูณเวลา ไม่ใช่เลขที่หักเฟรมหลักออกจากผลลอง (AUDIT encode ข้อ 31)
#[test]
fn a_chosen_bitrate_is_the_size() {
    let measured = Estimate {
        bytes: 3_800_000_000,
        low: 3_000_000_000,
        high: 4_600_000_000,
        fps: 50.0,
        seconds: 9000.0,
    };
    let mut rate = Rate {
        mode: "bitrate".into(),
        ..Rate::default()
    };
    let e = as_set(measured.clone(), &rate, 7_200_000_000);
    assert_eq!((e.bytes, e.low), (7_200_000_000, 3_000_000_000));
    assert_eq!(e.high, 7_560_000_000);
    assert_eq!((e.fps, e.seconds), (50.0, 9000.0), "ความเร็วยังมาจากที่ลอง");
    // ตั้งขนาดไว้ ไม่เกินขนาดที่ตั้ง
    (rate.mode, rate.size_mb) = ("size".into(), 7000.0);
    let e = as_set(measured.clone(), &rate, 7_200_000_000);
    assert_eq!((e.bytes, e.high), (7_000_000_000, 7_000_000_000));
    rate.mode = "crf".into();
    assert_eq!(as_set(measured.clone(), &rate, 1), measured);
}

/// หนังหนึ่งนาทีที่ตั้งบิตเรต คาดไว้ต้องใกล้ของที่ได้จริง
#[test]
fn a_film_with_a_chosen_bitrate_is_guessed_close() {
    let dir = TempDir::new("venc-est-rate");
    let src = dir.path().join("ต้น.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=640x360:r=24:d=60 -pix_fmt yuv420p -c:v libx264 -preset ultrafast -crf 10",
        &[],
        &src,
    );
    let mut j = job(&src, dir.path(), "x264", "mkv");
    (j.spec.video.rate.mode, j.spec.video.rate.kbps) = ("bitrate".into(), 1000);
    let e = guess(&j);
    let (r, _) = made(&j);
    let ratio = e.bytes as f64 / r.size as f64;
    assert!(
        (0.93..1.07).contains(&ratio),
        "คาด {} ได้ {}",
        e.bytes,
        r.size
    );
    assert!(e.high >= r.size, "{e:?} {}", r.size);
}

/// เสียงที่หัวไฟล์ไม่จดบิตเรต ได้เลขจากของจริง ไม่ใช่ที่เดาตามชนิด (AUDIT encode ข้อ 32)
#[test]
fn sound_without_a_bitrate_is_weighed() {
    let dir = TempDir::new("venc-est-sound");
    let src = dir.path().join("เสียง.mkv");
    ffmpeg(
        "-f lavfi -i testsrc=s=160x90:r=24:d=40 -f lavfi -i anoisesrc=d=40:r=48000:a=0.3 -c:v libx264 -preset ultrafast -c:a flac",
        &[],
        &src,
    );
    let mut info = source::read(&tools(), &src).unwrap();
    assert_eq!(info.audio[0].bitrate, None);
    weigh_sound(&mut info, &tools(), &windows(0.0, 40.0));
    let told = info.audio[0].bitrate.unwrap() as f64;
    let only = dir.path().join("เสียง.flac");
    ffmpeg("-i @ -map 0:a -c copy", &[&src], &only);
    let real = std::fs::metadata(&only).unwrap().len() as f64 * 8.0 / 40.0;
    assert!((told / real - 1.0).abs() < 0.03, "วัดได้ {told} จริง {real}");
}

/// ลองครบแปดช่วงแล้ว ไฟล์ลองต้องไม่เคยอยู่พร้อมกันเกินหนึ่งไฟล์ (AUDIT encode ข้อ 33)
#[test]
fn only_one_tried_file_exists_at_a_time() {
    let dir = TempDir::new("venc-est-room");
    let src = dir.path().join("ต้น.mkv");
    ffmpeg(
        "-f lavfi -i testsrc=s=160x90:r=24:d=40 -pix_fmt yuv420p -c:v libx264 -preset ultrafast",
        &[],
        &src,
    );
    let work = TempDir::new("venc-est-room-work");
    let most = std::sync::atomic::AtomicUsize::new(0);
    let count = |_: Step| {
        let folders = std::fs::read_dir(work.path()).unwrap().flatten();
        let files = folders.filter_map(|f| std::fs::read_dir(f.path()).ok());
        let tried = files
            .flat_map(Iterator::flatten)
            .filter(|f| f.file_name().to_string_lossy().contains("partial-try"));
        most.fetch_max(tried.count(), std::sync::atomic::Ordering::SeqCst);
    };
    let cx = Ctx {
        tools: &tools(),
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop: &|| false,
        emit: &count,
    };
    estimate(&job(&src, dir.path(), "x264", "mkv"), &cx).unwrap();
    assert_eq!(most.into_inner(), 1);
}

/// หัวไฟล์ไม่จดบิตเรตของภาพ เอาเสียงออกแล้วขนาดต้องลด และบอกเป็นช่วง (AUDIT encode ข้อ 63)
#[test]
fn a_copied_picture_does_not_carry_the_sound() {
    let mut src = crate::vencode::testkit::paper();
    let sound = 448_000 * 100 / 8;
    let mute = copied(&src, 100.0, 0);
    assert_eq!(mute.bytes, src.size - sound);
    assert_eq!(copied(&src, 100.0, sound).bytes, src.size);
    assert!(mute.low < mute.bytes && mute.bytes < mute.high);
    src.video.bitrate = Some(8_000_000);
    let known = copied(&src, 100.0, 0);
    assert_eq!((known.low, known.high), (100_000_000, 100_000_000));
}
