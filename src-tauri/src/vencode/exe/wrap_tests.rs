use super::super::super::spec::{EncodeSpec, VideoSpec};
use super::super::super::testkit::paper;
use super::super::testkit::paper_exe;
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::EncodeJob;

const FILM: Rational = Rational {
    num: 24_000,
    den: 1001,
};

/// 🔴 เวลาที่ปัดเป็นมิลลิวินาทีทำให้ mkvmerge จดเฟรมเรตเป็น 23.810 · จัดลงช่องก่อน เฟรมที่ขาดหายยังเว้นช่องไว้
#[test]
fn times_land_on_the_grid_of_the_frame_rate() {
    let text = "# timecode format v2\n0\n41708\n83417\n166833\n";
    let at = read_times(text, Some(FILM));
    let step = 1001.0 / 24.0;
    let want = [0.0, step, step * 2.0, step * 4.0];
    assert_eq!(at.len(), 4);
    for (a, b) in at.iter().zip(want) {
        assert!((a - b).abs() < 1e-9, "{at:?}");
    }
    assert_eq!(
        times_file(&at),
        "# timestamp format v2\n0.000000\n41.708333\n83.416667\n166.833333\n"
    );
    // ไม่ได้อยู่ในช่องจริง ไม่ดึงเข้าช่อง
    assert_eq!(read_times("50000\n", Some(FILM)), [50.0]);
    assert_eq!(read_times("41708\n", None), [41.708]);
}

#[test]
fn the_last_frame_counts_toward_the_length() {
    assert!((Clock::Even(FILM).secs(24) - 1.001).abs() < 1e-9);
    assert!((Clock::Listed(vec![0.0, 40.0, 100.0]).secs(3) - 0.16).abs() < 1e-9);
    assert!(Clock::Listed(vec![0.0]).secs(1).abs() < 1e-9);
}

fn steps(codec: &str, container: &str, src: &SourceInfo, clock: &Clock) -> Vec<String> {
    let dir = TempDir::new("venc-exe-wrap");
    let job = EncodeJob {
        spec: EncodeSpec {
            container: container.into(),
            video: VideoSpec {
                encoder: codec.into(),
                exe: paper_exe(&dir, codec).id,
                ..VideoSpec::default()
            },
            ..EncodeSpec::default()
        },
        ..EncodeJob::default()
    };
    let v = VideoJob::new(&job, src).unwrap();
    let wrap = Wrap {
        job: &v,
        engine: v.engine.as_ref().unwrap(),
        raw: "a.raw",
        out: Path::new("D:/out"),
    };
    let all = wrap.steps(clock).into_iter();
    all.map(|s| format!("{} {}", s.tool, s.args.join(" ")))
        .collect()
}

const HEAD: &str = "-hide_banner -nostdin -nostats -loglevel level+info -progress pipe:1 -n -i partial-wrap.mkv -map 0:v:0 -c copy";
const FINE: &str = "mkvmerge --timestamp-scale 1000 --gui-mode --output partial-wrap.mkv --timestamps 0:partial-grid.txt a.raw";

#[test]
fn each_box_gets_the_steps_it_needs() {
    let src = {
        let mut s = paper();
        s.video.rate = FILM;
        s
    };
    let listed = Clock::Listed(vec![0.0, 41.0]);
    let of = |codec, container| steps(codec, container, &src, &listed);
    assert_eq!(
        of("x265", "mkv"),
        ["mkvmerge --gui-mode --output D:/out --timestamps 0:partial-grid.txt a.raw"]
    );
    assert_eq!(
        of("aom", "webm"),
        ["mkvmerge --gui-mode --webm --output D:/out --timestamps 0:partial-grid.txt a.raw"]
    );
    let retimed = |unit| format!("setts=pts=PTS:dts=DTS:duration=DURATION:time_base={unit}");
    // 🔴 ไม่บอก pts กับ dts แยกกัน เฟรมสลับลำดับและหายสองเฟรม
    assert_eq!(
        of("x265", "mp4"),
        [
            FINE.to_string(),
            format!(
                "ffmpeg {HEAD} -bsf:v {} -tag:v hvc1 -f mp4 D:/out",
                retimed("1/24000")
            )
        ]
    );
    assert_eq!(
        steps("x264", "avi", &src, &Clock::Even(FILM)),
        [
            FINE.replace(
                "--timestamps 0:partial-grid.txt",
                "--default-duration 0:24000/1001p"
            ),
            format!(
                "ffmpeg {HEAD} -bsf:v h264_mp4toannexb,{} -f avi D:/out",
                retimed("1001/24000")
            )
        ]
    );
    // วิดีโอล้วน H.265 คือไฟล์ดิบเอง AV1 ต้องแกะออกจาก ivf
    assert!(of("x265", "raw").is_empty());
    assert_eq!(
        of("svt-av1", "raw"),
        [format!("ffmpeg {HEAD} -f obu D:/out").replace("partial-wrap.mkv", "a.raw")]
    );
}

/// 🔴 AV1 ไม่มีที่เก็บสัดส่วนจุดภาพ DVD 16:9 จะกลายเป็น 3:2 ถ้ากล่องไม่บอก
#[test]
fn anamorphic_pictures_keep_their_shape() {
    let mut src = paper();
    let v = &mut src.video;
    (v.width, v.height) = (720, 480);
    v.sar = "32:27".into();
    let got = steps("svt-av1", "mkv", &src, &Clock::Listed(vec![]));
    assert_eq!(
        got,
        [
            FINE.to_string(),
            format!("ffmpeg {HEAD} -aspect 1.777778 -f matroska D:/out")
        ]
    );
}

/// aomenc บอกข้อมูลจอไม่ได้ จดที่กล่อง · ตัวที่บอกในภาพได้ไม่ต้องจดซ้ำ
#[test]
fn the_box_carries_hdr10_when_the_encoder_cannot() {
    let mut src = paper();
    let v = &mut src.video;
    v.hdr = "hdr10".into();
    v.bits = 10;
    v.mastering = "G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1)".into();
    v.max_cll = "1000,400".into();
    let of = |codec| steps(codec, "mkv", &src, &Clock::Listed(vec![])).join("\n");
    assert!(
        of("aom").contains(
            "--chromaticity-coordinates 0:0.68,0.32,0.265,0.69,0.15,0.06 --white-color-coordinates 0:0.3127,0.329 --max-luminance 0:1000 --min-luminance 0:0.0001 --max-content-light 0:1000 --max-frame-light 0:400"
        ),
        "{}",
        of("aom")
    );
    assert!(!of("svt-av1").contains("luminance"));
}
