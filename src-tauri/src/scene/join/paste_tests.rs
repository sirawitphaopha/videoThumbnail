use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::{ffmpeg, numbered};

#[test]
fn the_list_names_pieces_by_short_name_and_tells_each_length() {
    let piece = |name: &str, seconds| Piece {
        file: Path::new("D:\\ที่ ยาว's").join(name),
        seconds,
    };
    assert_eq!(
        list(&[
            piece("partial-piece0.mkv", 2.5),
            piece("partial-piece1.mkv", 1.0 / 3.0)
        ]),
        "ffconcat version 1.0\nfile 'partial-piece0.mkv'\ninpoint 0\nduration 2.500000\nfile 'partial-piece1.mkv'\ninpoint 0\nduration 0.333333\n"
    );
}

/// ไฟล์รวมที่เฟรมครบแต่ลำดับสลับ จังหวะโหว่ หรือเฟรมขาด ต้องไม่ผ่าน
#[test]
fn a_joined_file_that_is_not_the_pieces_in_order_is_refused() {
    let room = TempDir::new("scene-paste");
    let plain = "-c:v libx264 -qp 0 -g 24 -bf 0";
    let make = |name: &str, timing: &str| numbered(room.path(), name, timing, plain);
    // สองชิ้น เฟรม 0 ถึง 35 กับ 36 ถึง 71
    let one = make("หนึ่ง.mkv", ",select=lt(n\\,36)");
    let two = make("สอง.mkv", ",select=gte(n\\,36),setpts=PTS-STARTPTS");
    let pieces = [one, two].map(|file| Piece { file, seconds: 1.5 });
    let judge = |file: &Path| check(&tools(), &pieces, file);
    assert_eq!(judge(&make("ถูก.mkv", "")).unwrap().len(), 72);
    for (name, timing, why) in [
        ("ขาด.mkv", ",select=lt(n\\,71)", "71 เฟรม ต้องมี 72"),
        ("โหว่.mkv", ",setpts=PTS+gte(N\\,36)*0.08/TB", "จังหวะ"),
        ("สลับ.mkv", ",shuffleframes=1|0", "รอยต่อ"),
    ] {
        let Err(Miss::Broken(said)) = judge(&make(name, timing)) else {
            panic!("ปล่อย {name}");
        };
        assert!(said.contains(why), "{name} {said}");
    }
}

/// 🔴 FLAC สองขนาดบล็อกต่อกันแล้วภาพครบทุกเฟรม แต่ฉากหลังถอดเสียงไม่ได้ ต้องไม่ผ่าน · ขนาดเดียวกันต้องผ่าน (AUDIT encode ข้อ 5)
#[test]
fn a_joined_file_whose_second_scene_is_silent_is_refused() {
    let room = TempDir::new("scene-paste-sound");
    let make = |name: &str, block: u32| {
        let plain = "-c:v libx264 -qp 0 -g 24 -bf 0";
        let silent = numbered(room.path(), &format!("เงียบ-{name}"), "", plain);
        let file = room.path().join(name);
        let line = format!(
            "-i {} -f lavfi -i sine=f=440:r=48000:d=3 -map 0:v -map 1:a -c:v copy -c:a flac -frame_size {block}",
            silent.display()
        );
        ffmpeg(&line, &file);
        Piece { file, seconds: 3.0 }
    };
    let (small, large) = (make("เล็ก.mkv", 4096), make("ใหญ่.mkv", 8192));
    for (second, fine) in [(&small, true), (&large, false)] {
        let pieces = [small.clone(), second.clone()];
        let names = room.path().join("รายชื่อ.txt");
        std::fs::write(&names, list(&pieces)).unwrap();
        let made = room.path().join(format!("รวม-{fine}.mkv"));
        ffmpeg(
            &format!("-f concat -safe 0 -i {} -map 0 -c copy", names.display()),
            &made,
        );
        match check(&tools(), &pieces, &made) {
            Ok(frames) => assert!(fine && frames.len() == 144, "ปล่อยไฟล์ที่ฉากหลังเงียบ"),
            Err(Miss::Broken(why)) => assert!(!fine && why.contains("ฉากที่ 2"), "{why}"),
            Err(_) => panic!("ตรวจไม่จบ"),
        }
    }
}

/// เปิดชิ้นหรือไฟล์รวมไม่ได้คือตรวจเสียงไม่ได้ ต้องบอก ไม่ใช่ผ่าน · เดิม ffprobe ตอบก้อนว่าง นับว่าไม่มีแทร็กให้ตรวจ (BUGS ข้อ 1532)
#[test]
fn sound_that_cannot_be_read_is_not_passed() {
    let room = TempDir::new("scene-paste-unread");
    let good = room.path().join("ดี.mkv");
    ffmpeg("-f lavfi -i sine=d=3 -c:a flac", &good);
    let bad = room.path().join("เสีย.mkv");
    std::fs::write(&bad, [7u8; 4096]).unwrap();
    let piece = |file: &PathBuf| Piece {
        file: file.clone(),
        seconds: 3.0,
    };
    for (second, made) in [(&bad, &good), (&good, &bad)] {
        let said = check_sound(&tools(), &[piece(&good), piece(second)], made);
        let Err(Miss::Broken(why)) = said else {
            panic!("ปล่อยทั้งที่เปิดไฟล์ไม่ได้");
        };
        assert!(why.contains("ถอดเสียงมาตรวจไม่ได้"), "{why}");
    }
}
