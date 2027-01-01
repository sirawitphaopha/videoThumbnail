//! เทสตัวตัดสินของตัวเฝ้าโฟลเดอร์หนัง (BUGS ข้อ 312.1)
use super::*;
use notify::event::{AccessKind, CreateKind, DataChange, MetadataKind, RemoveKind, RenameMode};
use std::path::Path;

fn file(size: u64, busy: bool) -> Probe {
    Probe::File {
        size,
        mtime: 100,
        busy,
    }
}

#[test]
fn copying_file_waits_until_size_stops_and_nobody_writes() {
    let t0 = Instant::now();
    let mut st = Pending::new(t0);
    // ยังไม่ครบช่วงเงียบ รอ
    assert_eq!(
        judge(
            &mut st,
            t0 + Duration::from_secs(1),
            file(10, true),
            false,
            Known::No
        ),
        Verdict::Wait
    );
    // ครบช่วงเงียบครั้งแรก จดขนาดไว้ รออีกหนึ่งช่วง
    let t1 = t0 + QUIET;
    assert_eq!(
        judge(&mut st, t1, file(10, true), false, Known::No),
        Verdict::Wait
    );
    // ขนาดโตขึ้น (ยังคัดลอกอยู่) เริ่มนับใหม่
    let t2 = t1 + QUIET;
    assert_eq!(
        judge(&mut st, t2, file(50, true), false, Known::No),
        Verdict::Wait
    );
    // ขนาดนิ่งแล้ว แต่ยังมีโปรแกรมเปิดเขียนอยู่ รอ
    let t3 = t2 + QUIET;
    assert_eq!(
        judge(&mut st, t3, file(50, true), false, Known::No),
        Verdict::Wait
    );
    // ไฟล์ที่ยังมีคนถือ เช็กซ้ำหลังเงียบครบหนึ่งช่วง ไม่ใช่ทุกวินาที (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 6 · เดิมเทสนี้สั่งอ่านที่ t3 + 1 วินาที)
    assert_eq!(
        judge(
            &mut st,
            t3 + Duration::from_secs(1),
            file(50, false),
            false,
            Known::No
        ),
        Verdict::Wait
    );
    // ขนาดนิ่ง ไม่มีใครเปิดแล้ว สั่งอ่าน
    assert_eq!(
        judge(&mut st, t3 + QUIET, file(50, false), false, Known::No),
        Verdict::Scan
    );
}

/// ไฟล์ที่โปรแกรมอื่นถือค้าง ทุกครั้งที่เช็กแล้วยังถืออยู่ เลื่อนเวลาเช็กครั้งถัดไปออกไปอีกหนึ่งช่วงเงียบ (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 6)
#[test]
fn busy_file_rechecked_every_quiet_not_every_second() {
    let t0 = Instant::now();
    let mut st = Pending::new(t0);
    st.last_size = Some(50);
    assert_eq!(
        judge(&mut st, t0 + QUIET, file(50, true), false, Known::No),
        Verdict::Wait
    );
    assert_eq!(st.last_event, t0 + QUIET, "เช็กแล้วยังถืออยู่ เริ่มนับช่วงเงียบใหม่");
    for s in 1..3 {
        assert_eq!(
            judge(
                &mut st,
                t0 + QUIET + Duration::from_secs(s),
                file(50, true),
                false,
                Known::No
            ),
            Verdict::Wait
        );
        assert_eq!(
            st.last_event,
            t0 + QUIET,
            "ระหว่างช่วงเงียบไม่ได้เช็กไฟล์ เวลาไม่เลื่อน"
        );
    }
    assert_eq!(
        judge(&mut st, t0 + QUIET * 2, file(50, true), false, Known::No),
        Verdict::Wait
    );
    assert_eq!(st.last_event, t0 + QUIET * 2);
    assert_eq!(
        st.busy_since,
        Some(t0 + QUIET),
        "นับเวลาถือค้างจากครั้งแรก ยังเลิกรอได้ตาม GIVE_UP"
    );
}

