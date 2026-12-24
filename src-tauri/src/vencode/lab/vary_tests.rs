use super::*;

fn field(field: &str, values: &[&str]) -> LabVary {
    LabVary::Field {
        field: field.into(),
        values: values.iter().map(ToString::to_string).collect(),
    }
}

fn labels(encoder: &str, vary: &LabVary) -> Vec<String> {
    let mut spec = EncodeSpec::default();
    spec.video.encoder = encoder.into();
    rungs(&spec, vary)
        .unwrap()
        .into_iter()
        .map(|r| r.label)
        .collect()
}

/// ใส่เลขของวิธีไหน งานเปลี่ยนไปคุมด้วยวิธีนั้น ค่าอื่นคงเดิม
#[test]
fn a_number_turns_the_job_to_its_own_mode() {
    let mut spec = EncodeSpec::default();
    spec.video.rate.mode = "bitrate".into();
    spec.video.rate.kbps = 900;
    let all = rungs(&spec, &field("rate.crf", &["16", "18.5"])).unwrap();
    let second = all[1].spec.clone().unwrap();
    assert_eq!(
        (second.video.rate.mode.as_str(), second.video.rate.crf),
        ("crf", 18.5)
    );
    assert_eq!(second.video.rate.kbps, 900);
    let back = rungs(&second, &field("rate.kbps", &["2500"])).unwrap();
    let back = back[0].spec.clone().unwrap().video.rate;
    assert_eq!((back.mode.as_str(), back.kbps), ("bitrate", 2500));
}

/// ค่าว่างคือไม่ตั้ง เอาค่าเดิมในงานออกด้วย
#[test]
fn an_empty_value_takes_the_setting_out() {
    let mut spec = EncodeSpec::default();
    spec.video.params.insert("aq-mode".into(), "3".into());
    let all = rungs(&spec, &field("params.aq-mode", &["", "1"])).unwrap();
    assert!(all[0].spec.as_ref().unwrap().video.params.is_empty());
    assert_eq!(all[1].spec.as_ref().unwrap().video.params["aq-mode"], "1");
    assert_eq!(
        (all[0].label.as_str(), all[1].label.as_str()),
        ("aq-mode ไม่ตั้ง", "aq-mode 1")
    );
    assert_eq!(all[0].value, "", "ส่งกลับตรงกับที่ได้มา");
}

/// ชื่อระดับใช้คำของตัวเข้ารหัสนั้น
#[test]
fn levels_are_named_in_the_encoders_words() {
    assert_eq!(labels("x265", &field("rate.crf", &["18"])), ["crf 18"]);
    assert_eq!(
        labels("vp9", &field("rate.crf", &["31"])),
        ["crf 31"],
        "ตัวที่ไม่มีตารางช่อง"
    );
    assert_eq!(
        labels("x265", &field("rate.kbps", &["4000"])),
        ["4000 kbps"]
    );
    assert_eq!(
        labels("x265", &field("bits", &["8", "10"])),
        ["8 บิต", "10 บิต"]
    );
    let both = LabVary::Exe {
        exe: [String::new(), "x265-99".into()],
    };
    let names = labels("x265", &both);
    assert!(names[0].ends_with("ที่แนบมา"), "{names:?}");
    assert_eq!(names[1], "x265-99");
}

#[test]
fn a_bad_order_is_refused_before_starting() {
    let spec = EncodeSpec::default();
    let no = |vary: LabVary| rungs(&spec, &vary).unwrap_err();
    assert!(no(field("rate.crf", &[])).contains("ยังไม่ได้ใส่"));
    assert!(no(field("rate.crf", &["1", "2", "3", "4", "5", "6"])).contains("ไม่เกิน 5"));
    assert!(no(field("rate.crf", &["18", "20", "18"])).contains("ซ้ำ"));
    let same = LabVary::Exe {
        exe: ["a".into(), "a".into()],
    };
    assert!(no(same).contains("ซ้ำ"));
}

/// ค่าที่ใส่ไม่ได้ทำให้ระดับนั้นล้มระดับเดียว
#[test]
fn a_bad_value_spoils_only_its_own_level() {
    let spec = EncodeSpec::default();
    let all = rungs(&spec, &field("rate.crf", &["18", "สูง", "NaN"])).unwrap();
    let fine: Vec<bool> = all.iter().map(|r| r.spec.is_ok()).collect();
    assert_eq!(fine, [true, false, false]);
    assert!(
        rungs(&spec, &field("bits", &["300"])).unwrap()[0]
            .spec
            .is_err()
    );
    assert!(
        rungs(&spec, &field("ไม่รู้จัก", &["1"])).unwrap()[0]
            .spec
            .is_err()
    );
}

/// รูปที่หน้าจอส่งมาสองแบบอ่านได้ถูกแบบ
#[test]
fn both_shapes_of_the_order_are_read() {
    let read = |text: &str| serde_json::from_str::<LabVary>(text).unwrap();
    assert_eq!(
        read(r#"{"field":"rate.crf","values":["16"]}"#),
        field("rate.crf", &["16"])
    );
    let exe = LabVary::Exe {
        exe: [String::new(), "x265-1".into()],
    };
    assert_eq!(read(r#"{"exe":["","x265-1"]}"#), exe);
}
