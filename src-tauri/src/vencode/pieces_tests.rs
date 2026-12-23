use super::*;
use crate::vencode::args::VideoJob;
use crate::vencode::spec::EncodeJob;
use crate::vencode::testkit::paper;
use crate::vencode::{presets, size, tracks};

/// ชิ้นของทุกรอบของงาน
fn pieces(job: &EncodeJob) -> Vec<Vec<Piece>> {
    let src = paper();
    let v = VideoJob::new(job, &src).unwrap();
    let t = tracks::resolve(job, &src, v.container);
    let kbps = size::planned_kbps(job, &src, &t).unwrap();
    v.plan()
        .into_iter()
        .map(|p| v.line(p, kbps, "partial-video.mkv").pieces("ffmpeg"))
        .collect()
}

fn job(encoder: &str, edit: impl FnOnce(&mut crate::vencode::spec::VideoSpec)) -> EncodeJob {
    let mut j = EncodeJob::default();
    j.spec.video.encoder = encoder.into();
    edit(&mut j.spec.video);
    j
}

fn field_of<'a>(run: &'a [Piece], text: &str) -> &'a str {
    let found = run.iter().find(|p| p.text == text);
    &found
        .unwrap_or_else(|| panic!("ไม่มีชิ้น {text} ใน {run:?}"))
        .field
}

#[test]
fn every_value_is_its_own_piece_with_a_clean_edge() {
    let runs = pieces(&job("x265", |v| {
        v.bits = 10;
        v.extra = "-g 240 -metadata \"a=ข ค\"".into();
        for (n, val) in [("preset", "slow"), ("aq-mode", "3"), ("deblock", "-1:-1")] {
            v.params.insert(n.into(), val.into());
        }
    }));
    let run = &runs[0];
    for (text, field) in [
        ("-c:v libx265", "encoder"),
        ("-crf 20", "crf"),
        ("-pix_fmt yuv420p10le", "bits"),
        ("-preset slow", "preset"),
        ("aq-mode=3", "aq-mode"),
        ("deblock=-1\\:-1", "deblock"),
        ("-g 240 -metadata \"a=ข ค\"", "extra"),
    ] {
        assert_eq!(field_of(run, text), field);
    }
    for p in run.iter().filter(|p| !p.field.is_empty()) {
        assert_eq!(p.text.trim(), p.text);
        assert!(!p.text.ends_with(':') && !p.text.starts_with(':'), "{p:?}");
    }
}

/// จุลภาคทำให้ทั้งช่องรวมถูกครอบด้วยเครื่องหมายคำพูด แต่ละค่ายังเป็นชิ้นของตัวเอง
#[test]
fn a_quoted_value_list_still_splits() {
    let runs = pieces(&job("x264", |v| {
        v.params.insert("partitions".into(), "p8x8,b8x8".into());
        v.params.insert("bframes".into(), "5".into());
    }));
    assert_eq!(field_of(&runs[0], "partitions=p8x8,b8x8"), "partitions");
    assert_eq!(field_of(&runs[0], "bframes=5"), "bframes");
    let text: String = runs[0].iter().map(|p| p.text.as_str()).collect();
    assert!(
        text.contains("-x264-params \"bframes=5:partitions=p8x8,b8x8\" "),
        "{text}"
    );
}

