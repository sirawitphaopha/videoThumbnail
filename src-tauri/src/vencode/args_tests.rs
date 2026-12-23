use super::*;
use crate::vencode::codecs::table;
use crate::vencode::testkit::paper;

fn job(encoder: &str, container: &str, edit: impl FnOnce(&mut EncodeJob)) -> EncodeJob {
    let mut j = EncodeJob::default();
    j.spec.container = container.into();
    j.spec.video.encoder = encoder.into();
    edit(&mut j);
    j
}

/// ส่วนตัวเข้ารหัสของคำสั่ง ตั้งแต่ -c:v ถึงก่อนชื่อไฟล์
fn tail(j: &EncodeJob, src: &SourceInfo, pass: Pass, kbps: u32) -> String {
    let v = VideoJob::new(j, src).unwrap();
    let a = v.args(pass, kbps, "out").join(" ");
    let at = a.find("-c:v").unwrap();
    a[at..].trim_end_matches(" out").to_string()
}

#[test]
fn the_whole_command_is_written_in_a_fixed_order() {
    let src = paper();
    let j = job("x265", "mkv", |j| {
        j.spec.video.bits = 10;
        j.spec.video.params.insert("preset".into(), "slow".into());
        j.spec.video.params.insert("aq-mode".into(), "3".into());
    });
    let v = VideoJob::new(&j, &src).unwrap();
    assert_eq!(
        v.args(Pass::Single, 0, "partial-video.mkv").join(" "),
        "-hide_banner -nostdin -nostats -loglevel level+info -progress pipe:1 -n -i D:\\หนัง\\a.mkv -map 0:0 \
         -an -sn -dn -map_metadata -1 -map_chapters -1 -vf setpts=PTS-STARTPTS,format=yuv420p10le -fps_mode vfr \
         -c:v libx265 -crf 20 -pix_fmt yuv420p10le -preset slow -x265-params aq-mode=3 -f matroska partial-video.mkv"
    );
}

/// คุณภาพของแต่ละตระกูลส่งคนละแบบ
#[test]
fn every_encoder_gets_its_own_quality_switch() {
    let src = paper();
    let want = [
        (
            "x264",
            "mkv",
            "libx264 -crf 20 -pix_fmt yuv420p -f matroska",
        ),
        (
            "svt-av1",
            "mp4",
            "libsvtav1 -crf 20 -pix_fmt yuv420p -f mp4",
        ),
        (
            "aom",
            "mkv",
            "libaom-av1 -crf 20 -b:v 0 -pix_fmt yuv420p -f matroska",
        ),
        (
            "rav1e",
            "mkv",
            "librav1e -qp 20 -pix_fmt yuv420p -f matroska",
        ),
        (
            "vvenc",
            "mkv",
            "libvvenc -qp 20 -pix_fmt yuv420p10le -f matroska",
        ),
        (
            "vp9",
            "webm",
            "libvpx-vp9 -crf 20 -b:v 0 -pix_fmt yuv420p -f webm",
        ),
        (
            "vp8",
            "webm",
            "libvpx -crf 20 -b:v 100M -pix_fmt yuv420p -f webm",
        ),
        ("mpeg2", "ts", "mpeg2video -q:v 20 -pix_fmt yuv420p -f mp4"),
        ("xvid", "avi", "libxvid -q:v 20 -pix_fmt yuv420p -f avi"),
        (
            "theora",
            "mkv",
            "libtheora -q:v 20 -pix_fmt yuv420p -f matroska",
        ),
        (
            "hevc_nvenc",
            "mkv",
            "hevc_nvenc -rc vbr -cq 20 -b:v 0 -pix_fmt nv12 -f matroska",
        ),
        (
            "h264_amf",
            "mkv",
            "h264_amf -rc cqp -qp_i 20 -pix_fmt nv12 -qp_b 24 -qp_p 22 -f matroska",
        ),
        (
            "hevc_amf",
            "mkv",
            "hevc_amf -rc cqp -qp_i 20 -pix_fmt nv12 -qp_p 22 -f matroska",
        ),
        (
            "hevc_qsv",
            "mkv",
            "hevc_qsv -global_quality 20 -pix_fmt nv12 -f matroska",
        ),
        ("copy", "mkv", "copy -f matroska"),
    ];
    for (encoder, container, text) in want {
        let j = job(encoder, container, |_| {});
        assert_eq!(
            tail(&j, &src, Pass::Single, 0),
            format!("-c:v {text}"),
            "{encoder}"
        );
    }
}

