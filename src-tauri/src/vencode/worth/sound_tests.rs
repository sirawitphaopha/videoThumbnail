use super::*;

/// ชื่อกับจำนวนช่องแบบที่ตัวอ่านไฟล์เขียนลงคลังจริง
#[test]
fn every_layout_the_library_writes_is_counted() {
    for (count, want) in [
        (1, 1.0),
        (2, 2.0),
        (3, 3.0),
        (4, 4.0),
        (6, 6.0),
        (7, 7.0),
        (8, 8.0),
        (16, 16.0),
    ] {
        let text = crate::media::probe::layout("", count);
        assert_eq!(channels(&text), Some(want), "{text}");
    }
    assert_eq!(kbps("AC-3", Some("5.1")), 540.0);
    assert_eq!(kbps("AAC", None), 128.0);
    assert_eq!(kbps("AAC", Some("ไม่รู้")), 128.0);
}

/// ตัวที่ไม่เสียคุณภาพกินมากกว่าตัวที่บีบแล้ว
#[test]
fn lossless_sound_weighs_more() {
    let each = |codec| kbps(codec, Some("5.1"));
    assert!(each("TrueHD") > each("DTS") && each("FLAC") > each("AC-3"));
    assert!(each("PCM") > each("TrueHD") && each("AC-3") > each("Opus"));
}

#[test]
fn the_shelf_text_reads_back() {
    for (text, want) in [
        ("AC-3 5.1 ch", Some(540.0)),
        ("2 แทร็ก DTS-HD MA 7.1 ch", Some(8000.0)),
        ("3 แทร็ก AAC 2.0 ch", Some(384.0)),
        ("ไม่มีเสียง", Some(0.0)),
        ("", None),
        ("อะไรก็ไม่รู้", None),
    ] {
        assert_eq!(of_facts(text), want, "{text}");
    }
}
