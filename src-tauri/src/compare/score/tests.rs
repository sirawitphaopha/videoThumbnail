//! วัดกับหนังจริงที่ทำเอง ทุกแบบวัด
use super::testkit::*;
use super::*;
use crate::app::testkit::TempDir;
use crate::scene::testkit::ctx;

/// ต้นฉบับเทียบกับตัวเองได้คะแนนเต็ม ทุกเฟรมถูกวัด เวลาเป็นของต้นฉบับ
#[test]
fn a_film_against_itself_is_perfect() {
    let dir = TempDir::new("score-same");
    let base = picture(dir.path(), "ก.mkv", "320x180", 2);
    for kind in KINDS {
        let run = score(kind, &base, &base, None);
        let score = &run.score;
        let (mean, min) = (score.mean.unwrap(), score.min.unwrap());
        match kind {
            ScoreKind::Ssimulacra2 | ScoreKind::Xpsnr => assert_eq!((mean, min), (100.0, 100.0)),
            ScoreKind::Butteraugli => assert_eq!((mean, min), (0.0, 0.0)),
            // VMAF ของภาพเดียวกันไม่ได้ร้อยทุกเฟรม เป็นแบบนี้ในตัวมันเอง
            ScoreKind::Vmaf => assert!(mean > 97.0 && min > 90.0, "{mean} {min}"),
        }
        let frames = if kind == ScoreKind::Vmaf { 47 } else { 48 };
        assert_eq!(score.frames, frames, "{}", kind.title());
        assert!(score.notes.is_empty() && score.why.is_empty(), "{score:?}");
        assert_eq!(run.points.len(), frames);
        let last = run.points[frames - 1][0];
        assert!((last - 47.0 / 24.0).abs() < 0.002, "{last}");
    }
}

/// crf ต่ำกว่าต้องได้คะแนนดีกว่าเสมอ ทุกแบบวัด และเลขอยู่ในช่วงที่แบบนั้นควรได้
#[test]
fn a_lower_crf_always_scores_better() {
    let dir = TempDir::new("score-crf");
    let base = picture(dir.path(), "a.mkv", "320x180", 1);
    let films: Vec<_> = [10, 18, 26, 34, 42].map(|q| crf(&base, q)).to_vec();
    for kind in KINDS {
        let means: Vec<f64> = films.iter().map(|f| mean(kind, &base, f)).collect();
        let better = |w: &[f64]| {
            if kind.low_is_good() {
                w[0] < w[1]
            } else {
                w[0] > w[1]
            }
        };
        assert!(means.windows(2).all(better), "{} {means:?}", kind.title());
        let (best, worst) = (means[0], means[4]);
        match kind {
            ScoreKind::Ssimulacra2 => assert!(best > 80.0 && worst < 50.0, "{means:?}"),
            ScoreKind::Butteraugli => assert!(best < 4.0 && worst > 6.0, "{means:?}"),
            ScoreKind::Vmaf => assert!(best > 90.0 && worst < 60.0, "{means:?}"),
            ScoreKind::Xpsnr => assert!(best > 36.0 && worst < 25.0, "{means:?}"),
        }
    }
}

