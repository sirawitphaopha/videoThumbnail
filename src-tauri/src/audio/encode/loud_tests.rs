//! เทสความดังมาตรฐานแบบวัดสองรอบ (BUGS ข้อ 438.4)
use super::*;

fn heard(src: &str, channels: u32) -> Heard<'_> {
    Heard {
        src,
        stream: 0,
        channels: Some(channels),
    }
}

fn m_mkv() -> Heard<'static> {
    Heard {
        src: "M.mkv",
        stream: 1,
        channels: Some(6),
    }
}

/// ข้อความท้ายของ ffmpeg 6.1 ตอนวัดเสียง sine 440 Hz 3 วินาที (ลองจริง 12 ธ.ค. 2569)
const SAMPLE: &str = "size=N/A time=00:00:00.10 bitrate=N/A speed=0.941x    \n[Parsed_loudnorm_0 @ 0x55c1b98f4740] \n{\n\t\"input_i\" : \"-21.75\",\n\t\"input_tp\" : \"-18.06\",\n\t\"input_lra\" : \"0.00\",\n\t\"input_thresh\" : \"-31.75\",\n\t\"output_i\" : \"-22.95\",\n\t\"output_tp\" : \"-19.27\",\n\t\"output_lra\" : \"0.00\",\n\t\"output_thresh\" : \"-32.95\",\n\t\"normalization_type\" : \"dynamic\",\n\t\"target_offset\" : \"-0.05\"\n}\n";

#[test]
fn parses_loudnorm_json() {
    let m = parse(SAMPLE).expect("อ่าน JSON ได้");
    assert_eq!(
        m,
        LoudMeasured {
            input_i: -21.75,
            input_tp: -18.06,
            input_lra: 0.0,
            input_thresh: -31.75,
            target_offset: -0.05
        }
    );
    // เงียบทั้งแทร็ก ffmpeg ให้ -inf · ไม่มี JSON · JSON พัง = ไม่มีผลวัด
    let quiet = SAMPLE.replace("\"-21.75\"", "\"-inf\"");
    assert_eq!(parse(&quiet), None);
    assert!(silent(&quiet) && !silent(SAMPLE) && !silent("Error opening input"));
    assert_eq!(parse("Error opening input"), None);
    assert_eq!(parse("{\"input_i\" : \"-21\""), None);
}

#[test]
fn second_pass_is_linear_with_measured_values() {
    assert_eq!(
        filter(None),
        "loudnorm=I=-23:TP=-1",
        "ยังไม่วัด = ผ่านเดียวแบบเดิม"
    );
    let m = LoudMeasured {
        input_i: -27.4,
        input_tp: -6.2,
        input_lra: 12.31,
        input_thresh: -38.0,
        target_offset: 0.3,
    };
    assert_eq!(
        filter(Some(&m)),
        "loudnorm=I=-23:TP=-1:LRA=12.31:measured_I=-27.40:measured_TP=-6.20:measured_LRA=12.31:measured_thresh=-38.00:offset=0.30:linear=true"
    );
    // LRA เป้าหมายไม่ต่ำกว่า 7 และไม่เกิน 50
    let low = LoudMeasured {
        input_lra: 2.0,
        ..m.clone()
    };
    assert!(
        filter(Some(&low)).contains(":LRA=7.00:"),
        "{}",
        filter(Some(&low))
    );
    let high = LoudMeasured {
        input_lra: 60.0,
        ..m
    };
    assert!(
        filter(Some(&high)).contains(":LRA=50.00:"),
        "{}",
        filter(Some(&high))
    );
}

#[test]
fn measure_uses_same_pre_filters_and_build_uses_measured() {
    let mut s = EncodeSpec {
        codec: "ac3".into(),
        encoder: "ffmpeg".into(),
        gain: -3.0,
        loudnorm: true,
        speed: Some([25.0, 23.976]),
        src_rate: Some(48000),
        ..Default::default()
    };
    let a = measure_args(&s, m_mkv()).join(" ");
    assert!(a.contains("-map 0:1 -vn -sn -dn -af rubberband=tempo=0.959040:pitch=0.959040,volume=-3dB,loudnorm=I=-23:TP=-1:print_format=json -f null -"), "{a}");
    assert!(
        a.contains("-progress pipe:1") && !a.contains("-v error"),
        "JSON ของ loudnorm ออกระดับ info ห้ามปิดด้วย -v error {a}"
    );
    s.loud_measured = Some(LoudMeasured {
        input_i: -30.0,
        input_tp: -10.0,
        input_lra: 5.0,
        input_thresh: -40.0,
        target_offset: 0.1,
    });
    let b = super::super::build(&s, "M.mkv", 1, "O.ac3", Some(6), None)
        .unwrap_or_else(|e| panic!("{e}"))
        .steps[0]
        .args
        .join(" ");
    assert!(b.contains("volume=-3dB,loudnorm=I=-23:TP=-1:LRA=7.00:measured_I=-30.00:measured_TP=-10.00:measured_LRA=5.00:measured_thresh=-40.00:offset=0.10:linear=true,aresample=48000"), "{b}");
    assert!(
        measure_text(&s, m_mkv()).starts_with("ffmpeg -hide_banner"),
        "{}",
        measure_text(&s, m_mkv())
    );
}

