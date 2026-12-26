use serde_json::json;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::testkit::full;

fn stream(extra: &serde_json::Value) -> serde_json::Value {
    let mut st = json!({
        "index": 0, "codec_type": "video", "codec_name": "hevc", "width": 3840, "height": 2160,
        "pix_fmt": "yuv420p10le", "r_frame_rate": "24000/1001", "avg_frame_rate": "24000/1001",
    });
    for (k, v) in extra.as_object().unwrap() {
        st[k] = v.clone();
    }
    st
}

fn video(extra: &serde_json::Value) -> VideoTrack {
    let j = json!({ "streams": [stream(extra)], "format": { "duration": "10" } });
    parse(&j).unwrap().video
}

/// ปกที่แนบมาไม่ใช่ภาพของหนัง แม้มาก่อน และปกตั้งชนะปกนอน
#[test]
fn attached_covers_are_not_the_movie() {
    let pic = |index: u64, name: &str| {
        json!({
            "index": index, "codec_type": "video", "codec_name": "mjpeg", "width": 600, "height": 900,
            "disposition": { "attached_pic": 1 }, "tags": { "filename": name },
        })
    };
    let mut movie = stream(&json!({}));
    movie["index"] = 2.into();
    let j =
        json!({ "streams": [pic(0, "cover_land.jpg"), pic(1, "Cover.jpg"), movie], "format": {} });
    let info = parse(&j).unwrap();
    assert_eq!((info.video.stream, info.videos, info.cover), (2, 1, true));
    assert_eq!(info.cover_stream, Some((1, "mjpeg".into())));
    let only = json!({ "streams": [pic(0, "cover.jpg")], "format": {} });
    assert!(parse(&only).unwrap_err().contains("ไม่มีภาพ"));
}

#[test]
fn hdr_kinds_are_told_apart() {
    let pq = json!({ "color_transfer": "smpte2084" });
    assert_eq!(video(&pq).hdr, "pq", "ไม่มีข้อมูลจอ");
    assert_eq!(
        video(&json!({ "color_transfer": "arib-std-b67" })).hdr,
        "hlg"
    );
    assert_eq!(video(&json!({ "color_transfer": "bt709" })).hdr, "");
    let dv = json!({
        "color_transfer": "smpte2084",
        "side_data_list": [{
            "side_data_type": "DOVI configuration record", "dv_profile": 8,
            "dv_bl_signal_compatibility_id": 1,
        }],
    });
    assert_eq!(
        (video(&dv).hdr.as_str(), video(&dv).dv.as_str()),
        ("dv", "8.1")
    );
    let mut v = video(&pq);
    let plus = json!([{ "side_data_type": "HDR Dynamic Metadata SMPTE2094-40 (HDR10+)" }]);
    add_frame_info(&mut v, plus.as_array().unwrap());
    assert_eq!(v.hdr, "hdr10plus");
}

/// ค่าที่ ffprobe ไม่รู้เขียนว่า unknown หรือ 0:1 ต้องเป็นว่าง ไม่ใช่ชื่อป้ายสี
#[test]
fn unknown_is_empty() {
    let v = video(&json!({
        "color_space": "unknown", "color_primaries": "unknown", "sample_aspect_ratio": "0:1",
        "avg_frame_rate": "0/0", "nb_frames": "240",
    }));
    assert_eq!(
        (v.matrix.as_str(), v.primaries.as_str(), v.sar.as_str()),
        ("", "", "1:1")
    );
    assert_eq!(v.avg_fps, 24.0, "ไม่มีเฟรมเรตเฉลี่ย คิดจากจำนวนเฟรมกับความยาว");
}

#[test]
fn pixel_names_give_depth_and_chroma() {
    for (pix, bits, chroma) in [
        ("yuv420p", 8, "420"),
        ("yuvj422p", 8, "422"),
        ("yuv444p12le", 12, "444"),
        ("gbrp10le", 10, "rgb"),
        ("gray", 8, "gray"),
        ("nv12", 8, "420"),
    ] {
        let v = video(&json!({ "pix_fmt": pix }));
        assert_eq!((v.bits, v.chroma.as_str()), (bits, chroma), "{pix}");
    }
}

