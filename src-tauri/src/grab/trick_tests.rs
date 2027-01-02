use super::*;

#[test]
fn trick_args_every_keyframe_named_by_time() {
    let a: Vec<String> = trick_args(Path::new("D:\\a.mkv"), Path::new("C:\\cache\\trick\\k"), "")
        .iter()
        .map(|x| x.to_string_lossy().to_string())
        .collect();
    let i = a.iter().position(|x| x == "-i").unwrap();
    let sk = a.iter().position(|x| x == "-skip_frame").unwrap();
    assert!(
        sk < i && a[sk + 1] == "nokey",
        "ถอดแค่คีย์เฟรม ตัวเลือกต้องอยู่ก่อน -i"
    );
    let vf = &a[a.iter().position(|x| x == "-vf").unwrap() + 1];
    assert_eq!(
        vf,
        "select='isnan(prev_selected_t)+gt(t\\,prev_selected_t)',scale=-2:108:flags=fast_bilinear",
        "ข้ามคีย์เฟรมที่เวลาถอยหลัง ไม่งั้นตัวเข้ารหัส JPEG ล้มทั้งงาน (BUGS ข้อ 177.9)"
    );
    assert!(
        !a.iter().any(|x| x.contains("fps=")),
        "ห้ามใช้ตัวกรอง fps คีย์เฟรมที่ส่งออกมาสลับลำดับถูกทิ้งแล้วภาพผิดฉาก (BUGS ข้อ 175.101)"
    );
    assert!(a.windows(2).any(|w| w == ["-fps_mode", "passthrough"]));
    assert!(
        a.windows(2).any(|w| w == ["-enc_time_base", "1:1000"])
            && a.windows(2).any(|w| w == ["-frame_pts", "1"]),
        "ชื่อไฟล์คือเวลามิลลิวินาที"
    );
    assert!(
        a.windows(2).any(|w| w == ["-threads", "3"]),
        "จำกัดเธรดไม่ให้คอมค้าง"
    );
    assert!(a.last().unwrap().ends_with("%d.jpg"));
}

#[test]
fn exact_args_every_2s_by_real_time() {
    let a: Vec<String> = exact_args(
        Path::new("D:\\a.mkv"),
        Path::new("C:\\cache\\trick2\\k\\x"),
        "",
    )
    .iter()
    .map(|x| x.to_string_lossy().to_string())
    .collect();
    assert!(
        !a.iter().any(|x| x == "-skip_frame"),
        "รอบสองถอดทุกเฟรม ไม่ข้ามเฟรมที่ไม่ใช่คีย์เฟรม"
    );
    let vf = &a[a.iter().position(|x| x == "-vf").unwrap() + 1];
    assert!(
        vf.starts_with(
            "select='isnan(prev_selected_t)+gte(floor(t/2)\\,floor(prev_selected_t/2)+1)'"
        ),
        "เลือกเฟรมแรกของทุกช่วง 2 วินาทีจากเวลาจริง ได้ {vf}"
    );
    assert!(
        !vf.contains("fps="),
        "ห้ามใช้ตัวกรอง fps ภาพเลื่อนจากเวลาจริง (BUGS ข้อ 177.2)"
    );
    assert!(vf.ends_with("scale=-2:108:flags=fast_bilinear"));
    assert!(
        a.windows(2).any(|w| w == ["-frame_pts", "1"])
            && a.windows(2).any(|w| w == ["-enc_time_base", "1:1000"]),
        "ชื่อไฟล์คือเวลามิลลิวินาที"
    );
    assert!(a.windows(2).any(|w| w == ["-threads", "3"]));
    assert!(a.last().unwrap().ends_with("x\\%d.jpg"));
    let hdr: Vec<String> = exact_args(
        Path::new("D:\\a.mkv"),
        Path::new("C:\\x"),
        "zscale=t=linear,",
    )
    .iter()
    .map(|x| x.to_string_lossy().to_string())
    .collect();
    let vf2 = &hdr[hdr.iter().position(|x| x == "-vf").unwrap() + 1];
    assert!(
        vf2.contains("',zscale=t=linear,scale="),
        "เลือกเฟรมก่อนแปลงแสง HDR ได้ {vf2}"
    );
}

