//! ค่าที่ x264 กับ x265 ฝังในไฟล์ วางมาเป็นข้อความ (BUGS ข้อ 1075) · แยกจาก tests.rs
use super::tests::{got, with};
use super::*;
use crate::vencode::fields::InUse;

/// ข้อความจาก MediaInfo มีชื่อตัวเข้ารหัสนำหน้า ชื่อนั้นเคยถูกมองเป็นบรรทัดคำสั่ง ค่าในไฟล์จึงหายทุกตัว
#[test]
fn embedded_settings_survive_the_library_name() {
    let x264 = "cabac=1 / ref=9 / deblock=1:-1:-1 / analyse=0x3:0x133 / me=umh / subme=10 / psy=1 / psy_rd=1.00:0.15 / trellis=2 / 8x8dct=1 / bframes=8 / b_adapt=2 / keyint=250 / rc=crf / mbtree=1 / crf=17.5 / aq=1:0.80";
    let x265 = "cpuid=1111039 / frame-threads=4 / wpp / no-pmode / bframes=6 / no-sao / rc=crf / crf=19.0 / aq-mode=3 / aq-strength=0.80";
    for (codec, library, text) in [
        ("x264", "x264 - core 165 r3222", x264),
        ("x265", "x265 - 4.1+1:[Windows][GCC 14]", x265),
    ] {
        let direct = embedded::values_of(codecs::find(codec).unwrap(), text, EncodeSpec::default());
        for pasted in [
            text.to_string(),
            format!(
                "{library}
{text}"
            ),
            format!(
                "Writing library : {library}
Encoding settings : {text}"
            ),
        ] {
            let p = with("svt-av1", &pasted);
            assert_eq!(
                (p.encoder.as_str(), &p.spec.video.params),
                (codec, &direct.spec.video.params),
                "{pasted}"
            );
            assert_eq!(p.spec.video.rate.crf, direct.spec.video.rate.crf);
        }
    }
    let p = embedded::values_of(codecs::find("x264").unwrap(), x264, EncodeSpec::default());
    assert_eq!(
        (got(&p, "encoder"), got(&p, "crf")),
        ("x264".into(), "17.5".into())
    );
    assert_eq!(
        p.spec.video.params["preset"], "veryslow",
        "{:?}",
        p.spec.video.params
    );
    let codec = codecs::find("x265").unwrap();
    let p = embedded::values_of(codec, x265, EncodeSpec::default());
    let now = InUse::of(codec, &p.spec.video).unwrap();
    for (name, value) in [
        ("sao", "0"),
        ("aq-mode", "3"),
        ("aq-strength", "0.8"),
        ("bframes", "6"),
    ] {
        assert_eq!(now.get(name), value, "{name} {:?}", p.spec.video.params);
    }
}

/// ค่าที่ x264 เขียนเฉพาะตอนตั้งเอง ค่าที่ฝังด้วยอีกชื่อ และค่าที่ฝังหลังตัวเข้ารหัสปรับแล้ว
#[test]
fn embedded_names_and_shifts_are_undone() {
    let read = |codec: &str, text: &str, name: &str| {
        let p = embedded::values_of(codecs::find(codec).unwrap(), text, EncodeSpec::default());
        p.spec.video.params.get(name).cloned().unwrap_or_default()
    };
    let x264 = |more: &str| {
        format!(
            "cabac=1 / analyse=0x3:0x113 / me=hex / subme=7 / psy=1 / {more} / rc=crf / crf=23.0"
        )
    };
    let plain = "psy_rd=1.00:0.00 / trellis=1";
    for (text, name, want) in [
        (
            format!("{plain} / chroma_qp_offset=-2 / slice_max_size=1400"),
            "slice-max-size",
            "1400",
        ),
        (
            format!("{plain} / chroma_qp_offset=-2"),
            "chroma-qp-offset",
            "",
        ),
        (
            format!("{plain} / chroma_qp_offset=-5"),
            "chroma-qp-offset",
            "-3",
        ),
        (
            "psy_rd=1.00:0.15 / trellis=2 / chroma_qp_offset=-3".into(),
            "chroma-qp-offset",
            "",
        ),
        (
            "psy_rd=0.20:0.00 / trellis=1 / chroma_qp_offset=0".into(),
            "chroma-qp-offset",
            "1",
        ),
    ] {
        assert_eq!(read("x264", &x264(&text), name), want, "{text}");
    }
    assert_eq!(read("x265", "wpp / ctu=64 / splice", "hrd-concat"), "1");
}

