//! เทสของ tesseract.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

fn ocr_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tools")
        .join("ocr")
}

#[test]
fn hocr_lines_italic_and_conf() {
    let h = "<div class='ocr_page'><span class='ocr_line' id='line_1_1'><span class='ocrx_word' id='w1' title='bbox 1 1 2 2; x_wconf 96'>Hello</span> \
<span class='ocrx_word' id='w2' title='bbox 3 3 4 4; x_wconf 61'><em>there</em></span></span>\
<span class='ocr_line' id='line_1_2'><span class='ocrx_word' id='w3' title='bbox 5 5 6 6; x_wconf 90'>Tom&amp;Jerry&#39;s</span></span></div>";
    let o = parse_hocr(h);
    assert_eq!(o.text, "Hello <i>there</i>\nTom&Jerry's");
    assert!((o.conf - 0.61).abs() < 1e-6);
    assert_eq!(parse_hocr("<html></html>"), TessOut::default());
}

/// คำไทยกับญี่ปุ่นที่ Tesseract แบ่งเป็นหลายคำต่อชิดกัน คำอังกฤษยังเว้นวรรค · ระหว่างไทยกับอังกฤษเว้นวรรคเดิม (ผู้ช่วยตรวจทาน T2)
#[test]
fn hocr_no_spaces_inside_thai_and_japanese() {
    let w = |t: &str| {
        format!("<span class='ocrx_word' id='w' title='bbox 1 1 2 2; x_wconf 90'>{t}</span> ")
    };
    let h = format!(
        "<span class='ocr_line' id='l1'>{}{}{}</span><span class='ocr_line' id='l2'>{}{}</span><span class='ocr_line' id='l3'>{}{}</span>",
        w("สวัสดี"),
        w("ครับ"),
        w("OK"),
        w("咆哮が"),
        w("<em>聞こえる</em>"),
        w("Hello"),
        w("world")
    );
    assert_eq!(
        parse_hocr(&h).text,
        "สวัสดีครับ OK\n咆哮が<i>聞こえる</i>\nHello world"
    );
}

#[test]
fn prepare_black_on_white_with_margin() {
    let mut img = RgbaImage::new(4, 2);
    img.put_pixel(0, 0, Rgba([255, 255, 0, 255])); // เหลืองยังเป็นตัวหนังสือ
    img.put_pixel(1, 0, Rgba([40, 40, 40, 255])); // มืด เป็นพื้น
    img.put_pixel(2, 0, Rgba([255, 255, 255, 50])); // จางเกิน เป็นพื้น
    let p = prepare(&img, 1, 1);
    assert_eq!(p.dimensions(), (24, 22));
    assert_eq!(p.get_pixel(10, 10), &Rgba([0, 0, 0, 255]));
    assert_eq!(p.get_pixel(11, 10), &Rgba([255, 255, 255, 255]));
    assert_eq!(p.get_pixel(12, 10), &Rgba([255, 255, 255, 255]));
    assert_eq!(p.get_pixel(0, 0), &Rgba([255, 255, 255, 255]));
    assert_eq!(prepare(&img, 3, 2).dimensions(), (72, 44));
}

#[test]
fn retry_merge_rules() {
    assert!(retry_adds_digit("18 months", "718 months"));
    assert!(!retry_adds_digit("18 months", "81 months"));
    let unk = vec!["diedq".to_string()];
    assert_eq!(
        merge_unknown("He diedq, 18 months", "He died, 718 months", &unk).as_deref(),
        Some("He died, 18 months")
    );
    assert_eq!(merge_unknown("a  b", "a b", &unk), None, "ช่องว่างไม่ตรงกัน");
    assert_eq!(merge_unknown("a b", "a c", &[]), None);
    // คำที่ไม่รู้จักสั้น "l" ไม่ไปแทนคำที่ถูกทั้งประโยค
    assert_eq!(
        merge_unknown("hello world", "hallo warld", &["l".to_string()]),
        None
    );
}

