//! เทสของ paddle.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

fn ocr_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tools")
        .join("ocr")
}

/// ซับแนวตั้งสองคอลัมน์ คอลัมน์ขวาแบ่งเป็นสองกรอบ และมีคอลัมน์คำอ่านแคบชิดขวา · ได้สองคอลัมน์ขวาไปซ้าย กรอบในคอลัมน์บนลงล่าง คำอ่านถูกติดธง (T5)
#[test]
fn vertical_columns_order() {
    let cols = vec![
        (100, 220, 40, 180),
        (40, 0, 40, 300),
        (100, 0, 42, 200),
        (146, 20, 16, 60),
    ];
    let (g, ruby) = vertical_columns(&cols);
    assert_eq!(ruby, vec![false, false, false, true]);
    assert_eq!(g, vec![vec![3], vec![2, 0], vec![1]]);
}

/// บรรทัดเตี้ยแคบชิดเหนือบรรทัดหลักเป็นคำอ่าน · บรรทัดเต็มสองบรรทัดไม่ใช่ (ผู้ช่วยตรวจทาน T4)
#[test]
fn ruby_line_detected() {
    let line = |y: u32, x: u32, w: u32, h: u32| {
        let mut img = RgbaImage::new(200, h);
        for yy in 0..h {
            for xx in x..x + w {
                img.put_pixel(xx, yy, Rgba([255, 255, 255, 255]));
            }
        }
        crate::ocr::ocrprep::Line { y, h, img }
    };
    let ruby = line(0, 60, 40, 12);
    let main = line(16, 20, 160, 30);
    let second = line(56, 20, 150, 30);
    assert_eq!(ruby_lines(&[ruby, main, second]), vec![true, false, false]);
    assert_eq!(
        ruby_lines(&[line(0, 20, 160, 30), line(40, 20, 150, 30)]),
        vec![false, false]
    );
}

#[test]
fn dict_from_yml() {
    let y = "PostProcess:\n  name: CTCLabelDecode\n  character_dict:\n  - a\n  - ''''\n  - \"\\u3000\"\n  - '-'\n  - ก\nOther: 1\n";
    assert_eq!(read_dict(y), vec!["a", "'", "\u{3000}", "-", "ก"]);
}

#[test]
fn ctc_collapses_repeats_and_blanks() {
    let chars: Vec<String> = ["", "a", "b", " "]
        .iter()
        .map(ToString::to_string)
        .collect();
    // ช่วง: a a blank a b blank → "aab"
    let rows = [
        [0.1, 0.8, 0.05, 0.05],
        [0.1, 0.9, 0.0, 0.0],
        [0.9, 0.05, 0.05, 0.0],
        [0.1, 0.6, 0.3, 0.0],
        [0.0, 0.1, 0.9, 0.0],
        [0.95, 0.0, 0.05, 0.0],
    ];
    let p: Vec<f32> = rows.iter().flatten().map(|v| *v as f32).collect();
    let r = ctc_decode(&p, 6, 4, &chars);
    assert_eq!(r.text, "aab");
    assert!((r.conf - (0.8 + 0.6 + 0.9) / 3.0).abs() < 1e-5);
}

#[test]
fn db_box_unclip() {
    // กลุ่มจุดข้อความ 10 × 4 ที่ (5, 3) ขยายด้วย 10·4·1.4/(2·14) = 2
    let (w, h) = (30usize, 12usize);
    let mut p = vec![0f32; w * h];
    for y in 3..7 {
        for x in 5..15 {
            p[y * w + x] = 0.9;
        }
    }
    p[0] = 0.25; // จุดเดี่ยวเกินเกณฑ์แต่เล็กเกิน ทิ้ง
    assert_eq!(db_boxes(&p, w, h, 0.2, 0.45, 1.4), vec![(3, 1, 14, 8)]);
}

#[test]
fn model_dirs() {
    let p = Path::new("x");
    assert_eq!(rec_dir(p, "th", "medium"), p.join("th_PP-OCRv5_mobile_rec"));
    assert_eq!(rec_dir(p, "ja", "tiny"), p.join("PP-OCRv6_tiny_rec"));
    assert_eq!(rec_dir(p, "", "huge"), p.join("PP-OCRv6_small_rec"));
    assert_eq!(
        rec_dir(p, "ko", "small"),
        p.join("korean_PP-OCRv5_mobile_rec")
    );
    assert_eq!(rec_dir(p, "en5", "small"), p.join("en_PP-OCRv5_mobile_rec"));
}