/// จดบันทึกเฉพาะตอนรายชื่อโฟลเดอร์ที่เฝ้าไม่ได้เปลี่ยน ไม่จดทุกรอบที่ลองใหม่ (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 5)
#[test]
fn watch_note_only_when_failed_list_changes() {
    let off = vec![(r"E:\หนัง".to_string(), "ไม่พบไดรฟ์".to_string())];
    assert!(should_note(&None, &[]), "ครั้งแรกจดเสมอ");
    assert!(should_note(&None, &off));
    let noted = Some(vec![r"E:\หนัง".to_string()]);
    assert!(!should_note(&noted, &off), "ไดรฟ์ยังถอดอยู่ ผลเหมือนเดิม ไม่จดซ้ำ");
    let other_err = vec![(r"E:\หนัง".to_string(), "ข้อความอื่น".to_string())];
    assert!(
        !should_note(&noted, &other_err),
        "เหตุผลเปลี่ยนแต่โฟลเดอร์เดิม ไม่จดซ้ำ"
    );
    assert!(should_note(&noted, &[]), "เสียบไดรฟ์กลับมาแล้ว จดว่าเฝ้าได้ครบ");
    assert_eq!(
        watch_note(2, &off),
        r"เฝ้า 1 จาก 2 โฟลเดอร์ · เฝ้าไม่ได้ E:\หนัง (ไม่พบไดรฟ์)"
    );
    assert_eq!(watch_note(2, &[]), "เฝ้า 2 จาก 2 โฟลเดอร์");
}

#[test]
fn own_writes_never_trigger_scan() {
    let t0 = Instant::now();
    let mut st = Pending::new(t0);
    for probe in [file(50, false), Probe::Missing, Probe::Dir] {
        assert_eq!(
            judge(&mut st, t0 + QUIET * 4, probe, true, Known::No),
            Verdict::Drop
        );
    }
    let a = Path::new(r"D:\หนัง\ทดสอบ own (2023).mkv");
    assert!(!is_own(a));
    {
        let _g = own(&[a]);
        assert!(is_own(a), "ระหว่างงานเขียนไฟล์ ต้องข้าม");
        assert!(
            is_own(Path::new(r"d:\หนัง\ทดสอบ OWN (2023).MKV")),
            "Windows ไม่สนตัวพิมพ์ใหญ่เล็ก"
        );
    }
    assert!(is_own(a), "งานจบแล้วยังข้ามเหตุการณ์ที่ตามมาช้า");
}

#[test]
fn file_already_recorded_in_library_is_skipped() {
    let t0 = Instant::now();
    let mut st = Pending::new(t0);
    st.last_size = Some(50);
    assert_eq!(
        judge(&mut st, t0 + QUIET, file(50, false), false, Known::Same),
        Verdict::Drop
    );
    let mut st = Pending::new(t0);
    st.last_size = Some(50);
    assert_eq!(
        judge(&mut st, t0 + QUIET, file(50, false), false, Known::Listed),
        Verdict::Scan,
        "ไฟล์ในคลังที่ถูกแก้จากข้างนอก ต้องอ่านใหม่"
    );
}

#[test]
fn removed_paths_scan_only_when_library_has_them() {
    let t0 = Instant::now();
    let mut st = Pending::new(t0);
    assert_eq!(
        judge(&mut st, t0 + QUIET, Probe::Missing, false, Known::Listed),
        Verdict::Scan
    );
    let mut st = Pending::new(t0);
    assert_eq!(
        judge(&mut st, t0 + QUIET, Probe::Missing, false, Known::No),
        Verdict::Drop
    );
    let mut st = Pending::new(t0);
    assert_eq!(
        judge(&mut st, t0 + QUIET, Probe::Dir, false, Known::No),
        Verdict::Expand
    );
}

