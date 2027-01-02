//! เทสของ store.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;
use std::fs;

fn tmp_dir(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-ทดสอบ-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).unwrap();
    d
}

#[test]
fn new_install_uses_defaults_and_saves() {
    let d = tmp_dir("ใหม่");
    let p = d.join("settings.json");
    let st = SettingsStore::load(p.clone());
    assert_eq!(st.loaded_from, LoadedFrom::New);
    assert_eq!(*st.current.lock().unwrap(), Settings::default());
    st.save(&Settings::default()).unwrap();
    assert!(p.exists());
    assert_eq!(SettingsStore::load(p).loaded_from, LoadedFrom::File);
}

#[test]
fn half_written_file_falls_back_to_backup() {
    let d = tmp_dir("เสีย");
    let p = d.join("settings.json");
    let st = SettingsStore::load(p.clone());
    let mut s = Settings {
        jpg_quality: 75,
        ..Settings::default()
    };
    st.save(&s).unwrap();
    s.jpg_quality = 60;
    st.save(&s).unwrap(); // ตอนนี้ .bak = 75 · ไฟล์จริง = 60
    let full = fs::read(&p).unwrap();
    fs::write(&p, &full[..full.len() / 2]).unwrap(); // ไฟล์จริงเสียครึ่งไฟล์
    let again = SettingsStore::load(p.clone());
    assert_eq!(again.loaded_from, LoadedFrom::Backup);
    assert_eq!(
        again.source_now(),
        LoadedFrom::Backup,
        "ยังไม่บันทึก ต้องยังเตือนว่าใช้ชุดสำรอง"
    );
    assert_eq!(again.current.lock().unwrap().jpg_quality, 75);
    // บันทึกต่อหลังใช้สำรอง ไฟล์ที่เสียต้องไม่ไปทับ .bak ที่ดี
    s.jpg_quality = 80;
    again.save(&s).unwrap();
    assert_eq!(
        again.source_now(),
        LoadedFrom::File,
        "บันทึกทับไฟล์เสียแล้ว ต้องเลิกเตือน"
    );
    let bak = read_settings(&p.with_extension("json.bak")).expect(".bak ต้องยังอ่านได้");
    assert_eq!(bak.jpg_quality, 75, ".bak ที่ดีโดนไฟล์เสียทับ");
    assert_eq!(read_settings(&p).unwrap().jpg_quality, 80);
}

#[test]
fn both_broken_falls_back_to_defaults() {
    let d = tmp_dir("เสียหมด");
    let p = d.join("settings.json");
    fs::write(&p, b"{{{").unwrap();
    fs::write(p.with_extension("json.bak"), b"not json").unwrap();
    let st = SettingsStore::load(p);
    assert_eq!(st.loaded_from, LoadedFrom::Defaults);
    assert_eq!(*st.current.lock().unwrap(), Settings::default());
}

#[test]
fn out_of_range_values_are_reset_not_saved() {
    let s = Settings {
        jpg_quality: 5,
        cover_size: "xl".into(),
        recheck_reminder_days: 12,
        ..Settings::default()
    }
    .sanitize();
    assert_eq!(s.jpg_quality, 90);
    assert_eq!(s.cover_size, "m");
    assert_eq!(s.recheck_reminder_days, 30);
}

