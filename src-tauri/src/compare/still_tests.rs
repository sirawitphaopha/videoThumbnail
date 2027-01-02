use super::*;
use crate::app::testkit::TempDir;
use crate::compare::testkit::{film, with_tool};
use crate::scene::testkit::{X264, frame_in, numbered};

const PLAIN: &str = "setsar=1,format=rgb24";
const MPEG2: &str = "-c:v mpeg2video -q:v 1 -g 12 -bf 2";

fn number_at(film: &Film, at: f64) -> u32 {
    let still = with_tool(|tool| take(tool, film, at, PLAIN)).unwrap();
    frame_in(&still.png)
}

/// เลขที่เผาในภาพต้องเป็นเฟรมที่ขอ ทุกชนิดไฟล์ ทั้งต้นไฟล์ ข้างคีย์เฟรม และเฟรมสุดท้าย
#[test]
fn every_kind_of_film_gives_the_frame_asked_for() {
    let dir = TempDir::new("cmp-still");
    let late = format!("{X264} -output_ts_offset 5");
    let films: [(&str, &str); 6] = [
        ("ปกติ.mkv", X264),
        ("ปกติ.mp4", X264),
        ("สาย.ts", &late),
        ("แผ่น.m2ts", X264),
        ("แผ่น.mpg", MPEG2),
        ("แผ่น.vob", MPEG2),
    ];
    for (name, how) in films {
        let film = film(&numbered(dir.path(), name, "", how));
        for n in [0, 1, 23, 24, 25, 47, 60, 71] {
            let at = film.first() + f64::from(n) / 24.0;
            // หน้าจอส่งเวลาคลาดได้ไม่ถึงครึ่งเฟรมทั้งสองทาง
            for off in [-0.4, 0.0, 0.4] {
                let got = number_at(&film, (at + off / 24.0).max(0.0));
                assert_eq!(got, n, "{name} เฟรม {n} คลาด {off}");
            }
        }
    }
}

/// เลขเฟรม ชนิดเฟรม และเวลา ต้องเป็นของเฟรมที่ได้จริง
#[test]
fn number_kind_and_time_belong_to_the_picture() {
    let dir = TempDir::new("cmp-kind");
    let film = film(&numbered(dir.path(), "ปกติ.mkv", "", X264));
    let args = ["-v", "error", "-select_streams", "V:0", "-show_entries"];
    let mut args: Vec<std::ffi::OsString> = args.map(Into::into).into();
    args.extend(["frame=pict_type".into(), "-of".into(), "csv=p=0".into()]);
    args.push(film.path.clone().into());
    let tools = crate::app::testkit::tools();
    let wait = std::time::Duration::from_secs(60);
    let out = crate::app::tools::run_tool_timeout(&tools, "ffprobe", &args, wait).unwrap();
    let text = String::from_utf8_lossy(&out.stdout).to_string();
    let kinds: Vec<&str> = text
        .split_whitespace()
        .map(|k| k.trim_matches(','))
        .collect();
    assert_eq!(kinds.len(), 72);
    for n in [0usize, 5, 6, 7, 24, 50, 71] {
        let at = n as f64 / 24.0;
        let still = with_tool(|tool| take(tool, &film, at, PLAIN)).unwrap();
        assert_eq!(still.kind, kinds[n], "เฟรม {n}");
        assert_eq!(number(&film, still.at), n as u64);
        assert!((still.at - at).abs() < 0.002, "{} {at}", still.at);
    }
}

/// เวลาเดียวกันของไฟล์ที่เปลี่ยนเฟรมเรตต้องได้ภาพเดียวกัน จับคู่ด้วยเลขเฟรมแล้วผิดตั้งแต่เฟรมที่สี่
#[test]
fn another_frame_rate_gives_the_same_picture_at_the_same_time() {
    let dir = TempDir::new("cmp-rate");
    let timing = ",fps=30000/1001:round=near";
    let film = film(&numbered(dir.path(), "ทีวี.mkv", timing, X264));
    assert!((film.fps() - 29.97).abs() < 0.01);
    for n in 0..70 {
        assert_eq!(number_at(&film, f64::from(n) / 24.0), n);
    }
}

/// เฟรมเรตแปรผัน ได้ภาพที่อยู่บนจอ ณ เวลานั้นแบบเครื่องเล่น ไม่ใช่ภาพถัดไปที่เวลาใกล้กว่า (BUGS ข้อ 1530)
#[test]
fn uneven_frames_give_the_one_on_screen() {
    let dir = TempDir::new("cmp-vfr");
    // ยี่สิบสี่เฟรมแรก 24 ต่อวินาที หลังจากนั้นเฟรมละ 0.1 วินาที
    let timing = ",settb=1/1000,setpts='if(lt(N,24),N*41.667,1000+(N-24)*100)'";
    // ไม่บอกหน่วยเวลา ตัวเข้ารหัสปัดเวลาลงช่องของ 24 เฟรม
    let how = format!("{X264} -enc_time_base 1/1000");
    let film = film(&numbered(dir.path(), "แปรผัน.mkv", timing, &how));
    assert!(film.info.video.vfr);
    for (at, n) in [
        (0.0, 0),
        (0.5, 12),
        (1.0, 24),
        (1.04, 24),
        (1.06, 24),
        (1.09, 25),
        (3.0, 44),
        (3.051, 44),
        (3.09, 45),
        (5.7, 71),
    ] {
        assert_eq!(number_at(&film, at), n, "วินาทีที่ {at}");
    }
}