/// ทุกโมเดลที่แนบมามีพจนานุกรมตัวอักษร โมเดลไทยมีตัวอักษรไทยครบทุกตัวที่ซับเทสใช้ (ต้องแตก tools/ocr ด้วย fetch-ocr-tools.ps1 ก่อน)
#[test]
fn bundled_dicts() {
    let d = ocr_dir().join("paddle");
    if !d.is_dir() {
        panic!("ไม่มี tools/ocr/paddle รัน scripts/fetch-ocr-tools.ps1 ก่อน");
    }
    for m in models(&ocr_dir()) {
        if m.contains("_det") || m.contains("textline_ori") {
            continue;
        }
        let dict = read_dict(&std::fs::read_to_string(d.join(&m).join("inference.yml")).unwrap());
        assert!(dict.len() > 30, "{m} พจนานุกรม {}", dict.len());
    }
    let th: std::collections::HashSet<String> = read_dict(
        &std::fs::read_to_string(d.join("th_PP-OCRv5_mobile_rec").join("inference.yml")).unwrap(),
    )
    .into_iter()
    .collect();
    let truth = std::fs::read_to_string(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("test-media")
            .join("src")
            .join("ocr")
            .join("th.ass"),
    )
    .unwrap_or_default();
    let miss: Vec<char> = truth
        .chars()
        .filter(|c| ('\u{0E00}'..='\u{0E7F}').contains(c) && !th.contains(&c.to_string()))
        .collect();
    assert!(miss.is_empty(), "โมเดลไทยไม่มีตัว {miss:?}");
}

/// อ่านซับ ACCA ทุกภาพด้วย PP-OCRv6 small (ตั้ง MOVIE_SHELF_OCR_SUP กับ MOVIE_SHELF_OCR_TRUTH · ห้ามขึ้น git)
/// ต้องได้ไม่ต่ำกว่าผลในไฟล์ค้นคว้า 436 จาก 439 ภาพ (ข้อความถูกทั้งภาพ ไม่สนตัวเอียงกับเครื่องหมายคำพูดโค้ง)
#[test]
fn acca_accuracy() {
    let (Ok(sup), Ok(truth)) = (
        std::env::var("MOVIE_SHELF_OCR_SUP"),
        std::env::var("MOVIE_SHELF_OCR_TRUTH"),
    ) else {
        eprintln!("ข้าม ไม่ได้ตั้งไฟล์ ACCA");
        return;
    };
    let shows = crate::subtitle::subs::parse_sup(&std::fs::read(sup).unwrap());
    let want: Vec<String> = std::fs::read_to_string(truth)
        .unwrap()
        .lines()
        .filter(|l| !l.trim().is_empty())
        .map(|l| l.split_once('\t').map_or(l, |(_, t)| t).to_string())
        .collect();
    let norm = |s: &str| {
        s.replace("<i>", "")
            .replace("</i>", "")
            .replace(['“', '”'], "\"")
            .replace(['‘', '’'], "'")
            .replace(" ¶ ", "\n")
            .replace('¶', "\n")
            .lines()
            .map(|l| l.split_whitespace().collect::<Vec<_>>().join(" "))
            .collect::<Vec<_>>()
            .join("\n")
    };
    let t = std::time::Instant::now();
    let mut ok = 0;
    let mut bad = vec![];
    for (k, (s, w)) in shows.iter().zip(&want).enumerate() {
        let PageText {
            text: got, conf, ..
        } = read_text(&ocr_dir(), &s.img, &PaddleOpts::default()).unwrap();
        if norm(&got) == norm(w) {
            ok += 1;
        } else {
            bad.push((k + 1, got, conf));
        }
    }
    eprintln!(
        "ACCA ถูก {ok} จาก {} ภาพ ใน {:.1} วินาที · ผิด {bad:?}",
        shows.len(),
        t.elapsed().as_secs_f64()
    );
    assert!(ok >= 436, "ต่ำกว่าผลในไฟล์ค้นคว้า");
}