/// เฟรมหายไปข้างเดียว เฟรมที่ไม่มีคู่ต้องไม่ถูกวัด ไม่เอาเฟรมข้างเคียงมาแทนจนคะแนนตกผิดความจริง (AUDIT encode ข้อ 93)
#[test]
fn a_frame_missing_from_one_side_is_skipped() {
    let dir = TempDir::new("score-hole");
    let whole = picture(dir.path(), "a.mkv", "320x180", 2);
    let film = crf(&whole, 18);
    let hole = |from: &Path, name: &str| {
        let how = "-c:v libx264 -preset veryfast -qp 0 -pix_fmt yuv420p";
        remake(from, name, "select='not(eq(n,30))'", how)
    };
    let (base_hole, film_hole) = (hole(&whole, "b.mkv"), hole(&film, "c.mkv"));
    let bad = KINDS.into_iter().flat_map(|kind| {
        let full = score(kind, &whole, &film, None);
        let low = |run: &ScoreRun| run.score.min.unwrap();
        let sides = [(&base_hole, &film), (&whole, &film_hole)].map(|(base, film)| {
            let run = score(kind, base, film, None);
            let near = run.points.iter().any(|p| (p[0] - 30.0 / 24.0).abs() < 0.01);
            (low(&run), near)
        });
        let slack = if kind == ScoreKind::Butteraugli {
            1.0
        } else {
            6.0
        };
        let fine = |(min, near): &(f64, bool)| !near && (min - low(&full)).abs() < slack;
        (!sides.iter().all(fine)).then(|| format!("{} {} {sides:?}", kind.title(), low(&full)))
    });
    let bad: Vec<String> = bad.collect();
    assert!(bad.is_empty(), "{bad:#?}");
}

/// เฟรมหายหนึ่งในสามกระจายทั้งไฟล์ เฟรมที่เหลือเหมือนต้นฉบับ คะแนนจึงยังสูง ต้องบอกว่าหายไปเท่าไหร่ · ไฟล์ครบไม่บอก (BUGS ข้อ 1532)
#[test]
fn many_missing_frames_are_told() {
    let dir = TempDir::new("score-sparse");
    let whole = picture(dir.path(), "a.mkv", "320x180", 3);
    let full = crf(&whole, 18);
    // ทิ้งเป็นช่วงไม่เท่ากัน เฟรมเรตในหัวไฟล์ยังเป็น 24
    let sparse = remake(
        &full,
        "b.mkv",
        "select='not(eq(mod(n,10),3)+eq(mod(n,10),4)+eq(mod(n,10),8))'",
        "-c:v libx264 -preset veryfast -qp 0 -pix_fmt yuv420p",
    );
    for kind in KINDS {
        let told = |film: &Path| {
            let score = score(kind, &whole, film, None).score;
            let note = score.notes.into_iter().find(|n| n.contains("เฟรมอาจหาย"));
            (score.mean.unwrap(), note)
        };
        assert_eq!(told(&full).1, None, "{}", kind.title());
        let (mean, note) = told(&sparse);
        let note = note.unwrap_or_else(|| panic!("{} {mean} ไม่บอก", kind.title()));
        let share: f64 = note.split(['%', ' ']).find_map(|w| w.parse().ok()).unwrap();
        assert!((27.0..=31.0).contains(&share), "{} {note}", kind.title());
    }
}

/// เลื่อนหนึ่งเฟรมแล้วคะแนนตกชัดทุกแบบ · ถ้าตัวจับคู่เลื่อนไปหนึ่งเฟรม เทสนี้คือที่ที่จะเห็น
#[test]
fn one_frame_off_is_obvious() {
    let dir = TempDir::new("score-shift");
    let base = picture(dir.path(), "a.mkv", "320x180", 2);
    // ตัดหัวออกเจ็ดเฟรม
    let cut = remake(
        &base,
        "cut.mkv",
        "trim=start_frame=7,setpts=PTS-STARTPTS",
        &format!("{X264} 14"),
    );
    let right = 7.0 / 24.0;
    for kind in KINDS {
        let at = |offset: f64| score(kind, &base, &cut, Some(offset)).score;
        let good = at(right);
        assert_eq!(good.frames, if kind == ScoreKind::Vmaf { 40 } else { 41 });
        for off in [right - 1.0 / 24.0, right + 1.0 / 24.0] {
            let (good, bad) = (good.mean.unwrap(), at(off).mean.unwrap());
            let far = match kind {
                ScoreKind::Butteraugli => bad > good * 3.0,
                ScoreKind::Xpsnr => bad < good - 10.0,
                _ => bad < good - 25.0,
            };
            assert!(far, "{} ตรง {good} เลื่อน {bad}", kind.title());
        }
        // เวลาที่จุดแย่สุดเป็นของต้นฉบับ ไม่ใช่ของไฟล์ที่ตัดมา
        let first = good.worst.iter().map(|s| s.at).fold(f64::MAX, f64::min);
        assert!(first > right - 0.01, "{first}");
    }
}

