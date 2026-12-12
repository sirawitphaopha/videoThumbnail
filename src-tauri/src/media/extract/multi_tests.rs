//! เทสแยกหลายแทร็กในการอ่านไฟล์รอบเดียว (AUDIT-2026-12-12 ข้อ 82 · BUGS ข้อ 482.7)
use super::*;

fn it(kind: &str, nth: usize, ext: &str) -> Item {
    serde_json::from_value(serde_json::json!({ "kind": kind, "nth": nth, "ext": ext })).unwrap_or_else(|e| panic!("{e}"))
}

#[test]
fn only_tracks_mode_items_of_mkv_join() {
    assert!(joins_tracks(true, &it("audio", 1, "ac3")));
    assert!(joins_tracks(true, &it("text", 2, "sup")));
    assert!(joins_tracks(true, &it("video", 1, "h265")));
    // ภาพแบบ MKV ใช้ mkvmerge บท แท็ก ไฟล์แนบ เวลาเฟรม ใช้โหมดอื่นของ mkvextract แยกเดี่ยวเหมือนเดิม
    for (k, e) in [("video", "mkv"), ("menu", "xml"), ("tags", "xml"), ("attachment", "ttf"), ("timestamps", "txt"), ("cue", "cue"), ("ogm", "txt")] {
        assert!(!joins_tracks(true, &it(k, 1, e)), "{k}");
    }
    // ไฟล์ที่ไม่ใช่ MKV ใช้ ffmpeg ทีละชิ้น
    assert!(!joins_tracks(false, &it("audio", 1, "ac3")));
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
    assert_eq!(track_in(&j, "video", 1), Some((0, "V_MPEGH/ISO/HEVC".into())));
    assert_eq!(track_in(&j, "audio", 3), None);
    assert_eq!(track_in(&j, "audio", 0), None);
}

#[test]
fn one_command_lists_every_track() {
    let a = tracks_args(Path::new("D:\\M\\x.mkv"), &[(1, PathBuf::from("D:\\o\\a.thd.partial")), (3, PathBuf::from("D:\\o\\b.sup.partial"))]);
    let a: Vec<String> = a.iter().map(|s| s.to_string_lossy().to_string()).collect();
    assert_eq!(a, ["--gui-mode", "D:\\M\\x.mkv", "tracks", "1:D:\\o\\a.thd.partial", "3:D:\\o\\b.sup.partial"]);
}
