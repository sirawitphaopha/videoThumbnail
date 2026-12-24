use super::super::super::spec::{EncodeSpec, VideoSpec};
use super::super::super::testkit::paper;
use super::super::testkit::paper_exe;
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::EncodeJob;

fn feed(container: &str, src: &SourceInfo, pass: Pass) -> String {
    let dir = TempDir::new("venc-exe-feed");
    let job = EncodeJob {
        spec: EncodeSpec {
            container: container.into(),
            video: VideoSpec {
                encoder: "x264".into(),
                exe: paper_exe(&dir, "x264").id,
                ..VideoSpec::default()
            },
            ..EncodeSpec::default()
        },
        ..EncodeJob::default()
    };
    let v = VideoJob::new(&job, src).unwrap();
    v.feed_line(pass).words().join(" ")
}

const HEAD: &str =
    "-hide_banner -nostdin -nostats -loglevel level+info -progress pipe:2 -n -i D:\\หนัง\\a.mkv";
const BARE: &str = "-an -sn -dn -map_metadata -1 -map_chapters -1";
const PIPE: &str = "-pix_fmt yuv420p -f yuv4mpegpipe -strict -1 -";
const CLOCK: &str = "-c:v wrapped_avframe -bsf:v setts=pts=PTS*1000:dts=PTS*1000 -f mkvtimestamp_v2 partial-times.txt";

/// 🔴 เวลาของเฟรมไม่ไปกับท่อ ต้องจดจากภาพหลังตัวกรองในคำสั่งเดียวกัน · รอบที่เก็บแค่สถิติไม่ต้องจด
#[test]
fn frame_times_are_written_beside_the_pipe() {
    let graph = "[0:0]setpts=PTS-STARTPTS,format=yuv420p";
    assert_eq!(
        feed("mkv", &paper(), Pass::Single),
        format!(
            "{HEAD} {BARE} -filter_complex {graph},split[pipe][clock] -map [pipe] -fps_mode vfr {PIPE} -map [clock] -fps_mode vfr {CLOCK}"
        )
    );
    assert_eq!(
        feed("mkv", &paper(), Pass::Of(1)),
        format!(
            "{HEAD} -map 0:0 {BARE} -vf setpts=PTS-STARTPTS,format=yuv420p -fps_mode vfr {PIPE}"
        )
    );
}

/// 🔴 เฟรมเรตแปรผัน หัวท่อต้องบอกเฟรมเรตเฉลี่ย ไม่ใช่หน่วยเวลาของไฟล์อย่าง 90000 · เวลาจริงจดจากสายที่ยังไม่ได้นับใหม่
#[test]
fn an_uneven_movie_tells_the_encoder_its_average_rate() {
    let mut src = paper();
    let v = &mut src.video;
    v.vfr = true;
    (v.fps, v.avg_fps, v.peak_fps) = (30.0, 29.97, 30.2);
    let got = feed("mkv", &src, Pass::Single);
    let graph = "[0:0]setpts=PTS-STARTPTS,format=yuv420p";
    assert_eq!(
        got,
        format!(
            "{HEAD} {BARE} -filter_complex {graph},split[raw][clock];[raw]settb=1001/30000,setpts=N[pipe] -map [pipe] -fps_mode passthrough -enc_time_base filter {PIPE} -map [clock] -fps_mode passthrough -enc_time_base demux {CLOCK}"
        )
    );
    let first = feed("mkv", &src, Pass::Of(1));
    assert!(
        first.contains(&format!(
            "{graph},settb=1001/30000,setpts=N[pipe] -map [pipe]"
        )),
        "{first}"
    );
    // AVI เก็บเฟรมเรตแปรผันไม่ได้ ทำให้คงที่แล้วไม่ต้องจดเวลา
    let avi = feed("avi", &src, Pass::Single);
    assert!(
        !avi.contains("mkvtimestamp") && avi.contains("-fps_mode cfr -r"),
        "{avi}"
    );
}