/// ย่อต้นฉบับก่อนวัดแล้วบอก
#[test]
fn a_smaller_film_shrinks_the_original() {
    let dir = TempDir::new("score-size");
    let base = picture(dir.path(), "a.mkv", "640x360", 1);
    let small = remake(
        &base,
        "s.mkv",
        "zscale=w=320:h=180:filter=lanczos",
        "-c:v ffv1 -g 1",
    );
    for kind in KINDS {
        let score = score(kind, &base, &small, None).score;
        assert_eq!(score.notes, ["ย่อต้นฉบับจาก 640 × 360 เป็น 320 × 180"]);
        let mean = score.mean.unwrap();
        // ย่อที่ 16 บิตกับย่อที่ 8 บิตต่างกันแค่การปัดเศษกับสีที่เก็บครึ่งความละเอียด
        let good = match kind {
            ScoreKind::Butteraugli => mean < 2.5,
            ScoreKind::Xpsnr => mean > 35.0,
            _ => mean > 80.0,
        };
        assert!(good, "{} {mean}", kind.title());
    }
    let grown = score(ScoreKind::Ssimulacra2, &small, &base, None).score;
    assert_eq!(grown.notes, ["ย่อไฟล์ที่เทียบจาก 640 × 360 เป็น 320 × 180"]);
}

/// ไฟล์ที่ตัดขอบดำบนกับล่างไม่เท่ากัน หาตำแหน่งจริงเจอ คะแนนเท่ากับเทียบแบบไม่มีขอบ
#[test]
fn trimmed_bars_are_found_even_when_uneven() {
    let dir = TempDir::new("score-bars");
    let inside = picture(dir.path(), "a.mkv", "320x144", 2);
    let film = crf(&inside, 16);
    let barred = remake(&inside, "b.mkv", "pad=320:180:0:22", "-c:v ffv1 -g 1");
    let clean = mean(ScoreKind::Ssimulacra2, &inside, &film);
    let score = score(ScoreKind::Ssimulacra2, &barred, &film, None).score;
    let note = "ไฟล์ที่เทียบไม่มีขอบบนล่าง วัดเฉพาะ 320 × 144 ของต้นฉบับ ห่างจากขอบบน 22 จุด";
    assert_eq!(score.notes, [note]);
    assert!(
        (score.mean.unwrap() - clean).abs() < 0.5,
        "{clean} {score:?}"
    );
    for kind in [ScoreKind::Vmaf, ScoreKind::Xpsnr] {
        let far = mean(kind, &inside, &film) - mean(kind, &barred, &film);
        assert!(far.abs() < 1.0, "{} {far}", kind.title());
    }
    // ขอบซ้ายขวาของหนังสี่ต่อสาม
    let square = picture(dir.path(), "c.mkv", "240x180", 2);
    let film = remake(&square, "d.mkv", "null", &format!("{X264} 16"));
    let pillars = remake(&square, "e.mkv", "pad=320:180:36:0", "-c:v ffv1 -g 1");
    let score = self::testkit::score(ScoreKind::Ssimulacra2, &pillars, &film, None).score;
    let note = "ไฟล์ที่เทียบไม่มีขอบซ้ายขวา วัดเฉพาะ 240 × 180 ของต้นฉบับ ห่างจากขอบซ้าย 36 จุด";
    assert_eq!(score.notes, [note]);
    assert!(score.mean.unwrap() > 80.0);
}