/// ภาพที่ค้างหลายวินาที กดดูกลางช่วงค้างต้องได้ภาพนั้น เดิมได้ภาพถัดไปหรือขึ้นว่าอยู่นอกไฟล์ (รายงานตรวจรอบ 3 ข้อ 58)
#[test]
fn a_picture_held_for_seconds_stays_until_the_next_one() {
    let dir = TempDir::new("cmp-held");
    // เฟรม 24 ขึ้นวินาทีที่ 1 ค้างถึง 7 · เฟรม 48 ขึ้นวินาทีที่ 8 ค้างถึง 30 · เฟรมสุดท้ายขึ้นวินาทีที่ 31
    let timing = ",settb=1/1000,setpts='N*41.667+if(gt(N,24),6000-41.667,0)+if(gt(N,48),22000,0)'";
    let how = format!("{X264} -enc_time_base 1/1000");
    let film = film(&numbered(dir.path(), "ค้าง.mkv", timing, &how));
    let next = 25.0 / 24.0 + 6.0 - 1.0 / 24.0;
    let after = 49.0 / 24.0 + 6.0 - 1.0 / 24.0 + 22.0;
    for (at, n) in [
        (1.5, 24),
        (4.0, 24),
        (next - 0.5, 24),
        (next, 25),
        (20.0, 48),
        (after - 0.1, 48),
        (after, 49),
    ] {
        assert_eq!(number_at(&film, at), n, "วินาทีที่ {at}");
    }
}

/// เฟรมที่ขาดกลางเรื่องแบบไฟล์อัดทีวี ภาพก่อนช่วงที่ขาดค้างอยู่จนถึงภาพถัดไป
#[test]
fn a_hole_in_the_film_holds_the_picture_before_it() {
    let dir = TempDir::new("cmp-hole");
    let timing = ",select='not(between(n,30,45))'";
    let film = film(&numbered(dir.path(), "ขาด.mkv", timing, X264));
    // เฟรม 30 ถึง 45 ไม่มี · หน้าจอส่งเวลาคลาดได้ไม่ถึงครึ่งเฟรม 45.6 จึงเป็นเฟรม 46
    assert_eq!(number_at(&film, 32.0 / 24.0), 29);
    assert_eq!(number_at(&film, 44.0 / 24.0), 29);
    assert_eq!(number_at(&film, 45.6 / 24.0), 46);
    assert_eq!(number_at(&film, 60.0 / 24.0), 60);
}

#[test]
fn time_outside_the_file_is_refused_in_thai() {
    let dir = TempDir::new("cmp-out");
    let film = film(&numbered(dir.path(), "ปกติ.mkv", "", X264));
    for at in [-1.0 / 24.0, -5.0, 3.0 + 1.0 / 24.0, 90.0] {
        let miss = with_tool(|tool| take(tool, &film, at, PLAIN)).unwrap_err();
        let Miss::Broken(why) = miss else {
            panic!("{miss:?}")
        };
        assert!(why.contains("อยู่นอกช่วงของไฟล์"), "{at} {why}");
    }
    // ก่อนเฟรมแรกไม่ถึงครึ่งเฟรมยังเป็นเฟรมแรก
    assert_eq!(number_at(&film, -0.4 / 24.0), 0);
}

#[test]
fn opening_lands_between_frames() {
    let times = [0.0, 0.5, 1.0, 3.0];
    let beat = 0.5;
    let open = |at| opening(&times, at, beat, 0.0);
    assert_eq!(open(0.9), Some(0.25));
    assert_eq!(open(0.99), Some(0.75));
    // เฟรมที่ค้างนานเปิดก่อนไม่เกินครึ่งเฟรม ไม่ถอยไปถึงครึ่งทางของช่องว่างยาว
    assert_eq!(open(2.8), Some(0.75));
    assert_eq!(open(3.0), Some(2.75));
    assert_eq!(open(3.6), None);
    // เฟรมสุดท้ายค้างถึงจบไฟล์
    assert_eq!(opening(&times, 3.6, beat, 5.0), Some(2.75));
    assert_eq!(opening(&times, 5.1, beat, 5.0), None);
    assert_eq!(opening(&[], 1.0, beat, 5.0), None);
}
