//! เทสแยกหลายแทร็กในการอ่านไฟล์รอบเดียว (AUDIT-2026-12-12 ข้อ 82 · BUGS ข้อ 482.7)
use super::*;

fn it(kind: &str, nth: usize, ext: &str) -> Item {
    serde_json::from_value(serde_json::json!({ "kind": kind, "nth": nth, "ext": ext }))
        .unwrap_or_else(|e| panic!("{e}"))
}

#[test]
fn every_mkvextract_item_of_mkv_joins() {
    assert!(joins_tracks(true, &it("audio", 1, "ac3")));
    assert!(joins_tracks(true, &it("text", 2, "sup")));
    assert!(joins_tracks(true, &it("video", 1, "h265")));
    // บท แท็ก ไฟล์แนบ เวลาเฟรม CUE รวมเข้าคำสั่งเดียวด้วย (BUGS ข้อ 601.9.2 ③ · เดิมแยกเดี่ยว อ่านหนังทุกรอบ)
    for (k, e, m) in [
        ("menu", "xml", "chapters"),
        ("ogm", "txt", "chapters"),
        ("tags", "xml", "tags"),
        ("attachment", "ttf", "attachments"),
        ("timestamps", "txt", "timestamps_v2"),
        ("cue", "cue", "cuesheet"),
    ] {
        assert_eq!(mode_of(true, &it(k, 1, e)), Some(m), "{k}");
    }
    // ภาพแบบ MKV ใช้ mkvmerge แยกเดี่ยวเหมือนเดิม
    assert!(!joins_tracks(true, &it("video", 1, "mkv")));
    // ไฟล์ที่ไม่ใช่ MKV ภาพ เสียง ซับ รวมเป็น ffmpeg คำสั่งเดียว (BUGS ข้อ 601.9.2 ⑥) · บทเขียนเป็น XML เองไม่รวม
    assert_eq!(mode_of(false, &it("audio", 1, "ac3")), Some("ffmpeg"));
    assert_eq!(mode_of(false, &it("text", 1, "srt")), Some("ffmpeg"));
    assert_eq!(mode_of(false, &it("menu", 1, "xml")), None);
    assert!(
        single_mode("chapters")
            && single_mode("tags")
            && single_mode("cuesheet")
            && !single_mode("tracks")
    );
}

#[test]
fn one_command_holds_every_mode_in_fixed_order() {
    let sp = |mode, id, out: &str, simple| Spec {
        mode,
        id,
        out: PathBuf::from(out),
        simple,
    };
    let a = group_args(
        Path::new("x.mkv"),
        &[
            sp("chapters", None, "c.txt", true),
            sp("tracks", Some(2), "a.ac3", false),
            sp("attachments", Some(1), "f.ttf", false),
            sp("timestamps_v2", Some(0), "t.txt", false),
            sp("tracks", Some(3), "s.srt", false),
            sp("tags", None, "g.xml", false),
        ],
    );
    let a: Vec<String> = a.iter().map(|s| s.to_string_lossy().to_string()).collect();
    assert_eq!(
        a,
        [
            "--gui-mode",
            "x.mkv",
            "tracks",
            "2:a.ac3",
            "3:s.srt",
            "timestamps_v2",
            "0:t.txt",
            "attachments",
            "1:f.ttf",
            "chapters",
            "--simple",
            "c.txt",
            "tags",
            "g.xml"
        ]
    );
}

/// แยกเสียง ซับ เวลาเฟรม บท รวมคำสั่งเดียว ไฟล์ที่ได้ตรงกับแยกทีละชิ้นทุกไบต์
#[test]
fn mixed_modes_in_one_run_match_single_runs() {
    use super::tests::{Temp, sha, tools};
    let src = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("หนัง")
        .join("ดาวเหนือ (2023).mkv");
    if !src.exists() {
        assert_eq!(
            std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref(),
            Ok("1"),
            "ไม่มีไฟล์ทดสอบ {}",
            src.display()
        );
        return;
    }
    let d = Temp::new("ชั้นหนัง-แยกรวมโหมด");
    let mut items = vec![
        it("audio", 2, "ac3"),
        it("text", 1, "srt"),
        it("menu", 1, "xml"),
    ];
    items.push(
        serde_json::from_value(
            serde_json::json!({ "kind": "timestamps", "nth": 1, "ext": "txt", "of": "video" }),
        )
        .unwrap_or_else(|e| panic!("{e}")),
    );
    let group: Vec<Pending> = items
        .iter()
        .enumerate()
        .map(|(i, x)| Pending {
            i,
            it: x.clone(),
            target: d.join(format!("รวม{i}.{}", x.ext)),
            vobsub: false,
        })
        .collect();
    let m = place_many(&tools(), &src, None, &group, &|_| {}, &|| false)
        .unwrap()
        .unwrap();
    assert!(m.move_err.is_none() && m.done.len() == items.len());
    for p in &group {
        let alone = d.join(format!("เดี่ยว{}.{}", p.i, p.it.ext));
        assert!(matches!(
            extract_one(&tools(), &src, &p.it, &alone, &|_| {}, &|| false).unwrap(),
            Done::Ok(_)
        ));
        assert_eq!(sha(&p.target), sha(&alone), "{}", p.it.kind);
    }
}

