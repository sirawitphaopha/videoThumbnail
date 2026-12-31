use std::path::PathBuf;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::problems::problems;
use crate::vencode::run::encode;
use crate::vencode::spec::EncodeJob;
use crate::vencode::testkit::{ffmpeg, frame_hashes, job, listing, made, read, run};
use crate::vencode::{Ctx, Step};

/// หนังยี่สิบวินาทีที่มีเสียง ซับ และบท เฟรมหลักทุกหนึ่งวินาที
fn film(dir: &TempDir) -> PathBuf {
    let (words, chapters) = (dir.path().join("ซับ.srt"), dir.path().join("บท.txt"));
    let line = "1\n00:00:01,000 --> 00:00:19,000\nยาวทั้งเรื่อง\n";
    std::fs::write(&words, line).unwrap();
    let mark = |at: u32| format!("[CHAPTER]\nTIMEBASE=1/1\nSTART={at}\nEND={}\n", at + 10);
    let text = format!(";FFMETADATA1\n{}{}", mark(0), mark(10));
    std::fs::write(&chapters, text).unwrap();
    let film = dir.path().join("ต้น.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=640x360:r=24:d=20,noise=alls=30:allf=t -f lavfi -i sine=d=20 -i @ -i @ \
         -map 0 -map 1 -map 2 -map_metadata 3 -c:v libx264 -preset ultrafast -g 24 -b:v 8M -c:a aac",
        &[&words, &chapters],
        &film,
    );
    film
}

fn split(src: &Path, out: &TempDir, mb: u32) -> EncodeJob {
    let mut j = job(src, out.path(), "copy", "mkv");
    j.spec.split_mb = mb;
    j
}

/// ทุกไฟล์ไม่เกินที่ตั้ง ภาพทุกเฟรมเท่าไฟล์เดียว เสียงกับซับไปครบทุกไฟล์ และไม่ทับไฟล์ที่มีอยู่
#[test]
fn a_big_film_comes_out_in_pieces() {
    let dir = TempDir::new("venc-split");
    let src = film(&dir);
    let want = frame_hashes(&src);
    let out = TempDir::new("venc-split-out");
    for round in ["ต้น", "ต้น (2)"] {
        let r = run(&split(&src, &out, 10)).unwrap();
        assert!(!r.rest.is_empty(), "{r:?}");
        assert_eq!(r.frames, 480);
        let mut seen = vec![];
        for (n, (file, size)) in r.files().enumerate() {
            let name = format!("{round}-{:03}.mkv", n + 1);
            assert_eq!(file.file_name().unwrap().to_string_lossy(), name);
            assert_eq!(std::fs::metadata(file).unwrap().len(), size);
            assert!(size <= 10_000_000, "{name} {size}");
            let info = read(&file.to_string_lossy());
            assert_eq!((info.audio.len(), info.subs.len()), (1, 1), "{name}");
            seen.extend(frame_hashes(file));
        }
        assert!(seen == want, "ภาพต้องครบทุกเฟรมตามลำดับ");
    }
    let left = listing(out.path());
    assert!(left.iter().all(|f| !f.contains("partial")), "{left:?}");
}

/// ไฟล์ที่เล็กพออยู่แล้วได้ไฟล์เดียวชื่อปกติ
#[test]
fn a_small_film_stays_whole() {
    let dir = TempDir::new("venc-split-small");
    let src = film(&dir);
    let out = TempDir::new("venc-split-small-out");
    let (r, _) = made(&split(&src, &out, 500));
    assert!(r.rest.is_empty());
    assert!(r.path.ends_with("ต้น.mkv"), "{}", r.path);
    assert_eq!(r.total(), r.size);
}

#[test]
fn only_mkv_can_be_split() {
    let dir = TempDir::new("venc-split-box");
    let src = film(&dir);
    let info = read(&src.to_string_lossy());
    let blocked = |container: &str, mb: u32| {
        let mut j = split(&src, &dir, mb);
        j.spec.container = container.into();
        let all = problems(&j, &info);
        all.iter().any(|p| p.field == "splitMb" && p.block)
    };
    assert!(blocked("mp4", 700));
    assert!(blocked("mkv", 3));
    assert!(!blocked("mkv", 700));
    assert!(!blocked("mp4", 0));
}

/// มีของขวางชื่อไฟล์ที่สองอยู่ mkvmerge ล้มกลางทาง ต้องได้ไฟล์เต็ม ไม่ใช่เสียงานทั้งหมด (BUGS ข้อ 1217)
#[test]
fn a_film_that_cannot_be_split_still_comes_out() {
    let dir = TempDir::new("venc-split-long");
    let src = film(&dir);
    let out = TempDir::new("venc-split-long-out");
    let work = TempDir::new("venc-split-long-work");
    let block = |_: Step| {
        let all = listing(out.path());
        if let Some(scratch) = all.iter().find(|n| n.contains(".partial-")) {
            let _ = std::fs::create_dir(out.path().join(scratch).join("partial-cut-002.mkv"));
        }
    };
    let cx = Ctx {
        tools: &tools(),
        work: work.path(),
        user_encoders: out.path(),
        priority: "normal",
        expect: None,
        stop: &|| false,
        emit: &block,
    };
    let r = encode(&split(&src, &out, 10), &cx).unwrap();
    assert!(r.rest.is_empty() && r.size > 10_000_000, "{r:?}");
    let told = "ได้ไฟล์เต็มไฟล์เดียว ยังไม่ได้แบ่งตามขนาด เพราะ";
    assert!(r.notes.iter().any(|n| n.starts_with(told)), "{:?}", r.notes);
    assert_eq!(listing(out.path()), ["ต้น.mkv"]);
}

/// ตั้งชื่อไฟล์ที่สองไม่ได้ ไฟล์แรกที่ตั้งไปแล้วต้องไม่ค้างเป็นเรื่องที่มีไม่ครบ
#[test]
fn a_name_that_fails_leaves_nothing_half_done() {
    let dir = TempDir::new("venc-split-name");
    let first = dir.path().join("หนึ่ง");
    std::fs::write(&first, "ก").unwrap();
    let files = [first, dir.path().join("ไม่มีไฟล์นี้")];
    let out = TempDir::new("venc-split-name-out");
    assert!(settle(&files, out.path(), "หนัง", "mkv").is_err());
    assert!(listing(out.path()).is_empty() && files[0].exists());
}