#[test]
fn langs_and_dirs() {
    assert!(LANGS.iter().any(|(c, _)| *c == "tha") && LANGS.len() > 120);
    let user = std::env::temp_dir().join(format!("ms-tess-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&user);
    assert_eq!(
        data_dir_for(&ocr_dir(), &user, "tha"),
        Some(bundled_data(&ocr_dir()))
    );
    assert_eq!(data_dir_for(&ocr_dir(), &user, "deu"), None);
    let have: Vec<String> = installed(&ocr_dir(), &user)
        .into_iter()
        .map(|(c, _)| c)
        .collect();
    assert_eq!(have, vec!["eng", "jpn", "jpn_vert", "tha"]);
}

/// อ่านภาพจริงด้วย tesseract.exe ที่แนบมา · ซับไทยที่รู้คำตอบ ภาพแรก "สวัสดีครับ ผู้ใหญ่บ้านอยู่ไหม" (ไม่สนเว้นวรรค)
#[test]
fn reads_thai_test_sub() {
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
    let work = std::env::temp_dir();
    let user = work.join("ms-tess-none");
    let o = TessOpts {
        lang: "tha".into(),
        ..Default::default()
    };
    let r = read(&ocr_dir(), &user, &work, &shows[0].img, &o, None).unwrap();
    assert_eq!(
        r.text.split_whitespace().collect::<String>(),
        "สวัสดีครับผู้ใหญ่บ้านอยู่ไหม",
        "{r:?}"
    );
    assert!(r.conf > 0.5);
}

/// AUDIT 2026-12-12 ข้อ 69 · จำกัดเธรดของ Tesseract ไม่เกิน 4 · กดหยุดแล้วไม่ลองซ้ำ
#[test]
fn tesseract_threads_capped_and_stop_checked() {
    let n = crate::ocr::reader_threads();
    assert!((1..=4).contains(&n), "{n}");
    // ยุบช่องว่างก่อนค้น rustfmt แตกบล็อกเป็นหลายบรรทัด (BUGS ข้อ 979)
    let src = include_str!("tesseract.rs")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    assert!(
        src.contains("cmd.env(\"OMP_THREAD_LIMIT\", crate::ocr::reader_threads().to_string());")
    );
    assert!(
        src.contains("if stopped() { return Err(STOPPED.into()); }"),
        "อ่านทีละบรรทัดเช็กก่อนเรียกบรรทัดถัดไป"
    );
}

/// รอบอ่านจำลอง ได้ข้อความตามลำดับที่ให้ · `cut` กดหยุดหลังอ่านไปแล้วกี่รอบ คืนผลกับจำนวนรอบที่อ่านจริง
fn rounds(texts: &[&str], cut: usize) -> (Result<String, String>, usize) {
    let done = std::cell::Cell::new(0);
    let read = |_: u32, _: (u32, u32)| {
        let text = texts.get(done.get()).copied().unwrap_or_default();
        done.set(done.get() + 1);
        Ok(TessOut {
            text: text.into(),
            ..Default::default()
        })
    };
    let out = best_of(&read, PSM_BLOCK, None, &|| done.get() >= cut);
    (out.map(|o| o.text), done.get())
}

/// กดหยุดตอนที่ยังอ่านไม่ได้ตัวอักษร ภาพนั้นต้องกลับไปรออ่าน ไม่ใช่เสร็จแบบว่าง (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 39)
#[test]
fn stopping_on_a_blank_read_is_not_a_result() {
    assert_eq!(rounds(&["", "x"], 1), (Err(STOPPED.into()), 1));
    assert_eq!(rounds(&["", "", "x"], 2), (Err(STOPPED.into()), 2));
    assert_eq!(rounds(&["ได้แล้ว", "x"], 1), (Ok("ได้แล้ว".into()), 1));
    assert_eq!(rounds(&["", "", "x"], 9), (Ok("x".into()), 3));
    assert_eq!(
        rounds(&["", "", ""], 9),
        (Ok(String::new()), 3),
        "ว่างจริงคือว่าง"
    );
}

/// ชุดภาษาที่โหลดขาดไม่นับว่ามี ใช้ชุดที่แนบมาต่อได้ (BUGS ข้อ 1526)
#[test]
fn a_cut_language_file_is_not_installed() {
    let t = crate::app::testkit::TempDir::new("tess-cut");
    let whole = std::fs::read(bundled_data(&ocr_dir()).join("eng.traineddata")).unwrap();
    let mine = t.path().join("eng.traineddata");
    std::fs::write(&mine, &whole[..whole.len() / 4]).unwrap();
    let from = || data_dir_for(&ocr_dir(), t.path(), "eng").unwrap();
    assert_eq!(from(), bundled_data(&ocr_dir()));
    std::fs::write(&mine, &whole).unwrap();
    assert_eq!(from(), t.path());
}

/// บรรทัดชนิดคำบรรยายภาพ ข้อความลอย และหัวเรื่องที่มาทีหลัง ได้คนละบรรทัดครบ (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 64)
#[test]
fn every_kind_of_hocr_line_is_read() {
    let line = |class: &str, word: &str| {
        format!(
            "<span class='{class}' id='l'><span class='ocrx_word' title='x_wconf 90'>{word}</span></span>"
        )
    };
    let page = ["ocr_caption", "ocr_line", "ocr_header", "ocr_textfloat"]
        .iter()
        .zip(["one", "two", "three", "four"])
        .map(|(c, w)| line(c, w))
        .collect::<String>();
    assert_eq!(parse_hocr(&page).text, "one\ntwo\nthree\nfour");
}

/// โปรแกรมจบดีแต่ไม่มีไฟล์ผล ไม่ใช่อ่านได้ว่าง (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 59)
#[test]
fn no_result_file_is_an_error() {
    assert!(result_of(None).is_err_and(|e| e.contains("ที่ว่าง")));
    assert_eq!(
        result_of(Some(String::new())).map(|r| r.text),
        Ok(String::new())
    );
}