/// ซับ VobSub ญี่ปุ่นของ Shin Godzilla ทุกภาพ ทั้งแนวนอนและแนวตั้ง (แผน OCR ขั้น 13 · ห้ามขึ้น git)
/// ตั้ง MOVIE_SHELF_VOB_IDX (คู่ไฟล์ .idx ที่แยกไว้แล้ว) กับ MOVIE_SHELF_GODZILLA_SRT (SRT ญี่ปุ่นของ Amazon ที่พี่กันให้ ตรงกับภาพเกือบหนึ่งต่อหนึ่ง)
/// จับคู่ภาพกับบรรทัดของ SRT ที่เวลาเริ่มห่างไม่เกิน 0.3 วินาที · นับถูกทั้งภาพและความถูกรายตัวอักษร (ไม่นับเว้นวรรคกับบรรทัด)
#[test]
fn godzilla_japanese_accuracy() {
    let (Ok(idx), Ok(srt)) = (
        std::env::var("MOVIE_SHELF_VOB_IDX"),
        std::env::var("MOVIE_SHELF_GODZILLA_SRT"),
    ) else {
        eprintln!("ข้าม ไม่ได้ตั้งไฟล์ Godzilla");
        return;
    };
    let idx = PathBuf::from(idx);
    let file = crate::subtitle::vobidx::parse_idx(
        &crate::subtitle::subs::decode_text(&std::fs::read(&idx).unwrap()).0,
    );
    let shows = crate::subtitle::vobsub::read(
        &file,
        &std::fs::read(idx.with_extension("sub")).unwrap(),
        0,
        &|_| {},
    )
    .shows;
    let text = crate::subtitle::subs::decode_text(&std::fs::read(srt).unwrap())
        .0
        .replace("\r\n", "\n");
    let tag = |s: &str| {
        let mut o = String::new();
        let mut inside = false;
        for ch in s.chars() {
            match ch {
                '<' | '{' => inside = true,
                '>' | '}' => inside = false,
                _ if !inside => o.push(ch),
                _ => {}
            }
        }
        o
    };
    let refs: Vec<(f64, String)> = text
        .split("\n\n")
        .filter_map(|b| {
            let mut ls = b.lines().skip_while(|l| !l.contains("-->"));
            let t = ls.next()?;
            let s = t.split("-->").next()?.trim().replace(',', ".");
            let p: Vec<f64> = s.split(':').filter_map(|x| x.parse().ok()).collect();
            (p.len() == 3).then(|| {
                (
                    p[0] * 3600.0 + p[1] * 60.0 + p[2],
                    tag(&ls.collect::<Vec<_>>().join("")),
                )
            })
        })
        .collect();
    // ไม่นับความต่างที่ไม่ใช่ตัวอ่านผิด อักษรเต็มความกว้างกับครึ่งความกว้าง（Ａ？ กับ (A?) และคำอ่านในวงเล็บหลังคันจิของ SRT เช่น 咆哮(ほうこう) ที่ภาพไม่มี
    let squash = |s: &str| {
        let w: String = s
            .chars()
            .map(|c| {
                if ('\u{FF01}'..='\u{FF5E}').contains(&c) {
                    char::from_u32(c as u32 - 0xFEE0).unwrap_or(c)
                } else {
                    c
                }
            })
            .collect();
        let mut out = Vec::new();
        let cs: Vec<char> = w.chars().filter(|c| !c.is_whitespace()).collect();
        let mut i = 0;
        while i < cs.len() {
            if cs[i] == '('
                && i > 0
                && !('\u{3040}'..='\u{30FF}').contains(&cs[i - 1])
                && let Some(e) = cs[i + 1..].iter().position(|&c| c == ')')
                && e > 0
                && cs[i + 1..i + 1 + e]
                    .iter()
                    .all(|c| ('\u{3041}'..='\u{3096}').contains(c))
            {
                i += e + 2;
                continue;
            }
            out.push(cs[i]);
            i += 1;
        }
        out
    };
    let lev = |a: &[char], b: &[char]| -> usize {
        let mut prev: Vec<usize> = (0..=b.len()).collect();
        for (i, ca) in a.iter().enumerate() {
            let mut cur = vec![i + 1; b.len() + 1];
            for (j, cb) in b.iter().enumerate() {
                cur[j + 1] = (prev[j] + usize::from(ca != cb))
                    .min(prev[j + 1] + 1)
                    .min(cur[j] + 1);
            }
            prev = cur;
        }
        prev[b.len()]
    };
    let t = std::time::Instant::now();
    let (mut matched, mut exact, mut chars, mut errs, mut vertical, mut vexact) =
        (0, 0, 0usize, 0usize, 0, 0);
    let mut worst: Vec<(usize, String, String)> = vec![];
    for (k, s) in shows.iter().enumerate() {
        let Some((_, want)) = refs
            .iter()
            .filter(|r| (r.0 - s.start).abs() <= 0.3)
            .min_by(|a, b| (a.0 - s.start).abs().total_cmp(&(b.0 - s.start).abs()))
        else {
            continue;
        };
        let Some((_, img)) = crate::subtitle::subs::crop_ink(&s.picture(None), s.at, s.canvas)
        else {
            continue;
        };
        let got = read_text(&ocr_dir(), &img, &PaddleOpts::default())
            .unwrap()
            .text;
        let (g, w) = (squash(&got), squash(want));
        let tall = img.height() > img.width();
        matched += 1;
        if tall {
            vertical += 1;
        }
        if g == w {
            exact += 1;
            if tall {
                vexact += 1;
            }
        }
        let e = lev(&g, &w);
        chars += w.len();
        errs += e;
        if e > 0 && worst.len() < 15 {
            worst.push((k + 1, got.replace('\n', "/"), want.clone()));
        }
    }
    let acc = 1.0 - errs as f64 / chars.max(1) as f64;
    eprintln!(
        "Godzilla ญี่ปุ่น {} ภาพ จับคู่ได้ {matched} ถูกทั้งภาพ {exact} ({:.1}%) แนวตั้ง {vertical} ภาพ ถูก {vexact} · ถูกรายตัวอักษร {:.1}% ใน {:.0} วินาที · ตัวอย่างที่ผิด {worst:?}",
        shows.len(),
        exact as f64 * 100.0 / matched.max(1) as f64,
        acc * 100.0,
        t.elapsed().as_secs_f64()
    );
    assert!(matched >= 1800, "จับคู่กับ SRT ได้น้อยไป {matched}");
    // ผลวัด 17 พ.ย. 2569 ถูกทั้งภาพ 1,498 จาก 1,853 (80.8%) ถูกรายตัวอักษร 96.8% · หลังแก้คอลัมน์ซับแนวตั้งกับคำอ่านตัวเล็ก (T4 T5) 1,503 (81.1%) 97.0% · ตั้งเกณฑ์ต่ำกว่าผลวัดเล็กน้อยกันผลถอยหลัง
    assert!(acc >= 0.96, "ถูกรายตัวอักษรต่ำ {acc}");
    assert!(
        exact * 100 >= matched * 78,
        "ถูกทั้งภาพน้อยลง {exact} จาก {matched}"
    );
}

