use serde_json::json;

use super::*;

#[test]
fn reads_heads_pictures_fonts_and_chapters() {
    let parts = parse(&json!({
        "format": { "start_time": "1.500000" },
        "streams": [
            { "index": 0, "codec_type": "video", "codec_name": "h264", "extradata_hash": "MD5:aa",
              "disposition": { "attached_pic": 0 } },
            { "index": 1, "codec_type": "subtitle", "codec_name": "subrip", "disposition": { "attached_pic": 0 } },
            { "index": 2, "codec_type": "video", "codec_name": "mjpeg", "disposition": { "attached_pic": 1 },
              "tags": { "filename": "cover_land.jpg" } },
            { "index": 3, "codec_type": "video", "codec_name": "png", "disposition": { "attached_pic": 1 } },
            { "index": 4, "codec_type": "video", "codec_name": "bmp", "disposition": { "attached_pic": 1 } },
            { "index": 5, "codec_type": "attachment", "extradata_hash": "MD5:bb" },
        ],
        "chapters": [
            { "start_time": "1.500000", "end_time": "11.500000", "tags": { "title": "เปิดเรื่อง" } },
            { "start_time": "11.500000", "end_time": "21.500000" },
        ],
    }));
    assert_eq!(parts.heads.get(&0).map(String::as_str), Some("MD5:aa"));
    assert!(!parts.heads.contains_key(&1));
    assert_eq!(parts.fonts, 1);
    let names: Vec<_> = parts
        .pictures
        .iter()
        .map(|p| (p.stream, p.name.as_str(), p.mime))
        .collect();
    assert_eq!(
        names,
        [
            (2, "cover_land.jpg", "image/jpeg"),
            (3, "cover.png", "image/png")
        ]
    );
    let chapters: Vec<_> = parts
        .chapters
        .iter()
        .map(|c| (c.from, c.to, c.title.as_str()))
        .collect();
    assert_eq!(chapters, [(0.0, 10.0, "เปิดเรื่อง"), (10.0, 20.0, "")]);
}
