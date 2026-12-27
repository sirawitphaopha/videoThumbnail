//! ค่าปรับภาพที่ต้องไม่ให้เริ่ม หรือควรบอกก่อน (BUGS ข้อ 1074)
use super::super::picture::{Borders, Burn};
use super::super::problems::problems;
use super::super::source::{SourceInfo, SubTrack};
use super::super::spec::{EncodeJob, Problem};
use super::super::testkit::paper;
use crate::app::testkit::{TempDir, tools};

fn job(filters: &str) -> EncodeJob {
    let mut j = EncodeJob::default();
    j.spec.video.encoder = "x264".into();
    j.spec.picture.filters = serde_json::from_str(filters).unwrap();
    j
}

fn src() -> SourceInfo {
    let mut s = paper();
    s.tools = tools();
    s
}

fn find<'a>(all: &'a [Problem], field: &str, words: &str) -> Option<&'a Problem> {
    all.iter()
        .find(|p| p.field == field && p.text.contains(words))
}

/// ต้องมีข้อนี้ และกันเริ่มตามที่บอก
fn expect(j: &EncodeJob, s: &SourceInfo, field: &str, words: &str, block: bool) {
    let all = problems(j, s);
    let hit = find(&all, field, words).unwrap_or_else(|| panic!("ไม่มี {field} {words}\n{all:#?}"));
    assert_eq!(hit.block, block, "{hit:?}");
}

fn cropped(top: u32, bottom: u32, left: u32, right: u32) -> EncodeJob {
    let mut j = job("{}");
    j.crop = Some(Borders {
        top,
        bottom,
        left,
        right,
    });
    j
}

#[test]
fn nothing_set_says_nothing() {
    assert_eq!(problems(&job("{}"), &src()), vec![]);
    assert_eq!(
        problems(&cropped(138, 134, 6, 10), &src()),
        vec![],
        "ขอบเลขคู่ใช้ได้เลย"
    );
}

