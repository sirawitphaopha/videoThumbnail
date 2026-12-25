use super::super::EncodeState;
use super::super::testkit::*;
use super::*;
use crate::scene::SceneJob;
use crate::scene::coded::{JoinJob, Part};
use crate::vencode::spec::{EncodeResult, MadeFile};

fn pair(from: &str, to: &str) -> Pair {
    (from.into(), to.into())
}

/// เปลี่ยนชื่อเรื่องที่รออยู่ เรื่องตามไปและอ่านไฟล์ใหม่ เรื่องอื่นไม่ถูกแตะ
#[test]
fn a_waiting_film_follows_its_file() {
    let b = bench("venc-q-follow");
    let ids = b.add(&["a", "b"]);
    b.queue
        .record(|g| g.items[0].movie = Some("เลขเดิม".into()))
        .unwrap();
    let other = b.item(&ids[1]);
    let to = "D:\\หนัง\\ใหม่.mkv";
    b.queue.follow(&[pair("d:/หนัง/A.MKV", to)]).unwrap();
    b.until("อ่านไฟล์ใหม่", |q| {
        !q.items[0].unread()
    });
    let film = b.item(&ids[0]);
    assert_eq!((film.job.src.as_str(), film.title.as_str()), (to, "ใหม่"));
    assert_eq!(
        film.movie,
        Some(id_of(Path::new(to))),
        "ห่อใหม่แล้วเลขเรื่องเปลี่ยน"
    );
    assert_eq!(b.item(&ids[1]), other);
    assert_eq!(b.saved()["items"][0]["job"]["src"], to, "ปิดโปรแกรมแล้วยังจำ");
}

/// เรื่องที่รวมหลายฉากใช้หนังหลายไฟล์ เรื่องที่เสร็จแล้วจำไฟล์ที่ได้ ทุกไฟล์ตามไปครบ
#[test]
fn every_remembered_file_follows() {
    let b = bench("venc-q-follow-all");
    let id = &b.add(&["a"])[0];
    let part = |src: &str| Part {
        src: src.into(),
        ..Part::default()
    };
    b.queue
        .record(|g| {
            let item = &mut g.items[0];
            item.title = "ชื่อที่ตั้งเอง".into();
            item.state = EncodeState::Done;
            item.job.scene = Some(SceneJob::Join(JoinJob {
                parts: vec![part("D:\\หนัง\\a.mkv"), part("D:\\หนัง\\ค.mp4")],
                ..JoinJob::default()
            }));
            item.result = Some(EncodeResult {
                path: "D:\\ได้\\1.mkv".into(),
                rest: vec![MadeFile {
                    path: "D:\\ได้\\2.mkv".into(),
                    size: 5,
                }],
                ..EncodeResult::default()
            });
        })
        .unwrap();
    let moves = [
        pair("D:\\หนัง\\ค.mp4", "D:\\หนัง\\ค.mkv"),
        pair("D:\\หนัง\\ค.mkv", "D:\\หนัง\\ง.mkv"),
        pair("D:\\ได้\\1.mkv", "D:\\ได้\\หนึ่ง.mkv"),
        pair("D:\\ได้\\2.mkv", "D:\\ได้\\สอง.mkv"),
    ];
    b.queue.follow(&moves).unwrap();
    let film = b.item(id);
    let reads: Vec<_> = film.job.reads().collect();
    assert_eq!(
        reads,
        ["D:\\หนัง\\a.mkv", "D:\\หนัง\\a.mkv", "D:\\หนัง\\ง.mkv"]
    );
    let made = film.result.as_ref().unwrap();
    let made: Vec<_> = made
        .files()
        .map(|(path, _)| path.to_string_lossy())
        .collect();
    assert_eq!(made, ["D:\\ได้\\หนึ่ง.mkv", "D:\\ได้\\สอง.mkv"]);
    assert_eq!(film.title, "ชื่อที่ตั้งเอง");
}

/// ใส่โปสเตอร์ในไฟล์ที่แปลงแล้ว ขนาดเปลี่ยน ไฟล์อื่นขนาดเดิม
#[test]
fn a_finished_file_edited_by_the_program_has_its_new_size() {
    let b = bench("venc-q-resized");
    let ids = b.add(&["a", "b"]);
    b.queue
        .record(|g| {
            for (n, item) in g.items.iter_mut().enumerate() {
                item.state = EncodeState::Done;
                item.result = Some(EncodeResult {
                    path: format!("D:\\ได้\\{n}.mkv"),
                    size: 100,
                    ..EncodeResult::default()
                });
            }
        })
        .unwrap();
    b.queue.resized("d:/ได้/0.MKV", 175).unwrap();
    let sizes: Vec<_> = ids
        .iter()
        .map(|id| b.item(id).result.unwrap().size)
        .collect();
    assert_eq!(sizes, [175, 100]);
}
