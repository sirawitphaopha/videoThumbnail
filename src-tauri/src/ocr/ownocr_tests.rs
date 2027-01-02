//! เทสของ ownocr.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;
use image::Rgba;

fn levenshtein(a: &[char], b: &[char]) -> usize {
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.iter().enumerate() {
        let mut cur = vec![i + 1; b.len() + 1];
        for (j, cb) in b.iter().enumerate() {
            cur[j + 1] = (prev[j] + (ca != cb) as usize)
                .min(prev[j + 1] + 1)
                .min(cur[j] + 1);
        }
        prev = cur;
    }
    prev[b.len()]
}

#[test]
fn thai_order_and_sara_am() {
    assert_eq!(normalize_thai("น\u{e4d}\u{e49}า"), "น้ำ");
    assert_eq!(normalize_thai("ก\u{e4d}า"), "กำ");
    // BUGS ข้อ 162.5 (ผู้ช่วยตรวจทาน T12)
    assert_eq!(normalize_thai("น\u{e33}\u{e49}"), "น้ำ", "วรรณยุกต์หลังสระอำ");
    assert_eq!(
        normalize_thai("ท\u{e33}\u{e48}\u{e48}"),
        "ท่ำ",
        "วรรณยุกต์ซ้ำหลังสระอำ"
    );
    assert_eq!(
        normalize_thai("\u{e40}\u{e40}ม\u{e48}"),
        "แม่",
        "สระเอสองตัวคือสระแอ"
    );
    assert_eq!(normalize_thai("ก\u{e48}\u{e35}"), "กี่", "วรรณยุกต์ก่อนสระบน");
    assert_eq!(normalize_thai("ป\u{e48}\u{e39}"), "ปู่", "วรรณยุกต์ก่อนสระล่าง");
    assert_eq!(normalize_thai("ก\u{e48}\u{e48}า"), "ก่า", "วรรณยุกต์ซ้ำติดกัน");
    assert_eq!(
        normalize_thai("ส\u{e4c}\u{e34}"),
        "ส\u{e34}\u{e4c}",
        "ทัณฑฆาตหลังสระบน"
    );
    for ok in [
        "น้ำใจ ไม่เคยเปลี่ยน",
        "ที่นี่",
        "เที่ยว",
        "แม่",
        "Hello, world.",
        "ก่อนฟ้าสาง",
    ] {
        assert_eq!(normalize_thai(ok), ok, "ข้อความที่ถูกอยู่แล้วต้องเท่าเดิม");
    }
    let (b, lo, up) = split_cluster("น้ำ");
    assert_eq!(
        (b, lo, up),
        (
            vec!["น".to_string(), "า".to_string()],
            vec![],
            vec!["\u{e4d}".to_string(), "\u{e49}".to_string()]
        )
    );
    let (b, lo, up) = split_cluster("ปู่");
    assert_eq!(
        (b.len(), lo, up),
        (1, vec!["\u{e39}".to_string()], vec!["\u{e48}".to_string()])
    );
}

fn bar(img: &mut RgbaImage, x0: u32, y0: u32, w: u32, h: u32) {
    for y in y0..y0 + h {
        for x in x0..x0 + w {
            img.put_pixel(x, y, Rgba([255, 255, 255, 255]));
        }
    }
}

/// ตัวหลักสองตัว ก้อนบนสองชั้นเหนือตัวแรก ก้อนล่างใต้ตัวที่สอง ขีดลอยซ้ายสุดที่ไม่ซ้อนตัวไหนเป็นตัวหลักของตัวเอง
#[test]
fn layout_zones_and_groups() {
    let mut img = RgbaImage::new(120, 80);
    bar(&mut img, 2, 5, 3, 8); // ขีดลอยซ้ายไม่ซ้อนตัวไหน
    bar(&mut img, 10, 25, 20, 30); // ตัวหลัก 1
    bar(&mut img, 15, 17, 10, 5); // สระบน
    bar(&mut img, 18, 8, 6, 6); // วรรณยุกต์
    bar(&mut img, 40, 25, 20, 30); // ตัวหลัก 2
    bar(&mut img, 45, 58, 8, 6); // สระล่าง
    let l = layout(blobs(&img));
    assert_eq!(l.groups.len(), 3, "{:?}", l.groups);
    let g1 = &l.groups[1];
    assert_eq!(g1.above.len(), 2);
    assert!(
        l.blobs[g1.above[0]].y0 > l.blobs[g1.above[1]].y0,
        "สระบนต้องมาก่อนวรรณยุกต์"
    );
    assert_eq!(l.groups[2].below.len(), 1);
}