/// AUDIT ข้อ 129 ช่องเดียวผิดชนิด ทั้งไฟล์จริงและไฟล์สำรอง ต้องเสียเฉพาะช่องนั้น รายชื่อโฟลเดอร์อยู่ครบ
#[test]
fn one_bad_field_resets_only_that_field() {
    let d = tmp_dir("ช่องผิดชนิด");
    let p = d.join("settings.json");
    let body: &[u8] = r#"{"folders":["D:\\หนัง","E:\\ซีรีส์"],"jpgQuality":999,"showNames":false,"tone":"night","graphImg":{"width":1920,"bits":"สิบหก","dpi":150}}"#.as_bytes();
    fs::write(&p, body).unwrap();
    fs::write(p.with_extension("json.bak"), body).unwrap();
    let st = SettingsStore::load(p.clone());
    assert_eq!(st.loaded_from, LoadedFrom::Partial);
    let s = st.current.lock().unwrap().clone();
    assert_eq!(
        s.folders,
        vec!["D:\\หนัง".to_string(), "E:\\ซีรีส์".to_string()],
        "รายชื่อโฟลเดอร์ต้องไม่หาย"
    );
    assert!(!s.show_names);
    assert_eq!(s.tone, "night");
    assert_eq!(s.jpg_quality, 90, "999 เกินช่อง u8 ช่องนี้กลับเป็นค่าตั้งต้น");
    assert_eq!(
        (s.graph_img.width, s.graph_img.dpi, s.graph_img.bits),
        (1920, 150, 8),
        "ช่องย่อยที่ดีอยู่ครบ ช่องย่อยที่เสียกลับเป็นค่าตั้งต้น"
    );
    let mut bad = st.reset_fields.clone();
    bad.sort();
    assert_eq!(
        bad,
        vec!["graphImg.bits".to_string(), "jpgQuality".to_string()],
        "บอกชื่อช่องที่เสียครบ (ลำดับตามที่อ่านไฟล์ ไม่สำคัญ)"
    );
    // บันทึกต่อ ไฟล์จริงที่ผิดบางช่องต้องไม่ไปทับไฟล์สำรอง
    st.save(&s).unwrap();
    assert_eq!(
        fs::read(p.with_extension("json.bak")).unwrap(),
        body.to_vec()
    );
    assert_eq!(SettingsStore::load(p).loaded_from, LoadedFrom::File);
}

