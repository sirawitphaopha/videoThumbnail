use serde_json::json;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::compare::testkit::film;
use crate::scene::testkit::{X264, numbered};

const FILM: f64 = 1.0 / 24.0;

fn encoded(src: &Path, path: &Path, cut: Option<[f64; 2]>) -> Encoded {
    let mut made = Encoded {
        src: src.to_string_lossy().into(),
        path: path.to_string_lossy().into(),
        cut,
        ..Encoded::default()
    };
    made.result.size = std::fs::metadata(path).unwrap().len();
    made
}

fn clips(src: &Path, path: &Path, from: f64) -> Scenes {
    // ช่องอื่นของ scenes.json ที่ไม่ได้ใช้ต้องไม่ทำให้อ่านไม่ได้
    serde_json::from_value(json!({
        "scenes": [
            { "id": "ก", "file": { "path": "D:\\อื่น.mkv", "size": 1 }, "from": 0.0, "to": 1.0 },
            {
                "id": "ข",
                "file": { "path": src.to_string_lossy(), "size": 5 },
                "files": [{ "path": path.to_string_lossy(), "copy": true, "from": from, "to": 9.0, "frames": [1, 2], "bytes": 0, "at": 1 }],
            },
        ],
        "lists": [],
    }))
    .unwrap()
}

fn close(got: Option<f64>, want: f64) {
    assert!(
        got.is_some_and(|g| (g - want).abs() < 0.0015),
        "{got:?} ต้องได้ {want}"
    );
}

#[test]
fn encoded_and_cut_files_know_their_place() {
    let dir = TempDir::new("cmp-known");
    let make = |name: &str, timing: &str| numbered(dir.path(), name, timing, X264);
    let trim = |n: u32| format!(",trim=start_frame={n},setpts=PTS-STARTPTS");
    let src = make("ต้นฉบับ.mkv", "");
    let whole = make("แปลง.mkv", "");
    let part = make("ช่วง.mkv", &trim(20));
    let clip = make("ฉาก.mkv", &trim(24));
    let stranger = make("อื่น.mkv", "");
    // ผู้ใช้เลือกจุดเริ่มกลางเฟรมที่ 19 ไฟล์จึงเริ่มที่เฟรม 20
    let made = [
        encoded(&src, &whole, None),
        encoded(&src, &part, Some([19.5 * FILM, 3.0])),
    ];
    let origins = Origins::of(&made, clips(&src, &clip, 1.0));
    let [src, whole, part, clip, stranger] = [src, whole, part, clip, stranger].map(|p| film(&p));
    let between = |base: &Film, film: &Film| origins.between(&tools(), base, film);
    close(between(&src, &whole), 0.0);
    close(between(&src, &part), 20.0 * FILM);
    close(between(&src, &clip), 1.0);
    // ตั้งไฟล์ที่แปลงเป็นต้นฉบับ ระยะกลับข้าง
    close(between(&part, &src), -20.0 * FILM);
    // ทำจากไฟล์เดียวกันทั้งคู่ รู้ระยะกันเองแม้ไม่ได้เปิดต้นฉบับ
    close(between(&whole, &clip), 1.0);
    assert_eq!(between(&src, &stranger), None);
    assert_eq!(between(&stranger, &whole), None);
    let kinds = [&src, &whole, &part, &clip].map(|f| origins.of_film(f).map(|o| o.kind));
    assert_eq!(
        kinds,
        [None, Some(Kind::Encoded), Some(Kind::Cut), Some(Kind::Cut)]
    );
    assert!(origins.is_source(&src) && !origins.is_source(&whole));
}

