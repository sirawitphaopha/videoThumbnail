use super::*;
use crate::vencode::problems::problems;
use crate::vencode::spec::EncodeJob;
use crate::vencode::testkit::paper;

/// ทุกชุดที่มากับโปรแกรมต้องเริ่มได้กับหนังทั่วไป ไม่งั้นคนใช้เลือกแล้วติดตั้งแต่แรก
#[test]
fn every_preset_can_start_on_an_ordinary_movie() {
    let all = all().unwrap();
    assert!(all.len() >= 55, "เหลือ {} ชุด", all.len());
    let src = paper();
    for p in &all {
        let job = EncodeJob {
            src: src.path.clone(),
            spec: p.spec.clone(),
            ..Default::default()
        };
        let stop: Vec<_> = problems(&job, &src)
            .into_iter()
            .filter(|x| x.block)
            .collect();
        assert!(stop.is_empty(), "{} {} {stop:?}", p.group, p.name);
    }
    let mut ids: Vec<&str> = all.iter().map(|p| p.id.as_str()).collect();
    ids.sort_unstable();
    ids.dedup();
    assert_eq!(ids.len(), all.len(), "รหัสชุดซ้ำ");
}

/// ชุด lossless ต้องไม่ล็อกบิต ต้นฉบับ 10 บิตเข้าชุด H.264 Lossless แล้วต้องได้ 10 บิต (รายงานข้อ 12.10)
#[test]
fn lossless_presets_take_ten_bit_sources_as_they_are() {
    let mut src = paper();
    src.video.bits = 10;
    src.video.pix_fmt = "yuv420p10le".into();
    let all = all().unwrap();
    let exact: Vec<_> = all
        .iter()
        .filter(|p| p.spec.video.rate.mode == "lossless")
        .collect();
    assert_eq!(exact.len(), 4);
    for p in exact {
        let job = EncodeJob {
            spec: p.spec.clone(),
            ..Default::default()
        };
        let v = crate::vencode::args::VideoJob::new(&job, &src).unwrap();
        assert_eq!(v.format.pix, "yuv420p10le", "{}", p.name);
    }
}

/// ทุกชุดกับหนัง HDR 4K ชุดที่เริ่มได้ต้องได้ไฟล์ที่สีถูก คือยังเป็น HDR สิบบิตขึ้นไป หรือแปลงเป็นภาพธรรมดา · ชุดที่เริ่มไม่ได้ต้องบอกว่าเพราะ HDR (AUDIT encode ข้อ 71)
#[test]
fn every_preset_is_honest_about_a_4k_hdr_film() {
    let mut src = paper();
    let v = &mut src.video;
    (v.width, v.height, v.bits) = (3840, 2160, 10);
    (v.codec, v.pix_fmt) = ("hevc".into(), "yuv420p10le".into());
    (v.primaries, v.transfer) = ("bt2020".into(), "smpte2084".into());
    (v.matrix, v.range, v.hdr) = ("bt2020nc".into(), "tv".into(), "hdr10".into());
    let (mut starts, mut stops) = (0, 0);
    for p in all().unwrap() {
        let job = EncodeJob {
            src: src.path.clone(),
            spec: p.spec.clone(),
            ..Default::default()
        };
        let who = format!("{} {}", p.group, p.name);
        let found = problems(&job, &src);
        let why: Vec<&str> = found
            .iter()
            .filter(|x| x.block)
            .map(|x| x.text.as_str())
            .collect();
        if !why.is_empty() {
            assert!(why.iter().all(|t| t.contains("HDR")), "{who} {why:?}");
            stops += 1;
            continue;
        }
        starts += 1;
        let v = crate::vencode::args::VideoJob::new(&job, &src).unwrap();
        let kept = v.transfer() == "smpte2084" && v.format.bits >= 10;
        assert!(
            v.codec.is_copy() || kept || v.picture().makes_sdr(),
            "{who} ได้ {} {} บิตโดยไม่บอก",
            v.transfer(),
            v.format.bits
        );
    }
    assert!(starts > 20 && starts + stops >= 55, "{starts} {stops}");
}