/// ไฟล์จริงเขียนค้างครึ่งไฟล์ ยังใช้ไฟล์สำรองเหมือนเดิม ไม่ไปอ่านทีละช่องจากไฟล์ที่เสีย
#[test]
fn half_written_file_still_prefers_backup_over_lenient() {
    let d = tmp_dir("ครึ่งไฟล์");
    let p = d.join("settings.json");
    fs::write(&p, r#"{"folders":["D:\\ใหม่"],"jpgQua"#.as_bytes()).unwrap();
    fs::write(
        p.with_extension("json.bak"),
        r#"{"folders":["D:\\เดิม"]}"#.as_bytes(),
    )
    .unwrap();
    let st = SettingsStore::load(p);
    assert_eq!(st.loaded_from, LoadedFrom::Backup);
    assert_eq!(
        st.current.lock().unwrap().folders,
        vec!["D:\\เดิม".to_string()]
    );
}

/// AUDIT ข้อ 129 เสียทั้งสองชุด รายชื่อโฟลเดอร์คืนจากคลังหนัง · ไฟล์ปกติไม่แตะ
#[test]
fn broken_both_recovers_folders_from_library() {
    let d = tmp_dir("คืนโฟลเดอร์");
    let p = d.join("settings.json");
    fs::write(&p, b"{{{").unwrap();
    fs::write(p.with_extension("json.bak"), b"xx").unwrap();
    let st = SettingsStore::load(p.clone());
    st.recover_folders(
        [
            "D:\\หนัง".to_string(),
            "d:\\หนัง\\".to_string(),
            "E:\\ซีรีส์".to_string(),
        ],
        None,
    );
    assert_eq!(
        st.current.lock().unwrap().folders,
        vec!["D:\\หนัง".to_string(), "E:\\ซีรีส์".to_string()]
    );
    let ok = d.join("ok.json");
    fs::write(&ok, br#"{"folders":[]}"#).unwrap();
    let st2 = SettingsStore::load(ok);
    assert_eq!(
        st2.recover_folders(["D:\\หนัง".to_string()], None),
        Recovered::default(),
        "ไฟล์ตั้งค่าปกติที่ตั้งใจไม่มีโฟลเดอร์ ต้องไม่เติมเอง"
    );
    assert!(st2.current.lock().unwrap().folders.is_empty());
}

/// BUGS ข้อ 89 จำว่าปิดตอนขยายเต็มจอ เปิดใหม่อ่านค่ากลับมาได้ ค่าเท่าเดิมไม่เขียนไฟล์ซ้ำ ช่องอื่นไม่โดนแตะ
#[test]
fn remembers_maximized_window() {
    let d = tmp_dir("จำหน้าต่าง");
    let p = d.join("settings.json");
    let st = SettingsStore::load(p.clone());
    let s = Settings {
        folders: vec!["D:\\หนัง".into()],
        ..Settings::default()
    };
    st.save(&s).unwrap();
    *st.current.lock().unwrap() = s;
    st.remember_maximized(true);
    let again = SettingsStore::load(p.clone());
    let got = again.current.lock().unwrap().clone();
    assert!(got.window_maximized);
    assert_eq!(
        got.folders,
        vec!["D:\\หนัง".to_string()],
        "จำหน้าต่างแล้วโฟลเดอร์ต้องอยู่ครบ"
    );
    let t = fs::metadata(&p).unwrap().modified().unwrap();
    std::thread::sleep(std::time::Duration::from_millis(30));
    again.remember_maximized(true);
    assert_eq!(
        fs::metadata(&p).unwrap().modified().unwrap(),
        t,
        "ค่าเท่าเดิมไม่ต้องเขียนไฟล์"
    );
    again.remember_maximized(false);
    assert!(
        !SettingsStore::load(p)
            .current
            .lock()
            .unwrap()
            .window_maximized
    );
}

/// AUDIT ข้อ 130 ค่ารูปกราฟผ่านตัวกรอง และโฟลเดอร์ซ้ำเทียบทั้งรายการ
#[test]
fn graph_img_and_folders_are_sanitized() {
    let mut s = Settings::default();
    s.graph_img.quality = 0;
    s.graph_img.bits = 3;
    s.graph_img.format = "bmp".into();
    s.graph_img.width = 100;
    s.graph_img.dpi = 0;
    s.graph_img.subsampling = "411".into();
    s.folders = vec![
        "D:\\หนัง".into(),
        "E:\\ซีรีส์".into(),
        "d:\\หนัง\\".into(),
        " ".into(),
        "D:\\".into(),
        "d:/".into(),
    ];
    let s = s.sanitize();
    let g = &s.graph_img;
    assert_eq!(
        (
            g.quality,
            g.bits,
            g.format.as_str(),
            g.width,
            g.dpi,
            g.subsampling.as_str()
        ),
        (92, 8, "png", 2560, 300, "444")
    );
    assert_eq!(
        s.folders,
        vec![
            "D:\\หนัง".to_string(),
            "E:\\ซีรีส์".to_string(),
            "D:\\".to_string()
        ]
    );
    let mut ok = Settings::default();
    ok.graph_img.width = 0;
    ok.graph_img.quality = 1;
    ok.graph_img.bits = 16;
    assert_eq!(
        ok.clone().sanitize().graph_img,
        ok.graph_img,
        "ค่าในช่วงที่รับต้องคงเดิม"
    );
}

/// BUGS ข้อ 1385 · มุมมองที่ไม่รู้จักกลับไปตามชั้นวางปกติ ที่รู้จักคงเดิม
#[test]
fn adult_view_accepts_only_known_ones() {
    let with = |v: &str| {
        let s = Settings {
            jav_view: v.into(),
            ..Default::default()
        };
        s.sanitize().jav_view
    };
    assert_eq!(with("spine"), "spine");
    assert_eq!(with("สาม มิติ"), "");
}

/// BUGS ข้อ 1390 · หน้าตาชั้นที่ไม่รู้จักกลับเป็นไม้ร้านเช่า
#[test]
fn dvd_shelf_accepts_only_known_looks() {
    let with = |v: &str| {
        let s = Settings {
            dvd_shelf: v.into(),
            ..Default::default()
        };
        s.sanitize().dvd_shelf
    };
    assert_eq!(with("steel"), "steel");
    assert_eq!(with("แก้ว"), "wood");
}

#[test]
fn missing_fields_in_old_file_get_defaults() {
    let d = tmp_dir("ช่องหาย");
    let p = d.join("settings.json");
    fs::write(&p, br#"{"jpgQuality": 70}"#).unwrap();
    let st = SettingsStore::load(p);
    let s = st.current.lock().unwrap();
    assert_eq!(s.jpg_quality, 70);
    assert!(s.show_names);
    assert_eq!(s.view_mode, "grid");
    // คลังหนังผู้ใหญ่ยังไม่เคยเลือกมุมมองเอง ตามชั้นวางปกติ · สันกล่องเรียงตามค่าย (BUGS ข้อ 1385)
    assert_eq!((s.jav_view.as_str(), s.spine_sort.as_str()), ("", "studio"));
    // ไฟล์รุ่นเก่าไม่มีช่องนี้ ได้ตัวแปลงชื่อรุ่นล่าสุด (BUGS ข้อ 954.2)
    assert_eq!(s.jav_name_reader, "ts4");
}

/// BUGS ข้อ 162.3 · คีย์ลัดที่ตั้งเองผ่านตัวกรอง รหัสกับคีย์ผิดรูปแบบหลุดออก รายการว่างคงไว้ (ปิดคีย์ของคำสั่งนั้น)
#[test]
fn hotkeys_are_cleaned() {
    let mut s = Settings::default();
    s.hotkeys.insert(
        "sub.save".into(),
        vec![
            "Ctrl+KeyS".into(),
            "Ctrl+KeyS".into(),
            "Shift+Ctrl+KeyQ".into(),
            "Ctrl+Shift+F3".into(),
        ],
    );
    s.hotkeys.insert("sub.find-next".into(), vec![]);
    s.hotkeys.insert("Bad Id".into(), vec!["F3".into()]);
    s.hotkeys.insert(
        "sub.play".into(),
        vec![
            "Ctrl+ControlLeft".into(),
            "Alt+".into(),
            "Ctrl+Key S".into(),
            "F5".into(),
            "Numpad5".into(),
            "Space".into(),
            "KeyA".into(),
            "KeyB".into(),
        ],
    );
    let s = s.sanitize();
    assert_eq!(
        s.hotkeys.get("sub.save").unwrap(),
        &vec!["Ctrl+KeyS".to_string(), "Ctrl+Shift+F3".to_string()],
        "ซ้ำกับลำดับตัวกดผิดหลุด"
    );
    assert_eq!(
        s.hotkeys.get("sub.find-next").unwrap(),
        &Vec::<String>::new(),
        "รายการว่างคงไว้"
    );
    assert!(!s.hotkeys.contains_key("Bad Id"));
    assert_eq!(
        s.hotkeys.get("sub.play").unwrap(),
        &vec![
            "F5".to_string(),
            "Numpad5".to_string(),
            "Space".to_string(),
            "KeyA".to_string()
        ],
        "คำสั่งละไม่เกิน 4 คีย์"
    );
    // ไฟล์ค่าตั้งเก่าที่ไม่มีช่องนี้อ่านได้เป็นว่าง
    let old: Settings = serde_json::from_str(r#"{"folders":[]}"#).unwrap();
    assert!(old.hotkeys.is_empty());
}

/// BUGS ข้อ 203.71 รหัสโทนฝั่ง Rust ต้องครบทุกโทนในหน้าตั้งค่า (src/lib/tones.ts) ไม่งั้นกดโทนนั้นแล้วค่าตั้งกลับเป็นโทนตั้งต้น
#[test]
fn tone_ids_match_screen() {
    // ยุบช่องว่างก่อนอ่าน ตัวจัดบรรทัดแตกแต่ละโทนเป็นหลายบรรทัด
    let ts = include_str!("../../../src/lib/tones/list.ts")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let screen: Vec<&str> = ts
        .split(": Tone = { id: \"")
        .skip(1)
        .filter_map(|x| x.split('"').next())
        .collect();
    assert!(
        screen.len() >= 7,
        "อ่านรายการโทนจาก tones/list.ts ไม่ได้ ได้ {screen:?}"
    );
    for id in &screen {
        assert!(TONE_IDS.contains(id), "โทน {id} มีในหน้าตั้งค่าแต่ไม่มีใน TONE_IDS");
    }
    for id in TONE_IDS {
        assert!(screen.contains(id), "โทน {id} มีใน TONE_IDS แต่ไม่มีในหน้าตั้งค่า");
    }
}

/// BUGS ข้อ 203.71 บันทึกโทนเทลกับฟ้าน้ำทะเลแล้วโหลดกลับต้องได้ค่าเดิม ไม่กลับเป็นโรสควอตซ์
#[test]
fn teal_and_ocean_tones_are_kept() {
    for id in ["teal", "ocean"] {
        let d = tmp_dir(&format!("โทน-{id}"));
        let p = d.join("settings.json");
        fs::write(&p, format!("{{\"tone\":\"{id}\"}}")).unwrap();
        let st = SettingsStore::load(p);
        let s = st.current.lock().unwrap().clone();
        assert_eq!(s.tone, id, "โทน {id} ต้องจำไว้");
    }
}

/// โฟลเดอร์คลังหนังผู้ใหญ่กับโฟลเดอร์รูปปกตัดซ้ำ ไม่สนตัวพิมพ์กับ \\ ท้าย (Gemini ชุดแรก BUGS ข้อ 592)
#[test]
fn adult_and_cover_folders_deduped() {
    let s = Settings {
        adult_folders: vec![
            "D:\\JAV".into(),
            "d:\\jav\\".into(),
            " ".into(),
            "E:\\อื่น".into(),
        ],
        jav_cover_folders: vec!["D:\\ปก".into(), "D:\\ปก\\".into()],
        ..Settings::default()
    }
    .sanitize();
    assert_eq!(
        s.adult_folders,
        vec!["D:\\JAV".to_string(), "E:\\อื่น".to_string()]
    );
    assert_eq!(s.jav_cover_folders, vec!["D:\\ปก".to_string()]);
}

/// ไฟล์ค่าตั้งก่อนมีระบบ encode ไม่มีช่อง encode กับ anim ต้องเปิดได้ ค่าเดิมอยู่ครบ ช่องใหม่เป็นค่าตั้งต้น (BUGS ข้อ 1065)
#[test]
fn settings_from_before_encode_still_open() {
    let d = tmp_dir("ก่อนมี encode");
    let p = d.join("settings.json");
    fs::write(&p, r#"{"folders":["D:\\หนัง"],"tone":"night"}"#.as_bytes()).unwrap();
    let st = SettingsStore::load(p.clone());
    assert_eq!(st.loaded_from, LoadedFrom::File);
    let mut s = st.current.lock().unwrap().clone();
    assert_eq!((s.folders.len(), s.tone.as_str()), (1, "night"));
    assert_eq!(s.encode, crate::vencode::EncodeSet::default());
    assert_eq!(s.anim, crate::anim::AnimSet::default());
    // บันทึกแล้วเปิดใหม่ ค่าที่ตั้งยังอยู่
    s.encode.dir = "E:\\แปลงแล้ว".into();
    s.encode.jobs = 3;
    s.anim.dir = " E:\\ภาพ ".into();
    st.save(&s.clone().sanitize()).unwrap();
    let back = SettingsStore::load(p);
    let b = back.current.lock().unwrap().clone();
    assert_eq!((b.encode.dir.as_str(), b.encode.jobs), ("E:\\แปลงแล้ว", 3));
    assert_eq!(b.anim.dir, "E:\\ภาพ");
}

fn roots() -> [String; 2] {
    [r"D:\หนัง".into(), r"E:\ผู้ใหญ่".into()]
}

/// ไฟล์ตั้งค่าเสียทั้งคู่ โฟลเดอร์คลังหนังผู้ใหญ่ต้องกลับเข้าคลังของมัน ไม่ไปขึ้นชั้นวางหน้าแรก (BUGS ข้อ 1526)
#[test]
fn adult_folders_come_back_to_their_own_shelf() {
    let d = tmp_dir("คืนแยกคลัง");
    let p = d.join("settings.json");
    fs::write(&p, b"{{{").unwrap();
    let st = SettingsStore::load(p.clone());
    let back = st.recover_folders(roots(), Some(&[r"e:\ผู้ใหญ่".to_string()]));
    assert_eq!((back.folders, back.adult), (2, Some(1)));
    let now = st.current.lock().unwrap().clone();
    assert_eq!(
        (now.folders, now.adult_folders),
        (vec![roots()[0].clone()], vec![roots()[1].clone()])
    );
    // คลังจากรุ่นก่อนไม่ได้จดไว้ ต้องรู้ว่าไม่รู้ หน้าจอจะได้เตือน
    let old = SettingsStore::load(p);
    assert_eq!(old.recover_folders(roots(), None).adult, None);
}

/// ไฟล์ตั้งค่าหาย หรือเสียเฉพาะช่องโฟลเดอร์ ก็ต้องได้โฟลเดอร์คืน (BUGS ข้อ 1526)
#[test]
fn missing_file_or_broken_folder_field_also_recovers() {
    let d = tmp_dir("คืนเมื่อหาย");
    let gone = SettingsStore::load(d.join("ไม่มี.json"));
    assert_eq!(gone.recover_folders(roots(), Some(&[])).folders, 2);

    let p = d.join("settings.json");
    fs::write(&p, r#"{"folders":5,"adultFolders":["E:\\ผู้ใหญ่"]}"#).unwrap();
    let st = SettingsStore::load(p.clone());
    assert_eq!(st.recover_folders(roots(), None).folders, 1);
    let now = st.current.lock().unwrap().clone();
    assert_eq!(
        (now.folders, now.adult_folders),
        (vec![roots()[0].clone()], vec![roots()[1].clone()])
    );

    // เสียเฉพาะช่องคลังผู้ใหญ่ ที่เหลือคือของคลังผู้ใหญ่แน่ แม้คลังไม่ได้จด
    fs::write(&p, r#"{"folders":["D:\\หนัง"],"adultFolders":5}"#).unwrap();
    let st = SettingsStore::load(p.clone());
    let back = st.recover_folders(roots(), None);
    assert_eq!((back.folders, back.adult), (1, Some(1)));

    // ช่องอื่นเสีย ผู้ใช้ตั้งใจไม่มีโฟลเดอร์ ไม่เติมเอง
    fs::write(&p, r#"{"folders":[],"jpgQuality":"x"}"#).unwrap();
    let st = SettingsStore::load(p);
    assert_eq!(st.recover_folders(roots(), None), Recovered::default());
}

/// ไฟล์ตั้งค่าถูกจับอยู่ตอนเปิด ใช้ชุดสำรอง แล้วบันทึก ชุดใหม่ต้องไม่หายไปจากเครื่อง (BUGS ข้อ 1526)
#[test]
fn settings_held_at_start_are_kept_before_saving_over() {
    let d = tmp_dir("ถูกจับตอนเปิด");
    let p = d.join("settings.json");
    fs::write(&p, r#"{"sort":"name-desc"}"#).unwrap();
    fs::write(p.with_extension("json.bak"), r#"{"sort":"name-asc"}"#).unwrap();
    let st = {
        let _grip = crate::app::testkit::hold_shut(&p);
        SettingsStore::load(p.clone())
    };
    assert_eq!(st.loaded_from, LoadedFrom::Backup);
    st.save(&Settings::default()).unwrap();
    let kept = fs::read_dir(&d).unwrap().flatten().any(|e| {
        e.file_name()
            .to_string_lossy()
            .starts_with("settings.unread-")
            && fs::read_to_string(e.path()).unwrap().contains("name-desc")
    });
    assert!(kept);
}

/// ที่เก็บไฟล์เดิมเป็นหรือครอบโฟลเดอร์หนัง ใช้ไม่ได้ ตั้งใหม่ไม่ให้ ของเดิมที่ตั้งไว้แล้วต้องไม่ทำให้ทั้งคลังถูกข้าม (BUGS ข้อ 1526)
#[test]
fn originals_folder_never_swallows_a_film_folder() {
    let with = |originals: &str| Settings {
        folders: vec![r"D:\หนัง".into()],
        adult_folders: vec![r"E:\คลัง\ผู้ใหญ่".into()],
        originals_folder: originals.into(),
        ..Default::default()
    };
    for bad in [r"D:\หนัง", r"d:\หนัง\", r"D:\", r"E:/คลัง"] {
        let s = with(bad);
        assert!(s.originals_apart().is_err(), "{bad}");
        assert_eq!(s.originals_to_skip(), "", "{bad}");
    }
    for good in ["", r"D:\หนัง\เก็บไว้", r"D:\หนัง2", r"E:\คลัง\ผู้"]
    {
        let s = with(good);
        assert!(s.originals_apart().is_ok(), "{good}");
        assert_eq!(s.originals_to_skip(), good);
    }
}

/// ช่องที่รุ่นนี้ไม่รู้จัก รุ่นใหม่กว่าเขียนไว้ บันทึกแล้วต้องยังอยู่ · ช่องที่รู้จักใช้ค่าใหม่ (AUDIT รอบ 1 ข้อ 82 · BUGS ข้อ 1533)
#[test]
fn settings_of_a_newer_program_survive_a_save() {
    let dir = tmp_dir("newer-keys");
    let path = dir.join("settings.json");
    let store = SettingsStore::load(path.clone());
    let mut s = Settings::default();
    store.save(&s).unwrap();
    let mut v: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    v["ของรุ่นหน้า"] = serde_json::json!({ "เปิด": true });
    fs::write(&path, v.to_string()).unwrap();
    s.old_cover_keep = 7;
    for _ in 0..2 {
        store.save(&s).unwrap();
    }
    let v: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    assert_eq!(v["ของรุ่นหน้า"]["เปิด"], true);
    assert_eq!(
        SettingsStore::load(path)
            .current
            .lock()
            .unwrap()
            .old_cover_keep,
        7
    );
    let _ = fs::remove_dir_all(&dir);
}

/// ค่าที่ผู้ใช้เติมเองในรายการคู่ชื่อกับค่า เสียตัวเดียวหายตัวเดียว และต้องจดว่าตัวไหน (BUGS ข้อ 1534)
#[test]
fn one_bad_entry_in_a_user_list_loses_only_itself() {
    let d = tmp_dir("bad-entry");
    let p = d.join("settings.json");
    std::fs::write(
        &p,
        r#"{"javActressAliases":{"ดาว":["Dao"],"เดือน":7,"ฟ้า":["Fah"]},"rescanOnStart":"x"}"#,
    )
    .unwrap();
    let (s, mut bad) = read_settings_lenient(&p).unwrap();
    bad.sort();
    assert_eq!(bad, ["javActressAliases.เดือน", "rescanOnStart"]);
    let mut names: Vec<&String> = s.jav_actress_aliases.keys().collect();
    names.sort();
    assert_eq!(names, ["ดาว", "ฟ้า"]);
    let _ = std::fs::remove_dir_all(&d);
}

/// เขียนไม่จบต้องไม่เหลือไฟล์ครึ่งใบ (BUGS ข้อ 1534)
#[test]
fn a_failed_write_leaves_the_old_file_alone() {
    let d = tmp_dir("atomic-fail");
    let p = d.join("settings.json");
    std::fs::write(&p, "เดิม").unwrap();
    // โฟลเดอร์ชื่อเดียวกับไฟล์ชั่วคราว เขียนไม่ได้แน่
    std::fs::create_dir(p.with_extension("json.tmp")).unwrap();
    assert!(write_atomic(&p, b"new", false).is_err());
    assert_eq!(std::fs::read_to_string(&p).unwrap(), "เดิม");
    let _ = std::fs::remove_dir_all(&d);
}