/// ไฟล์ที่รวมจากหลายฉากยังรู้ว่าแปลงเอง แต่ไม่มีระยะเดียวให้บอก ต้องหาจากภาพ
#[test]
fn a_file_of_many_scenes_has_no_single_place() {
    let dir = TempDir::new("cmp-joined");
    let src = numbered(dir.path(), "ต้นฉบับ.mkv", "", X264);
    let made = numbered(dir.path(), "รวม.mkv", "", X264);
    let whole = numbered(dir.path(), "แปลง.mkv", "", X264);
    let joined = Encoded {
        joined: true,
        ..encoded(&src, &made, None)
    };
    let origins = Origins::of(&[joined, encoded(&src, &whole, None)], Scenes::default());
    let [src, made, whole] = [src, made, whole].map(|p| film(&p));
    let between = |base: &Film, film: &Film| origins.between(&tools(), base, film);
    assert_eq!(between(&src, &made), None);
    assert_eq!(between(&made, &src), None);
    assert_eq!(between(&whole, &made), None);
    assert_eq!(origins.of_film(&made).map(|o| o.kind), Some(Kind::Encoded));
}

/// ภาพของต้นฉบับมาช้ากว่าเสียงครึ่งวินาที ไฟล์ที่แปลงเริ่มที่ศูนย์
#[test]
fn late_picture_is_counted() {
    let dir = TempDir::new("cmp-late");
    let picture = numbered(dir.path(), "ภาพ.mkv", "", X264);
    let src = dir.path().join("late.mkv");
    let from = picture.with_file_name("picture.mkv");
    std::fs::rename(&picture, &from).unwrap();
    crate::scene::testkit::ffmpeg(
        &format!(
            "-f lavfi -i sine=d=3 -itsoffset 0.5 -i {} -map 1:v -map 0:a -c:v copy -c:a aac",
            from.display()
        ),
        &src,
    );
    let made = numbered(dir.path(), "แปลง.mkv", "", X264);
    let origins = Origins::of(&[encoded(&src, &made, None)], Scenes::default());
    let (src, made) = (film(&src), film(&made));
    close(origins.between(&tools(), &src, &made), 0.5);
}

/// ชื่อเดิมแต่ไม่ใช่ไฟล์ที่แปลงไว้แล้ว
#[test]
fn another_file_with_the_same_name_is_not_ours() {
    let dir = TempDir::new("cmp-swapped");
    let src = numbered(dir.path(), "ต้นฉบับ.mkv", "", X264);
    let made = numbered(dir.path(), "แปลง.mkv", "", X264);
    let mut noted = encoded(&src, &made, None);
    noted.result.size += 1;
    let origins = Origins::of(&[noted], Scenes::default());
    assert_eq!(origins.between(&tools(), &film(&src), &film(&made)), None);
}

#[test]
fn missing_or_broken_lists_mean_unknown() {
    let dir = TempDir::new("cmp-lists");
    let (a, b) = (
        dir.path().join("encodes.json"),
        dir.path().join("scenes.json"),
    );
    assert!(Origins::read(&a, &b).0.is_empty());
    std::fs::write(&a, "เสีย").unwrap();
    std::fs::write(&b, "เสีย").unwrap();
    assert!(Origins::read(&a, &b).0.is_empty());
    assert_eq!(std::fs::read_to_string(&b).unwrap(), "เสีย");
}

/// อ่านเวลาเฟรมของต้นฉบับไม่ได้ ต้องบอกว่าไม่รู้ ไม่ใช่เดาจากเวลาที่ตั้งแล้วขึ้นว่ารู้แน่ (BUGS ข้อ 1534)
#[test]
fn a_start_that_cannot_be_read_is_not_known() {
    let dir = TempDir::new("cmp-unread");
    let src = numbered(dir.path(), "ต้นฉบับ.mkv", "", X264);
    let part = numbered(dir.path(), "ช่วง.mkv", "", X264);
    let origins = Origins::of(
        &[encoded(&src, &part, Some([19.5 * FILM, 3.0]))],
        Scenes::default(),
    );
    let [base, made] = [&src, &part].map(|p| film(p));
    std::fs::write(&src, b"lost").unwrap();
    assert_eq!(origins.between(&tools(), &base, &made), None);
}
