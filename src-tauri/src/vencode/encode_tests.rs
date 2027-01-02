//! ผลของตัวเข้ารหัสแต่ละตัว ไฟล์จริงทุกคู่ lossless HDR หลายรอบ และการแบ่งบิต (BUGS ข้อ 1068)
use crate::app::finish::Trouble;
use std::path::{Path, PathBuf};
use std::time::Duration;

use super::codecs::table;
use super::testkit::*;
use crate::app::testkit::{TempDir, tools};

/// ทุกตัวเข้ารหัสซีพียูกับทุกกล่องที่ตารางบอกว่าใส่ได้ รวมวิดีโอล้วน ต้องได้ไฟล์จริงเฟรมครบ
/// ตัวตรวจในงานถอดทั้งไฟล์ นับเฟรม และเทียบชนิดภาพให้แล้ว ที่นี่ดูว่ามันไม่ปล่อยผ่านเกิน
#[test]
fn every_cpu_encoder_fills_every_container_it_claims() {
    let dir = TempDir::new("venc-all");
    let src = clip(dir.path(), "ต้น.mkv", "yuv420p");
    let mut pairs: Vec<(&str, &str)> = vec![];
    for c in table().codecs.iter().filter(|c| c.hardware.is_empty()) {
        // คัดลอกภาพใช้ชนิดของต้นฉบับ มีเทสของตัวเอง
        if c.is_copy() {
            continue;
        }
        pairs.extend(c.containers.iter().map(|b| (c.id, *b)));
        if !c.raw_ext.is_empty() {
            pairs.push((c.id, "raw"));
        }
    }
    assert!(pairs.len() > 60, "ตารางหาย เหลือ {} คู่", pairs.len());
    let bad = try_all(&pairs, |(encoder, container)| {
        let out = TempDir::new("venc-one");
        let mut j = job(&src, out.path(), encoder, container);
        let (mode, crf) = rate_mode(encoder);
        j.spec.video.rate.mode = mode;
        j.spec.video.rate.crf = crf;
        // เสียงของต้นทางเป็น FLAC บางกล่องใส่ไม่ได้
        j.spec.audio.mode = "none".into();
        let r = run(&j).map_err(|p| format!("{encoder} {container} {} {:?}", p.title, p.detail))?;
        let info = read(&r.path);
        let ext = PathBuf::from(&r.path);
        let ext = ext.extension().unwrap().to_string_lossy();
        let want = if *container == "raw" {
            codecs_of(encoder).raw_ext
        } else {
            container
        };
        if r.frames != 48 || info.video.codec != codecs_of(encoder).codec || ext != want {
            return Err(format!(
                "{encoder} {container} {} เฟรม {} .{ext}",
                r.frames, info.video.codec
            ));
        }
        if listing(out.path()).len() != 1 {
            return Err(format!(
                "{encoder} {container} เหลือไฟล์ {:?}",
                listing(out.path())
            ));
        }
        Ok(())
    });
    assert!(
        bad.is_empty(),
        "{} จาก {} คู่\n{}",
        bad.len(),
        pairs.len(),
        bad.join("\n")
    );
}

/// lossless ต้องตรงทุกเฟรมทั้งต้นฉบับ 8 และ 10 บิต แม้ชุดจะตั้งบิตไว้เป็นอย่างอื่น (รายงานข้อ 12.10)
#[test]
fn lossless_keeps_every_pixel_at_the_source_depth() {
    let dir = TempDir::new("venc-exact");
    let list: Vec<(PathBuf, &str, &str)> = ["yuv420p", "yuv420p10le", "yuv422p10le", "yuv444p"]
        .iter()
        .flat_map(|pix| {
            let src = clip(dir.path(), &format!("{pix}.mkv"), pix);
            ["x264", "x265", "ffv1", "vp9"].map(|e| (src.clone(), e, *pix))
        })
        .collect();
    let bad = try_all(&list, |(src, encoder, pix)| {
        let out = TempDir::new("venc-one");
        let mut j = job(src, out.path(), encoder, "mkv");
        j.spec.video.rate.mode = "lossless".into();
        // ค่าที่ค้างมาจากชุดอื่นต้องไม่มีผล
        j.spec.video.bits = 8;
        j.spec.video.chroma = "420".into();
        let r = run(&j).map_err(|p| format!("{encoder} {pix} {} {:?}", p.title, p.detail))?;
        let got = read(&r.path).video.pix_fmt;
        if got != *pix || frame_hashes(src) != frame_hashes(Path::new(&r.path)) {
            return Err(format!("{encoder} {pix} ได้ {got}"));
        }
        Ok(())
    });
    assert!(bad.is_empty(), "{}", bad.join("\n"));
}

