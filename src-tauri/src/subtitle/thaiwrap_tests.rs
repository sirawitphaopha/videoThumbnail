//! เทสของ thaiwrap.rs (BUGS ข้อ 241.6)
use super::*;

const LONG: &str = "วันนี้ฉันจะไปเที่ยวทะเลกับครอบครัวตอนเช้าแล้วกลับบ้านตอนเย็น";

#[test]
fn long_thai_line_breaks_at_word_near_middle() {
    for e in [ThaiEngine::Kham, ThaiEngine::Nlpo3] {
        let out = wrap_one(LONG, Some(e), 20, "\\N");
        let parts: Vec<&str> = out.split("\\N").collect();
        assert_eq!(parts.len(), 2, "{e:?} {out}");
        assert_eq!(parts.concat(), LONG, "{e:?} ตัดแล้วตัวอักษรต้องครบ");
        let (a, b) = (
            parts[0].chars().count() as i64,
            parts[1].chars().count() as i64,
        );
        assert!((a - b).abs() <= 8, "{e:?} สองบรรทัดยาวไม่ห่างกันมาก {a} {b}");
        // จุดตัดต้องเป็นรอยคำ ไม่ตัดกลางคำ เทียบกับรอยคำของตัวตัดคำเดียวกัน
        assert!(
            crate::ocr::thaiseg::boundaries(e, LONG).contains(&parts[0].len()),
            "{e:?} ตัดกลางคำ {out}"
        );
    }
}

#[test]
fn short_tagged_or_already_broken_lines_stay() {
    let e = Some(ThaiEngine::Kham);
    assert_eq!(wrap_one("สวัสดีครับ", e, 20, "\\N"), "สวัสดีครับ");
    assert_eq!(
        wrap_one(&format!("{{\\i1}}{LONG}"), e, 20, "\\N"),
        format!("{{\\i1}}{LONG}")
    );
    let two = format!("วันนี้ฉันจะไป\\N{LONG}");
    assert_eq!(wrap_one(&two, e, 20, "\\N"), two);
    // ไม่เลือกตัวตัดคำ ไม่มีเว้นวรรค ตัดไม่ได้ คืนเดิม
    assert_eq!(wrap_one(LONG, None, 20, "\\N"), LONG);
    // ไม่เลือกตัวตัดคำ แต่มีเว้นวรรค ตัดตรงเว้นวรรค
    assert_eq!(
        wrap_one(
            "This is a fairly long English subtitle line",
            None,
            20,
            "\n"
        ),
        "This is a fairly long\nEnglish subtitle line"
    );
}

#[test]
fn check_lists_unknown_thai_words_once() {
    let u = check_with("{\\b1}ฉันกินขัาว\\Nฉันกินขัาว", "kham", &[]);
    assert!(!u.is_empty(), "{u:?}");
    assert_eq!(
        u.len(),
        u.iter().collect::<std::collections::HashSet<_>>().len(),
        "ไม่ซ้ำ {u:?}"
    );
    assert!(check_with("ฉันกินข้าว", "kham", &[]).is_empty());
    assert!(
        check_with("ฉันกินขัาว", "", &[]).is_empty(),
        "ไม่เลือกตัวตัดคำ ไม่ตรวจ"
    );
}

/// ป้ายคำไม่รู้จักต้องบอกทั้งคำ ไม่ใช่เศษ "ง" ตัวเดียว (BUGS ข้อ 242.6)
#[test]
fn unknown_fragment_shows_whole_word() {
    for e in ["kham", "nlpo3"] {
        let w = check_with("พรุงนี้ไปไหม", e, &[]);
        assert!(w.iter().any(|x| x.contains("พรุง")), "{e} {w:?}");
        assert!(
            w.iter().all(|x| x.chars().count() >= 3),
            "{e} ไม่มีเศษสั้น {w:?}"
        );
        assert!(
            check_with("พรุ่งนี้ไปไหม", e, &[]).is_empty(),
            "{e} สะกดถูกต้องไม่มีป้าย"
        );
    }
}