#[test]
fn lossless_and_fixed_rates() {
    let src = paper();
    for (encoder, mode, text) in [
        ("x264", "lossless", "libx264 -qp 0 -pix_fmt yuv420p"),
        (
            "x265",
            "lossless",
            "libx265 -pix_fmt yuv420p -x265-params lossless=1",
        ),
        ("vp9", "lossless", "libvpx-vp9 -lossless 1 -pix_fmt yuv420p"),
        (
            "svt-av1",
            "lossless",
            "libsvtav1 -pix_fmt yuv420p -svtav1-params lossless=1",
        ),
        (
            "hevc_nvenc",
            "lossless",
            "hevc_nvenc -pix_fmt nv12 -tune lossless",
        ),
        ("ffv1", "lossless", "ffv1 -pix_fmt yuv420p"),
        ("prores", "fixed", "prores_ks -pix_fmt yuv422p10le"),
        ("cineform", "fixed", "cfhd -pix_fmt yuv422p10le"),
    ] {
        let j = job(encoder, "mkv", |j| j.spec.video.rate.mode = mode.into());
        assert_eq!(
            tail(&j, &src, Pass::Single, 0),
            format!("-c:v {text} -f matroska"),
            "{encoder}"
        );
    }
}

/// profile ของ DNxHR ล็อกบิตกับสีในตัว ส่งไม่ตรงแล้ว ffmpeg ไม่เริ่ม
#[test]
fn a_profile_that_fixes_the_format_wins() {
    let src = paper();
    for (encoder, profile, pix) in [
        ("dnxhr", "dnxhr_hqx", "yuv422p10le"),
        ("dnxhr", "dnxhr_sq", "yuv422p"),
        ("dnxhr", "dnxhr_444", "yuv444p10le"),
        ("prores", "4444", "yuv444p10le"),
        ("prores", "hq", "yuv422p10le"),
    ] {
        let j = job(encoder, "mov", |j| {
            j.spec.video.rate.mode = "fixed".into();
            j.spec.video.params.insert("profile".into(), profile.into());
        });
        assert_eq!(
            VideoJob::new(&j, &src).unwrap().format.pix,
            pix,
            "{profile}"
        );
    }
}

#[test]
fn passes_share_statistics_in_the_scratch_folder() {
    let src = paper();
    let j = job("x265", "mp4", |j| {
        j.spec.video.rate.mode = "bitrate".into();
        j.spec.video.rate.passes = 3;
        j.spec.video.rate.max_kbps = 9000;
    });
    let all: Vec<String> = Pass::plan(3)
        .into_iter()
        .map(|p| tail(&j, &src, p, 4000))
        .collect();
    let shared = "-c:v libx265 -b:v 4000k -maxrate 9000k -bufsize 9000k -pix_fmt yuv420p -x265-stats partial-x265.log";
    assert_eq!(
        all[0],
        format!("{shared} -pass 1 -passlogfile partial-pass -f null -")
    );
    assert_eq!(
        all[1],
        format!("{shared} -pass 3 -passlogfile partial-pass -f null -")
    );
    assert_eq!(
        all[2],
        format!("{shared} -pass 2 -passlogfile partial-pass -tag:v hvc1 -f mp4")
    );
    let v = VideoJob::new(&j, &src).unwrap();
    assert_eq!(v.plan(), [Pass::Of(1), Pass::Of(3), Pass::Of(2)]);
    let one = job("rav1e", "mkv", |j| {
        j.spec.video.rate.mode = "bitrate".into();
        j.spec.video.rate.passes = 2;
    });
    assert_eq!(
        VideoJob::new(&one, &src).unwrap().plan(),
        [Pass::Single],
        "rav1e ทำสองรอบไม่ได้"
    );
    let crf = job("x264", "mkv", |j| j.spec.video.rate.passes = 2);
    assert_eq!(
        VideoJob::new(&crf, &src).unwrap().plan(),
        [Pass::Single],
        "crf รอบเดียวเสมอ"
    );
}

/// บิตน้อยมาก x264 เทบิตให้ฉากเดียว ต้องมีเพดานให้เองเมื่อผู้ใช้ไม่ได้ตั้ง
#[test]
fn starved_x264_gets_a_ceiling() {
    let src = paper();
    let caps = |encoder: &str, mode: &str, passes: u8, max: u32, kbps: u32| {
        let j = job(encoder, "mp4", |j| {
            j.spec.video.rate.mode = mode.into();
            j.spec.video.rate.passes = passes;
            j.spec.video.rate.max_kbps = max;
        });
        VideoJob::new(&j, &src).unwrap().ceiling(kbps)
    };
    assert_eq!(caps("x264", "size", 2, 0, 1000), Some((2000, 4000)));
    assert_eq!(caps("x264", "bitrate", 2, 0, 1000), Some((2000, 4000)));
    assert_eq!(caps("x264", "size", 2, 0, 8000), None, "บิตพอแล้วไม่ต้องกัน");
    assert_eq!(
        caps("x264", "size", 1, 0, 1000),
        None,
        "รอบเดียวแบ่งบิตไปเรื่อย ๆ อยู่แล้ว"
    );
    assert_eq!(caps("x265", "size", 2, 0, 1000), None);
    assert_eq!(
        caps("x264", "size", 2, 1500, 1000),
        Some((1500, 1500)),
        "ผู้ใช้ตั้งเองใช้ของผู้ใช้"
    );
}

