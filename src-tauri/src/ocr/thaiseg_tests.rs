//! เทสของ thaiseg.rs (BUGS ข้อ 236.11)
use super::*;

#[test]
fn both_engines_split_thai_into_known_words() {
    // รายการคำมี กินข้าว ทั้งสองตัวจึงได้ ฉัน กินข้าว (วัด 7 ธ.ค. 2569) · ตรวจว่าต่อกลับได้ข้อความเดิมและทุกชิ้นอยู่ในรายการคำ
    for e in [ThaiEngine::Kham, ThaiEngine::Nlpo3] {
        let s = segment(e, "ฉันกินข้าว");
        assert_eq!(
            s.iter().map(|(p, _)| p.as_str()).collect::<String>(),
            "ฉันกินข้าว",
            "{e:?}"
        );
        assert!(s.len() >= 2, "{e:?} {s:?}");
        assert!(s.iter().all(|(_, k)| *k), "{e:?} {s:?}");
    }
    let n: Vec<String> = segment(ThaiEngine::Nlpo3, "ฉันไปโรงเรียน")
        .into_iter()
        .map(|(p, _)| p)
        .collect();
    assert!(n.len() >= 2 && n.concat() == "ฉันไปโรงเรียน", "{n:?}");
}

#[test]
fn ocr_misread_is_unknown() {
    // OCR อ่าน ข้าว เป็น ขัาว (สระอาลอยผิดที่) ต้องเจอเป็นคำที่ไม่รู้จัก
    for e in [ThaiEngine::Kham, ThaiEngine::Nlpo3] {
        let u = unknown_words(e, "ฉันกินขัาว", &|_| false);
        assert!(!u.is_empty(), "{e:?}");
        assert!(unknown_words(e, "ฉันกินข้าว", &|_| false).is_empty(), "{e:?}");
    }
}

#[test]
fn extra_dictionary_and_non_thai_count_as_known() {
    // ชื่อคนที่ไม่อยู่ในรายการ ผู้ใช้เพิ่มเองแล้วต้องไม่ฟ้อง · ตัวเลข ภาษาอังกฤษ ๆ ไม่ฟ้อง
    let e = ThaiEngine::Kham;
    let u = unknown_words(e, "คุณซากุระจัง", &|w| {
        w == "ซากุระจัง" || w == "ซากุระ" || w == "จัง"
    });
    assert!(u.is_empty(), "{u:?}");
    assert!(unknown_words(e, "OK 100 ๆ", &|_| false).is_empty());
    assert_eq!(ThaiEngine::from_cfg("kham"), Some(ThaiEngine::Kham));
    assert_eq!(ThaiEngine::from_cfg("nlpo3"), Some(ThaiEngine::Nlpo3));
    assert_eq!(ThaiEngine::from_cfg(""), None);
}
