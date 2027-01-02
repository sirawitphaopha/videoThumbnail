//! เทสใส่โปสเตอร์กับไฟล์หนังจริงที่สร้างเอง · เปลี่ยนปกในไฟล์เดิม ห่อเป็น MKV ส่งออก MP4 (BUGS ข้อ 840.5)
//! ไฟล์แนบอื่นต้องไม่หาย ทำไม่สำเร็จไฟล์เดิมต้องเหมือนเดิมทุกไบต์
use super::precheck::{Way, chosen_problem, cover_name, mode_of, output_problem, space_need};
use super::*;
use crate::app::finish::{Output, Trouble};
use crate::app::testkit::{TempDir, attach, attached, jpg, movie, tools};
use crate::app::tools::run_tool_timeout;
use std::cell::{Cell, RefCell};
use std::fs;

const RED: [u8; 3] = [200, 20, 20];
const BLUE: [u8; 3] = [20, 20, 200];

/// โฟลเดอร์ทดลองกับรูปที่จะใส่
struct Lab {
    dir: TempDir,
    d: Dirs,
    poster: Vec<u8>,
}

/// สิ่งที่งานใส่ปกทำกับโลกข้างนอก
#[derive(Default)]
struct Seen {
    lost: RefCell<Vec<u64>>,
    bad: Cell<bool>,
    keep_fails: bool,
    stop: bool,
}

type Outcome = Result<(Counts, bool), ApplyProblem>;

impl Lab {
    fn new(poster: Vec<u8>) -> Self {
        let dir = TempDir::new("poster");
        let work = dir.path().join("งาน");
        fs::create_dir_all(&work).unwrap();
        let previews = work.clone();
        Lab {
            d: Dirs {
                tools: tools(),
                work,
                previews,
            },
            dir,
            poster,
        }
    }

    /// ทำงานใส่ปกหนึ่งรอบแบบเดียวกับ apply แต่ไม่ต้องเปิดโปรแกรม
    fn run(&self, src: &Path, output: Output, dropped: &[u64], seen: &Seen) -> (Outcome, PathBuf) {
        let mode = mode_of(output, src);
        let target = match mode {
            Way::Cover => src.to_path_buf(),
            _ => new_target(src, output, Some("ไฟล์ใหม่")).unwrap(),
        };
        let partial = PathBuf::from(format!("{}.partial", target.display()));
        let json = ffprobe_json(&self.d.tools, src).unwrap();
        let streams = streams_of(&json);
        let (land, cover_name, mime) = cover_name(&self.poster, "jpg");
        let cover_file = self.d.work.join("poster.jpg");
        fs::write(&cover_file, &self.poster).unwrap();
        let sha = crate::media::probe::hex(&Sha256::digest(&self.poster));
        let job = ApplyJob {
            d: &self.d,
            keep_old: &|_, ids, _| {
                seen.lost.borrow_mut().extend(ids);
                if seen.keep_fails {
                    Err("ดิสก์เต็ม".into())
                } else {
                    Ok(ids.len())
                }
            },
            edited_but_bad: &|| seen.bad.set(true),
            src,
            target: &target,
            partial: &partial,
            mode,
            land,
            cover_name: &cover_name,
            mime,
            cover_file: &cover_file,
            poster_sha: &sha,
            src_json: &json,
            src_streams: &streams,
            src_duration: duration_of(&json),
            untouched: "ไม่ถูกแตะ",
            check_output: true,
            drop: dropped,
            emit: &|_, _, _, _| {},
            stop: &|| seen.stop,
        };
        let mut notes = vec![];
        let r = if mode == Way::Cover {
            replace_cover(&job, &mut notes).map(|c| (c, true))
        } else {
            apply_new::make_new(&job, &mut notes).map(|made| (made.counts, made.verified))
        };
        (r, partial)
    }
}

fn counts(subs: usize) -> Counts {
    Counts {
        video: 1,
        audio: 1,
        subs,
    }
}

