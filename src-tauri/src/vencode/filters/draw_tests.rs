//! ตำแหน่ง เวลา และความสว่างของของที่วาดทับ (BUGS ข้อ 1074)
use super::super::tests::{Shot, with};
use super::super::{Borders, Format};
use super::*;

fn subs(base: f64) -> Art {
    Art {
        subs: Some(DrawnSubs {
            file: "partial-burn.ass".into(),
            fonts: None,
            base,
        }),
        ..Art::default()
    }
}

fn plate(canvas: (u32, u32)) -> Art {
    Art {
        images: Some(ImageSubs {
            pad: "0:3".into(),
            input: vec![],
            base: 0.0,
            canvas: Some(canvas),
        }),
        ..Art::default()
    }
}

/// ซับใช้เวลาของต้นฉบับ ภาพในไฟล์ใหม่เริ่มที่ 0 ต้องขยับไปแล้วขยับกลับด้วยจำนวนเดียวกัน
#[test]
fn subtitles_are_drawn_on_their_own_clock() {
    let mut s = Shot::of(with("{}"));
    s.art = subs(0.0);
    assert!(
        s.graph()
            .contains(",subtitles=filename=partial-burn.ass:original_size=1920x1080")
    );
    assert!(!s.graph().contains("setpts=PTS+"), "เริ่มพร้อมกันไม่ต้องขยับ");
    s.clock.origin = 100.5;
    s.art = subs(70.0);
    let g = s.graph();
    assert!(
        g.contains("setpts=PTS+round(30.500000/TB),subtitles=")
            && g.contains(",setpts=PTS-round(30.500000/TB)"),
        "{g}"
    );
}

/// รหัสเวลาบอกเวลาในต้นฉบับ ตัดช่วงแล้วไม่เริ่มนับใหม่จากศูนย์
#[test]
fn the_timecode_counts_from_the_source() {
    let mut s = Shot::of(with(r#"{ "text": { "timecode": true } }"#));
    s.clock.origin = 3600.5;
    assert!(
        s.graph().contains(r"text=%{pts\\:hms\\:3600.500000}:"),
        "{}",
        s.graph()
    );
}

/// ภาพดีวีดีบอกขนาดที่เห็นบนจอ ตัวหนังสือจึงไม่ถูกยืด
#[test]
fn libass_is_told_the_shape_on_screen() {
    let mut s = Shot::of(with("{}"));
    (s.src.width, s.src.height) = (720, 480);
    s.src.sar = "32:27".into();
    s.art = subs(0.0);
    assert!(s.graph().contains("original_size=853x480"), "{}", s.graph());
}

/// ซับภาพขนาดเท่าผืนเดิมไม่ย่อ ตัดขอบแล้วย่อทั้งผืนให้พอดีภาพที่เหลือ
#[test]
fn picture_subtitles_always_fit_what_is_left() {
    let mut s = Shot::of(with("{}"));
    s.art = plate((1920, 1080));
    let g = s.graph();
    assert!(
        g.contains("[0:3]setpts=PTS-round(0.000000/TB),format=rgba,") && g.contains("shortest=1"),
        "{g}"
    );
    assert!(g.contains("fps=fps=24:round=up"), "{g}");
    s.crop = Some(Borders {
        top: 138,
        bottom: 134,
        ..Borders::default()
    });
    assert!(
        s.graph().contains("scale=1436:808:flags=lanczos"),
        "{}",
        s.graph()
    );
    let mut uhd = Shot::of(with("{}"));
    (uhd.src.width, uhd.src.height) = (3840, 2160);
    uhd.art = plate((1920, 1080));
    assert!(
        uhd.graph().contains("scale=3840:2160:flags=lanczos"),
        "ผืน 1080 บนภาพ 4K ต้องขยาย"
    );
}

/// ภาพ HDR ที่คงสีเดิม ซับกับโลโก้ลดเหลือขาวมาตรฐาน ข้อความใช้เทา
#[test]
fn white_on_hdr_is_not_blinding() {
    let mut s = Shot::of(with(
        r#"{ "logo": { "path": "a.png" }, "text": { "timecode": true } }"#,
    ));
    s.src.hdr = "hdr10".into();
    s.src.transfer = "smpte2084".into();
    s.src.matrix = "bt2020nc".into();
    s.src.bits = 10;
    s.format = Format {
        bits: 10,
        chroma: "420".into(),
        pix: "yuv420p10le".into(),
    };
    s.art = subs(0.0);
    let g = s.graph();
    assert_eq!(
        g.matches("0.1593017578125").count() / 6,
        2,
        "ซับกับโลโก้ผ่านสูตร PQ ทั้งคู่ {g}"
    );
    assert!(g.contains("subtitles=filename=partial-burn.ass:original_size=1920x1080:alpha=1"));
    assert!(g.contains("fontcolor=0x949494") && g.contains("out_color_matrix=bt2020"));
    s.video.hdr = "sdr".into();
    let g = s.graph();
    assert!(
        !g.contains("0.1593017578125") && g.contains("fontcolor=0xFFFFFF"),
        "แปลงเป็นภาพธรรมดาแล้วใช้ขาวปกติ"
    );
}

/// มุมกับระยะขอบ และรหัสเวลาไม่ทับข้อความ
#[test]
fn corners_keep_clear_of_the_edge_and_each_other() {
    let at = |corner: &str, value: &str| {
        let s = Shot::of(with(&format!(
            r#"{{ "text": {{ "timecode": true, "corner": "{corner}", "value": "{value}", "size": 5 }} }}"#
        )));
        let g = s.graph();
        g.split(":x=")
            .nth(1)
            .unwrap()
            .split(',')
            .next()
            .unwrap()
            .to_string()
    };
    assert_eq!(at("tl", ""), "32:y=32");
    assert_eq!(at("br", ""), "w-tw-32:y=h-th-32");
    assert_eq!(at("center", ""), "(w-tw)/2:y=(h-th)/2");
    assert_eq!(at("tl", "ชื่อ"), "32:y=32+70");
    assert_eq!(at("br", "ชื่อ"), "w-tw-32:y=h-th-32-70");
}
