//! โหมดตั้งคะแนนเป็น crf ที่โปรแกรมหาให้ ทุกที่ที่ดูวิธีคุมคุณภาพต้องได้ผลเดียวกับ crf ทุกตัวอักษร (BUGS ข้อ 1160 · แผน encode ชั้น 4.3)
use crate::app::testkit::TempDir;
use crate::vencode::cmds::preview;
use crate::vencode::exe::testkit::paper_exe;
use crate::vencode::shelf::{changes, line_of};
use crate::vencode::spec::{EncodeJob, EncodeSpec, ScoreAim};
use crate::vencode::testkit::paper;
use crate::vencode::{codecs, presets, size, tracks};

/// งานเดียวกันสามแบบ crf ล้วน · crf ที่เคยตั้งคะแนนไว้ · ตั้งคะแนน
fn three(encoder: &str, edit: &dyn Fn(&mut EncodeJob)) -> [EncodeJob; 3] {
    let mut plain = EncodeJob::default();
    plain.spec.video.encoder = encoder.into();
    edit(&mut plain);
    let mut left = plain.clone();
    left.spec.video.rate.score = Some(ScoreAim::default());
    let mut aimed = left.clone();
    aimed.spec.video.rate.mode = "score".into();
    [plain, left, aimed]
}

/// 🔴 คำสั่ง ที่ว่างที่ต้องใช้ และบรรทัดย่อ ของทุกตัวที่คุมด้วย crf ได้ · มีเพดาน มีทศนิยม และตัวต้นฉบับของผู้ใช้ด้วย
#[test]
fn a_score_is_ordered_exactly_like_its_crf() {
    let (src, dir) = (paper(), TempDir::new("aim-same"));
    let mut tried = 0;
    let own: Vec<(&str, String)> = ["x264", "x265", "svt-av1", "aom", "rav1e"]
        .into_iter()
        .map(|codec| (codec, paper_exe(&dir, codec).id))
        .collect();
    let bundled = codecs::table()
        .codecs
        .iter()
        .filter(|c| c.takes(&"crf".into()));
    let all = bundled.map(|c| (c.id, String::new())).chain(own);
    for (encoder, exe) in all {
        let codec = codecs::find(encoder).unwrap();
        let crf = codec.crf.default + codec.crf.step;
        for cap in [0, 9000] {
            let jobs = three(encoder, &|job| {
                let video = &mut job.spec.video;
                video.exe.clone_from(&exe);
                (video.rate.crf, video.rate.max_kbps) = (crf, cap);
            });
            let seen = jobs.each_ref().map(|job| {
                let v = crate::vencode::args::VideoJob::new(job, &src).unwrap();
                let t = tracks::resolve(job, &src, v.container);
                let line = line_of(dir.path(), dir.path(), Some(&job.spec));
                (
                    preview(job, &src).unwrap(),
                    size::need_bytes(&v, job, &t, None),
                    line,
                )
            });
            let has = |text: &str| text.contains(&crf.to_string());
            assert!(has(&seen[0].0) && has(&seen[0].2), "{encoder} {seen:?}");
            assert_eq!(seen[0], seen[1], "{encoder}");
            assert_eq!(seen[0], seen[2], "{encoder}");
            tried += 1;
        }
    }
    assert!(tried > 40, "{tried}");
}

/// ชุดตั้งต้นทุกชุดไม่มีช่อง score บันทึกแล้วหน้าตาเดิม
#[test]
fn presets_without_a_score_save_unchanged() {
    for preset in presets::all().unwrap() {
        let rate = serde_json::to_value(&preset.spec.video.rate).unwrap();
        assert!(rate.get("score").is_none(), "{}", preset.id);
    }
    let made = serde_json::to_value(crate::vencode::spec::EncodeResult::default()).unwrap();
    assert!(made.get("found").is_none());
}

/// ค่าที่ต่างจากชุด · โหมดคะแนนบอกคะแนน ไม่บอก crf ที่โปรแกรมหาเอง กลับไปใช้ crf แล้วไม่บอกคะแนนที่ค้าง
#[test]
fn a_change_names_the_way_in_use() {
    let dir = TempDir::new("aim-changes");
    let shipped = presets::all().unwrap().into_iter();
    let preset = shipped
        .into_iter()
        .find(|p| p.id == "matroska-h265-hq")
        .unwrap();
    let named = |spec: &EncodeSpec| {
        let mine = dir.path().join("encode-presets.json");
        let found = changes::from_preset(&preset.id, "", spec, &mine).unwrap();
        found.into_iter().map(|c| c.name).collect::<Vec<_>>()
    };
    let mut spec = preset.spec.clone();
    let rate = &mut spec.video.rate;
    rate.mode = "score".into();
    rate.crf = 17.3;
    rate.score = Some(ScoreAim::default());
    assert_eq!(
        named(&spec),
        ["rate.mode", "rate.score.kind", "rate.score.value"]
    );
    spec.video.rate.mode = "crf".into();
    assert_eq!(named(&spec), ["rate.crf"]);
}