#[test]
fn replacing_a_cover_keeps_font_and_other_cover() {
    let lab = Lab::new(jpg(60, 90, RED));
    let m = movie(lab.dir.path(), "a.mkv");
    let (tall, wide) = (jpg(40, 60, BLUE), jpg(80, 45, BLUE));
    attach(&m, "ฟอนต์.ttf", "font/ttf", b"font bytes");
    attach(&m, "cover.jpg", "image/jpeg", &tall);
    attach(&m, "cover_land.jpg", "image/jpeg", &wide);
    let old_id = mkv_attachments(&lab.d.tools, &m)
        .unwrap()
        .iter()
        .find(|a| a.0 == "cover.jpg")
        .unwrap()
        .2;
    let seen = Seen::default();
    let (r, _) = lab.run(&m, Output::Mkv, &[], &seen);
    assert_eq!(r.unwrap().0, counts(1));
    assert_eq!(attached(&m, "cover.jpg"), Some(lab.poster.clone()));
    assert_eq!(attached(&m, "cover_land.jpg"), Some(wide), "ปกนอนเดิมยังอยู่");
    assert_eq!(
        attached(&m, "ฟอนต์.ttf"),
        Some(b"font bytes".to_vec()),
        "ฟอนต์ของซับยังอยู่"
    );
    assert_eq!(*seen.lost.borrow(), [old_id], "ส่งเฉพาะปกที่จะหายไปเก็บ");
    assert!(!seen.bad.get());
}

#[test]
fn cover_is_not_touched_when_the_old_one_cannot_be_kept() {
    let lab = Lab::new(jpg(60, 90, RED));
    let m = movie(lab.dir.path(), "a.mkv");
    attach(&m, "cover.jpg", "image/jpeg", &jpg(40, 60, BLUE));
    let before = fs::read(&m).unwrap();
    let seen = Seen {
        keep_fails: true,
        ..Default::default()
    };
    let p = lab.run(&m, Output::Mkv, &[], &seen).0.unwrap_err();
    assert_eq!(p.title, "เก็บปกเดิมไว้ก่อนไม่สำเร็จ");
    assert!(fs::read(&m).unwrap() == before, "ไฟล์หนังต้องเหมือนเดิมทุกไบต์");
}

#[test]
fn first_cover_goes_into_a_movie_without_one() {
    let lab = Lab::new(jpg(90, 50, RED));
    let m = movie(lab.dir.path(), "a.mkv");
    let seen = Seen::default();
    assert!(lab.run(&m, Output::Mkv, &[], &seen).0.is_ok());
    assert_eq!(
        attached(&m, "cover_land.jpg"),
        Some(lab.poster.clone()),
        "รูปนอนแนบเป็นปกนอน"
    );
    assert!(seen.lost.borrow().is_empty());
}

#[test]
fn stopping_before_the_check_reports_an_edited_file() {
    let lab = Lab::new(jpg(60, 90, RED));
    let m = movie(lab.dir.path(), "a.mkv");
    let seen = Seen {
        stop: true,
        ..Default::default()
    };
    let p = lab.run(&m, Output::Mkv, &[], &seen).0.unwrap_err();
    assert_eq!(p.kind, Trouble::Verify);
    assert!(seen.bad.get(), "คลังต้องรู้ว่าไฟล์เปลี่ยนแล้ว");
}

#[test]
fn wrapping_makes_an_mkv_and_leaves_the_source() {
    let lab = Lab::new(jpg(60, 90, RED));
    let m = movie(lab.dir.path(), "a.mp4");
    let before = fs::read(&m).unwrap();
    let (r, partial) = lab.run(&m, Output::Mkv, &[], &Seen::default());
    assert_eq!(r.unwrap(), (counts(1), true));
    assert_eq!(attached(&partial, "cover.jpg"), Some(lab.poster.clone()));
    assert!(fs::read(&m).unwrap() == before, "ไฟล์เดิมไม่ถูกแตะ");
}

#[test]
fn mp4_export_has_a_cover_and_drops_only_what_was_allowed() {
    let lab = Lab::new(jpg(60, 90, RED));
    let m = movie(lab.dir.path(), "a.mkv");
    let (r, partial) = lab.run(&m, Output::Mp4, &[], &Seen::default());
    assert_eq!(r.unwrap(), (counts(1), true));
    assert!(has_attached_pic(
        &ffprobe_json(&lab.d.tools, &partial).unwrap()
    ));
    let (r, _) = lab.run(&m, Output::Mp4, &[2], &Seen::default());
    assert_eq!(r.unwrap(), (counts(0), true), "ทิ้งซับตามที่อนุญาต ภาพกับเสียงยังอยู่");
}

#[test]
fn stopping_removes_the_unfinished_file() {
    let lab = Lab::new(jpg(60, 90, RED));
    let m = movie(lab.dir.path(), "a.mp4");
    let seen = Seen {
        stop: true,
        ..Default::default()
    };
    let (r, partial) = lab.run(&m, Output::Mkv, &[], &seen);
    assert_eq!(r.unwrap_err().kind, Trouble::Cancelled);
    assert!(!partial.exists());
    assert!(m.exists());
}