/// รันคำสั่งรอบสองจริงกับหนังทดสอบ ฉากตัด (20 วินาที 24 เฟรมต่อวินาที กล่องกลางภาพของเฟรม n สว่าง (n × 8) หาร 256 เหลือเศษ แบบ grab/tests.rs)
/// ได้ภาพทุก 2 วินาที ชื่อไฟล์เป็นเวลาจริง และภาพเป็นเฟรมของเวลานั้นจริง ไม่เลื่อนแบบตัวกรอง fps (BUGS ข้อ 177.2)
#[test]
fn exact_pass_real_file_frames_match_time() {
    if std::env::var("MOVIE_SHELF_SKIP_MEDIA").is_ok() {
        return;
    }
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let movie = root
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("แก้ซับ")
        .join("ฉากตัด (2025).mkv");
    assert!(
        movie.exists(),
        "ไม่มีไฟล์ทดสอบ {} · รัน node scripts/make-test-media.mjs ก่อน (หรือตั้ง MOVIE_SHELF_SKIP_MEDIA=1)",
        movie.display()
    );
    let dir = std::env::temp_dir().join(format!("trick-exact-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let st = std::process::Command::new(root.join("tools").join("ffmpeg.exe"))
        .args(exact_args(&movie, &dir, ""))
        .status()
        .unwrap();
    assert!(st.success());
    let ts = times_of(&dir);
    assert_eq!(ts.len(), 10, "20 วินาทีได้ 10 ภาพ ได้ {ts:?}");
    for (k, &ms) in ts.iter().enumerate() {
        assert!(
            ms >= k as u64 * 2000 && ms < k as u64 * 2000 + 42,
            "ภาพที่ {k} ต้องเป็นเฟรมแรกของช่วง {}-{} วินาที ได้ {ms} ms",
            k * 2,
            k * 2 + 2
        );
        let n = ((ms as f64) * 24.0 / 1000.0).round() as u32;
        let img = image::open(dir.join(format!("{ms}.jpg")))
            .unwrap()
            .to_rgb8();
        let p = img.get_pixel(img.width() / 2, img.height() / 2).0;
        let tv = (0.299 * p[0] as f64 + 0.587 * p[1] as f64 + 0.114 * p[2] as f64) * 219.0 / 255.0
            + 16.0;
        let v = ((n * 8) % 256) as f64;
        // กล่องมืดสุดของหนังทดสอบมีสีอม JPEG แปลงเป็น RGB แล้วค่าติดลบถูกตัด คิดกลับได้ 26 ถึง 30 ภาพมืดเช็กแค่ว่ามืดจริง (ห่างจาก 128 ชัด)
        // ภาพที่ 128 (ครึ่งหนึ่งของทั้งหมด) คลาดได้ไม่เกิน 6 เฟรมข้าง ๆ เป็น 120 กับ 136 คลาดหนึ่งเฟรมก็จับได้
        let ok = if v <= 16.0 {
            tv < 64.0
        } else if v >= 235.0 {
            tv >= 229.0
        } else {
            (tv - v).abs() <= 6.0
        };
        assert!(
            ok,
            "ภาพ {ms} ms ต้องเป็นเฟรม {n} (ความสว่างราว {v}) ได้ {tv:.1}"
        );
    }
    let _ = std::fs::remove_dir_all(&dir);
}

/// ffmpeg ที่ถอดภาพตัวอย่างต้องผูกให้ตายตามโปรแกรม (BUGS ข้อ 334.1 รายงาน Gemini ข้อ 1)
/// เปิดโปรแกรมจริงแล้วปิดกลางทางในเทสทำไม่ได้ ตรวจที่ซอร์สว่า run_ff ผูกทันทีหลังเปิด ลบบรรทัดนั้นแล้วเทสนี้แดง
#[test]
fn run_ff_binds_ffmpeg_to_app() {
    let src = include_str!("trick.rs");
    let at = src.find("fn run_ff(").expect("มีฟังก์ชัน run_ff");
    let body = &src[at..at + src[at..].find("\n}").expect("ท้ายฟังก์ชัน")];
    let spawn = body.find(".spawn()").expect("เปิด ffmpeg");
    let bind = body
        .find("kill_with_app(&child)")
        .expect("ต้องผูก ffmpeg เข้า Job Object");
    assert!(bind > spawn, "ผูกหลังเปิด ffmpeg");
}

/// ปิดหนังตรงจังหวะที่งานถอดจบพอดี ชื่อต้องไม่ค้างในรายการปิด เปิดเรื่องเดิมรอบหน้าต้องถอดได้ปกติ (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 2)
#[test]
fn jobs_drop_and_restart_do_not_leave_stale_names() {
    let mut j = Jobs::default();
    assert!(j.start("a.mkv"));
    assert!(!j.start("a.mkv"), "กำลังถอดอยู่ ไม่เริ่มซ้ำ");
    assert!(j.drop_movie("a.mkv"), "ปิดหนังระหว่างถอด บอกงานให้หยุด");
    assert_eq!(j.finish("a.mkv"), After::Clear, "งานเห็นว่าถูกปิด ลบโฟลเดอร์");
    assert!(j.running.is_empty() && j.dropped.is_empty());
    assert!(
        !j.drop_movie("a.mkv"),
        "งานจบแล้ว ผู้เรียกลบโฟลเดอร์เอง ไม่ใส่ชื่อค้าง"
    );
    assert!(j.dropped.is_empty());
    // ชื่อค้างจากรอบเก่า (ล็อกแยกสองตัวแบบเดิม) เริ่มรอบใหม่แล้วต้องล้าง
    j.dropped.insert("a.mkv".into());
    assert!(j.start("a.mkv"));
    assert!(
        !j.dropped.contains("a.mkv"),
        "เริ่มรอบใหม่ล้างชื่อค้าง ไม่หยุด ffmpeg ทันที"
    );
    assert_eq!(j.finish("a.mkv"), After::Keep);
}

/// ปิดหนังแล้วเปิดเรื่องเดิมก่อนงานเก่าเลิก ต้องถอดใหม่ เดิมงานเก่าลบโฟลเดอร์แล้วไม่มีใครเริ่ม (BUGS ข้อ 1534)
#[test]
fn a_film_opened_again_while_stopping_is_taken_again() {
    let mut j = Jobs::default();
    assert!(j.start("a.mkv"));
    assert!(j.drop_movie("a.mkv"));
    assert!(!j.start("a.mkv"), "งานเก่ายังไม่เลิก");
    assert_eq!(j.finish("a.mkv"), After::Again);
    assert!(j.running.contains("a.mkv"), "งานเดิมทำต่อ ไม่มีใครเริ่มซ้อน");
    assert!(j.dropped.is_empty() && j.again.is_empty());
    assert_eq!(j.finish("a.mkv"), After::Keep);
    // เปิดแล้วปิดอีก จบที่ปิด
    assert!(j.start("a.mkv") && j.drop_movie("a.mkv"));
    assert!(!j.start("a.mkv") && j.drop_movie("a.mkv"));
    assert_eq!(j.finish("a.mkv"), After::Clear);
}

#[test]
fn key_changes_with_path() {
    assert_ne!(
        key_of(Path::new("D:\\a.mkv")),
        key_of(Path::new("D:\\b.mkv"))
    );
    assert_eq!(
        key_of(Path::new("D:\\A.mkv")),
        key_of(Path::new("d:\\a.mkv")),
        "ที่อยู่ตัวพิมพ์ต่างกันบน Windows เป็นไฟล์เดียวกัน"
    );
}

#[test]
fn times_sorted_from_names() {
    let d = std::env::temp_dir().join(format!("trick-times-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    for n in ["1728644.jpg", "1718216.jpg", "0.jpg", "done", "x.jpg"] {
        std::fs::write(d.join(n), b"1").unwrap();
    }
    assert_eq!(
        times_of(&d),
        vec![0, 1718216, 1728644],
        "เรียงตามเวลา ข้ามไฟล์ที่ไม่ใช่ภาพ"
    );
    let _ = std::fs::remove_dir_all(&d);
}
