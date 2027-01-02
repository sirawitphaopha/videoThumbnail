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
            { "index": 5, "codec_type": "attachment", "extradata_hash": "MD5:bb", "tags": { "filename": "Sarabun.TTF" } },
        ],
        "chapters": [
            { "start_time": "1.500000", "end_time": "11.500000", "tags": { "title": "เปิดเรื่อง" } },
            { "start_time": "11.500000", "end_time": "21.500000" },
        ],
    }));
    assert_eq!(parts.heads.get(&0).map(String::as_str), Some("MD5:aa"));
    assert!(!parts.heads.contains_key(&1));
    let font = Font {
        stream: 5,
        print: "sarabun.ttf MD5:bb".into(),
    };
    assert_eq!(parts.fonts, [font]);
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

#[test]
fn flac_block_sizes_come_from_the_head() {
    let plain = "\n00000000: 1000 1000 0003 ac00 0472 0ac4 40f0 0003  .........r..@...\n00000010: 5d54 1db4\n";
    let marked = "\n00000000: 664c 6143 0000 0022 0480 2000 0007 e200  fLaC...\".. .....\n";
    let read = json!({ "streams": [
        { "index": 1, "codec_name": "flac", "extradata": plain },
        { "index": 2, "codec_name": "flac", "extradata": marked },
        { "index": 3, "codec_name": "aac", "extradata": plain },
        { "index": 4, "codec_name": "flac" },
        { "index": 5, "codec_name": "flac", "extradata": "\n00000000: 10\n" },
    ] });
    let want = HashMap::from([(1, [4096, 4096]), (2, [1152, 8192])]);
    assert_eq!(blocks(&read), want);
}