/// วัดจริงสองรอบด้วย ffmpeg · เสียงเบาต้องออกมาราว −23 LUFS และช่วงดังค่อยไม่ถูกบีบ
/// ลองแล้ว 12 ธ.ค. 2569 ไฟล์เดียวกันผ่านเดียวแบบเดิม LRA หดจาก 12.0 เหลือ 7.3 LU
#[test]
fn two_pass_hits_target_on_real_audio() {
    let Some(ff) = which_ffmpeg() else {
        eprintln!("ข้าม ไม่มี ffmpeg");
        return;
    };
    let dir = std::env::temp_dir().join(format!("loud2pass-{}", std::process::id()));
    let _ = std::fs::create_dir_all(&dir);
    let src = dir.join("quiet.wav");
    // ช่วงดังสลับช่วงค่อยทุก 6 วินาที ห่างกัน 12 dB · ยาว 60 วินาที
    let mk = std::process::Command::new(&ff)
        .args([
            "-hide_banner",
            "-nostdin",
            "-v",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "sine=f=440:d=60:sample_rate=48000",
            "-af",
            "volume='if(lt(mod(t,12),6),0.05,0.0125)':eval=frame",
            "-ac",
            "2",
        ])
        .arg(&src)
        .status();
    assert!(mk.is_ok_and(|s| s.success()), "สร้างไฟล์ทดสอบไม่ได้");
    let tools = ff.parent().map(Path::to_path_buf).unwrap_or_default();
    let spec = EncodeSpec {
        codec: "flac".into(),
        loudnorm: true,
        src_rate: Some(48000),
        ..Default::default()
    };
    let m = match measure(
        &tools,
        &spec,
        heard(&src.to_string_lossy(), 2),
        Some(60.0),
        &|| false,
        &mut |_| {},
    ) {
        Ok(Measure::Done(Some(m))) => m,
        _ => panic!("วัดรอบแรกไม่ได้"),
    };
    assert!(m.input_i < -30.0, "ต้นทางเบา {m:?}");
    let out = dir.join("out.wav");
    let f2 = filter(Some(&m));
    let st = std::process::Command::new(&ff)
        .args(["-hide_banner", "-nostdin", "-v", "error", "-y", "-i"])
        .arg(&src)
        .args(["-af", &format!("{f2},aresample=48000")])
        .arg(&out)
        .status();
    assert!(st.is_ok_and(|s| s.success()), "รอบสองไม่สำเร็จ {f2}");
    let again = match measure(
        &tools,
        &spec,
        heard(&out.to_string_lossy(), 2),
        Some(60.0),
        &|| false,
        &mut |_| {},
    ) {
        Ok(Measure::Done(Some(m))) => m,
        _ => panic!("วัดผลไม่ได้"),
    };
    let _ = std::fs::remove_dir_all(&dir);
    assert!(
        (again.input_i - TARGET_I).abs() < 1.0,
        "ผลต้องราว −23 LUFS ได้ {again:?}"
    );
    // เส้นตรง = ความต่างดังค่อยเท่าเดิม (LRA ไม่หดเกิน 1 LU) · ผ่านเดียวแบบเดิมบีบช่วงนี้
    assert!(
        (again.input_lra - m.input_lra).abs() < 1.0,
        "ช่วงดังค่อยต้องคงเดิม ก่อน {} หลัง {}",
        m.input_lra,
        again.input_lra
    );
}