/// ภาพที่กว้างไม่ลงตัว 64 ได้คะแนนใกล้ภาพที่ลงตัว · ตัววัดของ ffmpeg อ่านภาพ 10 บิตแบบนั้นเพี้ยนจนเหลือไม่ถึง 5 เดซิเบล
#[test]
fn any_width_is_read_right() {
    let dir = TempDir::new("score-width");
    let of = |size: &str| {
        let base = picture(dir.path(), &format!("{size}.mkv"), size, 1);
        let film = remake(
            &base,
            &format!("{size}-x.mkv"),
            "null",
            &format!("{X264} 8"),
        );
        KINDS.map(|kind| mean(kind, &base, &film))
    };
    let even = of("448x200");
    for size in ["422x200", "430x202"] {
        let odd = of(size);
        for (n, kind) in KINDS.into_iter().enumerate() {
            let far = (even[n] - odd[n]).abs();
            let near = if kind.low_is_good() { 1.0 } else { 3.0 };
            assert!(far < near, "{} {size} {} {}", kind.title(), even[n], odd[n]);
        }
    }
}

/// ป้ายสีไม่เท่ากันแต่แปลงมาถูก คะแนนไม่ตก · ติดป้ายผิดเฉย ๆ สีเพี้ยนจริง คะแนนต้องตก
#[test]
fn colour_tags_are_evened_out_and_told() {
    let dir = TempDir::new("score-colour");
    let base = picture(dir.path(), "a.mkv", "320x180", 1);
    let lossless = "-c:v ffv1 -g 1";
    let other = remake(
        &base,
        "601.mkv",
        "zscale=matrixin=bt709:rangein=tv:primariesin=bt709:transferin=bt709:matrix=smpte170m:range=pc:primaries=bt709:transfer=bt709,format=yuv444p10le",
        // FFV1 ใน ffmpeg เก็บได้แต่ช่วงทีวี
        "-c:v libx264 -qp 0 -preset ultrafast",
    );
    let wrong = remake(
        &base,
        "wrong.mkv",
        "setparams=colorspace=smpte170m",
        lossless,
    );
    for kind in KINDS {
        let told = score(kind, &base, &other, None).score;
        let note = "ป้ายสีไม่เท่ากัน ต้นฉบับ bt709 ช่วงทีวี ไฟล์ที่เทียบ smpte170m ช่วงเต็ม แปลงเป็นสีเดียวกันก่อนวัด";
        assert_eq!(told.notes, [note]);
        let bad = score(kind, &base, &wrong, None).score;
        assert_eq!(bad.notes.len(), 1);
        let (good, bad) = (told.mean.unwrap(), bad.mean.unwrap());
        let apart = match kind {
            ScoreKind::Butteraugli => good < 1.0 && bad > good * 2.0,
            ScoreKind::Ssimulacra2 => good > 90.0 && bad < good - 5.0,
            // VMAF ดูแต่ความสว่าง ตารางสีผิดเห็นไม่มาก
            ScoreKind::Vmaf => good > 95.0,
            // แปลงตารางสีต้องขยายสีแล้วย่อกลับ แผ่นสีจึงไม่เท่าเดิมทุกจุด
            ScoreKind::Xpsnr => good > 36.0 && bad < good - 10.0,
        };
        assert!(apart, "{} {good} {bad}", kind.title());
    }
}

/// หนัง HDR ทั้งสองแบบ เทียบตัวเองได้เต็ม crf ต่ำกว่าได้ดีกว่า VMAF บอกว่าวัดไม่ได้
#[test]
fn hdr_films_are_measured_in_their_own_light() {
    let dir = TempDir::new("score-hdr");
    for light in ["smpte2084", "arib-std-b67"] {
        let base = bright(dir.path(), &format!("{light}.mkv"), light);
        let encode = |q: u32| {
            let how =
                format!("-c:v libx265 -preset ultrafast -x265-params log-level=error:crf={q}");
            remake(&base, &format!("{light}-{q}.mkv"), "null", &how)
        };
        let films = [8, 20, 32, 44].map(encode);
        for kind in [
            ScoreKind::Ssimulacra2,
            ScoreKind::Butteraugli,
            ScoreKind::Xpsnr,
        ] {
            let own = mean(kind, &base, &base);
            assert_eq!(own, if kind.low_is_good() { 0.0 } else { 100.0 });
            let means: Vec<f64> = films.iter().map(|f| mean(kind, &base, f)).collect();
            let falls = means
                .windows(2)
                .all(|w| (w[0] > w[1]) != kind.low_is_good());
            assert!(falls, "{light} {} {means:?}", kind.title());
        }
        let refused = score(ScoreKind::Vmaf, &base, &films[0], None);
        assert!(refused.score.mean.is_none() && refused.points.is_empty());
        assert!(refused.score.why.contains("HDR"), "{}", refused.score.why);
    }
}

