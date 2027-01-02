//! เทสของ long_path.rs
use super::*;
use crate::app::tools::{run_tool, tool_succeeded};
use std::path::PathBuf;

/// ที่อยู่ยาวได้คำนำหน้า สั้นไม่แตะ เติมแล้วไม่เติมซ้ำ ไดรฟ์เครือข่ายใช้แบบ UNC (BUGS ข้อ 704 · 856)
#[test]
fn long_paths_get_prefix_once() {
    let long = format!(r"D:\AV\{}.mp4", "a".repeat(260));
    let fixed = format!(r"\\?\{long}");
    assert_eq!(prefixed(&long).as_deref(), Some(fixed.as_str()));
    assert_eq!(
        prefixed(&long.replace('\\', "/")).as_deref(),
        Some(fixed.as_str())
    );
    assert_eq!(prefixed(&fixed), None, "เติมแล้วไม่เติมซ้ำ");
    let share = format!(r"\\nas\หนัง\{}.mkv", "ก".repeat(250));
    assert_eq!(prefixed(&share), Some(format!(r"\\?\UNC\{}", &share[2..])));
    assert_eq!(prefixed(r"D:\หนัง\สั้น.mkv"), None);
    assert_eq!(prefixed(&format!("memory://{}", "x".repeat(400))), None);
}

/// ชื่อยาว 248 ถึง 259 ตัว mpv ตอบกลับมาแบบไม่มีคำนำหน้า ต้องยังรู้ว่าเป็นไฟล์เดียวกัน (BUGS ข้อ 1413)
#[test]
fn same_file_with_or_without_prefix() {
    for n in [200, 248, 255, 259, 262] {
        let movie = format!(r"E:\{}.ts", "ก".repeat(n - 6));
        let sent = prefixed(&movie).unwrap_or_else(|| movie.clone());
        assert!(same(&movie, &movie) && same(&sent, &movie), "ยาว {n}");
        assert!(same(&movie.replace('\\', "/"), &sent), "ยาว {n} ขีดเอียง");
    }
    let share = format!(r"\\nas\{}.mkv", "a".repeat(250));
    assert!(same(&format!(r"\\?\UNC\{}", &share[2..]), &share));
    assert!(!same(r"\\?\E:\a.ts", r"E:\b.ts"));
    assert!(!same("", r"E:\b.ts"));
}

