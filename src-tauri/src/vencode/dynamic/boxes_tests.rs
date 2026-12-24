use std::path::PathBuf;

use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::testkit::{ffmpeg, frame_hashes};

/// ไฟล์พักแบบเดียวกับที่ตัวเข้ารหัสเขียน มีเฟรมอ้างไปข้างหน้า ลำดับที่เก็บจึงไม่ใช่ลำดับที่ขึ้นจอ
fn staged(dir: &TempDir, more: &str) -> PathBuf {
    let out = dir.path().join("พัก.mp4");
    ffmpeg(
        &format!(
            "-f lavfi -i testsrc2=s=320x180:r=24000/1001:d=2 -c:v libx265 -preset ultrafast \
             -x265-params log-level=error:bframes=3:b-adapt=0 {more} -tag:v hvc1 -f mp4"
        )
        .replace("  ", " "),
        &[],
        &out,
    );
    out
}

fn times_of(file: &std::path::Path) -> Vec<String> {
    let args =
        "-v error -select_streams V:0 -show_entries packet=pts,dts,duration,flags -of csv=p=0";
    let mut a: Vec<std::ffi::OsString> = args.split(' ').map(Into::into).collect();
    a.push(file.into());
    let out = crate::app::tools::run_tool_timeout(
        &crate::app::testkit::tools(),
        "ffprobe",
        &a,
        std::time::Duration::from_secs(100),
    )
    .unwrap();
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .map(str::to_string)
        .collect()
}

#[test]
fn a_rewritten_file_keeps_every_picture_and_every_time() {
    let dir = TempDir::new("venc-boxes");
    let from = staged(&dir, "");
    let film = Film::open(&from).unwrap();
    assert_eq!(film.length_bytes(), Some(4));
    assert_eq!(film.order.len(), 48);
    assert_ne!(
        film.order,
        (0..48).collect::<Vec<_>>(),
        "ตัวอย่างนี้ต้องมีเฟรมสลับลำดับ"
    );
    let frame = 1001.0 / 24000.0;
    for (i, at) in film.times.iter().enumerate() {
        assert!((at - i as f64 * frame).abs() < 1e-4, "{i} {at}");
    }
    let to = dir.path().join("ใหม่.mp4");
    let mut seen = vec![];
    let done = film
        .rewrite(
            &to,
            None,
            &mut |shown, old| {
                seen.push(shown);
                // ต่อท้ายด้วยข้อมูลที่ตัวถอดข้าม ขนาดของทุกเฟรมจึงเปลี่ยน
                let mut new = old.to_vec();
                new.extend([0, 0, 0, 5, 40 << 1, 1, 5, 0, 0x80]);
                new.truncate(old.len() + if shown % 2 == 0 { 9 } else { 0 });
                Ok(new)
            },
            &mut |_| true,
        )
        .unwrap();
    assert!(done);
    seen.sort_unstable();
    assert_eq!(seen, (0..48).collect::<Vec<_>>());
    assert_eq!(times_of(&to), times_of(&from));
    assert_eq!(frame_hashes(&to), frame_hashes(&from));
}

/// เฟรมเรตไม่คงที่ เวลาของแต่ละเฟรมมาจากตารางหลายแถว
#[test]
fn uneven_times_are_read_as_they_are_shown() {
    let dir = TempDir::new("venc-boxes-vfr");
    let from = staged(&dir, "-vf select='not(eq(mod(n\\,5)\\,3))' -fps_mode vfr");
    let film = Film::open(&from).unwrap();
    let kept: Vec<usize> = (0..48).filter(|n| n % 5 != 3).collect();
    assert_eq!(film.times.len(), kept.len());
    for (at, n) in film.times.iter().zip(&kept) {
        let want = *n as f64 * 1001.0 / 24000.0;
        assert!((at - want).abs() < 2e-3, "{at} {want}");
    }
}