/// ภาพคู่เดียวกันเขียนเป็นภาพธรรมดากับเขียนเป็น PQ ที่ความสว่างเท่ากัน ต้องได้คะแนนใกล้กัน คืออ่านแสงกับแม่สีของ HDR ถูก
#[test]
fn the_same_pictures_score_alike_in_either_light() {
    let dir = TempDir::new("score-light");
    let base = picture(dir.path(), "a.mkv", "320x180", 1);
    for q in [14, 28] {
        let film = crf(&base, q);
        // จอที่แต่ละแบบวัดถือว่าสว่างสุดเท่านี้
        for (kind, nits, near) in [
            (ScoreKind::Ssimulacra2, 255, 4.0),
            (ScoreKind::Butteraugli, 80, 0.8),
        ] {
            let lit = |path: &std::path::Path, name: &str| {
                let graph = format!(
                    "zscale=matrixin=bt709:rangein=tv:primariesin=bt709:transferin=iec61966-2-1:chromalin=left:matrix=gbr:range=pc:transfer=linear,format=gbrpf32le,zscale=p=bt2020:t=smpte2084:m=bt2020nc:r=tv:npl={nits},format=yuv444p12le"
                );
                let name = format!("{name}-{q}-{nits}.mkv");
                remake(path, &name, &graph, "-c:v ffv1 -g 1")
            };
            let plain = mean(kind, &base, &film);
            let bright = mean(kind, &lit(&base, "base"), &lit(&film, "film"));
            let far = (plain - bright).abs();
            assert!(far < near, "{} crf {q} {plain} {bright}", kind.title());
        }
    }
}

/// ต้นฉบับ HDR กับไฟล์ที่แปลงเป็นภาพธรรมดา แปลงแสงก่อนแล้วบอก · กลับกันวัดไม่ได้
#[test]
fn an_hdr_original_is_toned_for_a_plain_film() {
    let dir = TempDir::new("score-tone");
    let base = bright(dir.path(), "a.mkv", "smpte2084");
    let color = crate::grab::hdr::ColorInfo {
        transfer: "smpte2084".into(),
        hdr: true,
        ..Default::default()
    };
    let graph = format!(
        "{}zscale=matrixin=gbr:rangein=pc:primariesin=bt709:transferin=bt709:matrix=bt709:range=tv:primaries=bt709:transfer=bt709,format=yuv420p",
        crate::grab::hdr::sdr_pre(&color)
    );
    let plain = remake(&base, "sdr.mkv", &graph, &format!("{X264} 12"));
    let score = score(ScoreKind::Ssimulacra2, &base, &plain, None).score;
    assert!(score.notes[0].starts_with("แปลงต้นฉบับจาก HDR"), "{score:?}");
    assert!(score.mean.unwrap() > 80.0, "{score:?}");
    let back = self::testkit::score(ScoreKind::Ssimulacra2, &plain, &base, None).score;
    assert!(
        back.mean.is_none() && back.why.contains("แสงคนละแบบ"),
        "{back:?}"
    );
}