/// ภาพช่วงเต็มแบบกล้องกับมือถือ ถูกบีบลงช่วงทีวีเงียบ ๆ แล้วไม่เรียกว่า lossless
#[test]
fn full_range_video_stays_full_range() {
    let dir = TempDir::new("venc-range");
    let src = dir.path().join("เต็มช่วง.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=1 -vf scale=out_range=pc,format=yuv420p -color_range pc -c:v libx264 -qp 0 -preset ultrafast",
        &[],
        &src,
    );
    let was = read(&src.to_string_lossy()).video;
    assert_eq!(was.range, "pc", "คลิปลองต้องเป็นช่วงเต็ม");
    for (encoder, mode) in [
        ("x264", "lossless"),
        ("x265", "lossless"),
        ("ffv1", "lossless"),
        ("vp9", "lossless"),
        ("svt-av1", "lossless"),
        ("x265", "crf"),
    ] {
        let mut j = job(&src, dir.path(), encoder, "mkv");
        j.spec.video.rate.mode = mode.into();
        let (r, info) = made(&j);
        assert_eq!(info.video.range, "pc", "{encoder} {mode}");
        if mode == "lossless" {
            assert_eq!(
                frame_hashes(Path::new(&r.path)),
                frame_hashes(&src),
                "{encoder}"
            );
        }
    }
}

/// ต้นฉบับ 10 บิตกับตัวที่เก็บได้แค่ 8 บิต ต้องไม่เริ่ม
#[test]
fn lossless_that_would_drop_bits_does_not_start() {
    let dir = TempDir::new("venc-drop");
    let src = clip(dir.path(), "ten.mkv", "yuv420p10le");
    let out = TempDir::new("venc-out");
    let mut j = job(&src, out.path(), "h264_nvenc", "mkv");
    j.spec.video.rate.mode = "lossless".into();
    let p = run(&j).unwrap_err();
    assert_eq!(p.kind, Trouble::Settings, "{p:?}");
    assert!(p.detail[0].contains("10 บิต"), "{p:?}");
    assert_eq!(listing(out.path()), Vec::<String>::new());
}

#[test]
fn hdr10_labels_and_screen_data_survive() {
    let dir = TempDir::new("venc-hdr");
    let src = hdr10(dir.path());
    let was = read(&src.to_string_lossy()).video;
    assert_eq!(was.hdr, "hdr10", "คลิปลองต้องเป็น HDR10 ก่อน");
    assert_eq!(
        was.mastering,
        "G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1)"
    );
    assert_eq!(was.max_cll, "1000,400");
    let list = [
        ("x265", "mkv"),
        ("x265", "mp4"),
        ("x264", "mkv"),
        ("svt-av1", "mkv"),
        ("svt-av1", "mp4"),
        ("vp9", "webm"),
        ("vvenc", "mkv"),
        ("ffv1", "mkv"),
        ("prores", "mov"),
    ];
    let bad = try_all(&list, |(encoder, container)| {
        let out = TempDir::new("venc-one");
        let mut j = job(&src, out.path(), encoder, container);
        j.spec.video.rate.mode = rate_mode(encoder).0;
        j.spec.audio.mode = "none".into();
        let r = run(&j).map_err(|p| format!("{encoder} {container} {} {:?}", p.title, p.detail))?;
        let v = read(&r.path).video;
        let same = v.hdr == "hdr10"
            && v.max_cll == was.max_cll
            && (&v.primaries, &v.transfer, &v.matrix)
                == (&was.primaries, &was.transfer, &was.matrix)
            && near_screen(&v.mastering, &was.mastering);
        if same && r.notes.iter().all(|n| !n.contains("ไม่ติดไป")) {
            Ok(())
        } else {
            Err(format!("{encoder} {container} {v:?} {:?}", r.notes))
        }
    });
    assert!(bad.is_empty(), "{}", bad.join("\n"));
}