/// ตั้ง bframes เองแล้วบังเอิญเท่ากับของ tune animation ค่าอื่นไม่ตรงสักตัว ต้องไม่ได้ tune ที่คนไม่ได้ตั้ง (เจอในโปรแกรมจริง)
#[test]
fn one_matching_value_is_not_a_tune() {
    let fields = crate::vencode::fields::of("x265").unwrap();
    let mine = [
        ("bframes", "6"),
        ("ref", "4"),
        ("aq-strength", "0.8"),
        ("psy-rd", "1.5"),
        ("deblock", "-1:-2"),
    ];
    let text = |tune: &str, mine: &[(&str, &str)]| {
        let mut all = fields.values("veryfast", tune);
        all.extend(mine.iter().map(|(n, v)| ((*n).into(), (*v).into())));
        let pairs: Vec<String> = all.iter().map(|(n, v)| format!("{n}={v}")).collect();
        format!("cpuid=1 / {}", pairs.join(" / "))
    };
    let p = with("x265", &text("", &mine));
    assert_eq!(got(&p, "preset"), "veryfast");
    assert_eq!(got(&p, "tune"), "ไม่มี tune", "{:?}", p.taken);
    for (name, value) in mine {
        assert_eq!(got(&p, name), value, "{name}");
    }
    assert_eq!(
        got(&with("x265", &text("animation", &[])), "tune"),
        "animation"
    );
}

/// ดึงค่าจากหนังเรื่องอื่น วิธีเข้ารหัสมาครบ สี ข้อมูลจอ และสัดส่วนจุดภาพของเรื่องนั้นไม่ตามมา แต่บอกว่าไม่เอามา
#[test]
fn facts_about_another_film_stay_with_that_film() {
    let x265 = "cpuid=1111039 / rc=crf / crf=19.0 / bframes=8 / aq-mode=3 / colorprim=9 / transfer=16 / colormatrix=9 / range=1 / chromaloc=2 / sar=4 / master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1) / cll=1000,400 / hdr10-opt";
    let p = embedded::values_of(codecs::find("x265").unwrap(), x265, EncodeSpec::default());
    assert_eq!(p.spec.video.color, Default::default());
    let set: Vec<_> = p.spec.video.params.keys().map(String::as_str).collect();
    assert!(set.contains(&"aq-mode"), "{set:?}");
    let facts = [
        "colorprim",
        "transfer",
        "colormatrix",
        "range",
        "chromaloc",
        "sar",
        "master-display",
        "max-cll",
        "hdr10-opt",
    ];
    for name in facts {
        assert!(!set.contains(&name), "{name} ติดมาด้วย");
        let told = p
            .left
            .iter()
            .any(|l| l.text.contains(name) && l.why.contains("ของหนังไฟล์นั้น"));
        assert!(told, "ไม่บอกว่าไม่เอา {name} {:?}", p.left);
    }
    let x264 = "cabac=1 / ref=9 / analyse=0x3:0x133 / me=umh / rc=crf / crf=17.5 / interlaced=tff";
    let p = embedded::values_of(codecs::find("x264").unwrap(), x264, EncodeSpec::default());
    assert!(!p.spec.video.params.contains_key("tff"));
}

/// ขอแค่ค่าของตัวเข้ารหัส เรื่องที่เลือกเองต้องอยู่ครบ ค่าเดิมของตัวเข้ารหัสไม่เหลือ (BUGS ข้อ 1235)
#[test]
fn what_the_file_does_not_say_stays_as_chosen() {
    let text = "cabac=1 / ref=3 / analyse=0x3:0x113 / me=hex / subme=7 / rc=crf / crf=18.0";
    for encoder in ["x264", "x265"] {
        let mut open = EncodeSpec::default();
        open.video.encoder = encoder.into();
        open.video.hdr = "sdr".into();
        open.video.device = "tv".into();
        open.video.keys_at_chapters = true;
        open.video.bits = 10;
        open.video.rate.max_kbps = 9000;
        open.video.params.insert("merange".into(), "57".into());
        open.video.extra = "-tune film".into();
        let video = embedded::values_of(codecs::find("x264").unwrap(), text, open)
            .spec
            .video;
        assert_eq!((video.encoder.as_str(), video.rate.crf), ("x264", 18.0));
        assert_eq!((video.hdr.as_str(), video.device.as_str()), ("sdr", "tv"));
        assert!(video.keys_at_chapters && video.bits == 10);
        assert_eq!((video.rate.max_kbps, video.extra.as_str()), (0, ""));
        assert!(!video.params.contains_key("merange"), "{encoder}");
    }
}