#[test]
fn mode_follows_output_and_source() {
    let dir = crate::app::testkit::TempDir::new("poster-mode");
    let film = |name: &str, head: &[u8]| {
        let p = dir.path().join(name);
        fs::write(&p, head).unwrap();
        p
    };
    let real = film("จริง.MKV", &[0x1A, 0x45, 0xDF, 0xA3, 0]);
    let fake = film("ข้างในเป็น MP4.mkv", b"\0\0\0\x20ftypisom");
    assert_eq!(mode_of(Output::Mkv, &real), Way::Cover);
    assert_eq!(
        mode_of(Output::Mkv, &fake),
        Way::Wrap,
        "นามสกุล mkv แต่ไม่ใช่ Matroska"
    );
    assert_eq!(mode_of(Output::Mkv, &film("หนัง.avi", b"RIFF")), Way::Wrap);
    assert_eq!(mode_of(Output::Mp4, &real), Way::Mp4);
    assert_eq!(mode_of(Output::Mp4, &fake), Way::Mp4);
}

#[test]
fn editing_in_place_needs_little_space() {
    const MB: u64 = 1024 * 1024;
    assert_eq!(space_need(Way::Cover, 9_000 * MB, MB), 18 * MB);
    assert_eq!(space_need(Way::Wrap, 9_000 * MB, MB), 9_065 * MB);
}

#[test]
fn another_image_than_the_one_on_screen_is_refused() {
    let shown = jpg(6, 9, RED);
    let sha = chosen_sha(&shown);
    assert!(chosen_problem(&shown, Some(&sha), "").is_none());
    assert!(
        chosen_problem(&shown, None, "").is_none(),
        "หน้าเก่าไม่ส่งลายนิ้วมือ"
    );
    let p = chosen_problem(&jpg(6, 9, BLUE), Some(&sha), "").unwrap();
    assert_eq!(p.title, "รูปที่จะเขียนไม่ตรงกับรูปบนจอ");
}

#[test]
fn output_never_overwrites_and_takes_any_length() {
    let d = TempDir::new("pout");
    let (src, other) = (d.path().join("a.mp4"), d.path().join("b.mkv"));
    assert!(output_problem(Way::Wrap, &src, &other, "").is_none());
    fs::write(&other, b"x").unwrap();
    assert_eq!(
        output_problem(Way::Wrap, &src, &other, "").unwrap().kind,
        Trouble::Exists
    );
    let long = Path::new("D:\\").join(format!("{}.mkv", "a".repeat(251)));
    assert!(
        output_problem(Way::Cover, &long, &long, "").is_none(),
        "แก้ในไฟล์เดิม"
    );
    assert!(
        output_problem(Way::Wrap, &src, &long, "").is_none(),
        "ชื่อยาวสุดก็ทำไฟล์ใหม่ได้ (BUGS ข้อ 1413.1)"
    );
}

#[test]
fn square_picture_is_a_tall_cover() {
    assert_eq!(
        cover_name(&jpg(5, 5, RED), "jpg"),
        (false, "cover.jpg".into(), "image/jpeg")
    );
    assert_eq!(
        cover_name(&jpg(6, 5, RED), "png"),
        (true, "cover_land.png".into(), "image/png")
    );
}

/// ส่งออก MP4 แล้วทิ้งเสียงที่ยาวกว่าภาพ ไฟล์ใหม่สั้นลงเป็นเรื่องถูก (BUGS ข้อ 1526)
#[test]
fn dropping_the_longest_track_is_not_a_failure() {
    let lab = Lab::new(jpg(60, 90, RED));
    let m = lab.dir.path().join("ยาว.mkv");
    let mut args: Vec<OsString> = "-nostdin -v error -y -f lavfi -i testsrc2=s=64x48:r=25:d=2 -f lavfi -i sine=f=440:d=2 -f lavfi -i sine=f=880:d=5 -map 0:v -map 1:a -map 2:a -c:v libx264 -c:a aac"
        .split(' ')
        .map(Into::into)
        .collect();
    args.push(m.clone().into());
    let made = run_tool_timeout(&lab.d.tools, "ffmpeg", &args, Duration::from_secs(60)).unwrap();
    assert!(tool_succeeded("ffmpeg", &made.status));
    let (r, _) = lab.run(&m, Output::Mp4, &[2], &Seen::default());
    assert_eq!(r.unwrap(), (counts(0), true));
}