/// libvpx กับ libaom ในโหมดคุณภาพใช้ -b:v เป็นเพดาน ใส่ -maxrate แล้วล้ม
#[test]
fn vpx_takes_its_ceiling_as_the_bitrate() {
    let src = paper();
    let j = job("vp9", "webm", |j| j.spec.video.rate.max_kbps = 3000);
    assert_eq!(
        tail(&j, &src, Pass::Single, 0),
        "-c:v libvpx-vp9 -crf 20 -b:v 3000k -pix_fmt yuv420p -f webm"
    );
}

#[test]
fn variable_frame_rate_keeps_its_times_where_it_can() {
    let mut src = paper();
    src.video.vfr = true;
    src.video.avg_fps = 24.6;
    src.video.peak_fps = 29.98;
    let timing = |encoder: &str, container: &str| {
        let j = job(encoder, container, |_| {});
        VideoJob::new(&j, &src).unwrap().timing
    };
    assert_eq!(timing("x265", "mkv"), Timing::Exact);
    assert_eq!(timing("x265", "mp4"), Timing::Exact);
    let steady = Timing::Constant(crate::vencode::timing::Rational {
        num: 30_000,
        den: 1001,
    });
    assert_eq!(timing("vvenc", "mkv"), steady, "vvenc ให้เวลาเฟรมผิด");
    assert_eq!(timing("x264", "avi"), steady);
    assert_eq!(timing("x265", "raw"), steady, "วิดีโอล้วนไม่มีที่จดเวลา");
}

#[test]
fn a_cut_starts_a_little_early_and_ends_inside_its_last_frame() {
    let src = paper();
    let j = job("x264", "mkv", |j| j.cut = Some([10.0, 12.0]));
    let a = VideoJob::new(&j, &src)
        .unwrap()
        .args(Pass::Single, 0, "o")
        .join(" ");
    assert!(a.contains("-ss 9.989583 -t 1.979167 -i "), "{a}");
}

#[test]
fn key_frames_follow_the_chapters() {
    let mut src = paper();
    src.chapter_starts = vec![0.0, 20.0, 50.0];
    src.video.first = 0.5;
    let j = job("x264", "mkv", |j| j.spec.video.keys_at_chapters = true);
    let a = tail(&j, &src, Pass::Single, 0);
    assert!(a.contains("-force_key_frames 19.4896,49.4896"), "{a}");
    let cut = job("x264", "mkv", |j| {
        j.spec.video.keys_at_chapters = true;
        j.cut = Some([15.0, 30.0]);
    });
    assert!(tail(&cut, &src, Pass::Single, 0).contains("-force_key_frames 4.9896 "));
}

/// ffmpeg ใช้ -force_key_frames ตัวหลังตัวเดียว ต้นบทห้ามทับจุดที่ตั้งเอง (BUGS ข้อ 1107)
#[test]
fn chapter_keys_keep_the_ones_typed_by_hand() {
    let mut src = paper();
    src.chapter_starts = vec![0.0, 20.0];
    let j = job("svt-av1", "mkv", |j| {
        j.spec.video.keys_at_chapters = true;
        let p = &mut j.spec.video.params;
        p.insert("force-key-frames".into(), "3,7.5".into());
    });
    let a = tail(&j, &src, Pass::Single, 0);
    let last = a.rsplit("-force_key_frames ").next().unwrap();
    assert!(last.starts_with("19.9896,3,7.5 "), "{a}");
}

#[test]
fn typed_extras_go_last_before_the_output() {
    let src = paper();
    let j = job("x264", "mkv", |j| j.spec.video.extra = "-g 48".into());
    assert_eq!(
        tail(&j, &src, Pass::Single, 0),
        "-c:v libx264 -crf 20 -pix_fmt yuv420p -g 48 -f matroska"
    );
}

/// ทุกแถวในตารางสร้างคำสั่งได้กับทุกกล่องที่บอกว่าใส่ได้
#[test]
fn every_row_of_the_table_makes_a_command() {
    let src = paper();
    for c in table().codecs {
        for b in c.containers {
            let j = job(c.id, b, |j| {
                j.spec.video.rate.mode = c.rates.first().unwrap_or(&"crf").to_string();
            });
            let v = VideoJob::new(&j, &src).unwrap_or_else(|e| panic!("{} {b} {e}", c.id));
            assert!(v.args(Pass::Single, 1000, "o").len() > 15);
        }
        assert_eq!(c.raw_ext.is_empty(), c.raw_muxer.is_empty(), "{}", c.id);
        assert!(
            c.is_copy() || c.raw_ext.is_empty() != c.raw_why.is_empty(),
            "{} ไม่บอกเหตุผล",
            c.id
        );
    }
}
