//! เทสของ vtt_tags.rs กับการเปลี่ยน VTT เป็น ASS และ SRT (BUGS ข้อ 1526)
use super::*;
use crate::subtitle::subdoc::{parse_doc, to_ass_lost, to_srt};

const VTT: &str = "WEBVTT\n\n00:00:01.000 --> 00:00:02.000 line:10% align:start\n<v สมชาย>สวัสดี</v> &amp; <c.yellow>เหลือง</c>\n\n00:00:03.000 --> 00:00:04.000\n<i>ธรรมดา</i> 1 &lt; 2\n\n00:00:05.000 --> 00:00:06.000 position:20%\n<ruby>漢<rt>かん</rt></ruby><00:00:05.500>字\n";

#[test]
fn tags_never_reach_the_screen() {
    let doc = parse_doc(VTT.as_bytes(), "vtt", None);
    let (ass, lost) = to_ass_lost(&doc, (1920, 1080));
    let text: Vec<&str> = ass.events.iter().map(|e| e.text.as_str()).collect();
    assert_eq!(text[0], r"{\an7}สวัสดี & {\c&H00FFFF&}เหลือง{\c}");
    assert_eq!(text[1], r"{\i1}ธรรมดา{\i} 1 < 2");
    assert_eq!(text[2], "漢字");
    assert_eq!(ass.events[0].actor, "สมชาย", "ชื่อคนพูดอยู่ช่อง Actor ของ ASS");
    let keys: Vec<(&str, usize)> = lost.iter().map(|l| (l.key.as_str(), l.n)).collect();
    assert_eq!(keys, [("settings", 2), ("vtttags", 1)]);
}

#[test]
fn srt_keeps_words_and_says_what_is_gone() {
    let doc = parse_doc(VTT.as_bytes(), "vtt", None);
    let (srt, lost) = to_srt(&doc);
    assert_eq!(
        srt.events[0].text,
        "สวัสดี & <font color=\"#ffff00\">เหลือง</font>"
    );
    assert_eq!(srt.events[1].text, "<i>ธรรมดา</i> 1 < 2");
    let keys: Vec<(&str, usize)> = lost.iter().map(|l| (l.key.as_str(), l.n)).collect();
    assert_eq!(keys, [("settings", 2), ("actor", 1), ("vtttags", 1)]);
}

#[test]
fn places_follow_line_and_align() {
    for (set, an) in [
        ("", None),
        ("line:90%", None),
        ("line:0", Some(8)),
        ("line:10%,start align:end", Some(9)),
        ("align:left", Some(1)),
        ("line:-1", None),
    ] {
        assert_eq!(place(set), an, "{set}");
    }
    assert!(finer("position:20%") && !finer("line:0 align:start"));
}

/// ข้อความที่ไม่ใช่แท็กของ VTT อยู่ตามเดิม แท็กเปิดไม่ปิดไม่ทำให้ข้อความหาย
#[test]
fn odd_text_survives() {
    assert_eq!(plain("a <b ก").text, "a <b ก");
    assert_eq!(plain("5 > 3 && x").text, "5 > 3 && x");
    assert_eq!(plain("<x>ก</x>").text, "<x>ก</x>");
    assert_eq!(plain("&amp;lt;").text, "&lt;");
}

/// ซับมิลลิวินาทีเปลี่ยนเป็น ASS เวลาในหน้าจอต้องเท่ากับที่อ่านกลับจากไฟล์
#[test]
fn times_match_what_the_file_can_hold() {
    let srt = "1\n00:00:01,234 --> 00:00:02,999\nก\n";
    let (ass, _) = to_ass_lost(&parse_doc(srt.as_bytes(), "srt", None), (1920, 1080));
    let (bytes, _, _) = crate::subtitle::subdoc::to_bytes(&ass);
    let back = parse_doc(&bytes, "ass", None);
    let times = |d: &crate::subtitle::subdoc::SubDoc| (d.events[0].start, d.events[0].end);
    assert_eq!(times(&ass), (1230, 3000));
    assert_eq!(times(&ass), times(&back));
}
