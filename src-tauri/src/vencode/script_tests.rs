use super::*;

const FULL: Size = Size { w: 1920, h: 1080 };

fn ass(events: &str) -> String {
    format!(
        "[Script Info]\r\nScriptType: v4.00+\r\nPlayResX: 1920\r\nPlayResY: 1080\r\n\r\n[V4+ Styles]\r\nFormat: Name, Fontname, Fontsize\r\nStyle: Default,Tahoma,60\r\n\r\n[Events]\r\nFormat: Layer, Start, End, Style, Text\r\n{events}"
    )
}

fn cut(top: u32, bottom: u32, left: u32, right: u32) -> Option<Borders> {
    Some(Borders {
        top,
        bottom,
        left,
        right,
    })
}

fn line(tags: &str) -> String {
    ass(&format!(
        "Dialogue: 0,0:00:01.00,0:00:02.00,Default,{tags}ก\r\n"
    ))
}

/// ป้ายที่วางตำแหน่งไว้ต้องอยู่ตรงของเดิมในภาพหลังตัดขอบ
#[test]
fn placed_signs_follow_the_crop() {
    let canvas = Size { w: 1904, h: 808 };
    let moved = |tags: &str| {
        let made = page(
            line(tags).as_bytes(),
            "ass",
            canvas,
            FULL,
            cut(138, 134, 6, 10),
        )
        .unwrap();
        assert!(
            made.contains("PlayResX: 1904") && made.contains("PlayResY: 808"),
            "{made}"
        );
        let text = made.lines().find(|l| l.starts_with("Dialogue")).unwrap();
        text.split_once("Default,")
            .unwrap()
            .1
            .trim_end_matches('ก')
            .to_string()
    };
    assert_eq!(moved(r"{\pos(960,1000)}"), r"{\pos(954,862)}");
    assert_eq!(moved(r"{\an8\org(6,138)\frz10}"), r"{\an8\org(0,0)\frz10}");
    assert_eq!(
        moved(r"{\move(10,200,110.5,300,0,500)}"),
        r"{\move(4,62,104.5,162,0,500)}",
        "เวลาของ move ห้ามขยับ"
    );
    assert_eq!(moved(r"{\clip(6,138,106,238)}"), r"{\clip(0,0,100,100)}");
    assert_eq!(
        moved(r"{\iclip(m 6 138 l 106 138 106 238)}"),
        r"{\iclip(m 0 0 l 100 0 100 100)}"
    );
    assert_eq!(
        moved(r"{\clip(2,m 12 276 l 212 276)}"),
        r"{\clip(2,m 0 0 l 200 0)}",
        "ลายเส้นละเอียดสองเท่า"
    );
    assert_eq!(
        moved(r"{\clip(-2147483648,m 6 138)}"),
        r"{\clip(-2147483648,m 0 0)}",
        "ตัวคูณเพี้ยนห้ามทำให้โปรแกรมล้ม"
    );
    assert_eq!(
        moved(r"{\fnposter(1)\b1}"),
        r"{\fnposter(1)\b1}",
        "ชื่อที่คล้ายแท็กไม่ใช่แท็ก"
    );
    assert_eq!(moved(r"{\pos(960"), r"{\pos(960", "แท็กขาดวงเล็บปิดคงเดิม");
}

/// ไม่ได้ตัดขอบ ไฟล์ซับต้องเหมือนเดิมทุกตัวอักษร
#[test]
fn an_uncropped_script_is_untouched() {
    let was = line(r"{\pos(960,1000)}");
    assert_eq!(page(was.as_bytes(), "ass", FULL, FULL, None).unwrap(), was);
    // ไม่บอกผืนของสคริปต์ เลื่อนให้ไม่ได้ คงเดิมดีกว่าเดา
    let bare = was.replace("PlayResX: 1920\r\n", "");
    let made = page(bare.as_bytes(), "ass", FULL, FULL, cut(138, 134, 0, 0)).unwrap();
    assert!(made.contains(r"\pos(960,1000)"));
}

#[test]
fn plain_subtitles_get_a_readable_style() {
    let srt = "1\n00:00:01,000 --> 00:00:02,000\n<i>สวัสดี</i>\n";
    let made = page(srt.as_bytes(), "srt", FULL, FULL, None).unwrap();
    assert!(
        made.contains("PlayResX: 1920") && made.contains("Default,Tahoma,70,"),
        "{made}"
    );
    assert!(
        made.contains("YCbCr Matrix: None") && made.contains(r"{\i1}สวัสดี"),
        "{made}"
    );
    let tall = page(srt.as_bytes(), "srt", Size { w: 1080, h: 1920 }, FULL, None).unwrap();
    assert!(
        tall.contains("Default,Tahoma,70,"),
        "แนวตั้งตัวหนังสือเท่าแนวนอน ไม่ล้นข้าง {tall}"
    );
    assert_eq!(page(b"", "srt", FULL, FULL, None), None, "ช่วงที่ไม่มีซับเลย");
    let quiet = ass("Comment: 0,0:00:01.00,0:00:02.00,Default,หมายเหตุ\r\n");
    assert_eq!(page(quiet.as_bytes(), "ass", FULL, FULL, None), None);
}

#[test]
fn typed_text_never_becomes_a_command() {
    let mark = TextMark {
        value: " {\\b1}ก\nC:\\N ".into(),
        corner: "br".into(),
        ..TextMark::default()
    };
    let made = caption(&mark, FULL, 54.0, "0x949494");
    let text = made.lines().last().unwrap();
    assert!(
        text.ends_with("Caption,\\{\\\u{200B}b1\\}ก\\NC:\\\u{200B}N"),
        "{text}"
    );
    assert!(
        made.contains(",54,&H00949494,") && made.contains(",3,32,32,32"),
        "{made}"
    );
}