/// AV1 เก็บพิกัดสีเป็นเศษส่วนของ 65536 เลขจึงต่างได้หนึ่งหน่วย
fn near_screen(a: &str, b: &str) -> bool {
    let nums = |s: &str| -> Vec<i64> {
        s.split(|c: char| !c.is_ascii_digit())
            .filter_map(|x| x.parse().ok())
            .collect()
    };
    let (a, b) = (nums(a), nums(b));
    a.len() == 10 && a.len() == b.len() && a.iter().zip(&b).all(|(x, y)| (x - y).abs() <= 1)
}

#[test]
fn hdr_becomes_plain_bt709_when_asked() {
    let dir = TempDir::new("venc-sdr");
    let src = hdr10(dir.path());
    let out = TempDir::new("venc-out");
    let mut j = job(&src, out.path(), "x264", "mp4");
    j.spec.audio.mode = "none".into();
    j.spec.video.bits = 8;
    let p = run(&j).unwrap_err();
    assert!(
        p.detail[0].contains("สีจะซีด"),
        "HDR ลง 8 บิตเฉย ๆ ต้องไม่เริ่ม {p:?}"
    );
    j.spec.video.hdr = "sdr".into();
    let (_, info) = made(&j);
    let v = info.video;
    assert_eq!(
        (v.primaries.as_str(), v.transfer.as_str(), v.matrix.as_str()),
        ("bt709", "bt709", "bt709")
    );
    assert_eq!(
        (v.hdr.as_str(), v.mastering.as_str(), v.max_cll.as_str()),
        ("", "", ""),
        "ข้อมูลจอค้างทีวีจะเปิดเป็น HDR"
    );
    assert_eq!((v.bits, v.range.as_str()), (8, "tv"));
}

#[test]
fn two_and_three_passes_give_whole_files() {
    let dir = TempDir::new("venc-pass");
    let src = clip(dir.path(), "ต้น.mkv", "yuv420p");
    let list = [
        ("x264", 2),
        ("x264", 3),
        ("x265", 2),
        ("x265", 3),
        ("svt-av1", 2),
        ("vp9", 2),
        ("aom", 2),
        ("vvenc", 2),
        ("mpeg2", 2),
        ("xvid", 2),
    ];
    let bad = try_all(&list, |(encoder, passes)| {
        let out = TempDir::new("venc-ปลายทาง");
        let mut j = job(&src, out.path(), encoder, "mkv");
        j.spec.video.rate.mode = "bitrate".into();
        j.spec.video.rate.kbps = 400;
        j.spec.video.rate.passes = *passes;
        let r = run(&j).map_err(|p| format!("{encoder} {passes} {} {:?}", p.title, p.detail))?;
        let rounds = r.commands.iter().filter(|c| c.contains(" -pass ")).count();
        if r.frames != 48 || rounds != usize::from(*passes) || listing(out.path()).len() != 1 {
            return Err(format!(
                "{encoder} {passes} รอบ ทำจริง {rounds} {:?}",
                listing(out.path())
            ));
        }
        Ok(())
    });
    assert!(bad.is_empty(), "{}", bad.join("\n"));
}

#[test]
fn a_size_limit_is_never_passed() {
    let dir = TempDir::new("venc-size");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    for (container, mb, passes) in [("mp4", 0.12, 2), ("mkv", 0.2, 1), ("ts", 0.25, 2)] {
        let out = TempDir::new("venc-out");
        let mut j = job(&src, out.path(), "x264", container);
        j.spec.video.rate.mode = "size".into();
        j.spec.video.rate.size_mb = mb;
        j.spec.video.rate.passes = passes;
        j.spec.audio.mode = "convert".into();
        j.spec.audio.spec = aac(96);
        let (r, made) = made(&j);
        // ซับ ASS ของต้นฉบับใช้ Arial 1 MB ฝังแล้วเกินขนาดที่ตั้ง ต้องไม่ฝังและบอกในผล (BUGS ข้อ 1511)
        if container == "mkv" {
            assert_eq!(made.fonts, 1);
            let told = |n: &String| n.starts_with("ไม่ได้ฝังฟอนต์");
            assert!(r.notes.iter().any(told), "{:?}", r.notes);
        }
        let limit = mb * 1e6;
        assert!(r.size as f64 <= limit, "{container} {} เกิน {limit}", r.size);
        assert!(
            r.size as f64 > limit * 0.4,
            "{container} {} เล็กกว่าที่ตั้งมาก",
            r.size
        );
    }
}