/// ฝึกจาก Leelawadee UI แล้วอ่านซับไทยทดสอบเทียบคำตอบ · ต้องมีไฟล์ทดสอบไทยของ make-test-media กับ ffmpeg ที่แนบมา
#[test]
fn thai_test_sub_after_font_training() {
    let tools = Path::new(env!("CARGO_MANIFEST_DIR")).join("tools");
    let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("ocr");
    if !tools.join("ffmpeg.exe").exists() || !dir.join("th.sup").exists() {
        assert_eq!(
            std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref(),
            Ok("1"),
            "ไม่มี th.sup"
        );
        return;
    }
    let work = std::env::temp_dir().join("movie-shelf-ownocr");
    std::fs::create_dir_all(&work).unwrap();
    let mut db = NOcrDb::empty(&work.join("th.nocr"));
    let mut rng = Rng::new(11);
    let mut learned = 0;
    let shows = crate::subtitle::subs::parse_sup(&std::fs::read(dir.join("th.sup")).unwrap());
    let want: Vec<String> = std::fs::read_to_string(dir.join("th.truth.txt"))
        .unwrap()
        .lines()
        .map(|l| l.replace('¶', "\n"))
        .collect();
    // ขนาดฝึกวัดจากภาพซับจริง ไม่ใช่ค่าตายตัว · SeConv (SkiaSharp) อ่านขนาดฟอนต์ของ ASS เป็นพอยต์ libass ที่ตัวฝึกใช้อ่านเป็นจุดภาพ
    // ตัวอักษรในซับใหญ่กว่าที่ฝึกที่ขนาด 64 ราว 1.34 เท่า ตัวสอนเองจับคู่ไม่ได้ ถูกทั้งภาพ 0 จาก 17 (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.7.7)
    // วาดบรรทัดแรกที่ขนาด 64 เทียบความสูงหมึกกับภาพซับบรรทัดเดียวกัน ได้ตัวคูณ ผลจึงเหมือนกันทุกเครื่องไม่ว่าตัววาดหรือฟอนต์รุ่นไหน
    let ink_h = |img: &image::RgbaImage| {
        let two = crate::ocr::ocrprep::make_two_color(img, 200);
        let rows: Vec<u32> = (0..two.height())
            .filter(|&y| (0..two.width()).any(|x| two.get_pixel(x, y)[3] > 0))
            .collect();
        rows.last().map_or(1, |l| l - rows[0] + 1) as f32
    };
    let probe = crate::ocr::nocr_train::render_with(
        &tools,
        &work,
        &[want[0].clone()],
        "",
        1.7,
        crate::ocr::ownocr::FontSpec {
            name: "Leelawadee UI",
            size: 64.0,
            bold: false,
            italic: false,
        },
    )
    .unwrap()
    .remove(0)
    .expect("วาดบรรทัดแรกไม่ได้");
    let scale = ink_h(&shows[0].img) / ink_h(&probe.two);
    eprintln!("ตัวคูณขนาดจากภาพซับ {scale:.3}");
    assert!((0.5..2.5).contains(&scale), "ตัวคูณขนาดผิดปกติ {scale}");
    for (size, italic) in [
        (64.0, false),
        (60.0, false),
        (68.0, false),
        (52.0, false),
        (64.0, true),
        (68.0, true),
    ] {
        let (n, skipped) = train_font(
            &tools,
            &work,
            &mut db,
            crate::ocr::ownocr::FontSpec {
                name: "Leelawadee UI",
                size: size * scale,
                bold: false,
                italic,
            },
            crate::ocr::ownocr::LineGen {
                lines: 60,
                algo: Algo::Random,
            },
            &mut rng,
        )
        .unwrap();
        eprintln!("ฝึก {size} ตัวเอียง {italic} ได้ {n} ก้อน ข้าม {skipped:?}");
        learned += n;
    }
    assert!(learned > 100);
    let reader = OwnReader;
    let (mut ok, mut bad, mut edits, mut total) = (0, vec![], 0, 0);
    for (k, (s, w)) in shows.iter().zip(&want).enumerate() {
        let got = reader.read_text(&db, &s.img, &OwnOpts::default()).text;
        let plain = |x: &str| x.replace("<i>", "").replace("</i>", "");
        let (g, t): (Vec<char>, Vec<char>) =
            (plain(&got).chars().collect(), plain(w).chars().collect());
        edits += levenshtein(&g, &t);
        total += t.len();
        if g == t {
            ok += 1;
        } else {
            bad.push((k + 1, got, w.clone()));
        }
    }
    let cer = edits as f64 * 100.0 / total as f64;
    eprintln!(
        "ตัวสอนเองอ่านซับไทยถูกทั้งภาพ {ok} จาก {} ภาพ อักขระผิด {edits} จาก {total} ({cer:.2}%) · ผิด {bad:?}",
        shows.len()
    );
    let _ = std::fs::remove_dir_all(&work);
    // 13 ธ.ค. 2569 เครื่องบ้าน หลังวัดขนาดจากภาพ ตัดก้อนที่วรรณยุกต์ชนหัว และชดเชยตัวเอียง ถูกทั้งภาพ 14 จาก 17 อักขระผิด 1.83% (เดิม 0 จาก 17 · 8.62%)
    // ผลวันที่เขียน 16 พ.ย. 2569 ถูกทั้งภาพ 9 จาก 17 · ตัวคล้าย (ึ ื, ้ ๊ บนสระ, ช ซ, ก ค ขนาดเล็ก) กับตัวเอียงยังพลาด เกณฑ์กันผลแย่ลง
    assert!(
        ok >= 9 && cer <= 3.0,
        "ตัวสอนเองแย่ลง ถูก {ok} อักขระผิด {cer:.2}%"
    );
}