#[test]
fn the_badge_lands_inside_the_track_and_ffprobe_sees_it() {
    let dir = TempDir::new("venc-boxes-badge");
    let film = Film::open(&staged(&dir, "")).unwrap();
    let to = dir.path().join("ป้าย.mp4");
    let dv = super::super::plan::Dovi {
        profile: 8,
        compat: 1,
        convert: false,
    };
    let badge = super::super::put::badge(dv, 3);
    film.rewrite(
        &to,
        Some(&Badge {
            boxes: &badge,
            instead: &[],
        }),
        &mut |_, old| Ok(old.to_vec()),
        &mut |_| true,
    )
    .unwrap();
    let (profile, extra, tag) = super::super::testkit::header(&to);
    assert_eq!(
        (profile.as_str(), extra, tag.as_str()),
        ("8.1", false, "hvc1")
    );
}

/// กดหยุดหรือแก้เฟรมไม่ได้ ไม่บอกว่าสำเร็จ
#[test]
fn stopping_and_failing_are_told_apart() {
    let dir = TempDir::new("venc-boxes-stop");
    let from = staged(&dir, "");
    let to = dir.path().join("a.mp4");
    let mut left = 5;
    let stopped =
        Film::open(&from)
            .unwrap()
            .rewrite(&to, None, &mut |_, old| Ok(old.to_vec()), &mut |_| {
                left -= 1;
                left > 0
            });
    assert_eq!(stopped, Ok(false));
    let to = dir.path().join("b.mp4");
    let failed = Film::open(&from).unwrap().rewrite(
        &to,
        None,
        &mut |_, _| Err("อ่านไม่ออก".into()),
        &mut |_| true,
    );
    assert_eq!(failed, Err("อ่านไม่ออก".into()));
}

#[test]
fn files_of_another_kind_are_refused_not_crashed() {
    let dir = TempDir::new("venc-boxes-odd");
    let file = dir.path().join("x.mp4");
    let real = std::fs::read(staged(&dir, "")).unwrap();
    let moov = real.windows(4).rposition(|w| w == b"moov").unwrap();
    let mut huge = real.clone();
    huge[moov - 4..moov].copy_from_slice(&[0x7f, 0xff, 0xff, 0xff]);
    let mut short = real.clone();
    short.truncate(real.len() - 200);
    let mut tables = real.clone();
    let stsz = real.windows(4).rposition(|w| w == b"stsz").unwrap();
    // บอกจำนวนเฟรมเกินที่มีในตาราง
    tables[stsz + 12..stsz + 16].copy_from_slice(&[0xff; 4]);
    // ทุกเฟรมขนาดเท่ากัน ไม่มีตารางให้เทียบจำนวน ของเดิมขอแรม 64 GB แล้วโปรแกรมดับ
    let mut same = tables.clone();
    same[stsz + 8..stsz + 12].copy_from_slice(&[0, 0, 0, 1]);
    let stsc = real.windows(4).rposition(|w| w == b"stsc").unwrap();
    let mut endless = same.clone();
    endless[stsc + 16..stsc + 20].copy_from_slice(&[0xff; 4]);
    let stts = real.windows(4).rposition(|w| w == b"stts").unwrap();
    let mut times = real.clone();
    times[stts + 12..stts + 16].copy_from_slice(&[0xff; 4]);
    for (name, data) in [
        ("ว่าง", vec![]),
        ("ข้อความ", b"not a movie at all".to_vec()),
        ("กล่องใหญ่เกินไฟล์", huge),
        ("ขาดท้าย", short),
        ("ตารางเกินจริง", tables),
        ("ขนาดเท่ากันจำนวนเกินจริง", same),
        ("ก้อนเดียวไม่รู้จบ", endless),
        ("เวลาเกินจำนวนเฟรม", times),
    ] {
        std::fs::write(&file, data).unwrap();
        assert!(Film::open(&file).is_err(), "{name}");
    }
}
