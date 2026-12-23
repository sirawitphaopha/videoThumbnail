use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::source::SourceInfo;
use crate::vencode::testkit::paper;

fn planned_of(src: &SourceInfo, job: &EncodeJob) -> Art {
    planned(&VideoJob::new(job, src).unwrap(), job)
}

#[test]
fn picture_files_are_told_from_text() {
    let dir = TempDir::new("venc-idx");
    assert!(is_image("D:\\a.SUP") && is_image("a.idx") && !is_image("a.ass") && !is_image("a"));
    let sub = dir.path().join("a.sub").to_string_lossy().to_string();
    assert!(!is_image(&sub), ".sub เดี่ยวคือซับตัวหนังสือแบบ MicroDVD");
    std::fs::write(dir.path().join("a.idx"), "x").unwrap();
    assert!(is_image(&sub));
    assert!(with_index(&sub).ends_with("a.idx"));
}

/// คำสั่งที่แสดงก่อนเริ่ม บอกสตรีมกับชื่อไฟล์ที่จะใช้จริง
#[test]
fn the_shown_command_names_what_will_be_drawn() {
    let mut src = paper();
    src.subs = vec![
        SubTrack {
            stream: 3,
            codec: "ass".into(),
            text: true,
            ..SubTrack::default()
        },
        SubTrack {
            stream: 4,
            codec: "hdmv_pgs_subtitle".into(),
            canvas: Some((1920, 1080)),
            ..SubTrack::default()
        },
    ];
    let mut job = EncodeJob {
        burn: Some(Burn::Track { stream: 3 }),
        ..EncodeJob::default()
    };
    assert_eq!(planned_of(&src, &job).subs.unwrap().file, BURN);
    job.burn = Some(Burn::Track { stream: 4 });
    let whole = planned_of(&src, &job).images.unwrap();
    assert_eq!(
        (whole.pad.as_str(), whole.input.len(), whole.base),
        ("0:4", 0, 0.0)
    );
    job.cut = Some([50.0, 60.0]);
    let part = planned_of(&src, &job).images.unwrap();
    assert_eq!((part.pad.as_str(), part.base), ("1:4", 20.0));
    assert_eq!(part.input[..2], ["-ss", "20.000000"]);
    let mut v = VideoJob::new(&job, &src).unwrap();
    v.art = planned(&v, &job);
    let args = v.args(super::super::args::Pass::Single, 0, "out").join(" ");
    assert!(
        args.contains("-filter_complex [0:0]setpts=") && args.contains("[done] -map [done]"),
        "{args}"
    );
    assert!(
        !args.contains("-vf") && !args.contains("-map 0:0"),
        "{args}"
    );
}
