//! เทสของ subconv.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

#[test]
fn sbv_reads_blocks() {
    let s = sbv_to_srt(
        "0:00:01.000,0:00:03.500\nสวัสดีค่ะ\nบรรทัดสอง\n\n0:00:04.250,0:00:06.000\nHello[br]World\n",
    )
    .unwrap()
    .text;
    assert_eq!(
        s,
        "1\r\n00:00:01,000 --> 00:00:03,500\r\nสวัสดีค่ะ\r\nบรรทัดสอง\r\n\r\n2\r\n00:00:04,250 --> 00:00:06,000\r\nHello\r\nWorld\r\n\r\n"
    );
    assert!(sbv_to_srt("ไม่มีเวลา").is_err());
}

#[test]
fn ttml_reads_times_breaks_spans() {
    let t = r#"<?xml version="1.0" encoding="utf-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xmlns:tts="http://www.w3.org/ns/ttml#styling" ttp:frameRate="25" ttp:tickRate="10000000">
<body><div>
<p begin="00:00:01.500" end="00:00:03.000">สวัสดี<br/>บรรทัด &amp; สอง</p>
<p begin="00:00:04:05" dur="2s"><span tts:fontStyle="italic">ตัวเอียง</span> ปกติ</p>
<p begin="70000000t" end="90000000t">Tick</p>
<param begin="1s" end="2s"/>
</div></body></tt>"#;
    let s = ttml_to_srt(t).unwrap().text;
    assert_eq!(
        s,
        "1\r\n00:00:01,500 --> 00:00:03,000\r\nสวัสดี\r\nบรรทัด & สอง\r\n\r\n2\r\n00:00:04,200 --> 00:00:06,200\r\n<i>ตัวเอียง</i> ปกติ\r\n\r\n3\r\n00:00:07,000 --> 00:00:09,000\r\nTick\r\n\r\n"
    );
    assert!(ttml_to_srt("<tt><body></body></tt>").is_err());
}

/// TTML ผิดรูป <p ที่ไม่มี > ก่อน </p> ไม่ล้ม ข้ามบรรทัดนั้น อ่านบรรทัดดีต่อได้ (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 9)
/// และ span ตัวหนาเอียงซ้อนกันได้แท็กปิดครบตามลำดับ (แท็กปิดคงที่สี่แบบแทน Box::leak)
#[test]
fn ttml_broken_p_and_nested_spans() {
    let t = r#"<tt><body><div><p </p><p begin="1s" end="2s"><span tts:fontStyle="italic" tts:fontWeight="bold">หนาเอียง</span> <span tts:fontWeight="bold">หนา</span> <span>ธรรมดา</span></p></div></body></tt>"#;
    let s = ttml_to_srt(t).unwrap().text;
    assert_eq!(
        s,
        "1\r\n00:00:01,000 --> 00:00:02,000\r\n<i><b>หนาเอียง</b></i> <b>หนา</b> ธรรมดา\r\n\r\n"
    );
    assert!(
        ttml_to_srt("<tt><p </p></tt>").is_err(),
        "มีแต่บรรทัดผิดรูป บอกว่าอ่านไม่ออก ไม่ล้ม"
    );
}

/// AUDIT 2026-12-12 ข้อ 64 · เวลาของ <p> นับต่อจากเวลาเริ่มของ <body> กับ <div> ที่ครอบ ซ้อนกันได้ · <p/> เปล่าข้าม · แท็กมีเนมสเปซ tt:
#[test]
fn ttml_parent_begin_offsets() {
    let t = r#"<tt><body begin="10s"><div begin="00:00:05.000"><p begin="1s" end="2s">ฉากแรก</p><p/></div><div begin="60s"><p begin="0.5s" dur="1s">ฉากสอง</p></div></body></tt>"#;
    let s = ttml_to_srt(t).unwrap().text;
    assert_eq!(
        s,
        "1\r\n00:00:16,000 --> 00:00:17,000\r\nฉากแรก\r\n\r\n2\r\n00:01:10,500 --> 00:01:11,500\r\nฉากสอง\r\n\r\n"
    );
    let n = r#"<tt:tt><tt:body><tt:div begin="3s"><tt:p begin="1s" end="2s">เนมสเปซ</tt:p></tt:div></tt:body></tt:tt>"#;
    assert!(
        ttml_to_srt(n)
            .unwrap()
            .text
            .contains("00:00:04,000 --> 00:00:05,000")
    );
}

/// บรรทัดที่เวลาใช้ไม่ได้ต้องนับและบอก บรรทัดว่างไม่นับ (BUGS ข้อ 1532)
#[test]
fn lines_with_unusable_times_are_counted() {
    let t = r#"<tt><body><div><p begin="1s" end="2s">ดี</p><p begin="5s" end="4s">จบก่อนเริ่ม</p><p begin="x" end="y">อ่านไม่ออก</p><p begin="7s" end="7s"> </p></div></body></tt>"#;
    let made = ttml_to_srt(t).unwrap();
    assert_eq!((made.text.matches("-->").count(), made.lost), (1, 2));
    assert!(made.note().contains("2 บรรทัด"), "{}", made.note());
    let sbv =
        sbv_to_srt("0:00:01.000,0:00:02.000\nดี\n\n0:00:05.000,0:00:04.000\nจบก่อนเริ่ม\n").unwrap();
    assert_eq!(sbv.lost, 1);
    let fine = sbv_to_srt("0:00:01.000,0:00:02.000\nดี\n").unwrap();
    assert_eq!(fine.note(), "");
}

/// ตัวเอียงกับตัวหนาที่ตั้งชื่อไว้ในหัวไฟล์ ใช้กับ <p> <div> <span> อ้างต่อกันได้ และในแท็กเองชนะ (BUGS ข้อ 1532)
#[test]
fn named_styles_reach_the_text() {
    let of = |body: &str| {
        let t = format!(
            r#"<tt><head><styling><style xml:id="it" tts:fontStyle="italic"/><style xml:id="both" style="it" tts:fontWeight="bold"/><style xml:id="a" style="b"/><style xml:id="b" style="a"/></styling></head><body>{body}</body></tt>"#
        );
        let made = ttml_to_srt(&t).unwrap().text;
        made.split("\r\n").nth(2).unwrap().to_string()
    };
    let line = |p: &str, text: &str| {
        of(&format!(
            r#"<div><p begin="1s" end="2s"{p}>{text}</p></div>"#
        ))
    };
    assert_eq!(line(r#" style="it""#, "คิดในใจ"), "<i>คิดในใจ</i>");
    assert_eq!(line("", r#"พูด <span style="it">คิด</span>"#), "พูด <i>คิด</i>");
    assert_eq!(line(r#" style="both""#, "หนาเอียง"), "<i><b>หนาเอียง</b></i>");
    assert_eq!(
        line(
            r#" style="it""#,
            r#"คิด <span tts:fontStyle="normal">พูด</span>"#
        ),
        "<i>คิด </i>พูด"
    );
    assert_eq!(
        of(r#"<div style="it"><p begin="1s" end="2s">ทั้งฉาก</p></div>"#),
        "<i>ทั้งฉาก</i>"
    );
    // สไตล์อ้างวนกลับหากัน ต้องจบ
    assert_eq!(line(r#" style="a""#, "วน"), "วน");
}
