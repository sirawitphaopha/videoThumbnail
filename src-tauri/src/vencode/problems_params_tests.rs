use super::*;
use crate::vencode::codecs;
use crate::vencode::presets;
use crate::vencode::problems::problems;
use crate::vencode::spec::Zone;
use crate::vencode::testkit::paper;

fn job(encoder: &str, params: &[(&str, &str)]) -> EncodeJob {
    let mut j = EncodeJob::default();
    let v = &mut j.spec.video;
    v.encoder = encoder.into();
    v.rate.crf = codecs::find(encoder).unwrap().crf.default;
    v.params = params
        .iter()
        .map(|(n, v)| ((*n).into(), (*v).into()))
        .collect();
    j
}

/// ช่อง เริ่มไม่ได้ไหม ข้อความ
fn found(j: &EncodeJob) -> Vec<(String, bool, String)> {
    let all = problems(j, &paper());
    all.into_iter()
        .map(|p| (p.field, p.block, p.text))
        .collect()
}

#[track_caller]
fn expect(encoder: &str, params: &[(&str, &str)], name: &str, block: bool, text: &str) {
    let all = found(&job(encoder, params));
    let want = (format!("params.{name}"), block, format!("{name} {text}"));
    assert!(all.contains(&want), "ไม่เจอ {want:?}\n{all:#?}");
}

#[test]
fn wrong_values_do_not_reach_the_encoder() {
    expect(
        "x264",
        &[("bframes", "17")],
        "bframes",
        true,
        "รับตั้งแต่ 0 ถึง 16",
    );
    expect(
        "x264",
        &[("bframes", "2.5")],
        "bframes",
        true,
        "ใส่ได้เฉพาะเลขจำนวนเต็ม",
    );
    expect("x264", &[("me", "fast")], "me", true, "ไม่มีตัวเลือก fast");
    expect("x265", &[("aq-mode", "")], "aq-mode", true, "ยังไม่ได้ใส่ค่า");
    expect(
        "x265",
        &[("nosuch", "1")],
        "nosuch",
        true,
        "ใช้ไม่ได้ x265 ไม่มีค่าชื่อนี้",
    );
    expect(
        "hevc_nvenc",
        &[("rc-lookahead", "x")],
        "rc-lookahead",
        true,
        "ใส่ได้เฉพาะตัวเลข",
    );
    expect(
        "x264",
        &[("cqmfile", "D:\\ไม่มี\\a.cfg")],
        "cqmfile",
        true,
        "หาไฟล์ไม่เจอ D:\\ไม่มี\\a.cfg",
    );
}

#[test]
fn banned_and_managed_values_say_why() {
    for (encoder, name, why) in [
        ("x265", "ctu-info", "ตั้งแล้ว ffmpeg ค้าง ห้ามใช้"),
        ("aom", "sframe-mode", "ตั้งแล้วตัวเข้ารหัสล้มกลางทาง ห้ามใช้"),
        ("x264", "zones", "ตั้งในช่วงเวลาที่ตั้งคุณภาพแยก ข้างล่าง"),
        ("x264", "crf", "โปรแกรมตั้งให้เองจากช่องอื่น"),
        ("hevc_amf", "qp_i", "โปรแกรมตั้งให้เองจากช่องอื่น"),
    ] {
        expect(
            encoder,
            &[(name, "1")],
            name,
            true,
            &format!("ใช้ไม่ได้ {why}"),
        );
    }
}

/// svt-av1 ตั้ง hbd-mds 1 กับ preset เร็วแล้วล้มกลางทาง
#[test]
fn a_value_with_a_limit_follows_the_other_field() {
    let text = "เป็น 1 ได้เมื่อ preset ไม่เกิน 4";
    expect(
        "svt-av1",
        &[("hbd-mds", "1"), ("preset", "6")],
        "hbd-mds",
        true,
        text,
    );
    expect("svt-av1", &[("hbd-mds", "1")], "hbd-mds", true, text);
    assert_eq!(
        found(&job("svt-av1", &[("hbd-mds", "1"), ("preset", "4")])),
        []
    );
}

