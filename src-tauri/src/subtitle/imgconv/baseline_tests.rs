//! เทสของ imgconv/baseline.rs · ซับไทยจริงแปลงครบสามชนิด วัดเส้นฐานของผลซ้ำด้วยการอ่านไฟล์ใหม่ (BUGS ข้อ 983.1)
use super::*;

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}
fn row(base: i32, bottom: i32) -> Option<Row> {
    Some(Row { base, bottom })
}

/// เป้าคือเส้นฐานที่ใช้มากสุด · ซับบน ภาพที่วัดไม่ได้ ไม่เลื่อน · เลื่อนลงไม่เลยขอบจอ
#[test]
fn shifts_only_rows_near_common_baseline() {
    let rows = [
        row(1050, 1050),
        row(1050, 1050),
        row(1038, 1050),
        row(1056, 1070),
        row(100, 110),
        None,
    ];
    assert_eq!(shifts(&rows, 1080), [0, 0, 12, -6, 0, 0]);
    let edge = [row(1078, 1078), row(1078, 1078), row(1066, 1077)];
    assert_eq!(shifts(&edge, 1080), [0, 0, 3]);
    assert!(shifts(&[], 1080).is_empty());
}

#[test]
fn move_graphic_changes_only_y() {
    let t = r#"Width="9" Height="8" X="7" Y="1000">a.png</Graphic></Event>"#;
    let want = r#"Width="9" Height="8" X="7" Y="1012">a.png</Graphic></Event>"#;
    assert_eq!(move_graphic(t, 12).as_deref(), Some(want));
    assert_eq!(move_graphic("X=\"7\">a.png", 1), None);
}

/// เส้นฐานของทุกภาพในไฟล์ผล อ่านจากไฟล์ใหม่ทั้งหมด
fn rows_of(kind: &str, f: &Path) -> Vec<Row> {
    let shows: Vec<(RgbaImage, u32, u32)> = match kind {
        "sup" => crate::subtitle::subs::parse_sup(&std::fs::read(f).unwrap())
            .into_iter()
            .map(|s| (s.img, s.at.1, s.canvas.1))
            .collect(),
        "idx" => {
            let idx = parse_idx(&std::fs::read_to_string(f).unwrap());
            let sub = std::fs::read(f.with_extension("sub")).unwrap();
            crate::subtitle::vobsub::read(&idx, &sub, 0, &|_| {})
                .shows
                .into_iter()
                .map(|s| (s.picture(None), s.at.1, s.canvas.1))
                .collect()
        }
        _ => {
            let ((_, h), evs) = parse_bdn(&std::fs::read_to_string(f).unwrap());
            // ภาพที่มีทั้งซับบนกับซับล่างได้สองภาพในเหตุการณ์เดียว ตัวจัดไม่แตะ
            evs.iter()
                .filter(|e| e.graphics.len() == 1)
                .map(|e| {
                    let g = &e.graphics[0];
                    let png = image::open(f.parent().unwrap().join(&g.0)).unwrap();
                    (png.to_rgba8(), g.2, h)
                })
                .collect()
        }
    };
    shows
        .iter()
        .filter_map(|(img, y, h)| row_of(img, *y, *h))
        .collect()
}

