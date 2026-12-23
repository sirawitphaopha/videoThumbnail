use super::*;
use crate::vencode::shelf::testkit::{encoded, movie};

fn folders() -> Folders {
    Folders {
        made: "E:\\encode".into(),
        normal: vec![
            "D:\\แรก".into(),
            "D:\\หนัง".into(),
            "D:\\หนัง\\อนิเมะ\\".into(),
        ],
        adult: vec!["D:\\ผู้ใหญ่".into()],
    }
}

fn shown(id: &str, src: &str, movie: Option<&str>, adult: bool) -> Encoded {
    Encoded {
        movie: movie.map(Into::into),
        adult,
        on_shelf: true,
        times: 2,
        ..encoded(id, src, &format!("E:\\encode\\{id}.mkv"))
    }
}

/// เลขเรื่อง ที่อยู่ โฟลเดอร์ที่ครอบ แล้วโฟลเดอร์แรกของคลังนั้น ตามลำดับ
#[test]
fn each_film_goes_to_the_folder_of_its_source() {
    let mut films = [movie("m1", "F:\\ย้ายแล้ว.mkv"), movie("m2", "G:\\ข.mkv")];
    films[0].root = "F:\\".into();
    films[1].root = "G:\\".into();
    let all = [
        shown("เลข", "D:\\หนัง\\ก.mkv", Some("m1"), false),
        shown("ที่อยู่", "g:/ข.MKV", Some("ไม่มีแล้ว"), false),
        shown("ลึก", "D:\\หนัง\\อนิเมะ\\ค.mkv", None, false),
        shown("ชื่อคล้าย", "D:\\หนังเก่า\\ง.mkv", None, false),
        shown("ผู้ใหญ่", "Z:\\จ.mkv", None, true),
        encoded("ไม่ขึ้น", "D:\\หนัง\\ฉ.mkv", "E:\\encode\\ฉ.mkv"),
    ];
    let made = from_history(&all, &films, folders());
    let roots: Vec<(&str, &str)> = made
        .shown
        .iter()
        .map(|s| (s.tag.id.as_str(), s.root.as_str()))
        .collect();
    assert_eq!(
        roots,
        [
            ("เลข", "F:\\"),
            ("ที่อยู่", "G:\\"),
            ("ลึก", "D:\\หนัง\\อนิเมะ\\"),
            ("ชื่อคล้าย", "D:\\แรก"),
            ("ผู้ใหญ่", "D:\\ผู้ใหญ่"),
        ]
    );
    assert_eq!(made.dir, "E:\\encode");
    assert_eq!(made.made.len(), 6, "ไฟล์ที่ไม่ขึ้นชั้นก็ต้องบอก");
    let tag = &made.shown[4].tag;
    assert_eq!(
        (tag.again, tag.adult, tag.line.as_str()),
        (2, true, "x265 crf 20")
    );
}

#[test]
fn a_library_without_folders_borrows_the_other_one() {
    let mut set = folders();
    set.adult.clear();
    let all = [shown("ก", "Z:\\ก.mkv", None, true)];
    assert_eq!(from_history(&all, &[], set).shown[0].root, "D:\\แรก");
    let none = Folders {
        made: String::new(),
        normal: vec![],
        adult: vec![],
    };
    assert_eq!(from_history(&all, &[], none).shown[0].root, "");
}

/// รายการอ่านไม่ได้ เรื่องที่อยู่บนชั้นแล้วต้องอยู่ต่อพร้อมป้ายเดิม
#[test]
fn an_unreadable_list_falls_back_to_the_tags() {
    let mut film = movie("m9", "E:\\encode\\ก.mkv");
    film.root = "D:\\หนัง".into();
    film.encode = Some(EncodeTag {
        id: "enc-1".into(),
        again: 3,
        line: "x265 crf 20".into(),
        adult: false,
    });
    let made = from_tags(&[film.clone(), movie("m1", "D:\\หนัง\\ก.mkv")], folders());
    assert_eq!(made.made, ["E:\\encode\\ก.mkv"]);
    assert_eq!(made.dir, "E:\\encode");
    let one = &made.shown[0];
    assert_eq!(
        (one.root.as_str(), Some(&one.tag)),
        ("D:\\หนัง", film.encode.as_ref())
    );
}