/// อ่านซับไทยที่รู้คำตอบ ทุกภาพต้องถูกทั้งภาพ (โมเดลไทยของ PP-OCRv5)
#[test]
fn thai_test_sub() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("ocr");
    if !dir.join("th.sup").exists() {
        assert_eq!(
            std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref(),
            Ok("1"),
            "ไม่มี th.sup"
        );
        return;
    }
    let shows = crate::subtitle::subs::parse_sup(&std::fs::read(dir.join("th.sup")).unwrap());
    let want: Vec<String> = std::fs::read_to_string(dir.join("th.truth.txt"))
        .unwrap()
        .lines()
        .map(|l| l.replace("<i>", "").replace("</i>", "").replace('¶', "\n"))
        .collect();
    let o = PaddleOpts {
        lang: "th".into(),
        ..Default::default()
    };
    let mut bad = vec![];
    for (k, (s, w)) in shows.iter().zip(&want).enumerate() {
        let got = read_text(&ocr_dir(), &s.img, &o).unwrap().text;
        if got.split_whitespace().collect::<String>() != w.split_whitespace().collect::<String>() {
            bad.push((k + 1, got, w.clone()));
        }
    }
    // โมเดลไทยของ PP-OCRv5 พลาดวรรณยุกต์ (ไม้จัตวาเป็นไม้เอก ไม้เอกไม้โทหาย) ผลเทส 16 พ.ย. 2569 ถูกทั้งภาพ 11 จาก 17 ภาพ
    // ตัวสอนเองของขั้น 7 กับตัวชี้จุดสงสัยของขั้น 9 รับเรื่องนี้ · ตรงนี้บังคับว่าไม่นับวรรณยุกต์แล้วต้องถูกทุกภาพ (ลำดับบรรทัด ไม่มีขีดเกิน) และถูกทั้งภาพไม่ลดลง
    let tones = |s: &str| {
        s.chars()
            .filter(|c| !('\u{e48}'..='\u{e4b}').contains(c) && !c.is_whitespace())
            .collect::<String>()
    };
    let shape: Vec<_> = bad.iter().filter(|b| tones(&b.1) != tones(&b.2)).collect();
    eprintln!(
        "ไทยถูกทั้งภาพ {} จาก {} ภาพ · ผิดเฉพาะวรรณยุกต์ {:?}",
        shows.len() - bad.len(),
        shows.len(),
        bad.iter().map(|b| b.0).collect::<Vec<_>>()
    );
    assert!(shape.is_empty(), "ไทยผิดเกินวรรณยุกต์ {shape:?}");
    assert!(shows.len() - bad.len() >= 11, "ไทยถูกทั้งภาพน้อยลง {bad:?}");
}