/// ค่าแม่ปิดเพราะตั้งเอง เพราะ preset หรือเพราะวิธีคุมบิตเรต
#[test]
fn values_under_a_closed_parent_are_told_not_refused() {
    let off = |name: &str| format!("ไม่มีผล เพราะ {name} ปิดอยู่");
    expect(
        "x264",
        &[("aq-mode", "0"), ("aq-strength", "1.2")],
        "aq-strength",
        false,
        &off("aq-mode"),
    );
    expect(
        "x264",
        &[("preset", "ultrafast"), ("aq-strength", "1.2")],
        "aq-strength",
        false,
        &off("aq-mode"),
    );
    assert_eq!(found(&job("x264", &[("aq-strength", "1.2")])), []);
    // แม่ของแม่
    let two = [
        ("preanalysis", "0"),
        ("pa_paq_mode", "caq"),
        ("pa_caq_strength", "high"),
    ];
    expect(
        "hevc_amf",
        &two,
        "pa_caq_strength",
        false,
        &off("preanalysis"),
    );
    // บัฟเฟอร์ไม่ได้อยู่ใน params แต่มากับเพดาน
    let mut j = job("x265", &[("crf-max", "30")]);
    expect(
        "x265",
        &[("crf-max", "30")],
        "crf-max",
        false,
        &off("vbv-bufsize"),
    );
    j.spec.video.rate.max_kbps = 9000;
    assert_eq!(found(&j), []);
}

/// ช่องพิมพ์เองต้องไม่เป็นทางลัดของค่าที่ห้ามใช้
#[test]
fn typed_extras_cannot_sneak_in_banned_values() {
    let extra = |encoder: &str, text: &str, params: &[(&str, &str)]| {
        let mut j = job(encoder, params);
        j.spec.video.extra = text.into();
        let all = found(&j);
        assert!(
            all.iter().all(|(f, block, _)| f == "video.extra" && *block),
            "{all:?}"
        );
        all.into_iter().map(|p| p.2).collect::<Vec<_>>().join("\n")
    };
    for (encoder, text) in [
        ("x265", "-x265-params ctu-info=1"),
        ("x265", "-x265-params aq-mode=3:ctu_info=1"),
        ("x265", "-x265-params:v 'ctu-info=2'"),
        ("aom", "-aom-params sframe-mode=1"),
    ] {
        assert!(extra(encoder, text, &[]).contains("ห้ามใช้"), "{text}");
    }
    assert!(extra("x264", "-x264opts zones=0,9,q=1", &[]).contains("ช่วงเวลา"));
    assert!(extra("x265", "-x265-params crf=1", &[]).contains("จากช่องอื่น"));
    // ช่องรวมตัวหลังทับตัวแรกทั้งก้อน
    let twice = extra("x265", "-x265-params sao=0", &[("aq-mode", "3")]);
    assert!(twice.contains("ทับค่าที่ตั้งไว้"), "{twice}");
    for fine in ["-x265-params sao=0", "-g 240 -threads 4", ""] {
        assert_eq!(extra("x265", fine, &[("preset", "slow")]), "", "{fine}");
    }
    let mut j = job("x265", &[]);
    j.spec.video.extra = "-x265-params sao=0".into();
    j.zones = vec![Zone {
        from: 0.0,
        to: 1.0,
        mode: "qp".into(),
        value: 30.0,
    }];
    assert!(
        found(&j)
            .iter()
            .any(|p| p.0 == "video.extra" && p.2.contains("ทับ"))
    );
}

/// ชุดที่มากับโปรแกรมต้องไม่โดนกติกาใหม่ ทั้งที่กันและที่เตือน
#[test]
fn every_built_in_preset_passes_the_new_rules() {
    for preset in presets::all().unwrap() {
        let j = EncodeJob {
            spec: preset.spec.clone(),
            ..EncodeJob::default()
        };
        let odd: Vec<_> = found(&j)
            .into_iter()
            .filter(|(f, ..)| {
                f.starts_with("params.") || f == "video.extra" || f == "device" || f == "zones"
            })
            .collect();
        assert!(odd.is_empty(), "{} {odd:?}", preset.id);
    }
}

/// การ์ด AMD เปิด preanalysis ทำสองงานพร้อมกันแล้วค้าง
#[test]
fn amd_looking_ahead_warns_about_working_side_by_side() {
    let on = job("hevc_amf", &[("preanalysis", "1")]);
    let told = crowded(&on, 2).unwrap();
    assert!(
        !told.block && told.field == "params.preanalysis",
        "{told:?}"
    );
    assert!(
        told.text.contains("2 เรื่อง") && told.text.contains("ทีละเรื่อง"),
        "{told:?}"
    );
    assert_eq!(crowded(&on, 1), None);
    assert_eq!(crowded(&job("hevc_amf", &[]), 4), None, "ไม่ได้เปิดไม่ต้องบอก");
    assert_eq!(crowded(&job("hevc_nvenc", &[]), 4), None);
}