#[test]
fn thai_sup_gets_one_baseline_in_every_kind() {
    let tools = root().join("tools");
    let src = root().join("../test-media/สร้าง/ocr/th.sup");
    if !bdsup_exe(&tools).exists() || !src.exists() {
        eprintln!("ข้าม ยังไม่มี tools\\bdsup2sub หรือ th.sup");
        return;
    }
    let good = std::fs::read(&src).unwrap();
    let dir = std::env::temp_dir().join(format!("movie-shelf-baseline-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    // ซับที่เส้นฐานตรงอยู่แล้ว ไม่มีภาพไหนขยับ ไฟล์เหมือนเดิมทุกไบต์
    let same = dir.join("เดิม.sup");
    std::fs::write(&same, &good).unwrap();
    assert_eq!(align("sup", &same).unwrap(), 0);
    assert_eq!(std::fs::read(&same).unwrap(), good);
    // ซับแบบที่โปรแกรมตัดขอบภาพแล้ววางชิดล่าง ขอบล่างเท่ากัน บรรทัดที่มีหางจึงลอย
    let mut before = good.clone();
    let shows = crate::subtitle::subs::parse_sup(&good);
    for (a, b, _, _, t) in sup_sets(&good) {
        let Some(s) = shows.iter().rfind(|s| s.start <= t + 0.0015) else {
            continue;
        };
        if let Some(r) = row_of(&s.img, s.at.1, 1080) {
            move_set(&mut before[a..b], 1017 - r.bottom);
        }
    }
    let src = dir.join("ลอย.sup");
    std::fs::write(&src, &before).unwrap();
    for kind in ["sup", "idx", "xml"] {
        let run = |align_base: bool| {
            let stem = format!("ไทย-{kind}-{align_base}");
            let req = ImgReq {
                src: src.display().to_string(),
                target: dir.join(format!("{stem}.{kind}")).display().to_string(),
                resolution: if kind == "idx" { "576" } else { "keep" }.into(),
                align_base,
                ..Default::default()
            };
            let r = convert(&tools, &dir, &req, &|_, _| {}, &|| false).unwrap();
            let f = match kind {
                "xml" => dir.join(&stem).join(format!("{stem}.xml")),
                _ => dir.join(format!("{stem}.{kind}")),
            };
            (r.images, rows_of(kind, &f))
        };
        let ((n0, off), (n1, on)) = (run(false), run(true));
        let spread = |r: &[Row]| {
            let b = r.iter().map(|r| r.base);
            b.clone().max().unwrap() - b.min().unwrap()
        };
        eprintln!(
            "{kind} {n1} ภาพ เส้นฐานต่างกันเดิม {} จุด จัดแล้ว {} จุด",
            spread(&off),
            spread(&on)
        );
        assert_eq!((n0, off.len()), (n1, on.len()), "{kind} จำนวนภาพต้องเท่าเดิม");
        assert!(spread(&off) >= 6, "{kind} ไฟล์ทดสอบต้องมีเส้นฐานต่างกัน {off:?}");
        assert!(spread(&on) <= 2, "{kind} เส้นฐานยังไม่เท่ากัน {on:?}");
    }
    assert_eq!(std::fs::read(&src).unwrap(), before, "ไฟล์ต้นทางต้องไม่ถูกแตะ");
    let _ = std::fs::remove_dir_all(&dir);
}

/// ภาพซับที่ libass วาดชิดล่างขอบเดียวกัน เส้นฐานจริงจึงเท่ากันทุกประโยค
fn drawn(text: &str, font: &str, h: u32) -> (RgbaImage, u32) {
    let tools = root().join("tools");
    let work = std::env::temp_dir().join("movie-shelf-baseline-draw");
    std::fs::create_dir_all(&work).unwrap();
    let (w, size) = (h * 16 / 9 / 2 * 2, h * 58 / 1080);
    let ass = format!(
        "[Script Info]\nScriptType: v4.00+\nPlayResX: {w}\nPlayResY: {h}\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,{font},{size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,20,20,40,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:00.00,0:00:05.00,Default,,0,0,0,,{text}\n"
    );
    let doc = crate::subtitle::subdoc::parse_doc(ass.as_bytes(), "ass", None);
    let png = crate::subtitle::subshot::overlay_png(&crate::subtitle::subshot::SubPaint {
        tools: &tools,
        work: &work,
        doc: &doc,
        fonts: None,
        t_ms: 1000.0,
        size: crate::subtitle::subshot::Canvas::same(w, h),
    })
    .unwrap();
    let full = image::load_from_memory(&png).unwrap().to_rgba8();
    let (x, y, w, h) = crate::ocr::ocrprep::ink_bounds(&full, 40).unwrap();
    (image::imageops::crop_imm(&full, x, y, w, h).to_image(), y)
}

const SAYS: [(&str, &str, &[&str]); 3] = [
    (
        "Leelawadee UI",
        "กกก",
        &[
            "สวัสดีครับ ผู้ใหญ่บ้านอยู่ไหม",
            "เดี๋ยวก่อน อย่าเพิ่งไป",
            "ฉันไม่รู้เรื่องอะไรเลย",
            "ขอบคุณมากนะคะ",
            "น้ำขึ้นสูงจนท่วมถึงเก้าอี้",
            "ฤดูฝนปีนี้คงไม่หนัก",
            "เธอรู้จักชื่อเล่นของเขาไหม",
            "ช่วยด้วย มีคนตกน้ำ",
            "พ่อกับแม่รออยู่ที่บ้าน",
            "ประตูถูกล็อก",
            "ปู่",
            "ดูสู้รู้",
            "หมอบอกว่า\\Nกุญแจอยู่ที่ใคร",
            "กลับมา\\Nพรุ่งนี้",
            "ฉันไม่แน่ใจ แต่คิดว่าชื่อ \"ต้อม\"",
            "{\\i1}ตอนต่อไป ความลับสุดท้าย",
        ],
    ),
    (
        "Arial",
        "HHH",
        &[
            "Hello there.",
            "What are you, crazy?",
            "gypsy",
            "Stop!",
            "Give it up, Jimmy.",
            "I know.\\NHe's my enemy",
            "jump",
            "No...",
            "- Why?\\N- Money, probably.",
            "\"Quality\"",
        ],
    ),
    (
        "Yu Gothic",
        "国国国",
        &[
            "咆哮が聞こえる",
            "ちょっと待って、行かないで。",
            "誰だ？",
            "ありがとうございます",
            "早く逃げろ！",
            "え、本当に…",
            "明日の朝\\N駅で会おう",
            "ゴジラ",
            "はい。",
        ],
    ),
];

/// วัดเส้นฐานเทียบกับของจริงจากคำที่ไม่มีหาง ต้องต่างไม่เกินความคลาดที่ตัวจัดยอม ซับที่วาดมาดีแล้วจึงไม่โดนเลื่อน
#[test]
fn measured_baseline_matches_libass() {
    for h in [1080u32, 720, 480] {
        for (font, plain, says) in SAYS {
            let (img, y) = drawn(plain, font, h);
            let truth = row_of(&img, y, h).unwrap().base;
            for t in says {
                let (img, y) = drawn(t, font, h);
                // ทุกตัวมีสระล่าง บอกเส้นฐานไม่ได้ ต้องไม่เดา · ข้อจำกัดที่รู้ คำเดียวบนซับ DVD เล็กจนไม่เห็นช่องเหนือสระ
                if ["ปู่", "ดูสู้รู้"].contains(t) {
                    assert!(h == 480 || row_of(&img, y, h).is_none(), "{h} {t}");
                    continue;
                }
                let Some(r) = row_of(&img, y, h) else {
                    assert_eq!(font, "Yu Gothic", "{h} {t} ต้องวัดได้");
                    continue;
                };
                let off = r.base - truth;
                assert!(off.abs() <= slack(h as i32), "{h} {font} {t} วัดผิด {off} จุด");
            }
        }
    }
}
