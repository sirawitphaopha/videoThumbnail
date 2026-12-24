use super::*;

fn slice(start: f64, end: f64) -> Slice {
    Slice {
        start,
        last: end - 0.04,
        end,
        frames: [0, 1],
        open: false,
    }
}

fn chapter(from: f64, to: f64, title: &str) -> Chapter {
    Chapter {
        from,
        to,
        title: title.into(),
    }
}

#[test]
fn chapters_are_cut_to_the_scene() {
    let all = [
        chapter(0.0, 10.0, "ก่อน"),
        chapter(10.0, 20.0, "คาบ"),
        chapter(20.0, 25.0, "ใน"),
        chapter(25.0, 60.0, "ยาว"),
        chapter(60.0, 70.0, "หลัง"),
    ];
    let inside = chapters_in(&all, &slice(10.0, 30.0));
    let seen: Vec<_> = inside
        .iter()
        .map(|c| (c.from, c.to, c.title.as_str()))
        .collect();
    assert_eq!(
        seen,
        [(0.0, 10.0, "คาบ"), (10.0, 15.0, "ใน"), (15.0, 20.0, "ยาว")]
    );
}

/// ชื่อบทที่มีเครื่องหมายของรูปแบบไฟล์ ไม่ใส่ตัวกันแล้วชื่อขาดหรือกลายเป็นค่าอื่น
#[test]
fn chapter_names_keep_their_marks() {
    let text = chapter_text(&[chapter(0.0, 1.5, "a=b;c#d\\e")]);
    assert!(
        text.contains("START=0\nEND=1500\ntitle=a\\=b\\;c\\#d\\\\e\n"),
        "{text}"
    );
}

fn codes(kind: &str, info: &SourceInfo) -> Vec<String> {
    let film = Film {
        info,
        parts: &Parts::default(),
    };
    let args = args(
        film,
        &slice(40.0, 50.0),
        (&Extras::default(), 0.0),
        Path::new("out.mkv"),
    );
    let pairs = args.windows(2).filter(|pair| pair[0].starts_with(kind));
    pairs.map(|pair| pair[1].clone()).collect()
}

#[test]
fn only_what_mkv_cannot_hold_changes_its_form() {
    let mut info = SourceInfo {
        path: "D:\\หนัง.mp4".into(),
        ..SourceInfo::default()
    };
    let sound = |stream, codec: &str, bits| AudioTrack {
        stream,
        codec: codec.into(),
        bits,
        ..AudioTrack::default()
    };
    let sub = |stream, codec: &str, text| SubTrack {
        stream,
        codec: codec.into(),
        text,
        ..SubTrack::default()
    };
    info.audio = vec![
        sound(1, "aac", None),
        sound(2, "pcm_bluray", Some(16)),
        sound(3, "pcm_dvd", Some(20)),
    ];
    info.subs = vec![
        sub(4, "mov_text", true),
        sub(5, "dvb_teletext", true),
        sub(6, "hdmv_pgs_subtitle", false),
    ];
    assert_eq!(codes("-c:a", &info), ["pcm_s16le", "pcm_s24le"]);
    assert_eq!(codes("-c:s", &info), ["srt"]);
    // ซับทีวีไม่มีที่เก็บใน MKV
    assert_eq!(
        codes("-map", &info)[..6],
        ["0:0", "0:1", "0:2", "0:3", "0:4", "0:6"]
    );
    // ไม่มีซับเปิดก่อนครึ่งวินาที มีซับย้อนไปหาซับที่ขึ้นค้าง
    assert_eq!(codes("-itsoffset", &info), ["-30.000000"]);
    info.subs.clear();
    assert_eq!(codes("-ss", &info), ["39.500000"]);
    assert_eq!(codes("-itsoffset", &info), ["-0.500000"]);
}

/// ฉากต้นเรื่อง ถอยไปไม่ถึงเวลาที่อยากได้ ต้องไม่สั่งกระโดด
#[test]
fn near_the_beginning_it_reads_from_the_first_byte() {
    assert_eq!(open(3.0, 3.0)[2..], ["-itsoffset", "-3.000000"]);
    assert_eq!(open(0.0, 0.0)[2], "-itsoffset");
}
