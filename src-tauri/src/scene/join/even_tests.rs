use super::*;

fn film(name: &str, w: u32, h: u32, rate: (u32, u32)) -> SourceInfo {
    let rate = Rational {
        num: rate.0,
        den: rate.1,
    };
    SourceInfo {
        path: name.into(),
        name: name.into(),
        duration: 100.0,
        video: VideoTrack {
            codec: "h264".into(),
            width: w,
            height: h,
            sar: "1:1".into(),
            bits: 8,
            chroma: "420".into(),
            pix_fmt: "yuv420p".into(),
            fps: rate.fps(),
            avg_fps: rate.fps(),
            peak_fps: rate.fps(),
            rate,
            ..VideoTrack::default()
        },
        ..SourceInfo::default()
    }
}

fn job(film: &SourceInfo) -> EncodeJob {
    let mut job = EncodeJob {
        src: film.path.clone(),
        ..EncodeJob::default()
    };
    job.spec.video.encoder = "x264".into();
    job
}

fn even(job: &EncodeJob, films: &[SourceInfo]) -> (Vec<EncodeJob>, Vec<String>) {
    let take = |film| Take {
        film,
        from: 1.0,
        to: 3.0,
    };
    jobs(job, &films.iter().map(take).collect::<Vec<_>>()).unwrap()
}

/// ขนาดกับเฟรมเรตที่ไฟล์ของแต่ละฉากจะได้
fn results(jobs: &[EncodeJob], films: &[SourceInfo]) -> Vec<(u32, u32, u32)> {
    let one = |(job, film)| {
        let made = VideoJob::new(job, film).unwrap();
        let size = made.picture().size();
        (size.w, size.h, (made.pace().avg * 1000.0).round() as u32)
    };
    jobs.iter().zip(films).map(one).collect()
}

const FILM: (u32, u32) = (24_000, 1001);

#[test]
fn scenes_alike_are_not_touched() {
    let films = [film("a", 1920, 1080, FILM), film("b", 1920, 1080, FILM)];
    let asked = job(&films[0]);
    let (jobs, notes) = even(&asked, &films);
    for one in &jobs {
        assert_eq!(one.spec.picture, asked.spec.picture);
        assert_eq!(one.spec.video, asked.spec.video);
        assert_eq!(one.cut, Some([1.0, 3.0]));
        assert_eq!(one.spec.audio.mode, "none");
    }
    assert_eq!(notes, [""; 0]);
}

#[test]
fn every_scene_becomes_the_size_and_rate_of_the_first() {
    let films = [
        film("a", 1920, 800, FILM),
        film("เล็ก", 1280, 720, FILM),
        film("ใหญ่", 3840, 2160, (60, 1)),
        film("ตั้ง", 1080, 1920, (25, 1)),
    ];
    let (jobs, _) = even(&job(&films[0]), &films);
    assert_eq!(results(&jobs, &films), [(1920, 800, 23_976); 4]);
    assert_eq!(jobs[1].spec.picture.aspect_fit, "pad");
    assert_eq!(jobs[0].spec.picture.aspect, "");
}

#[test]
fn the_size_rate_and_fit_the_user_picked_win() {
    let films = [film("a", 1920, 1080, FILM), film("b", 1440, 1080, (30, 1))];
    let mut asked = job(&films[0]);
    asked.spec.picture.short = 720;
    asked.spec.picture.aspect_fit = "crop".into();
    asked.spec.picture.filters.fps.mode = "cfr".into();
    asked.spec.picture.filters.fps.value = "30".into();
    let (jobs, _) = even(&asked, &films);
    assert_eq!(results(&jobs, &films), [(1280, 720, 30_000); 2]);
    assert_eq!(jobs[1].spec.picture.aspect_fit, "crop");
}

#[test]
fn wide_pixels_become_square_in_every_scene() {
    let mut dvd = film("dvd", 720, 480, FILM);
    dvd.video.sar = "32:27".into();
    let films = [dvd, film("b", 1920, 1080, FILM)];
    let (jobs, _) = even(&job(&films[0]), &films);
    assert_eq!(results(&jobs, &films), [(854, 480, 23_976); 2]);
}

#[test]
fn borders_and_burned_subs_belong_to_the_film_they_were_set_on() {
    let films = [film("a", 1920, 1080, FILM), film("b", 1920, 1080, FILM)];
    let mut asked = job(&films[0]);
    asked.crop = Some(crate::vencode::spec::Borders {
        top: 140,
        bottom: 140,
        ..Default::default()
    });
    let (jobs, _) = even(&asked, &films);
    assert_eq!((jobs[0].crop, jobs[1].crop), (asked.crop, None));
    assert_eq!(results(&jobs, &films), [(1920, 800, 23_976); 2]);
}

#[test]
fn light_depth_and_labels_are_made_one_and_told() {
    let mut hdr = film("hdr", 1920, 1080, FILM);
    (hdr.video.hdr, hdr.video.transfer) = ("hdr10".into(), "smpte2084".into());
    (hdr.video.bits, hdr.video.pix_fmt) = (10, "yuv420p10le".into());
    let films = [hdr, film("b", 1920, 1080, FILM)];
    let (jobs, notes) = even(&job(&films[0]), &films);
    for one in &jobs {
        assert_eq!(
            (one.spec.video.hdr.as_str(), one.spec.video.bits),
            ("sdr", 10)
        );
        assert_eq!(one.spec.video.color.matrix, "bt709");
    }
    assert!(notes[0].contains("HDR"), "{notes:?}");
}

#[test]
fn black_ends_and_file_size_are_shared_out() {
    let films = [film("a", 1920, 1080, FILM), film("a", 1920, 1080, FILM)];
    let mut asked = job(&films[0]);
    asked.spec.video.rate.mode = "size".into();
    asked.spec.video.rate.size_mb = 100.0;
    let filters = &mut asked.spec.picture.filters;
    (filters.fade_in, filters.fade_out) = (1.0, 2.0);
    let (jobs, _) = even(&asked, &films);
    let ends = |n: usize| {
        let f = &jobs[n].spec.picture.filters;
        (f.fade_in, f.fade_out, jobs[n].spec.video.rate.size_mb)
    };
    assert_eq!((ends(0), ends(1)), ((1.0, 0.0, 50.0), (0.0, 2.0, 50.0)));
}