/// อ่านซ้ำแบบขาวเฉพาะภาพที่มีสี · ซับขาวดำเทาอ่านรอบเดียวเหมือนเดิม ตัวขาวขอบน้ำเงินไม่ลองเพราะขอบกลืนกับตัวหนังสือ (BUGS ข้อ 983.1)
#[test]
fn whiten_only_when_it_can_help() {
    // ครึ่งซ้ายเป็นตัวหนังสือ ครึ่งขวาเป็นขอบ
    let pic = |text: [u8; 3], edge: [u8; 3]| {
        RgbaImage::from_fn(20, 10, |x, _| {
            let [r, g, b] = if x < 10 { text } else { edge };
            Rgba([r, g, b, 255])
        })
    };
    let (white, black) = ([255; 3], [0; 3]);
    assert!(!whiten_helps(&pic(white, black)));
    assert!(!whiten_helps(&pic([190; 3], [40; 3])));
    assert!(!whiten_helps(&RgbaImage::new(20, 10)));
    assert!(whiten_helps(&pic([255, 255, 0], black)));
    assert!(whiten_helps(&pic(white, [200, 0, 0])));
    assert!(!whiten_helps(&pic(white, [0, 0, 255])));
    let w = whiten(&pic([255, 215, 0], [0, 0, 90]));
    assert_eq!(
        (w.get_pixel(0, 0).0, w.get_pixel(19, 0).0),
        ([255; 4], [90, 90, 90, 255])
    );
}

