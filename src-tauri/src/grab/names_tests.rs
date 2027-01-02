//! เทสชื่อหนังซ้ำ เปลี่ยนชื่อภาพเฟรมตามชื่อหนัง และชื่อไฟล์ภาพพร้อมซับ (BUGS ข้อ 170.5 ① ②) · ไม่ใช้ ffmpeg รันได้ทุกเครื่อง
use super::*;
use crate::grab::save::{SubMark, out_ext, pick_tag, same_ext, sub_lang};

fn tmp(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("grab-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}

/// ย้ายแบบไม่ทับ (แทน move_no_replace ของ Windows ในเทส)
fn mv(a: &Path, b: &Path) -> Result<(), String> {
    if b.exists() && !calc::same_path(a, b) {
        return Err("มีอยู่แล้ว".into());
    }
    std::fs::rename(a, b).map_err(|e| e.to_string())
}

#[test]
fn clash_same_folder_other_extension() {
    // สร้างที่อยู่ด้วย join ให้เทสถูกทั้งบน Windows และเครื่องอื่น
    let p = |parts: &[&str]| {
        parts
            .iter()
            .fold(PathBuf::new(), |a, x| a.join(x))
            .to_string_lossy()
            .to_string()
    };
    let a = p(&["D:", "หนัง", "Movie.mkv"]);
    let (mp4, two, other) = (
        p(&["D:", "หนัง", "Movie.mp4"]),
        p(&["D:", "หนัง", "Movie 2.mkv"]),
        p(&["E:", "อื่น", "Movie.mkv"]),
    );
    let all = [a.as_str(), mp4.as_str(), two.as_str(), other.as_str()];
    // ข้างไฟล์หนัง ชนเฉพาะเรื่องที่อยู่โฟลเดอร์เดียวกัน
    assert_eq!(clashes(Path::new(&a), all, None), vec![mp4.clone()]);
    // ตั้งให้เก็บไว้ที่เดียว ชื่อเดียวกันคนละโฟลเดอร์ก็ชน
    let f = p(&["F:", "ภาพ"]);
    assert_eq!(
        clashes(Path::new(&a), all, Some(Path::new(&f))),
        vec![mp4.clone(), other.clone()]
    );
    // ตัวพิมพ์ต่างกันก็ชน (Windows ถือเป็นโฟลเดอร์เดียวกัน) · ตัวมันเองไม่นับ
    let low = p(&["d:", "หนัง", "movie.avi"]);
    assert_eq!(
        clashes(Path::new(&a), [a.as_str(), low.as_str()], None),
        vec![low.clone()]
    );
    assert!(clashes(Path::new(&a), [a.as_str(), two.as_str()], None).is_empty());
}

#[test]
fn rename_moves_folder_and_files() {
    let d = tmp("ren1");
    let fr = d.join("หนัง frames");
    std::fs::create_dir_all(&fr).unwrap();
    for n in [
        calc::frame_name("หนัง", 5005, 120, "", "png"),
        calc::frame_name("หนัง", 5005, 120, "sub tha", "png"),
        "อื่น.txt".into(),
        calc::frame_name("หนัง 2", 0, 3, "", "png"),
    ] {
        std::fs::write(fr.join(n), b"x").unwrap();
    }
    let r = rename_frames(&d.join("หนัง.mkv"), &d.join("ดาว.mkv"), None, &mv).unwrap();
    let nd = d.join("ดาว frames");
    assert!(!fr.exists() && nd.is_dir(), "ย้ายทั้งโฟลเดอร์");
    let mut names: Vec<String> = std::fs::read_dir(&nd)
        .unwrap()
        .flatten()
        .map(|e| e.file_name().to_string_lossy().to_string())
        .collect();
    names.sort();
    assert_eq!(
        names,
        vec![
            "ดาว 00-00-05.005 frame 120 sub tha.png",
            "ดาว 00-00-05.005 frame 120.png",
            "หนัง 2 00-00-00.000 frame 3.png",
            "อื่น.txt"
        ]
    );
    assert_eq!(r.moved.len(), 2);
    assert!(r.kept.is_empty());
    // รายการที่จดไว้ตามไปด้วย
    let mut saved = vec![SavedFrame {
        n: 120,
        path: fr
            .join(calc::frame_name("หนัง", 5005, 120, "", "png"))
            .to_string_lossy()
            .to_string(),
        ..Default::default()
    }];
    remap_saved(&mut saved, &r.moved);
    assert_eq!(
        saved[0].path,
        nd.join("ดาว 00-00-05.005 frame 120.png").to_string_lossy()
    );
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn rename_into_existing_folder_never_overwrites() {
    let d = tmp("ren2");
    let (fr, nd) = (d.join("หนัง frames"), d.join("ดาว frames"));
    std::fs::create_dir_all(&fr).unwrap();
    std::fs::create_dir_all(&nd).unwrap();
    std::fs::write(
        fr.join(calc::frame_name("หนัง", 5005, 120, "", "png")),
        b"old",
    )
    .unwrap();
    std::fs::write(
        fr.join(calc::frame_name("หนัง", 9009, 216, "", "png")),
        b"old",
    )
    .unwrap();
    std::fs::write(
        nd.join(calc::frame_name("ดาว", 5005, 120, "", "png")),
        b"keep",
    )
    .unwrap();
    let r = rename_frames(&d.join("หนัง.mkv"), &d.join("ดาว.mkv"), None, &mv).unwrap();
    assert_eq!(
        std::fs::read(nd.join(calc::frame_name("ดาว", 5005, 120, "", "png"))).unwrap(),
        b"keep",
        "ไม่ทับไฟล์ที่มีอยู่"
    );
    assert!(
        nd.join(calc::frame_name("ดาว", 9009, 216, "", "png"))
            .is_file()
    );
    assert_eq!(r.moved.len(), 1);
    assert_eq!(r.kept.len(), 1);
    assert!(
        fr.join(calc::frame_name("หนัง", 5005, 120, "", "png"))
            .is_file(),
        "ไฟล์ที่ชนคงอยู่ที่เดิม โฟลเดอร์เดิมไม่ถูกลบ"
    );
    // ไม่มีโฟลเดอร์ภาพเฟรม ไม่ทำอะไร
    let r = rename_frames(&d.join("ไม่มี.mkv"), &d.join("ใหม่.mkv"), None, &mv).unwrap();
    assert_eq!(r, FramesRenamed::default());
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn sub_tags_in_file_name() {
    assert_eq!(
        calc::frame_name("Movie", 4_990_417, 119_583, "sub tha", "png"),
        "Movie 01-23-10.417 frame 119583 sub tha.png"
    );
    for (name, want) in [
        (
            "Movie 01-23-10.417 frame 119583 sub tha.png",
            Some((119_583, "sub tha")),
        ),
        ("Movie 00-00-01.000 frame 24 sub.png", Some((24, "sub"))),
        (
            "Movie 00-00-01.000 frame 24 sub jpn (2).heic",
            Some((24, "sub jpn (2)")),
        ),
        ("Movie 00-00-01.000 frame 24.png", Some((24, ""))),
        ("Movie 00-00-01.000 frame 24 sub th.png", None),
        ("Movie 00-00-01.000 frame 24 sub tha (1).png", None),
        ("Movie 00-00-01.000 frame 24 extra.png", None),
    ] {
        assert_eq!(
            calc::parse_frame_tag(name),
            want.map(|(n, t)| (n, t.to_string())),
            "{name}"
        );
    }
    assert_eq!(
        calc::parse_frame_of("Movie", "Movie 00-00-01.000 frame 24 sub tha.png"),
        Some(24)
    );
    assert_eq!(calc::sub_tag("tha", 1), "sub tha");
    assert_eq!(calc::sub_tag("", 3), "sub (3)");
}

#[test]
fn sub_lang_from_track_or_file() {
    let m = |key: &str, lang: &str, path: &str| SubMark {
        key: key.into(),
        lang: lang.into(),
        path: path.into(),
    };
    assert_eq!(sub_lang(&m("f:3", "tha", "")), "tha");
    assert_eq!(sub_lang(&m("f:3", "JPN", "")), "jpn");
    assert_eq!(sub_lang(&m("f:3", "und", "")), "");
    assert_eq!(sub_lang(&m("p:x", "", "D:\\หนัง\\Movie.th.ass")), "tha");
    assert_eq!(sub_lang(&m("p:x", "", "D:\\หนัง\\Movie ซับไทย.srt")), "tha");
    assert_eq!(sub_lang(&m("p:x", "", "D:\\หนัง\\Movie.srt")), "");
}

#[test]
fn pick_tag_separates_tracks() {
    let f = |n: u32, t: &str| (n, t.to_string(), format!("D:\\f\\{n} {t}.png"));
    let rec = |n: u32, t: &str, track: &str| SavedFrame {
        n,
        tag: t.into(),
        track: track.into(),
        path: format!("D:\\f\\{n} {t}.png"),
        ..SavedFrame::default()
    };
    // ภาพไม่มีซับ มีแล้วไม่บันทึกซ้ำ ไม่ไล่ (2)
    assert_eq!(
        pick_tag(5, None, "", &[f(5, "")], &[]),
        Err("D:\\f\\5 .png".into())
    );
    assert_eq!(
        pick_tag(5, None, "", &[f(5, "sub tha")], &[]),
        Ok(String::new()),
        "มีแค่ภาพพร้อมซับ ภาพไม่มีซับยังบันทึกได้"
    );
    // ภาพพร้อมซับ ภาษาแรกได้ sub tha
    assert_eq!(
        pick_tag(5, Some("tha"), "f:3", &[f(5, "")], &[]),
        Ok("sub tha".into())
    );
    // แทร็กเดิมบันทึกแล้ว บอกว่ามีแล้ว · แทร็กอื่นภาษาเดียวกันได้ (2) แล้ว (3)
    let found = [f(5, "sub tha")];
    assert!(pick_tag(5, Some("tha"), "f:3", &found, &[rec(5, "sub tha", "f:3")]).is_err());
    assert_eq!(
        pick_tag(5, Some("tha"), "f:4", &found, &[rec(5, "sub tha", "f:3")]),
        Ok("sub tha (2)".into())
    );
    let found = [f(5, "sub tha"), f(5, "sub tha (2)")];
    let recs = [rec(5, "sub tha", "f:3"), rec(5, "sub tha (2)", "f:4")];
    assert_eq!(
        pick_tag(5, Some("tha"), "p:D:\\x.th.ass", &found, &recs),
        Ok("sub tha (3)".into())
    );
    assert!(pick_tag(5, Some("tha"), "f:4", &found, &recs).is_err());
    // ไฟล์ที่ไม่ได้จดว่าแทร็กไหน นับว่าแทร็กนี้ ไม่บันทึกซ้ำ
    assert!(pick_tag(5, Some("tha"), "f:9", &[f(5, "sub tha")], &[]).is_err());
    // ไม่รู้ภาษา
    assert_eq!(pick_tag(5, Some(""), "f:3", &[], &[]), Ok("sub".into()));
}

#[test]
fn saved_list_counts_each_variant() {
    let mut s = vec![];
    record_saved_t(&mut s);
    assert_eq!(
        s.iter().map(|x| (x.n, x.tag.as_str())).collect::<Vec<_>>(),
        vec![(5, ""), (5, "sub tha"), (7, "")]
    );
    let found = vec![
        (5u32, String::new(), "D:\\x\\5.png".to_string()),
        (
            5u32,
            "sub tha".to_string(),
            "D:\\x\\5 sub tha.png".to_string(),
        ),
    ];
    let m = crate::grab::merge_saved(&s, &found);
    assert_eq!(
        m.iter()
            .map(|o| (o.n, o.tag.as_str(), o.exists))
            .collect::<Vec<_>>(),
        vec![(5, "", true), (5, "sub tha", true), (7, "", false)]
    );
    // คลังเก่าไม่มีช่อง tag track อ่านได้ และเรื่องที่ไม่มีซับไม่เขียนสองช่องนี้
    let old: SavedFrame = serde_json::from_str(r#"{"n":3,"path":"D:\\a.png"}"#).unwrap();
    assert!(old.tag.is_empty() && old.track.is_empty());
    assert_eq!(
        serde_json::to_string(&old).unwrap(),
        r#"{"n":3,"path":"D:\\a.png"}"#
    );
}

fn record_saved_t(s: &mut Vec<SavedFrame>) {
    crate::grab::record_saved(s, 7, "", "", "D:\\x\\7.png", 1);
    crate::grab::record_saved(s, 5, "sub tha", "f:3", "D:\\x\\5 sub tha.png", 1);
    crate::grab::record_saved(s, 5, "", "", "D:\\x\\5.png", 1);
    crate::grab::record_saved(s, 5, "", "", "D:\\x\\5.png", 1);
}

/// บันทึกเฟรมที่มี PNG แล้วซ้ำเป็น JPG ได้ · ชนิดเดียวกันยังไม่บันทึกซ้ำ (AUDIT-2026-12-12 ข้อ 20 · BUGS ข้อ 443.4)
#[test]
fn save_again_as_other_format() {
    let found = vec![(5, String::new(), "D:\\f\\5 .png".to_string())];
    assert_eq!(
        pick_tag(
            5,
            None,
            "",
            &same_ext(&found, out_ext("jpg", false, true)),
            &[]
        ),
        Ok(String::new()),
        "เป็น JPG ได้"
    );
    assert!(
        pick_tag(
            5,
            None,
            "",
            &same_ext(&found, out_ext("png", false, true)),
            &[]
        )
        .is_err(),
        "PNG ซ้ำไม่ได้"
    );
    assert_eq!(
        (out_ext("tiff", false, true), out_ext("png", true, false)),
        ("tif", "heic")
    );
    // หนัง 10 บิตหรือ HDR ตั้งเป็น PNG และเปิด PNG 16 บิต ได้ PNG ชนิดอื่นยังเป็น HEIC (BUGS ข้อ 482.9)
    assert_eq!(
        (out_ext("png", true, true), out_ext("jpg", true, true)),
        ("png", "heic")
    );
}

/// หนังชื่อยาว ชื่อเป็นทั้งโฟลเดอร์และชื่อไฟล์ (BUGS ข้อ 1377)
#[test]
fn frames_of_a_long_film_fit_windows_and_are_still_its_own() {
    let d = tmp("long");
    let name = format!("ABC-123 {}", "It Is A Very Long Title ".repeat(5));
    let name = name.trim();
    let dir = calc::save_dir(&d.join(format!("{name}.ts")), None);
    std::fs::create_dir_all(&dir).unwrap();
    let short = calc::frame_stem(&dir, name);
    assert!(short.len() < name.len() && name.starts_with(&short));
    let new = dir.join(calc::frame_name(
        &short,
        5005,
        1_195_830,
        "sub tha (12)",
        "heic",
    ));
    assert!(new.to_string_lossy().encode_utf16().count() <= 259);
    std::fs::write(&new, b"x").unwrap();
    // บันทึกไว้ก่อนมีการย่อ ขึ้นต้นด้วยชื่อเต็ม
    std::fs::write(dir.join(calc::frame_name(name, 0, 7, "", "png")), b"y").unwrap();
    let mut found: Vec<u32> = crate::grab::found_in(&dir, name)
        .iter()
        .map(|x| x.0)
        .collect();
    found.sort_unstable();
    assert_eq!(found, [7, 1_195_830]);
    let moved = rename_frames(&d.join(format!("{name}.ts")), &d.join("ดาว.ts"), None, &mv).unwrap();
    assert_eq!((moved.moved.len(), moved.kept.len()), (2, 0));
    assert_eq!(crate::grab::found_in(&d.join("ดาว frames"), "ดาว").len(), 2);
    std::fs::remove_dir_all(&d).unwrap();
}

/// ตั้งโฟลเดอร์ภาพเคลื่อนไหวแยกไว้ ต้องได้ตามชื่อหนังทั้งสองที่ ตั้งที่เดียวกันไม่ทำซ้ำ (BUGS ข้อ 1534)
#[test]
fn moving_pictures_kept_apart_follow_too() {
    let mut set = Settings::default();
    let frames = set.frame_img.folder();
    assert_eq!(folders_of(&set), std::slice::from_ref(&frames));
    set.anim.dir = "E:\\GIF".into();
    assert_eq!(folders_of(&set), [frames, Some("E:\\GIF".into())]);
    let d = tmp("apart");
    let (old, new) = (d.join("เก่า.mkv"), d.join("ใหม่.mkv"));
    let home = d.join("GIF");
    let was = calc::save_dir(&old, Some(&home));
    std::fs::create_dir_all(&was).unwrap();
    std::fs::write(was.join("ช็อตเด็ด.gif"), b"x").unwrap();
    let done = rename_frames(&old, &new, Some(&home), &mv).unwrap();
    assert!(
        calc::save_dir(&new, Some(&home))
            .join("ช็อตเด็ด.gif")
            .is_file()
    );
    assert_eq!(done.moved.len(), 1);
    let _ = std::fs::remove_dir_all(&d);
}
