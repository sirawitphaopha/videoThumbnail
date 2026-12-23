use super::*;
use crate::vencode::spec::{EncodeJob, EncodeSpec};

/// ไฟล์คิวกับชุดของชั้น 1.2 ไม่มีช่องพวกนี้เลย เปิดแล้วต้องแปลว่าปิดหมด
#[test]
fn files_from_before_filters_open_with_everything_off() {
    let old = r#"{ "container": "mkv", "picture": { "short": 720, "aspect": "9:16", "aspectFit": "blur" } }"#;
    let spec: EncodeSpec = serde_json::from_str(old).unwrap();
    assert_eq!(
        (spec.picture.short, spec.picture.aspect_fit.as_str()),
        (720, "blur")
    );
    assert_eq!(spec.picture.filters, PictureFilters::default());
    assert!(!spec.picture.filters.any());
    let job: EncodeJob = serde_json::from_str(r#"{ "src": "a.mkv" }"#).unwrap();
    assert_eq!((job.crop, job.burn), (None, None));
}

/// ชื่อช่องกับค่าตั้งต้นที่ตกลงกับหน้าจอไว้
#[test]
fn json_matches_the_agreement() {
    let made = serde_json::to_value(PictureFilters::default()).unwrap();
    let want = serde_json::json!({
        "scan": "", "deint": "bwdif", "double": false, "onlyMarked": false,
        "fps": { "mode": "", "value": "" },
        "scaler": "lanczos", "enlarge": false,
        "noise": { "kind": "", "level": 2 },
        "deband": 0, "deblock": 0, "sharpen": { "kind": "", "level": 2 }, "chroma": 0,
        "color": { "brightness": 0.0, "contrast": 0.0, "saturation": 0.0, "gamma": 0.0, "temperature": 0.0,
                   "shadows": [0.0, 0.0, 0.0], "mids": [0.0, 0.0, 0.0], "highs": [0.0, 0.0, 0.0], "gray": false },
        "lut": "", "rotate": 0, "flip": "",
        "pad": { "top": 0, "bottom": 0, "left": 0, "right": 0 },
        "fadeIn": 0.0, "fadeOut": 0.0,
        "dedup": false, "deflicker": false, "deshake": false,
        "logo": null, "text": null, "aspectX": 0.5
    });
    assert_eq!(made, want);
    let burn = |text: &str| serde_json::from_str::<Burn>(text).unwrap();
    assert_eq!(
        burn(r#"{ "kind": "track", "stream": 3 }"#),
        Burn::Track { stream: 3 }
    );
    assert_eq!(
        burn(r#"{ "kind": "file", "path": "D:\\ซับ.ass" }"#),
        Burn::File {
            path: "D:\\ซับ.ass".into()
        }
    );
}

/// ทุกช่องที่เปลี่ยนภาพต้องนับว่าเปิดอยู่ ลืมช่องไหนแล้วตัวตรวจ lossless จะเทียบกับต้นฉบับแล้วบอกว่าไฟล์เสีย
#[test]
fn every_switch_counts_as_on() {
    let on = [
        r#"{ "scan": "deint" }"#,
        r#"{ "fps": { "mode": "cfr", "value": "25" } }"#,
        r#"{ "noise": { "kind": "bm3d" } }"#,
        r#"{ "sharpen": { "kind": "cas" } }"#,
        r#"{ "deband": 1 }"#,
        r#"{ "deblock": 1 }"#,
        r#"{ "chroma": 1 }"#,
        r#"{ "color": { "gray": true } }"#,
        r#"{ "color": { "highs": [0, 0, 5] } }"#,
        r#"{ "lut": "a.cube" }"#,
        r#"{ "fadeIn": 1 }"#,
        r#"{ "fadeOut": 0.5 }"#,
        r#"{ "dedup": true }"#,
        r#"{ "deflicker": true }"#,
        r#"{ "deshake": true }"#,
        r#"{ "logo": { "path": "a.png" } }"#,
        r#"{ "text": { "timecode": true } }"#,
    ];
    for text in on {
        let f: PictureFilters = serde_json::from_str(text).unwrap();
        assert!(f.any(), "{text}");
    }
    // ช่องรองที่ตัวหลักยังปิดอยู่ ไม่ทำอะไรกับภาพ
    let idle = r#"{ "deint": "yadif", "double": true, "onlyMarked": true, "fps": { "value": "25" },
                    "scaler": "area", "enlarge": true, "noise": { "level": 5 }, "sharpen": { "level": 5 }, "aspectX": 1 }"#;
    let idle: PictureFilters = serde_json::from_str(idle).unwrap();
    assert!(!idle.any());
}