/// บิตเรต เพดาน จำนวนรอบ ป้ายสี และ lossless ชี้ไปช่องของตัวเอง
#[test]
fn main_values_point_to_their_fields() {
    let runs = pieces(&job("x265", |v| {
        v.rate.mode = "bitrate".into();
        (v.rate.kbps, v.rate.max_kbps, v.rate.buf_kbps) = (9000, 12_000, 24_000);
        v.color.primaries = "bt2020".into();
        v.color.range = "tv".into();
    }));
    assert_eq!(runs.len(), 2);
    let last = &runs[1];
    for (text, field) in [
        ("-b:v 9000k", "bitrate"),
        ("-maxrate 12000k", "vbv-maxrate"),
        ("-bufsize 24000k", "vbv-bufsize"),
        ("-pass 2", "passes"),
        ("color_primaries=bt2020", "colorprim"),
        ("range=tv", "range"),
    ] {
        assert_eq!(field_of(last, text), field);
    }
    let exact = pieces(&job("x265", |v| v.rate.mode = "lossless".into()));
    assert_eq!(field_of(&exact[0], "lossless=1"), "lossless");
    let exact = pieces(&job("x264", |v| v.rate.mode = "lossless".into()));
    assert_eq!(field_of(&exact[0], "-qp 0"), "crf");
    let nv = pieces(&job("hevc_nvenc", |v| {
        v.params.insert("spatial-aq".into(), "1".into());
    }));
    assert_eq!(field_of(&nv[0], "-spatial-aq 1"), "spatial-aq");
    assert_eq!(field_of(&nv[0], "-rc vbr -cq 20 -b:v 0"), "crf");
}

/// เพดานที่โปรแกรมใส่ให้เองตอนบิตน้อยมาก กับ QP ที่คิดให้ของ AMD กดแล้วไม่มีช่องให้ไป
#[test]
fn what_the_program_adds_has_no_field() {
    let runs = pieces(&job("x264", |v| {
        v.rate.mode = "bitrate".into();
        v.rate.kbps = 1000;
    }));
    assert!(
        runs[1]
            .iter()
            .any(|p| p.text.contains("-maxrate 2000k") && p.field.is_empty())
    );
    let amd = pieces(&job("hevc_amf", |_| {}));
    assert!(
        amd[0]
            .iter()
            .any(|p| p.text.contains("-qp_p 22") && p.field.is_empty())
    );
}

#[test]
fn hdr_steps_point_to_the_color_choice() {
    let mut src = paper();
    src.video.transfer = "smpte2084".into();
    src.video.hdr = "hdr10".into();
    src.video.bits = 10;
    let j = job("x265", |v| v.hdr = "sdr".into());
    let v = VideoJob::new(&j, &src).unwrap();
    let run = v
        .line(crate::vencode::args::Pass::Single, 0, "o")
        .pieces("ffmpeg");
    let hdr: Vec<&Piece> = run.iter().filter(|p| p.field == "hdr").collect();
    assert_eq!(hdr.len(), 1);
    assert!(hdr[0].text.contains("tonemap"), "{}", hdr[0].text);
}

/// ชิ้นต่อกันต้องเป็นคำสั่งเดียวกับที่คัดลอกได้และที่รันจริง ทุกชุดตั้งต้น
#[test]
fn pieces_join_into_the_same_command() {
    let src = paper();
    for preset in presets::all().unwrap() {
        let j = EncodeJob {
            src: src.path.clone(),
            spec: preset.spec.clone(),
            ..EncodeJob::default()
        };
        let whole = crate::vencode::cmds::preview(&j, &src).unwrap();
        let parts = crate::vencode::advanced::parts(&j, &src).unwrap();
        let joined: Vec<String> = parts
            .runs
            .iter()
            .map(|r| r.iter().map(|p| p.text.as_str()).collect())
            .collect();
        assert_eq!(joined.join("\n"), whole, "{}", preset.id);
        for r in &parts.runs {
            assert!(r.windows(2).all(|w| w[0].field != w[1].field), "{r:?}");
        }
    }
}

#[test]
fn marks_split_at_the_last_place_and_survive_nonsense() {
    let text = "a=1,b=2,a=1";
    let got = mark(
        text,
        &[
            Piece::new("a=1", "x"),
            Piece::new("", "y"),
            Piece::new("no", "z"),
        ],
    );
    assert_eq!(got, [Piece::new("a=1,b=2,", ""), Piece::new("a=1", "x")]);
    assert_eq!(mark("", &[]), [Piece::new("", "")]);
    // ช่วงที่ทับกันเอาตัวแรก ข้อความไม่หาย
    let got = mark("abcd", &[Piece::new("abc", "x"), Piece::new("bcd", "y")]);
    assert_eq!(
        got.iter().map(|p| p.text.as_str()).collect::<String>(),
        "abcd"
    );
}