/// เฟรมเรตไม่เท่ากัน วัดเฉพาะเฟรมที่แสดงภาพเดียวกัน แล้วบอก
#[test]
fn a_different_frame_rate_pairs_the_same_pictures() {
    let dir = TempDir::new("score-pace");
    let base = picture(dir.path(), "a.mkv", "320x180", 2);
    for (name, rate, note) in [("60.mkv", "60", "60"), ("12.mkv", "12", "12")] {
        let film = remake(
            &base,
            name,
            &format!("settb=1/24,setpts=N,fps={rate}"),
            &format!("{X264} 12"),
        );
        for kind in KINDS {
            let score = score(kind, &base, &film, None).score;
            assert!(
                score.notes[0].contains(&format!("ต้นฉบับ 24 ไฟล์ที่เทียบ {note}")),
                "{score:?}"
            );
            let (mean, low) = (score.mean.unwrap(), score.min.unwrap());
            let good = match kind {
                ScoreKind::Butteraugli => low < 4.0,
                ScoreKind::Xpsnr => low > 35.0,
                _ => low > 70.0,
            };
            assert!(good, "{} {rate} {mean} {low}", kind.title());
            let least = if rate == "60" { 46 } else { 22 };
            assert!(
                score.frames >= least,
                "{} {rate} {}",
                kind.title(),
                score.frames
            );
        }
    }
}

/// วัดห่าง ๆ ได้เฟรมเดียวกับที่วัดครบ แค่จำนวนน้อยลง
#[test]
fn sampling_measures_the_same_frames() {
    let dir = TempDir::new("score-every");
    let base = picture(dir.path(), "a.mkv", "320x180", 3);
    let film = crf(&base, 24);
    let tools = crate::app::testkit::tools();
    let work = TempDir::new("score-every-work");
    let cx = ctx(&tools, work.path());
    let open = |path: &std::path::Path| {
        let film = super::super::testkit::film(path);
        Side::of_film(&tools, &film, film.first(), 3.0)
    };
    let (base, film) = (open(&base), open(&film));
    let level = Level::new(&base, &film, None).unwrap();
    for kind in KINDS {
        let run = |every: usize| {
            let bout = Bout {
                base: &base,
                film: &film,
                level: &level,
                every,
                cwd: work.path(),
            };
            measure(kind, &bout, &cx, &mut |_| {}).unwrap().spots
        };
        let (all, few) = (run(1), run(5));
        let share = few.len() as f64 / all.len() as f64;
        assert!((0.15..=0.27).contains(&share), "{} {share}", kind.title());
        // เฟรมแรกของไฟล์เป็นเฟรมหลัก วัดห่างแล้วต้องไม่หยิบ
        let first = few.first().unwrap().at;
        let skips = kind != ScoreKind::Xpsnr;
        assert_eq!(first > 0.04, skips, "{} {first}", kind.title());
        for spot in few.iter().skip(1) {
            let same = all.iter().find(|s| (s.at - spot.at).abs() < 0.001).unwrap();
            let near = (same.value - spot.value).abs() < 0.01;
            assert!(near, "{} {spot:?} {same:?}", kind.title());
        }
    }
}

/// หยุดกลางทางแล้วเลิกในทันที ไม่มีโปรเซสหรือไฟล์ค้าง
#[test]
fn stopping_leaves_nothing_behind() {
    use std::sync::atomic::{AtomicBool, Ordering};
    let dir = TempDir::new("score-stop");
    let base = picture(dir.path(), "a.mkv", "640x360", 4);
    let film = crf(&base, 30);
    let (tools, work) = (
        crate::app::testkit::tools(),
        TempDir::new("score-stop-work"),
    );
    for kind in KINDS {
        let halt = AtomicBool::new(false);
        let emit = |step: crate::vencode::Step| {
            if step.pct > 5.0 {
                halt.store(true, Ordering::SeqCst);
            }
        };
        let cx = Ctx {
            stop: &|| halt.load(Ordering::SeqCst),
            emit: &emit,
            ..ctx(&tools, work.path())
        };
        let ended = try_score(kind, (&base, &film), None, &cx);
        assert_eq!(ended.unwrap_err(), Miss::Stopped, "{}", kind.title());
        let left: Vec<_> = std::fs::read_dir(work.path()).unwrap().collect();
        // ลบโฟลเดอร์ทำงานได้แปลว่าไม่มีโปรเซสไหนยังยืนอยู่ในนั้น
        assert!(left.is_empty(), "{} {left:?}", kind.title());
    }
}