/// ฉากมืดมีเกรนตามด้วยฉากขยับ บิตน้อยมาก · สองรอบเทบิตให้ฉากแรกหมด ฉากหลังเหลือไม่ถึงหนึ่งในสาม
#[test]
fn a_tight_size_does_not_starve_later_scenes() {
    let dir = TempDir::new("venc-tight");
    let src = dir.path().join("เกรน.mkv");
    ffmpeg(
        "-f lavfi -i color=0x202028:s=320x180:r=24:d=4 -f lavfi -i testsrc2=s=320x180:r=24:d=8 \
         -filter_complex [0:v]format=yuv420p,noise=alls=14:allf=t[a];[1:v]format=yuv420p[b];[a][b]concat=n=2:v=1[v] -map [v] -c:v ffv1",
        &[],
        &src,
    );
    let mut j = job(&src, dir.path(), "x264", "mp4");
    j.spec.video.params.insert("preset".into(), "medium".into());
    j.spec.video.rate.mode = "size".into();
    j.spec.video.rate.size_mb = 0.18;
    let (r, _) = made(&j);
    assert!(r.size <= 180_000, "{}", r.size);
    let share = bytes_from(Path::new(&r.path), 4.0) as f64 / r.size as f64;
    assert!(share > 0.6, "สองในสามของเรื่องได้บิตแค่ {:.0}%", share * 100.0);
}

/// ทุกตัวที่ตารางบอกว่าตั้งเพดานได้ ต้องเริ่มได้จริง
#[test]
fn every_claimed_ceiling_starts() {
    let dir = TempDir::new("venc-cap");
    let src = clip(dir.path(), "ต้น.mkv", "yuv420p");
    let list: Vec<(&str, &str)> = table()
        .codecs
        .iter()
        .filter(|c| c.hardware.is_empty())
        .flat_map(|c| c.caps.iter().map(|m| (c.id, m.as_str())))
        .filter(|(_, m)| *m != "size")
        .collect();
    assert!(list.len() > 12, "{list:?}");
    let bad = try_all(&list, |(encoder, mode)| {
        let out = TempDir::new("venc-one");
        let mut j = job(&src, out.path(), encoder, "mkv");
        let r = &mut j.spec.video.rate;
        (r.mode, r.kbps, r.max_kbps) = ((*mode).into(), 400, 900);
        r.crf = rate_mode(encoder).1;
        run(&j)
            .map(|_| ())
            .map_err(|p| format!("{encoder} {mode} {} {:?}", p.title, p.detail))
    });
    assert!(bad.is_empty(), "{}", bad.join("\n"));
}

/// ไบต์ของภาพตั้งแต่เวลานี้ไป
fn bytes_from(file: &Path, at: f64) -> u64 {
    let args = [
        "-v",
        "error",
        "-select_streams",
        "V:0",
        "-show_entries",
        "packet=pts_time,size",
        "-of",
        "csv=p=0",
        &file.to_string_lossy(),
    ];
    let out =
        crate::app::tools::run_tool_timeout(&tools(), "ffprobe", args, Duration::from_secs(60))
            .unwrap();
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter_map(|l| l.trim().split_once(','))
        .filter(|(t, _)| t.parse::<f64>().is_ok_and(|t| t >= at))
        .filter_map(|(_, n)| n.trim_end_matches(',').parse::<u64>().ok())
        .sum()
}

/// ชื่อกับรุ่นของตัวเข้ารหัสมาจากตัวมันเอง
#[test]
fn encoders_introduce_themselves() {
    let dir = TempDir::new("venc-who");
    let src = clip(dir.path(), "ต้น.mkv", "yuv420p");
    for (encoder, start) in [
        ("x264", "x264 core 1"),
        ("x265", "x265 "),
        ("svt-av1", "SVT-AV1 v"),
        ("vvenc", "VVenC 1."),
        ("vp9", "VP9 1."),
        ("aom", "Lavc"),
    ] {
        let (r, _) = made(&job(&src, dir.path(), encoder, "mkv"));
        let digits = r.encoder.chars().filter(char::is_ascii_digit).count();
        assert!(
            r.encoder.starts_with(start) && digits >= 3,
            "{encoder} บอกว่า {}",
            r.encoder
        );
        assert!(
            r.commands
                .iter()
                .all(|c| !c.contains("ms-kit-venc-who") || c.contains("ต้น.mkv")),
            "คำสั่งยังมีที่อยู่โฟลเดอร์ชั่วคราว {:?}",
            r.commands
        );
    }
}
