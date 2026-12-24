use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::numbered;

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