fn which_ffmpeg() -> Option<std::path::PathBuf> {
    let bundled = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tools")
        .join(if cfg!(windows) {
            "ffmpeg.exe"
        } else {
            "ffmpeg"
        });
    if bundled.exists() {
        return Some(bundled);
    }
    std::env::var_os("PATH").and_then(|p| {
        std::env::split_paths(&p)
            .map(|d| d.join("ffmpeg"))
            .find(|f| f.exists())
    })
}

/// แปลงจริงทั้งสองรอบด้วยคำสั่งของโปรแกรม · ลดช่องพร้อมปรับความดัง ไฟล์ที่ได้ต้องดังตามที่จอบอก (BUGS ข้อ 1525)
#[test]
fn mixing_down_does_not_miss_the_target() {
    let Some(ff) = which_ffmpeg() else {
        eprintln!("ข้าม ไม่มี ffmpeg");
        return;
    };
    let tools = ff.parent().map(Path::to_path_buf).unwrap_or_default();
    let dir = crate::app::testkit::TempDir::new("loud-mix");
    let noise = dir.path().join("51.wav");
    let run = |args: &[String]| {
        let st = std::process::Command::new(&ff).args(args).status();
        assert!(st.is_ok_and(|s| s.success()), "{args:?}");
    };
    // หกช่องคนละเสียง ดังไม่เท่ากัน
    let six: Vec<String> = (0..6)
        .map(|n| format!("anoisesrc=d=15:r=48000:a=0.{}:seed={}", n + 1, n + 1))
        .collect();
    let mut make: Vec<String> = ["-nostdin", "-y", "-v", "error"].map(String::from).into();
    for one in &six {
        make.extend(["-f".into(), "lavfi".into(), "-i".into(), one.clone()]);
    }
    make.extend([
        "-filter_complex".into(),
        "[0][1][2][3][4][5]amerge=inputs=6,aformat=channel_layouts=5.1".into(),
        noise.to_string_lossy().to_string(),
    ]);
    run(&make);
    let src = noise.to_string_lossy().to_string();
    for (codec, channels, gives) in [
        ("flac", Some(2), 2),
        ("flac", None, 6),
        ("mp3", None, 2),
        ("ac3", None, 6),
    ] {
        let mut spec = EncodeSpec {
            codec: codec.into(),
            encoder: "ffmpeg".into(),
            loudnorm: true,
            channels,
            src_rate: Some(48000),
            ..Default::default()
        };
        let go = |spec: &EncodeSpec, h: Heard| match measure(
            &tools,
            spec,
            h,
            None,
            &|| false,
            &mut |_| {},
        ) {
            Ok(Measure::Done(Some(m))) => m,
            _ => panic!("วัดไม่ได้ {codec}"),
        };
        spec.loud_measured = Some(go(&spec, heard(&src, 6)));
        let out = dir.path().join(format!("{codec}-{gives}.{codec}"));
        let out = out.to_string_lossy().to_string();
        let plan = super::super::build(&spec, &src, 0, &out, Some(6), Some(16)).unwrap();
        run(&plan.steps[0].args);
        let plain = EncodeSpec::default();
        let got = go(&plain, heard(&out, gives)).input_i;
        assert!(
            (got - TARGET_I).abs() < 1.0,
            "{codec} {channels:?} ได้ {got} LUFS"
        );
    }
}

/// ไม่ปรับความดังและไม่ลดบิต คำสั่งเหมือนเดิมทุกตัว · ไม่เพิ่มช่องให้ต้นทางช่องเดียว
#[test]
fn mixing_moves_only_when_the_order_matters() {
    let mut spec = EncodeSpec {
        codec: "flac".into(),
        encoder: "ffmpeg".into(),
        channels: Some(2),
        gain: -3.0,
        ..Default::default()
    };
    let text = |spec: &EncodeSpec, from| {
        super::super::build(spec, "M.mkv", 1, "O.flac", Some(from), Some(24))
            .unwrap()
            .text
    };
    let plain = text(&spec, 6);
    assert!(
        plain.contains("-ac 2") && !plain.contains("aformat"),
        "{plain}"
    );
    spec.loudnorm = true;
    let first = text(&spec, 6);
    assert!(
        first.contains("aformat=channel_layouts=stereo,volume=-3dB,loudnorm"),
        "{first}"
    );
    assert!(!first.contains("-ac "), "{first}");
    for from in [1, 2] {
        assert!(!text(&spec, from).contains("aformat"), "ต้นทาง {from} ช่อง");
        let m = measure_args(&spec, heard("M.mkv", from)).join(" ");
        assert!(!m.contains("aformat"), "{m}");
    }
}