/// เศษที่มีการันต์ ("ลร์") นับแค่ตัวที่ไม่ลอย ต้องรวมกับชิ้นข้าง ๆ · คำที่ผู้ใช้เพิ่มไว้ไม่ขึ้นป้าย (BUGS ข้อ 242.6)
#[test]
fn karan_fragment_merges_and_user_words_are_known() {
    for e in ["kham", "nlpo3"] {
        let w = check_with("ทดสอบแคลร์", e, &[]);
        assert!(
            w.iter()
                .all(|x| super::thaiseg::has_thai(x) && x.contains("ลร์") && x.chars().count() > 3),
            "{e} {w:?}"
        );
        assert!(
            check_with("ทดสอบแคลร์", e, &["แคลร์".to_string()]).is_empty(),
            "{e} คำของผู้ใช้ต้องรู้จัก"
        );
    }
}

/// นับความยาวแบบตาเห็น สระบนล่างกับวรรณยุกต์ไม่นับแยก (BUGS ข้อ 309 · ROADMAP 64.3)
/// บรรทัดนี้ 27 รหัสแต่ตาเห็น 11 ตัว ตั้งสูงสุด 20 ต้องไม่ตัด · เดิมนับทีละรหัสแล้วตัดทั้งที่ตาเห็นสั้น
#[test]
fn counts_what_eyes_see() {
    assert_eq!(seen("ที่"), 1);
    assert_eq!(seen("เที่ยว"), 4);
    let line = "ที่นี่ ที่นี่ ที่นี่ ที่นี่";
    assert_eq!(line.chars().count(), 27);
    assert_eq!(seen(line), 11);
    assert_eq!(wrap_one(line, None, 20, "\\N"), line);
}

/// ชื่อสั้นที่ผู้ใช้เพิ่มไม่ทำให้คำอื่นที่มีตัวอักษรนั้นอยู่ข้างในโดนฟ้อง และไม่กลบคำที่ผิดจริงในบรรทัดเดียวกัน (BUGS ข้อ 1532)
#[test]
fn a_short_name_does_not_break_other_words() {
    let names = |all: &[&str]| -> Vec<String> { all.iter().map(ToString::to_string).collect() };
    for e in ["kham", "nlpo3"] {
        let line = "มิตรภาพของเราสองคน";
        assert!(check_with(line, e, &[]).is_empty(), "{e}");
        assert!(
            check_with(line, e, &names(&["มิ", "รา", "นา"])).is_empty(),
            "{e}"
        );
        let bare = check_with("มิตรภาพฉันกินขัาว", e, &[]);
        let named = check_with("มิตรภาพฉันกินขัาว", e, &names(&["มิ"]));
        assert!(!bare.is_empty() && bare == named, "{e} {bare:?} {named:?}");
        let both = check_with("มิคาสะมาแล้ว", e, &names(&["มิ", "มิคาสะ"]));
        assert!(both.is_empty(), "{e} {both:?}");
    }
}

/// บรรทัดล่างต้องไม่ขึ้นต้นด้วยไม้ยมกหรือเครื่องหมายปิด (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 51)
#[test]
fn the_second_line_never_starts_with_a_clinging_mark() {
    for text in [
        "เขาวิ่งเร็วมาก ๆ ไปที่ตลาด",
        "นายกเทศมนตรีนคร ฯ มาแล้วจ้า",
        "เธอพูดว่าไปเถอะ ! แล้วก็ไป",
    ] {
        let out = wrap_one(text, None, 10, "\\N");
        let (_, low) = out.split_once("\\N").expect(text);
        assert!(!low.starts_with(CLINGS), "{out}");
    }
    assert_eq!(wrap_one("กกกกกกกกกกกก ๆ", None, 10, "|"), "กกกกกกกกกกกก ๆ");
}