/// ชื่อหนังยาวสุดที่ Windows ให้ตั้ง ต่อท้ายแล้วยังสร้างไฟล์ได้จริง สองเรื่องที่ต่างแค่ท้ายไม่ชนกัน (BUGS ข้อ 1413.1)
#[test]
fn names_beside_a_long_movie_can_be_created() {
    let dir = std::env::temp_dir().join(format!("ms-long-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("สร้างโฟลเดอร์");
    for n in [100, 244, 248, 252] {
        let film = |end: &str| dir.join(format!("{}{end}.ts", "ก".repeat(n - end.len())));
        let (a, b) = (film("1"), film("2"));
        for tail in [
            ".partial",
            ".mkv.partial",
            "-landscape.jpg",
            ".123456.old.jpg",
        ] {
            let made = beside(&a, tail);
            std::fs::write(&made, b"x").expect("สร้างไฟล์ข้างหนังชื่อยาว");
            assert!(made.to_string_lossy().ends_with(tail));
            assert_ne!(made, beside(&b, tail), "ยาว {n} {tail}");
        }
    }
    let short = dir.join("หนัง.ts");
    assert_eq!(beside(&short, ".partial"), dir.join("หนัง.ts.partial"));
    assert_eq!(with_tail(&short, ".nfo"), dir.join("หนัง.nfo"));
    std::fs::remove_dir_all(&dir).expect("ลบโฟลเดอร์");
}

/// flac กับ refalac เติมเฉพาะไฟล์ผล ตัวอื่นเติมทุกที่อยู่
#[test]
fn audio_tools_get_prefix_where_they_accept_it() {
    let (from, to) = (
        format!(r"D:\{}.wav", "a".repeat(260)),
        format!(r"D:\{}.flac", "b".repeat(260)),
    );
    let run = |tool: &str| audio_args(tool, &[&from, "-o", &to].map(OsString::from));
    let fixed = |p: &str| OsString::from(format!(r"\\?\{p}"));
    assert_eq!(run("flac")[0], OsString::from(&from));
    assert_eq!(run("flac")[2], fixed(&to));
    assert_eq!(run("lame")[0], fixed(&from));
}

/// ตัวแปลงเสียงจริงทุกตัวเขียนไฟล์ลงที่อยู่ยาวได้ (BUGS ข้อ 1413.1)
#[test]
fn real_encoders_write_to_a_long_path() {
    let tools = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    let room = std::env::temp_dir().join(format!("ms-enc-{}", std::process::id()));
    let deep = room.join("ก".repeat(120)).join("ข".repeat(120));
    std::fs::create_dir_all(&deep).expect("สร้างโฟลเดอร์ลึก");
    let wav = room.join("s.wav");
    let made = run_tool(
        &tools,
        "ffmpeg",
        [
            "-v", "error", "-f", "lavfi", "-i", "sine=d=1", "-ar", "48000",
        ]
        .map(OsStr::new)
        .into_iter()
        .chain([wav.as_os_str()]),
    );
    assert!(made.expect("เรียก ffmpeg").status.success());
    for (tool, ext, flag) in [
        ("flac", "flac", true),
        ("refalac64", "m4a", true),
        ("lame", "mp3", false),
        ("opusenc", "opus", false),
        ("wavpack", "wv", false),
    ] {
        let to = deep.join(format!("เสียง.{ext}"));
        let mut args = vec![wav.as_os_str()];
        if flag {
            args.push(OsStr::new("-o"));
        }
        args.push(to.as_os_str());
        let out = run_tool(&tools, tool, args).expect("เรียกตัวแปลงเสียง");
        assert!(
            to.is_file(),
            "{tool} {}",
            String::from_utf8_lossy(&out.stderr)
        );
    }
    std::fs::remove_dir_all(&room).expect("ลบโฟลเดอร์");
}

/// 🔴 ยาว 259 ตัวต้องเจอในถังขยะจริง ยาวกว่านั้น Windows ลบถาวร ต้องไม่ลบและไฟล์ยังอยู่ (BUGS ข้อ 1416)
/// ดูแค่ว่าไฟล์หายจากที่เดิมไม่พอ ลบถาวรก็หายเหมือนกัน
#[test]
fn trash_never_deletes_a_long_path_for_good() {
    let room = std::env::temp_dir().join(format!("ms-bin-{}", std::process::id()));
    std::fs::create_dir_all(&room).expect("สร้างโฟลเดอร์");
    let base = units(&room.to_string_lossy()) + 1;
    let file = |whole: usize| {
        let deep = room.join("ก".repeat(100));
        std::fs::create_dir_all(&deep).expect("สร้างโฟลเดอร์ลึก");
        let file = deep.join(format!("{}.txt", "ข".repeat(whole - base - 101 - 4)));
        assert_eq!(units(&file.to_string_lossy()), whole);
        std::fs::write(&file, b"x").expect("สร้างไฟล์");
        file
    };
    for whole in [240, 259] {
        let short = file(whole);
        crate::app::trash::real_bin(&short).expect("ส่งลงถังขยะ");
        let mut found = trash::os_limited::list().expect("อ่านถังขยะ");
        found.retain(|x| x.original_path() == short);
        assert_eq!(found.len(), 1, "ยาว {whole} ไม่อยู่ในถังขยะ");
        trash::os_limited::purge_all(found).expect("เก็บไฟล์เทสออกจากถัง");
    }
    for whole in [260, 300] {
        let long = file(whole);
        let why = crate::app::trash::to_trash(&long).unwrap_err();
        assert!(long.exists() && why.contains("ยาวเกิน"), "{whole} {why}");
    }
    std::fs::remove_dir_all(&room).expect("ลบโฟลเดอร์");
}

/// เริ่มเติมที่ 248 ตัวพอดี
#[test]
fn prefix_starts_at_the_limit() {
    let of = |n: usize| format!(r"D:\{}", "a".repeat(n - 3));
    assert_eq!(prefixed(&of(247)), None);
    assert!(prefixed(&of(248)).is_some());
}

/// mkvextract ส่งเลขแทร็กนำหน้าที่อยู่ · ข้อความยาวที่ไม่ใช่ที่อยู่ต้องไม่ถูกแก้
#[test]
fn mkv_args_with_track_number() {
    let long = format!(r"D:\{}.srt", "ก".repeat(260));
    let arg = |s: &str| mkv_arg(OsStr::new(s)).to_string_lossy().to_string();
    assert_eq!(arg(&long), format!(r"\\?\{long}"));
    assert_eq!(arg(&format!("2:{long}")), format!(r"2:\\?\{long}"));
    let title = format!("title={}", "ชื่อ".repeat(100));
    assert_eq!(arg(&title), title);
    let name = format!("0:{}", "ชื่อแทร็ก".repeat(60));
    assert_eq!(arg(&name), name);
    assert_eq!(arg("--attach-file"), "--attach-file");
}

/// ลบโฟลเดอร์ทดลองให้แม้เทสล้มกลางทาง
struct Deep(PathBuf);
impl Drop for Deep {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// เครื่องมือ MKV ตัวจริงสามตัว อ่าน เขียน แยกแทร็ก และแก้ไฟล์ที่ที่อยู่ยาวเกิน 260 ได้ (รายงานตรวจทานข้อ 26)
#[test]
fn mkv_tools_handle_long_paths() {
    let root = Deep(std::env::temp_dir().join(format!("long-path-{}", std::process::id())));
    let dir = root.0.join("ก".repeat(120)).join("ข".repeat(120));
    std::fs::create_dir_all(&dir).expect("สร้างโฟลเดอร์ลึก");
    let sub = dir.join("ซับ.srt");
    std::fs::write(&sub, "1\n00:00:00,000 --> 00:00:01,000\nสวัสดี\n").expect("เขียนซับ");
    let (film, out) = (dir.join("หนัง.mkv"), dir.join("แยก.srt"));
    assert!(film.as_os_str().to_string_lossy().encode_utf16().count() > 260);

    let tools = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    let run = |name: &str, args: &[&OsStr]| {
        let r = run_tool(&tools, name, args).expect("เปิดเครื่องมือ");
        assert!(
            tool_succeeded(name, &r.status),
            "{name} {}",
            String::from_utf8_lossy(&r.stdout)
        );
    };
    run("mkvmerge", &["-o".as_ref(), film.as_ref(), sub.as_ref()]);
    run(
        "mkvpropedit",
        &[film.as_ref(), "--set".as_ref(), "title=ก".as_ref()],
    );
    let mut track = OsString::from("0:");
    track.push(&out);
    run("mkvextract", &[film.as_ref(), "tracks".as_ref(), &track]);
    let text = std::fs::read_to_string(&out).expect("ต้องได้ซับที่แยก");
    assert!(text.contains("สวัสดี"));
}

/// ที่อยู่เดียวกันเขียนต่างกันได้ห้าแบบ · โฟลเดอร์ชื่อขึ้นต้นเหมือนกันไม่ใช่ที่เดียวกัน (BUGS ข้อ 1534)
#[test]
fn one_place_written_many_ways_is_the_same_place() {
    for other in [
        r"D:\หนัง\A",
        "D:/หนัง/A",
        r"d:\หนัง\a\",
        r"\\?\D:\หนัง\A",
        "d:/หนัง/A/",
    ] {
        assert!(same_place(r"D:\หนัง\A", other), "{other}");
    }
    assert!(!same_place(r"D:\หนัง\A", r"D:\หนัง\AB"));
    assert!(same_place(r"\\nas\หนัง", r"\\?\UNC\nas\หนัง\"));
}
