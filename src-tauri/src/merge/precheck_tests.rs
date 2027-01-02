//! เทสตัวเช็กก่อนรวมไฟล์ (BUGS ข้อ 840.5)
use super::*;
use crate::app::finish::Trouble;
use crate::app::long_path::with_tail;
use crate::app::testkit::TempDir;

const MB: u64 = 1024 * 1024;

fn track(kind: &str, codec: &str, mp4: &str) -> Track {
    Track {
        kind: kind.into(),
        codec: codec.into(),
        mp4: mp4.into(),
        ff: Some(0),
        keep: true,
        in_movie: true,
        ..Default::default()
    }
}

fn req(movie: &Path, mut tracks: Vec<Track>) -> MergeReq {
    for t in tracks.iter_mut().filter(|t| t.in_movie) {
        t.src = movie.to_string_lossy().to_string();
    }
    MergeReq {
        movie: movie.to_string_lossy().to_string(),
        tracks,
        covers: CoverPlan::default(),
        output: Output::Mkv,
        original: Original::Keep,
        check_source: false,
        check_output: true,
        fonts: vec![],
        chapters: None,
    }
}

fn added(file: &Path, kind: &str) -> Track {
    Track {
        src: file.to_string_lossy().to_string(),
        in_movie: false,
        ..track(kind, "aac", "ok")
    }
}

#[test]
fn new_file_must_have_a_picture() {
    let m = Path::new("D:\\หนัง\\a.mkv");
    let mut v = track("video", "h264", "ok");
    assert!(tracks_ready(&req(m, vec![v.clone()]), "").is_ok());
    v.keep = false;
    let p = tracks_ready(&req(m, vec![v, track("audio", "aac", "ok")]), "").unwrap_err();
    assert_eq!(p.title, "ไฟล์ใหม่ต้องมีภาพ");
}

#[test]
fn added_file_that_is_gone_is_named() {
    let d = TempDir::new("mpre");
    let (m, a) = (d.path().join("a.mkv"), d.path().join("เสียง.aac"));
    let r = req(&m, vec![track("video", "h264", "ok"), added(&a, "audio")]);
    let p = tracks_ready(&r, "").unwrap_err();
    assert_eq!(p.title, "หาไฟล์ที่เพิ่มไม่เจอ");
    assert_eq!(p.detail[0], a.to_string_lossy());
    std::fs::write(&a, b"x").unwrap();
    assert!(tracks_ready(&r, "").is_ok());
}

#[test]
fn mp4_counts_only_kept_tracks_that_do_not_fit() {
    let ok = track("video", "h264", "ok");
    let pgs = Track {
        why: Some("ซับรูปใส่ไม่ได้".into()),
        ..track("subtitle", "hdmv_pgs_subtitle", "no")
    };
    let dropped = Track {
        keep: false,
        ..pgs.clone()
    };
    assert!(mp4_ready(&[ok.clone(), dropped], "").is_ok());
    let p = mp4_ready(&[ok, pgs], "ไม่ถูกแตะ").unwrap_err();
    assert_eq!(p.title, "มีแทร็กที่ใส่ใน MP4 ไม่ได้ 1 อัน");
    assert!(p.detail[0].ends_with("ซับรูปใส่ไม่ได้"), "{p:?}");
    assert_eq!(p.detail[1], "ไม่ถูกแตะ");
}

#[test]
fn target_keeps_folder_and_stem() {
    let src = Path::new("D:\\หนัง\\ชื่อ.มีจุด.avi");
    assert_eq!(
        with_tail(src, Output::Mkv.tail()),
        Path::new("D:\\หนัง\\ชื่อ.มีจุด.mkv")
    );
    assert_eq!(
        with_tail(src, Output::Mp4.tail()),
        Path::new("D:\\หนัง\\ชื่อ.มีจุด.mp4")
    );
}

#[test]
fn other_movie_with_the_same_name_is_not_overwritten() {
    let d = TempDir::new("mpre");
    let (src, other) = (d.path().join("a.avi"), d.path().join("a.mkv"));
    assert!(target_ready(&src, &other, "").is_ok(), "ยังไม่มีไฟล์ปลายทาง");
    std::fs::write(&other, b"x").unwrap();
    assert_eq!(
        target_ready(&src, &other, "").unwrap_err().kind,
        Trouble::Exists
    );
    let same = d.path().join("A.MKV");
    assert!(
        target_ready(&same, &other, "").is_ok(),
        "ไฟล์เดียวกันต่างแค่ตัวพิมพ์"
    );
}

#[test]
fn longest_names_are_accepted() {
    let d = Path::new("D:\\");
    // เดิมปฏิเสธที่ 252 ตัวเพราะเผื่อ .partial (BUGS ข้อ 1413.1)
    let long = d.join(format!("{}.mkv", "a".repeat(251)));
    assert!(target_ready(d, &long, "").is_ok());
}

#[test]
fn space_adds_every_input() {
    let d = TempDir::new("mpre");
    let (a, f) = (d.path().join("เสียง.aac"), d.path().join("ฟอนต์.ttf"));
    std::fs::write(&a, vec![0; 1000]).unwrap();
    std::fs::write(&f, vec![0; 200]).unwrap();
    let mut r = req(
        &d.path().join("a.mkv"),
        vec![track("video", "h264", "ok"), added(&a, "audio")],
    );
    r.fonts = vec![f.to_string_lossy().to_string()];
    let s = Space::of(&r, 50_000, 30);
    assert_eq!(
        s,
        Space {
            movie: 50_000 + 1000 + 30 + 200 + SPARE,
            conv: 0
        }
    );
    r.tracks[1].convert = Some(crate::audio::encode::EncodeSpec {
        codec: "flac".into(),
        ..Default::default()
    });
    r.tracks[1].conv_est = Some(7000);
    r.tracks[1].duration = Some(10.0);
    assert_eq!(Space::of(&r, 50_000, 30).conv, 7000);
    r.tracks[1].keep = false;
    assert_eq!(
        Space::of(&r, 50_000, 30).conv,
        0,
        "แทร็กที่เอาออกไม่คิดเสียงที่แปลง"
    );
}

#[test]
fn converted_audio_on_the_same_drive_counts_twice() {
    let s = Space {
        movie: 500 * MB,
        conv: 100 * MB,
    };
    let ask = |drive: &str, movie_free: u64, work_free: u64| {
        s.conv_ready(("D", movie_free * MB), (drive, work_free * MB), "")
    };
    assert!(ask("D", 600, 600).is_ok());
    assert!(
        ask("D", 599, 599).is_err(),
        "ไดรฟ์เดียวกันต้องมีที่ให้ทั้งไฟล์ใหม่และเสียงที่แปลง"
    );
    assert!(ask("C", 500, 164).is_ok());
    let p = ask("C", 500, 163).unwrap_err();
    assert!(p.title.contains("ไดรฟ์ C ไม่พอสำหรับไฟล์เสียงที่แปลง"), "{p:?}");
    let none = Space {
        movie: 500 * MB,
        conv: 0,
    };
    assert!(
        none.conv_ready(("D", 0), ("C", 0), "").is_ok(),
        "ไม่ได้แปลงเสียง ไม่ต้องใช้ที่ชั่วคราว"
    );
}