/// ซับไทยขาวขอบแดง 24 ประโยค อ่านสองแบบแล้วต้องถูกมากกว่าอ่านแบบเดิมอย่างเดียว และไม่มีประโยคไหนที่เดิมถูกแล้วกลายเป็นผิด
/// วัดกว้างตอนเลือกเกณฑ์ 24 ประโยค 11 สี 3 ขนาด ถูก 589 → 606 จาก 792 ภาพ (BUGS ข้อ 983.1)
#[test]
fn colored_thai_reads_better_with_white_retry() {
    let tools = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    if !ocr_dir().exists() || !Path::new("C:/Windows/Fonts/LeelawUI.ttf").exists() {
        eprintln!("ข้าม ยังไม่มีโมเดล PaddleOCR หรือฟอนต์ Leelawadee UI");
        return;
    }
    let work = std::env::temp_dir().join(format!("ms-white-retry-{}", std::process::id()));
    std::fs::create_dir_all(&work).unwrap();
    let o = PaddleOpts {
        lang: "th".into(),
        ..Default::default()
    };
    let rec = rec_for(&ocr_dir(), "th", &o.size).unwrap();
    let says = "สวัสดีครับ ผู้ใหญ่บ้านอยู่ไหม|เดี๋ยวก่อน อย่าเพิ่งไป|ฉันไม่รู้เรื่องอะไรเลย|พรุ่งนี้เช้าเจอกันที่สถานี|ขอบคุณมากนะคะ|เธอโกหกฉันมาตลอด|ปล่อยเขาไปเดี๋ยวนี้|ทำไมไม่บอกกันก่อน|นายจะทำอะไรของนาย|เราไม่มีเวลาแล้ว|ช่วยด้วย มีคนตกน้ำ|พ่อกับแม่รออยู่ที่บ้าน|อย่ามายุ่งกับฉัน|คืนนี้ฝนจะตกหนัก|เรื่องนี้เกิดขึ้นเมื่อสิบปีก่อน|ใครเป็นคนฆ่าเขา|ตำรวจกำลังมา รีบหนีเร็ว|ฉันรักเธอนะ|กินข้าวหรือยัง|หมอบอกว่าเขาจะไม่รอด|ประตูถูกล็อกจากข้างนอก|เขาหายไปตั้งแต่เมื่อวาน|นี่คือโอกาสสุดท้าย|วางปืนลงเดี๋ยวนี้";
    let (mut plain, mut both) = (0, 0);
    for text in says.split('|') {
        let ass = format!(
            "[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Leelawadee UI,58,&H00FFFFFF,&H00FFFFFF,&H000000C8,&H00000000,0,0,0,0,100,100,0,0,1,3,0,2,20,20,40,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:00.00,0:00:05.00,Default,,0,0,0,,{text}\n"
        );
        let doc = crate::subtitle::subdoc::parse_doc(ass.as_bytes(), "ass", None);
        let png = crate::subtitle::subshot::overlay_png(&crate::subtitle::subshot::SubPaint {
            tools: &tools,
            work: &work,
            doc: &doc,
            fonts: None,
            t_ms: 1000.0,
            size: crate::subtitle::subshot::Canvas::same(1920, 1080),
        })
        .unwrap();
        let img = image::load_from_memory(&png).unwrap().to_rgba8();
        let img = crate::ocr::ocrprep::crop_transparent(&img).0;
        let right = |s: &str| s.replace(' ', "") == text.replace(' ', "");
        let line = &crate::ocr::ocrprep::split_lines(&img)[0].img;
        let old = right(&rec.line(line).unwrap().text);
        let new = right(&read_text(&ocr_dir(), &img, &o).unwrap().text);
        assert!(new || !old, "{text} เดิมอ่านถูก อ่านสองแบบแล้วผิด");
        plain += usize::from(old);
        both += usize::from(new);
    }
    eprintln!("ขาวขอบแดงถูก {plain} → {both} จาก 24 ประโยค");
    assert!(both > plain, "อ่านสองแบบไม่ได้ช่วย {plain} → {both}");
    let _ = std::fs::remove_dir_all(&work);
}

/// บรรทัดที่มีหมึกแต่อ่านได้ว่าง นับไว้ ไม่หายไปเฉย ๆ (BUGS ข้อ 1526)
#[test]
fn a_line_read_as_nothing_is_counted() {
    let line = |text: &str, conf| LineText {
        text: text.into(),
        conf,
    };
    let page = page_of(&[line("บน", 0.97), line("", 0.0), line("ล่าง", 0.95)]);
    assert_eq!((page.text.as_str(), page.blank), ("บน\nล่าง", 1));
    assert!((page.conf - 0.95).abs() < 1e-6);
    assert_eq!(page_of(&[]).blank, 0);
}

/// คำสั้นบนจอกับล่างจอในภาพเดียว เดาแนวตั้งเฉพาะภาษาที่เขียนแนวตั้งได้ (BUGS ข้อ 1526)
#[test]
fn only_some_languages_are_guessed_as_vertical() {
    let mut img = RgbaImage::new(60, 200);
    for (x, y) in (10..40).flat_map(|x| (10..30).chain(170..190).map(move |y| (x, y))) {
        img.put_pixel(x, y, image::Rgba([255; 4]));
    }
    assert!(is_vertical(&img, "auto", true));
    assert!(!is_vertical(&img, "auto", false));
    assert!(is_vertical(&img, "on", false) && !is_vertical(&img, "off", true));
}