/// AUDIT 2026-12-12 ข้อ 66 · นิคหิตมาหลังสระอา (ฟอนต์ที่นิคหิตลอยเหนือสระอา) รวมเป็นสระอำ วรรณยุกต์อยู่ก่อนสระอำ
#[test]
fn sara_am_with_nikhahit_after_aa() {
    assert_eq!(normalize_thai("ทา\u{e4d}"), "ทำ");
    assert_eq!(normalize_thai("น\u{e49}า\u{e4d}"), "น้ำ");
    assert_eq!(normalize_thai("นา\u{e4d}\u{e49}"), "น้ำ");
    assert_eq!(normalize_thai("นา\u{e49}\u{e4d}"), "น้ำ");
    assert_eq!(normalize_thai("มา"), "มา", "สระอาธรรมดาไม่แตะ");
}

fn answer(img: &RgbaImage, db: &NOcrDb, once: &HashMap<usize, String>) -> ReadOut {
    let o = OwnOpts {
        max_wrong: 0,
        teach: true,
    };
    OwnReader.read(db, img, &o, &HashSet::new(), once)
}

/// สามชิ้นเรียงกันที่ผังแยกเป็นคนละกลุ่ม สอนรวมเป็นตัวเดียวแล้วต้องอ่านได้ ไม่ถามซ้ำ (BUGS ข้อ 1526)
#[test]
fn pieces_taught_together_are_read_together() {
    let mut img = RgbaImage::new(120, 60);
    bar(&mut img, 5, 10, 14, 34);
    bar(&mut img, 26, 36, 6, 8);
    bar(&mut img, 38, 36, 6, 8);
    bar(&mut img, 50, 36, 6, 8);
    let mut db = NOcrDb::empty(Path::new("t.nocr"));
    let ReadOut::Teach { pieces, .. } = answer(&img, &db, &HashMap::new()) else {
        panic!("ฐานว่างต้องหยุดถาม")
    };
    assert_eq!(pieces.len(), 4);
    let lg = || LineGen {
        lines: 60,
        algo: Algo::Random,
    };
    let mut rng = Rng::from_time();
    teach(&mut db, &pieces, &[0], "I", false, lg(), &mut rng)
        .unwrap()
        .unwrap();
    teach(&mut db, &pieces, &[1, 2, 3], "…", false, lg(), &mut rng)
        .unwrap()
        .unwrap();
    let ReadOut::Done(read) = answer(&img, &db, &HashMap::new()) else {
        panic!("สอนครบแล้วต้องไม่ถามอีก")
    };
    assert_eq!(read.text.replace(' ', ""), "I…");
}

/// ขยายกรอบตอนสอนหยุดที่ท้ายบรรทัด
#[test]
fn lines_are_parted_between_pieces() {
    let mut img = RgbaImage::new(80, 140);
    bar(&mut img, 5, 10, 14, 34);
    bar(&mut img, 5, 90, 14, 34);
    let o = OwnOpts {
        max_wrong: 0,
        teach: false,
    };
    let db = NOcrDb::empty(Path::new("t.nocr"));
    let once = HashMap::new();
    let ReadOut::Done(read) = OwnReader.read(&db, &img, &o, &HashSet::new(), &once) else {
        panic!("ไม่ได้เปิดสอน")
    };
    let marks: Vec<bool> = read.pieces.iter().map(Piece::is_newline).collect();
    assert_eq!(marks, [false, true, false]);
}

/// คำตอบใช้ครั้งเดียวชนะฐาน ชิ้นที่รวมไปแล้วใส่ว่างไว้ ฐานรู้จักชิ้นนั้นก็ต้องไม่อ่านซ้ำ (BUGS ข้อ 1526)
#[test]
fn a_one_time_answer_comes_before_the_taught_shapes() {
    let mut img = RgbaImage::new(80, 60);
    bar(&mut img, 5, 10, 14, 34);
    bar(&mut img, 26, 36, 6, 8);
    let mut db = NOcrDb::empty(Path::new("t.nocr"));
    let ReadOut::Teach { pieces, .. } = answer(&img, &db, &HashMap::new()) else {
        panic!("ฐานว่างต้องหยุดถาม")
    };
    let lg = LineGen {
        lines: 60,
        algo: Algo::Random,
    };
    teach(
        &mut db,
        &pieces,
        &[1],
        ".",
        false,
        lg,
        &mut Rng::from_time(),
    )
    .unwrap()
    .unwrap();
    let once = HashMap::from([(0, "K".to_string()), (1, String::new())]);
    let ReadOut::Done(read) = answer(&img, &db, &once) else {
        panic!("ตอบครบแล้ว")
    };
    assert_eq!(read.text, "K");
}