/// แผ่น UHD เก็บ Dolby Vision ไว้แทร็กภาพที่สอง แทร็กแรกไม่มีป้าย (AUDIT encode ข้อ 51)
#[test]
fn dolby_vision_in_another_track_is_noticed() {
    let plain =
        json!({ "codec_type": "video", "codec_name": "hevc", "color_transfer": "smpte2084" });
    let mut dolby = plain.clone();
    dolby["side_data_list"] =
        json!([{ "side_data_type": "DOVI configuration record", "dv_profile": 7 }]);
    let read = |streams: &[&serde_json::Value]| parse(&json!({ "streams": streams })).unwrap();
    let apart = read(&[&plain, &dolby]);
    assert!(apart.dv_apart && apart.video.dv.is_empty() && apart.videos == 2);
    for streams in [
        vec![&plain],
        vec![&dolby],
        vec![&dolby, &plain],
        vec![&plain, &plain],
    ] {
        assert!(!read(&streams).dv_apart);
    }
}

/// อ่านไฟล์จริงที่มีของครบ
#[test]
fn a_full_movie_is_read_whole() {
    let dir = TempDir::new("venc-src");
    let path = full(dir.path(), "ต้น.mkv", 0.5);
    let s = read(&tools(), &path).unwrap();
    assert_eq!(
        (s.name.as_str(), s.container.as_str(), s.is_mkv()),
        ("ต้น.mkv", "matroska", true)
    );
    assert_eq!((s.chapters, s.fonts, s.cover, s.videos), (2, 1, true, 1));
    assert_eq!((s.video.width, s.video.height, s.video.bits), (320, 180, 8));
    assert_eq!(
        (s.video.rate.to_string().as_str(), s.video.vfr),
        ("24000/1001", false)
    );
    assert!(
        (s.video.first - 0.5).abs() < 0.002,
        "ภาพเริ่มช้ากว่าเสียง {}",
        s.video.first
    );
    let audio: Vec<_> = s
        .audio
        .iter()
        .map(|a| (a.codec.as_str(), a.tag.lang.as_str(), a.tag.title.as_str()))
        .collect();
    assert_eq!(
        audio,
        [("ac3", "jpn", "เสียงญี่ปุ่น"), ("flac", "tha", "พากย์ไทย")]
    );
    let subs: Vec<_> = s.subs.iter().map(|x| (x.codec.as_str(), x.text)).collect();
    assert_eq!(subs, [("subrip", true), ("ass", true)]);
    // หน้าจอได้ชื่อช่องแบบ camelCase และแทร็กมีภาษากับชื่ออยู่ชั้นเดียวกัน
    let j = serde_json::to_value(&s).unwrap();
    assert_eq!(j["video"]["pixFmt"], "yuv420p");
    assert_eq!(j["audio"][0]["lang"], "jpn");
    assert!(j["video"]["avgFps"].as_f64().unwrap() > 23.9);
}

/// เครื่องที่ไม่มี AviSynth ต้องได้คำตอบว่าขาดอะไร ไม่ใช่ข้อความดิบของ ffprobe
#[test]
fn a_script_without_its_engine_says_what_to_install() {
    let dir = TempDir::new("venc-avs");
    let path = dir.path().join("ก.avs");
    std::fs::write(&path, "BlankClip(length=48, width=64, height=64, fps=24)").unwrap();
    match crate::vencode::source::read(&tools(), &path) {
        // เครื่องที่ลงไว้แล้วต้องเปิดได้จริง
        Ok(s) => assert_eq!((s.video.width, s.size), (64, 0)),
        Err(why) => assert!(why.contains("ยังไม่มี AviSynth+"), "{why}"),
    }
}