#[test]
fn track_ids_come_from_one_identify_result() {
    let j = serde_json::json!({ "tracks": [
        { "id": 0, "type": "video", "properties": { "codec_id": "V_MPEGH/ISO/HEVC" } },
        { "id": 1, "type": "audio", "properties": { "codec_id": "A_TRUEHD" } },
        { "id": 2, "type": "audio", "properties": { "codec_id": "A_AC3" } },
        { "id": 3, "type": "subtitles", "properties": { "codec_id": "S_HDMV/PGS" } },
        { "id": 4, "type": "subtitles", "properties": { "codec_id": "S_VOBSUB" } },
    ] });
    assert_eq!(track_in(&j, "audio", 2), Some((2, "A_AC3".into())));
    assert_eq!(track_in(&j, "text", 2), Some((4, "S_VOBSUB".into())));
    assert_eq!(
        track_in(&j, "video", 1),
        Some((0, "V_MPEGH/ISO/HEVC".into()))
    );
    assert_eq!(track_in(&j, "audio", 3), None);
    assert_eq!(track_in(&j, "audio", 0), None);
}

#[test]
fn one_command_lists_every_track() {
    let a = tracks_args(
        Path::new("D:\\M\\x.mkv"),
        &[
            (1, PathBuf::from("D:\\o\\a.thd.partial")),
            (3, PathBuf::from("D:\\o\\b.sup.partial")),
        ],
    );
    let a: Vec<String> = a.iter().map(|s| s.to_string_lossy().to_string()).collect();
    assert_eq!(
        a,
        [
            "--gui-mode",
            "D:\\M\\x.mkv",
            "tracks",
            "1:D:\\o\\a.thd.partial",
            "3:D:\\o\\b.sup.partial"
        ]
    );
}

/// MP4 เสียงกับซับ mov_text ด้วย ffmpeg คำสั่งเดียว ไฟล์ที่ได้ตรงกับแยกทีละชิ้นทุกไบต์ (BUGS ข้อ 601.9.2 ⑥)
#[test]
fn mp4_tracks_in_one_ffmpeg_run_match_single_runs() {
    use super::tests::{Temp, sha, tools};
    let src = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("หนัง")
        .join("The Last Orchard (2022).mp4");
    if !src.exists() {
        assert_eq!(
            std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref(),
            Ok("1"),
            "ไม่มีไฟล์ทดสอบ {}",
            src.display()
        );
        return;
    }
    let d = Temp::new("ชั้นหนัง-แยกMP4รวม");
    let items = [
        it("audio", 1, "aac"),
        it("text", 1, "srt"),
        it("video", 1, "mkv"),
    ];
    let group: Vec<Pending> = items
        .iter()
        .enumerate()
        .map(|(i, x)| Pending {
            i,
            it: x.clone(),
            target: d.join(format!("รวม{i}.{}", x.ext)),
            vobsub: false,
        })
        .collect();
    let m = place_many(&tools(), &src, None, &group, &|_| {}, &|| false)
        .unwrap()
        .unwrap();
    assert!(m.move_err.is_none() && m.done.len() == 3);
    assert!(
        std::fs::read_to_string(&group[1].target)
            .unwrap()
            .contains("-->"),
        "ซับต้องเป็น SRT จริง"
    );
    for p in group.iter().take(2) {
        let alone = d.join(format!("เดี่ยว{}.{}", p.i, p.it.ext));
        assert!(matches!(
            extract_one(&tools(), &src, &p.it, &alone, &|_| {}, &|| false).unwrap(),
            Done::Ok(_)
        ));
        assert_eq!(sha(&p.target), sha(&alone), "{}", p.it.kind);
    }
}