#[test]
fn borders_must_fit_the_colour_and_leave_a_picture() {
    expect(&cropped(21, 0, 0, 0), &src(), "crop", "ขอบบน 21", true);
    expect(&cropped(0, 0, 0, 7), &src(), "crop", "ขอบขวา 7", true);
    let mut wide = src();
    wide.video.chroma = "422".into();
    assert!(
        find(&problems(&cropped(21, 0, 0, 0), &wide), "crop", "เลขคู่").is_none(),
        "4:2:2 บนล่างเลขคี่ได้"
    );
    expect(&cropped(0, 0, 5, 0), &wide, "crop", "4:2:2", true);
    wide.video.chroma = "444".into();
    assert!(find(&problems(&cropped(21, 3, 5, 7), &wide), "crop", "").is_none());
    // เทป DV จุดสีหนึ่งจุดคลุมสี่จุดภาพ (AUDIT encode ข้อ 67)
    wide.video.chroma = "411".into();
    expect(&cropped(0, 0, 6, 0), &wide, "crop", "หารด้วยสี่", true);
    assert!(find(&problems(&cropped(21, 0, 8, 0), &wide), "crop", "").is_none());
    wide.video.chroma = "440".into();
    expect(&cropped(21, 0, 5, 0), &wide, "crop", "ขอบบน 21", true);
    expect(&cropped(600, 480, 0, 0), &src(), "crop", "1920 × 0", true);
    expect(&cropped(0, 0, u32::MAX, 10), &src(), "crop", "เล็กเกิน", true);
    let mut tv = src();
    tv.video.field_order = "tt".into();
    expect(&cropped(2, 2, 0, 0), &tv, "crop", "หารด้วยสี่", false);
    let mut dv = src();
    dv.video.dv = "8.1".into();
    dv.video.hdr = "dv".into();
    dv.video.bits = 10;
    let mut j = cropped(138, 138, 0, 0);
    j.spec.video.encoder = "x265".into();
    assert!(
        find(&problems(&j, &dv), "crop", "Dolby Vision").is_none(),
        "ขอบดำที่จดไว้แก้ให้ตรงกับภาพที่ตัดแล้ว (dynamic/area.rs) ไม่ต้องเตือน"
    );
    expect(
        &job(r#"{ "pad": { "left": 3 } }"#),
        &src(),
        "picture.filters.pad",
        "ขอบซ้าย 3",
        true,
    );
}

#[test]
fn missing_files_stop_the_job_before_it_starts() {
    let dir = TempDir::new("venc-files");
    let gone =
        |json: String, field: &str, words: &str| expect(&job(&json), &src(), field, words, true);
    gone(
        r#"{ "lut": "D:\\ไม่มี.cube" }"#.into(),
        "picture.filters.lut",
        "ไม่เจอ",
    );
    gone(
        r#"{ "logo": { "path": "" } }"#.into(),
        "picture.filters.logo",
        "ยังไม่ได้เลือก",
    );
    gone(
        r#"{ "logo": { "path": "D:\\ไม่มี.png" } }"#.into(),
        "picture.filters.logo",
        "ไม่เจอ",
    );
    let text = dir.path().join("a.txt");
    std::fs::write(&text, "x").unwrap();
    let name = serde_json::to_string(&text.to_string_lossy()).unwrap();
    gone(
        format!(r#"{{ "lut": {name} }}"#),
        "picture.filters.lut",
        "cube 3dl",
    );
    let mut j = job("{}");
    j.burn = Some(Burn::File {
        path: "D:\\ไม่มี.ass".into(),
    });
    expect(&j, &src(), "burn", "ไม่เจอ", true);
    let idx = dir.path().join("a.idx");
    std::fs::write(&idx, "x").unwrap();
    j.burn = Some(Burn::File {
        path: idx.to_string_lossy().into(),
    });
    expect(&j, &src(), "burn", ".sub", true);
}

#[test]
fn burning_warns_that_it_is_forever() {
    let mut s = src();
    s.subs = vec![SubTrack {
        stream: 3,
        codec: "hdmv_pgs_subtitle".into(),
        ..SubTrack::default()
    }];
    let mut j = job("{}");
    j.burn = Some(Burn::Track { stream: 3 });
    expect(&j, &s, "burn", "เอาออกไม่ได้", false);
    expect(&j, &s, "burn", "ซ้อนกันสองชั้น", false);
    j.spec.subs = false;
    assert!(
        find(&problems(&j, &s), "burn", "ซ้อนกัน").is_none(),
        "ไม่ได้เก็บแทร็กแยกแล้ว"
    );
    j.crop = Some(Borders {
        top: 100,
        ..Borders::default()
    });
    expect(&j, &s, "burn", "เล็กลง", false);
    j.burn = Some(Burn::Track { stream: 9 });
    expect(&j, &s, "burn", "ไม่มีแทร็กซับ", true);
}

#[test]
fn frame_rates_explain_their_cost() {
    let field = "picture.filters.fps";
    let of = |mode: &str, value: &str| {
        job(&format!(
            r#"{{ "fps": {{ "mode": "{mode}", "value": "{value}" }} }}"#
        ))
    };
    expect(&of("cfr", ""), &src(), field, "24000/1001", true);
    expect(&of("cfr", "25"), &src(), field, "กระตุก", false);
    assert!(
        find(&problems(&of("cfr", "48"), &src()), field, "").is_none(),
        "สองเท่าพอดีไม่กระตุก"
    );
    assert!(find(&problems(&of("cfr", "24000/1001"), &src()), field, "").is_none());
    let at = |fps: f64| {
        let mut s = src();
        (s.video.fps, s.video.avg_fps, s.video.peak_fps) = (fps, fps, fps);
        s.video.rate = crate::vencode::timing::Rational::near(fps);
        s
    };
    // จำกัดเพดานแล้วจัดเฟรมใหม่เหมือนตั้งคงที่ เดิมเงียบ (AUDIT encode ข้อ 61)
    expect(&of("cap", "30"), &at(50.0), field, "กระตุก", false);
    for calm in [24.0, 30.0, 60.0] {
        let all = problems(&of("cap", "30"), &at(calm));
        assert!(find(&all, field, "").is_none(), "{calm} {all:?}");
    }
    expect(&of("smooth", "60"), &src(), field, "หนึ่งเฟรมต่อวินาที", false);
    expect(&of("smooth", "24"), &src(), field, "มากกว่าของเดิม 24", false);
    let mut j = job(r#"{ "dedup": true }"#);
    assert!(find(&problems(&j, &src()), "picture.filters.dedup", "").is_none());
    j.spec.container = "avi".into();
    j.spec.video.encoder = "xvid".into();
    j.spec.audio.mode = "none".into();
    expect(&j, &src(), "picture.filters.dedup", "เติมกลับ", false);
}

#[test]
fn interlaced_choices_are_checked_against_the_source() {
    let field = "picture.filters.scan";
    let mut tv = src();
    tv.video.field_order = "tt".into();
    (tv.video.fps, tv.video.avg_fps) = (29.97, 29.97);
    expect(&job("{}"), &tv, field, "เส้นหวี", false);
    assert_eq!(problems(&job(r#"{ "scan": "ivtc" }"#), &tv), vec![]);
    expect(
        &job(r#"{ "scan": "ivtc" }"#),
        &src(),
        field,
        "24 เฟรม",
        false,
    );
    tv.video.rotation = 90;
    expect(&job(r#"{ "scan": "deint" }"#), &tv, field, "หมุน", true);
}

/// มีไฟล์น้ำหนักวางไว้เมื่อไหร่ nnedi ใช้ได้เองโดยไม่ต้องแก้โค้ด
#[test]
fn nnedi_opens_up_when_its_weights_arrive() {
    let dir = TempDir::new("venc-nnedi");
    let mut s = src();
    s.tools = dir.path().into();
    let j = job(r#"{ "scan": "deint", "deint": "nnedi" }"#);
    expect(&j, &s, "picture.filters.deint", "nnedi", true);
    std::fs::write(dir.path().join("nnedi3_weights.bin"), "x").unwrap();
    assert!(find(&problems(&j, &s), "picture.filters.deint", "").is_none());
}

#[test]
fn eight_bit_filters_admit_it() {
    let mut deep = src();
    deep.video.bits = 10;
    let mut j = job(r#"{ "noise": { "kind": "nlmeans" }, "deshake": true }"#);
    j.spec.video.encoder = "x265".into();
    assert!(find(&problems(&j, &src()), "picture.filters", "8 บิต").is_none());
    expect(&j, &deep, "picture.filters", "NLMeans ทำได้แค่ 8 บิต", false);
    expect(&j, &deep, "picture.filters", "กันภาพสั่นทำได้แค่ 8 บิต", false);
    deep.video.hdr = "hdr10".into();
    deep.video.transfer = "smpte2084".into();
    expect(&j, &deep, "picture.filters", "HDR แล้วสีเป็นแถบ", true);
    expect(
        &j,
        &deep,
        "picture.filters",
        "เลือก BM3D หรือ hqdn3d แทน",
        true,
    );
    j.spec.video.hdr = "sdr".into();
    expect(&j, &deep, "picture.filters", "หยาบลง", false);
}

#[test]
fn lossless_and_copy_know_the_picture_was_touched() {
    for change in ["{}", r#"{ "deband": 1 }"#, r#"{ "rotate": 90 }"#] {
        let mut j = job(change);
        j.spec.video.rate.mode = "lossless".into();
        let said = find(&problems(&j, &src()), "video.rate.mode", "ไม่เท่าต้นฉบับทุกจุด").is_some();
        assert_eq!(said, change != "{}", "{change}");
        j.spec.video.rate.mode = "crf".into();
        j.spec.video.encoder = "copy".into();
        let refused = find(&problems(&j, &src()), "video.encoder", "คัดลอกภาพเดิมแก้ภาพ").is_some();
        assert_eq!(refused, change != "{}", "{change}");
    }
    let mut j = cropped(2, 0, 0, 0);
    j.spec.video.encoder = "copy".into();
    expect(&j, &src(), "video.encoder", "คัดลอกภาพเดิม", true);
}

#[test]
fn bent_ratios_and_long_fades_are_measured() {
    let mut j = job("{}");
    j.spec.picture.short = 100;
    let mut s = src();
    s.video.height = 804;
    expect(&j, &s, "picture.short", "0.34%", false);
    j.spec.picture.short = 720;
    assert!(find(&problems(&j, &src()), "picture.short", "").is_none());
    expect(
        &job(r#"{ "fadeIn": 60, "fadeOut": 60 }"#),
        &src(),
        "picture.filters.fadeOut",
        "ยาวกว่า",
        true,
    );
}