#[test]
fn file_held_open_forever_is_given_up() {
    let t0 = Instant::now();
    let mut st = Pending::new(t0);
    st.last_size = Some(50);
    assert_eq!(
        judge(&mut st, t0 + QUIET, file(50, true), false, Known::No),
        Verdict::Wait
    );
    assert_eq!(
        judge(
            &mut st,
            t0 + QUIET + GIVE_UP + Duration::from_secs(1),
            file(50, true),
            false,
            Known::No
        ),
        Verdict::Drop
    );
}

#[test]
fn wanted_events() {
    let mkv = Path::new(r"D:\หนัง\a.mkv");
    let dir = Path::new(r"D:\หนัง\เรื่องใหม่");
    let partial = Path::new(r"D:\หนัง\a.mkv.partial");
    assert!(wanted(&EventKind::Create(CreateKind::File), mkv));
    assert!(wanted(
        &EventKind::Modify(ModifyKind::Data(DataChange::Any)),
        mkv
    ));
    assert!(wanted(
        &EventKind::Modify(ModifyKind::Name(RenameMode::To)),
        mkv
    ));
    assert!(wanted(&EventKind::Remove(RemoveKind::Any), mkv));
    assert!(
        !wanted(&EventKind::Access(AccessKind::Any), mkv),
        "เปิดอ่านอย่างเดียวไม่นับ"
    );
    assert!(wanted(&EventKind::Create(CreateKind::Folder), dir));
    assert!(wanted(
        &EventKind::Modify(ModifyKind::Name(RenameMode::From)),
        dir
    ));
    assert!(
        !wanted(
            &EventKind::Modify(ModifyKind::Metadata(MetadataKind::Any)),
            dir
        ),
        "โฟลเดอร์ที่ของข้างในเปลี่ยนไม่นับ"
    );
    assert!(
        !wanted(
            &EventKind::Modify(ModifyKind::Data(DataChange::Any)),
            partial
        ),
        "ไฟล์ .partial ที่กำลังเขียนไม่นับ"
    );
    assert!(is_video(Path::new(r"D:\x\A.MKV")) && !is_video(partial));
}

#[test]
fn skipped_folders_follow_scanner() {
    assert!(skipped(Path::new(r"D:\หนัง\$RECYCLE.BIN\a.mkv"), ""));
    assert!(skipped(Path::new(r"E:\เก็บไว้\a.mkv"), r"E:\เก็บไว้\"));
    assert!(!skipped(Path::new(r"E:\เก็บไว้2\a.mkv"), r"E:\เก็บไว้"));
    assert!(!skipped(Path::new(r"D:\หนัง\a.mkv"), r"D:\ไฟล์เดิม"));
}

/// ไล่หาไฟล์หนังในโฟลเดอร์ใหม่ ไม่ตามทางลัดโฟลเดอร์ที่วนกลับหาตัวเอง และข้ามโฟลเดอร์ไฟล์เดิม (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 17)
#[test]
fn videos_in_skips_junction_loop_and_originals() {
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-watch-loop-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(d.join("ภาค 2")).unwrap();
    std::fs::create_dir_all(d.join("ไฟล์เดิม")).unwrap();
    for f in ["a.mkv", "ภาค 2\\b.mp4", "ไฟล์เดิม\\c.mkv", "ปก.jpg"] {
        std::fs::write(d.join(f), b"1").unwrap();
    }
    // ทางลัดโฟลเดอร์ (junction) ชี้กลับไปโฟลเดอร์แม่ สร้างด้วย mklink /J ไม่ต้องใช้สิทธิ์ผู้ดูแล
    let st = std::process::Command::new("cmd")
        .args(["/C", "mklink", "/J"])
        .arg(d.join("ภาค 2").join("วน"))
        .arg(&d)
        .output()
        .unwrap();
    assert!(
        st.status.success(),
        "สร้าง junction ไม่ได้ {}",
        String::from_utf8_lossy(&st.stderr)
    );
    let mut out = vec![];
    videos_in(&d, 2000, &d.join("ไฟล์เดิม").to_string_lossy(), &mut out);
    let mut names: Vec<String> = out
        .iter()
        .map(|p| p.strip_prefix(&d).unwrap().to_string_lossy().to_string())
        .collect();
    names.sort();
    assert_eq!(
        names,
        vec!["a.mkv".to_string(), "ภาค 2\\b.mp4".to_string()],
        "ไม่เข้า junction ไม่เข้าโฟลเดอร์ไฟล์เดิม ไม่นับรูป"
    );
    // ลบ junction ก่อน ไม่งั้น remove_dir_all อาจตามเข้าไป
    let _ = std::fs::remove_dir(d.join("ภาค 2").join("วน"));
    let _ = std::fs::remove_dir_all(&d);
}

/// Windows แจ้งไม่ทัน ไล่ดูเองหลังเงียบ และสั่งอ่านครั้งเดียวเมื่อไม่มีไฟล์ไหนยังคัดลอกอยู่ (BUGS ข้อ 1526)
#[test]
fn a_missed_burst_is_looked_up_once_after_it_settles() {
    let (t0, mut sweep) = (Instant::now(), Sweep::default());
    assert!(
        !sweep.start(t0 + QUIET * 9) && !sweep.finish(true),
        "ไม่มีใครขอ ไม่ทำอะไร"
    );
    sweep.ask(t0);
    sweep.ask(t0 + QUIET / 2);
    assert!(!sweep.start(t0 + QUIET), "ยังแจ้งไม่ครบอยู่ รอก่อน");
    assert!(sweep.start(t0 + QUIET * 2));
    assert!(!sweep.start(t0 + QUIET * 3), "ไล่ดูครั้งเดียว");
    assert!(!sweep.finish(false), "ยังมีไฟล์คัดลอกอยู่ ห้ามอ่านครึ่งไฟล์");
    assert!(sweep.finish(true));
    assert!(!sweep.finish(true), "สั่งอ่านครั้งเดียว");
}

/// ย้ายหรือเปลี่ยนชื่อโฟลเดอร์หนังทั้งโฟลเดอร์ Windows เลิกเฝ้าให้เอง ต้องรู้เพื่อตั้งตัวเฝ้าใหม่ (BUGS ข้อ 1526)
#[test]
fn losing_a_whole_film_folder_is_noticed() {
    let roots = [r"D:\หนัง\".to_string(), r"E:\อนิเมะ".to_string()];
    let gone = |p: &str| vec![PathBuf::from(p)];
    let any = EventKind::Remove(RemoveKind::Any);
    assert!(lost_root(&any, &gone(r"d:\หนัง"), &roots));
    assert!(lost_root(
        &EventKind::Modify(ModifyKind::Name(RenameMode::From)),
        &gone(r"E:\อนิเมะ"),
        &roots
    ));
    assert!(!lost_root(&any, &gone(r"D:\หนัง\เรื่องหนึ่ง"), &roots));
    assert!(!lost_root(
        &EventKind::Create(CreateKind::Folder),
        &gone(r"E:\อนิเมะ"),
        &roots
    ));
}

/// ลองกับตัวเฝ้าจริงของ Windows ว่าโฟลเดอร์ที่เฝ้าหายไปแล้วส่งเหตุการณ์ที่ lost_root รู้จัก หรือส่งข้อผิดพลาด (BUGS ข้อ 1526)
#[test]
fn windows_really_tells_when_the_folder_goes() {
    let t = crate::app::testkit::TempDir::new("watch-root");
    let root = t.path().join("หนัง");
    std::fs::create_dir(&root).unwrap();
    let (tx, rx) = channel();
    let mut watcher = notify::recommended_watcher(tx).unwrap();
    watcher.watch(&root, RecursiveMode::Recursive).unwrap();
    std::fs::remove_dir(&root).unwrap();
    let roots = [root.to_string_lossy().to_string()];
    let until = Instant::now() + Duration::from_secs(5);
    let told = std::iter::from_fn(|| {
        rx.recv_timeout(until.saturating_duration_since(Instant::now()))
            .ok()
    })
    .any(|ev: Ev| ev.map_or(true, |e| lost_root(&e.kind, &e.paths, &roots)));
    assert!(told);
}
